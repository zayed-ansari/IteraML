import React from 'react';

const KEYWORDS = new Set([
  'import',
  'from',
  'as',
  'def',
  'return',
  'True',
  'False',
  'None',
  'print',
  'for',
  'in',
  'if',
  'else',
]);

function tokenizePythonLine(line: string): React.ReactNode[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return [<span key="c" className="text-text-secondary">{line}</span>];
  }

  const tokens: React.ReactNode[] = [];
  const regex = /("[^"]*"|'[^']*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('"') || token.startsWith("'")) {
      tokens.push(
        <span key={k++} className="text-status-ok">
          {token}
        </span>
      );
    } else if (/^\d/.test(token)) {
      tokens.push(
        <span key={k++} className="text-status-warn">
          {token}
        </span>
      );
    } else if (KEYWORDS.has(token)) {
      tokens.push(
        <span key={k++} className="text-accent-text">
          {token}
        </span>
      );
    } else {
      tokens.push(token);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push(line.slice(lastIndex));
  }

  return tokens;
}

export function PythonCodeViewer({ code }: { code: string }) {
  const lines = code.split('\n');
  return (
    <pre className="font-mono text-sm leading-relaxed text-text-primary whitespace-pre overflow-x-auto">
      <code>
        {lines.map((line, idx) => (
          <div key={idx}>
            {tokenizePythonLine(line)}
            {idx < lines.length - 1 ? '' : ''}
          </div>
        ))}
      </code>
    </pre>
  );
}
