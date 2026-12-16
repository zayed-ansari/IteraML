import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../components/AppContext';
import { PythonCodeViewer } from '../components/PythonCodeViewer';
import { Sidebar } from '../components/Sidebar';
import { useNavigate } from '../lib/router';
import { experimentsApi } from '../services/api';
import type { ExperimentResultsResponse } from '../types/iteraml';

type ResultTab = 'evaluation' | 'code' | 'plan' | 'report';
const ARTIFACT_NAMES = [
  'best_model.py', 'best_output.txt', 'generated_requirements.txt',
  'eda.png', 'report.md', 'plan.txt', 'final_output.txt',
] as const;
type ArtifactName = typeof ARTIFACT_NAMES[number];
type Artifact = { filename: ArtifactName; blob: Blob | null; error?: string };

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function format(value: unknown): string {
  if (isNumber(value)) return Number.isInteger(value) ? String(value) : value.toFixed(4);
  if (typeof value === 'string') return value;
  return value == null ? '—' : JSON.stringify(value);
}
function download(artifact: Artifact) {
  if (!artifact.blob) return;
  const url = URL.createObjectURL(artifact.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = artifact.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 border border-border rounded bg-panel overflow-hidden">
    <h2 className="px-3 py-2 border-b border-border bg-input text-xs font-medium text-text-label uppercase tracking-wider">{title}</h2>
    {children}
  </section>;
}
function ScoreChart({ data, target }: { data: { round: number; score: number }[]; target: number | null }) {
  if (!data.length) return <p className="p-4 text-sm text-text-secondary">No round scores available.</p>;
  const values = [...data.map(d => d.score), ...(isNumber(target) ? [target] : [])];
  const lo = Math.min(...values), hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.1, Math.abs(hi) * 0.001, 0.001);
  const min = lo - pad, max = hi + pad;
  const x = (i: number) => data.length === 1 ? 230 : 65 + i * 330 / (data.length - 1);
  const y = (v: number) => 145 - (v - min) / (max - min) * 115;
  return <svg viewBox="0 0 420 180" className="w-full h-auto p-2" role="img" aria-label="Best reported CV score in each round">
    {Array.from({length: 5}, (_, i) => {
      const v = min + (max - min) * i / 4;
      return <g key={i}><line x1="60" x2="400" y1={y(v)} y2={y(v)} stroke="currentColor" opacity="0.12" />
        <text x="54" y={y(v) + 3} textAnchor="end" fontSize="9" fill="currentColor">{Number(v.toPrecision(3))}</text></g>;
    })}
    {isNumber(target) && <g><line x1="60" x2="400" y1={y(target)} y2={y(target)} stroke="#3FB950" strokeDasharray="4 3" />
      <text x="64" y={y(target)-5} fontSize="9" fill="#3FB950">Target {format(target)}</text></g>}
    <polyline points={data.map((d,i) => `${x(i)},${y(d.score)}`).join(' ')} fill="none" stroke="#5E6AD2" strokeWidth="2" />
    {data.map((d,i) => <g key={i}><circle cx={x(i)} cy={y(d.score)} r="3.5" fill="#5E6AD2"><title>{`Round ${d.round}: ${format(d.score)}`}</title></circle>
      {(data.length <= 10 || i === 0 || i === data.length - 1) && <text x={x(i)} y="165" textAnchor="middle" fontSize="9" fill="currentColor">R{d.round}</text>}</g>)}
  </svg>;
}

