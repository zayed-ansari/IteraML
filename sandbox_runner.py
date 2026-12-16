import selectors
import time
import os 
import subprocess 
from pathlib import Path
from uuid import uuid4
import shutil
import json

def run_in_sandbox(
        workspace: str,
        script_name: str,
        timeout: int = 120,
        image: str = "iteraml-sandbox:1.0"
) -> subprocess.CompletedProcess:

    workspace = Path(workspace).resolve()

    if not workspace.is_dir():
        raise ValueError("Workspace does not exists") 

    container_name = f"iteraml-{uuid4().hex[:12]}"

    command = [
        'docker', 'run',
        '--rm',
        '--log-driver', 'none',
        '--network', "none",
        '--name', container_name,
        '--memory', '2g',
        '--cpus', '2',
        '--pids-limit', '128',
        '--cap-drop', 'ALL',
        '--security-opt', 'no-new-privileges',
        '--read-only',
        '--user', f'{os.getuid()}:{os.getgid()}',
        '--tmpfs', '/tmp:rw,size=256m',
        '-v', f'{workspace}:/workspace:Z',
        '-w', '/workspace',
        image,
        'python', script_name
    ]
    max_output = 1024 * 1024
    stdout = bytearray()
    stderr = bytearray()
    deadline = time.monotonic() + timeout

    process = subprocess.Popen(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE
    )

    try:
        with selectors.DefaultSelector() as selector:
            selector.register(process.stdout, selectors.EVENT_READ, stdout)
            selector.register(process.stderr, selectors.EVENT_READ, stderr)

            while selector.get_map():
                remaining = deadline - time.monotonic()

                if remaining <= 0:
                    raise subprocess.TimeoutExpired(command, timeout)

                for key, _ in selector.select(timeout=remaining):
                    chunk = os.read(key.fileobj.fileno(), 8192)

                    if not chunk:
                        selector.unregister(key.fileobj)
                        continue

                    if len(stdout) + len(stderr) + len(chunk) > max_output:
                        return subprocess.CompletedProcess(
                            command,
                            1,
                            stdout.decode("utf-8", errors="replace"),
                            "Sandbox output exceeded the 1 MiB limit."
                        )

                    key.data.extend(chunk)

        remaining = max(0, deadline - time.monotonic())
        returncode = process.wait(timeout=remaining)

        return subprocess.CompletedProcess(
            command,
            returncode,
            stdout.decode("utf-8", errors="replace"),
            stderr.decode("utf-8", errors="replace")
        )

    finally:
        if process.poll() is None:
            process.kill()

        process.wait()
        process.stdout.close()
        process.stderr.close()

        subprocess.run(
            ["docker", "rm", "-f", container_name],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=30
        )


def cleanup_workspace(workspace: Path) -> None:
    workspace = Path(workspace)
    root = Path("sandbox/runs").resolve()

    if workspace.is_symlink():
        raise ValueError("Workspace cannot be a symbolic link")

    workspace = workspace.resolve()

    if workspace.parent != root:
        raise ValueError("Invalid workspace cleanup path")

    if workspace.exists():
        shutil.rmtree(workspace)


def prepare_workspace(
    dataset_path: str,
    script_path: str,
    evaluation_path: str = "evaluation.py"
) -> Path:

    run_id = uuid4().hex[:12]
    workspace = Path("sandbox/runs") / run_id

    workspace.mkdir(parents=True, exist_ok=False)

    try:
        shutil.copyfile(dataset_path, workspace / "dataset.csv")
        shutil.copyfile(script_path, workspace / "model.py")
        shutil.copyfile(evaluation_path, workspace / "evaluation.py")
    except Exception:
        cleanup_workspace(workspace)
        raise

    return workspace.resolve()


from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

def get_sandbox_packages() -> dict[str,str]:
    path = Path(__file__).resolve().parent / "sandbox/packages.json"

    with path.open(encoding="utf-8") as f:
        packages = json.load(f)

    return {
        canonicalize_name(pkg['name']):pkg['version']
                        for pkg in packages
    }

def validate_dependencies(dependencies: list[str]) -> list[str]:
    installed = get_sandbox_packages()
    problems = []

    for dependency in dependencies:
        try:
            requirement = Requirement(dependency)

            name = canonicalize_name(requirement.name)

            if requirement.url or requirement.extras:
                problems.append(
                    f"Unsupported dependency specification: {dependency}"
                )
                continue

            if name not in installed:
                problems.append(
                    f"{name} is not available in the sandbox"
                )
                continue

            version = installed[name]

            if not requirement.specifier.contains(
                version,
                prereleases=True
            ):
                problems.append(
                    f"{dependency} requested, but "
                    f"{name}=={version} is installed"
                )

        except Exception:
            problems.append(
                f"Invalid dependency: {dependency}"
            )

    return problems

def collect_artifacts(
        workspace: Path,
        destination: Path,

) ->list[str]:
    allowed_files = {
        "results.json": 1_000_000,
        "test_results.json": 5_000_000,
        "eda.png": 10_000_000
    }
    collected = []

    for filename, max_size in allowed_files.items():
        source = workspace / filename
        target = destination / filename

        if source.is_symlink():
            raise ValueError(
                f"Symbolic links are not allowed: {filename}"
            )

        if not source.exists():
            continue

        if not source.exists():
            continue

        if not source.is_file():
            raise ValueError(f"Invalid artifact type: {filename}")

        if source.stat().st_size > max_size:
            raise ValueError(
                f"Artifact exceeds size limit: {filename}"
            )

        shutil.copyfile(source, target)
        collected.append(filename)

    return collected