export function ExperimentResultsPage({ experimentId }: { experimentId?: string }) {
  const navigate = useNavigate();
  const { resetWorkspaceEmpty } = useApp();
  const [detail, setDetail] = useState<ExperimentResultsResponse | null>(null);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [texts, setTexts] = useState<Partial<Record<ArtifactName, string>>>({});
  const [loadingArtifacts, setLoadingArtifacts] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ResultTab>('evaluation');
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setDetail(null); setArtifacts([]); setTexts({}); setError(null);
    setLoadingArtifacts(true); setCopied(false);
    if (!experimentId) { setError('Missing experiment ID.'); setLoadingArtifacts(false); return; }
    const controller = new AbortController();
    const { signal } = controller;
    async function load(id: string) {
      try {
        const result = await experimentsApi.getRealResults(id, signal);
        if (signal.aborted) return;
        setDetail(result);
        const files: Artifact[] = await Promise.all(ARTIFACT_NAMES.map(async filename => {
          try {
            return { filename, blob: await experimentsApi.getArtifact(id, filename, signal) };
          } catch (err) {
            return { filename, blob: null, error: err instanceof Error ? err.message : 'Request failed' };
          }
        }));
        if (signal.aborted) return;
        const preview: Partial<Record<ArtifactName, string>> = {};
        for (const file of files) {
          if (file.blob && (file.filename === 'best_model.py' || file.filename === 'plan.txt' || file.filename === 'report.md')) {
            preview[file.filename] = await file.blob.text();
          }
        }
        if (!signal.aborted) { setArtifacts(files); setTexts(preview); }
      } catch (err) {
        if (!signal.aborted) setError(err instanceof Error ? err.message : 'Unable to load results.');
      } finally {
        if (!signal.aborted) setLoadingArtifacts(false);
      }
    }
    void load(experimentId);
    return () => controller.abort();
  }, [experimentId, attempt]);

  if (!detail || detail.experiment_id !== experimentId) return <div className="min-h-screen w-full flex bg-canvas">
    <Sidebar footerLabel="Local workspace" />
    <div className="flex-1 flex flex-col items-center justify-center gap-3 text-sm text-text-secondary">
      <p role={error ? 'alert' : 'status'}>{error ?? 'Loading experiment results…'}</p>
      {error && <button className="px-3 py-1 rounded border border-border bg-panel" onClick={() => setAttempt(a => a + 1)}>Retry</button>}
      <button className="text-text-label" onClick={() => navigate('/experiments')}>Back to experiments</button>
    </div>
  </div>;

  const metrics = detail.test_metrics ?? {};
  const metric = detail.metric ?? '—';
  const matrixValue = metrics.confusion_matrix;
  const matrix: number[][] | null = Array.isArray(matrixValue) && matrixValue.length > 0 &&
    matrixValue.every(row => Array.isArray(row) && row.length === matrixValue.length && row.every(isNumber))
    ? matrixValue as number[][] : null;
  const labels = Array.isArray(metrics.class_labels) && metrics.class_labels.length === matrix?.length
    ? metrics.class_labels.map(String) : matrix?.map((_, i) => `Class ${i + 1}`);
  const history = detail.history ?? [];
  const rounds = history.flatMap(h => {
    const scores = Object.values(h.scores ?? {}).filter(isNumber);
    return scores.length ? [{round: h.round, score: Math.max(...scores)}] : [];
  });
  const partial = detail.status === 'partial_success';
  const targetReached = isNumber(detail.best_score) && isNumber(detail.target_score) && detail.best_score >= detail.target_score;
  const summary = [
    ['Best model', detail.best_model ?? '—'], ['Best CV score', format(detail.best_score)],
    ['Held-out test score', format(metrics[metric.toLowerCase()])], ['Metric', metric],
    ['Task', detail.task_type ?? '—'], ['Rounds reported', String(history.length)],
  ];
  const preview = (name: ArtifactName) => texts[name] ?? (loadingArtifacts ? 'Loading artifact…' : 'Artifact unavailable.');
  return <div className="min-h-screen w-full flex bg-canvas overflow-x-hidden">
    <Sidebar footerLabel="Local workspace" />
    <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-canvas">
      <header className="h-topbar shrink-0 px-4 border-b border-border flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <button className="text-sm text-text-secondary hover:text-text-primary" onClick={() => navigate('/experiments')}>Experiments</button>
          <span className="text-text-secondary">/</span>
          <span className="font-mono text-sm truncate" title={detail.experiment_id}>{detail.experiment_id.slice(0, 8)}</span>
          <span className={`px-2 py-0.5 border border-border rounded-sm text-xs ${partial ? 'text-status-warn' : 'text-status-ok'}`}>{partial ? 'Partial success' : 'Completed'}</span>
          {targetReached && <span className="hidden sm:inline text-xs text-status-ok">Target reached</span>}
        </div>
        <button className="px-3 py-1 rounded bg-accent text-on-accent text-sm font-medium" onClick={() => {resetWorkspaceEmpty(); navigate('/workspace/empty');}}>New experiment</button>
      </header>
      <section className="bg-panel border-b border-border grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-x divide-border">
        {summary.map(([label,value]) => <div key={label} className="px-3 py-2 flex flex-col gap-0.5 min-w-0"><span className="text-xs text-text-secondary">{label}</span><span className="font-mono text-sm text-text-primary truncate" title={value}>{value}</span></div>)}
      </section>
      <main className="flex-1 min-h-0 overflow-y-auto table-scroll p-4 flex flex-col gap-4">
        {(detail.error || error) && <p role="alert" className="p-3 border border-status-warn/50 rounded text-sm text-status-warn whitespace-pre-wrap">{detail.error ?? error}</p>}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 min-w-0"><Panel title="Model comparison">
            <div className="overflow-x-auto table-scroll"><table className="w-full text-left border-collapse text-sm">
              <thead className="bg-input text-xs text-text-secondary uppercase"><tr><th className="px-3 py-2">Model</th><th className="px-3 py-2 text-right">Round</th><th className="px-3 py-2 text-right">CV {metric}</th></tr></thead>
              <tbody className="divide-y divide-border">{history.flatMap((h, i) => Object.entries(h.scores ?? {}).map(([name,score]) => <tr key={`${i}-${name}`} className={name === detail.best_model && score === detail.best_score ? 'bg-input border-l-2 border-accent' : 'hover:bg-hover'}><td className="px-3 py-2 font-mono">{name}</td><td className="px-3 py-2 text-right font-mono">{h.round}</td><td className="px-3 py-2 text-right font-mono">{format(score)}</td></tr>))}</tbody>
            </table>{!rounds.length && <p className="p-3 text-sm text-text-secondary">No model scores available.</p>}</div>
          </Panel></div>
          <div className="lg:col-span-5 min-w-0"><Panel title={`Best CV ${metric} per round`}><ScoreChart data={rounds} target={detail.target_score}/></Panel></div>
        </section>
        <section className="border border-border rounded bg-panel">
          <div role="tablist" className="px-3 flex flex-wrap border-b border-border">
            {([['evaluation','Evaluation'],['code','Generated Code'],['plan','Project Plan'],['report','Final Report']] as const).map(([id,label]) => <button key={id} role="tab" aria-selected={activeTab===id} onClick={() => setActiveTab(id)} className={`px-3 py-2.5 text-sm border-b-2 ${activeTab===id?'border-accent text-text-primary':'border-transparent text-text-secondary'}`}>{label}</button>)}
          </div>
          <div role="tabpanel" className="p-4">
            {activeTab === 'evaluation' && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Panel title="Held-out test metrics"><dl className="divide-y divide-border text-sm">{Object.entries(metrics).filter(([key,value]) => key !== 'confusion_matrix' && (isNumber(value) || typeof value === 'string' || value === null)).map(([key,value]) => <div key={key} className="px-3 py-2 flex justify-between gap-3"><dt className="text-text-secondary">{key}</dt><dd className="font-mono">{format(value)}</dd></div>)}</dl>{!Object.keys(metrics).length && <p className="p-3 text-sm text-text-secondary">Test metrics unavailable.</p>}</Panel>
              {matrix && <Panel title="Confusion matrix"><div className="overflow-x-auto p-3"><table className="w-full text-center font-mono text-xs"><thead><tr><th className="p-2 text-text-secondary">Actual / Predicted</th>{labels?.map((label,i) => <th key={i} className="p-2 text-text-secondary">{label}</th>)}</tr></thead><tbody>{matrix.map((row,i) => <tr key={i}><th className="p-2 text-text-secondary">{labels?.[i]}</th>{row.map((n,j) => <td key={j} className={`p-2 border border-border ${i===j?'text-status-ok':'text-text-primary'}`}>{n}</td>)}</tr>)}</tbody></table>{!Array.isArray(metrics.class_labels) && <p className="mt-2 text-xs text-text-secondary">Class indices shown; actual class names were not provided.</p>}</div></Panel>}
            </div>}
            {activeTab === 'code' && <div><div className="flex justify-between mb-3 text-xs text-text-secondary"><span>best_model.py</span><button disabled={!texts['best_model.py']} className="border border-border rounded px-2 py-1 disabled:opacity-50" onClick={async () => {try {await navigator.clipboard.writeText(texts['best_model.py'] ?? ''); setCopied(true);} catch {setCopied(false);}}}>{copied?'Copied':'Copy'}</button></div>{texts['best_model.py'] !== undefined ? <PythonCodeViewer code={texts['best_model.py'] ?? ''}/> : <p className="text-sm text-text-secondary">{preview('best_model.py')}</p>}</div>}
            {activeTab === 'plan' && <div className="space-y-3"><div className="text-sm text-text-secondary">Task: {detail.task_type ?? '—'} · Target: {detail.target_column ?? '—'} · Metric: {metric}</div><pre className="font-mono text-xs whitespace-pre-wrap break-words">{preview('plan.txt')}</pre></div>}
            {activeTab === 'report' && <pre className="font-mono text-xs whitespace-pre-wrap break-words">{preview('report.md')}</pre>}
          </div>
        </section>
        <Panel title="Artifacts">
          {loadingArtifacts ? <p className="p-3 text-sm text-text-secondary">Checking available artifacts…</p> : <ul className="divide-y divide-border text-sm">{artifacts.map(file => <li key={file.filename} className="px-4 py-2 flex items-center justify-between gap-4"><div className="min-w-0"><span className="font-mono text-text-primary">{file.filename}</span><p className="text-xs text-text-secondary">{file.blob ? `${file.blob.size.toLocaleString()} bytes` : file.error ?? 'Not available'}</p></div><button disabled={!file.blob} className="px-2 py-1 rounded border border-border bg-input text-xs disabled:opacity-40" onClick={() => download(file)}>Download</button></li>)}</ul>}
        </Panel>
      </main>
    </div>
  </div>;
}
