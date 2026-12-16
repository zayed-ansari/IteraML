import { useState } from 'react';
import { useApp } from '../components/AppContext';
import { Sidebar } from '../components/Sidebar';
import { useNavigate } from '../lib/router';
import type { ExperimentStatus, ExperimentSummary } from '../types/iteraml';

const STATUS_META: Record<ExperimentStatus, { label: string; color: string; route: string }> = {
  queued: { label: 'Queued', color: 'text-text-secondary', route: 'active' },
  running: { label: 'Running', color: 'text-accent-text', route: 'active' },
  awaiting_approval: { label: 'Awaiting approval', color: 'text-status-warn', route: 'paused' },
  completed: { label: 'Completed', color: 'text-status-ok', route: 'results' },
  partial_success: { label: 'Partial success', color: 'text-status-warn', route: 'results' },
  failed: { label: 'Failed', color: 'text-status-err', route: 'active' },
  cancelled: { label: 'Cancelled', color: 'text-text-secondary', route: 'active' },
};

export function ExperimentHistoryPage() {
  const navigate = useNavigate();
  const { experiments, historyError, historyLoading, refreshExperiments, resetWorkspaceEmpty } = useApp();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const rows = experiments.filter((run) =>
    (status === 'all' || status === run.status) &&
    `${run.id} ${run.bestModel} ${run.task} ${run.metric}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  const open = (run: ExperimentSummary) => navigate(`/experiments/${STATUS_META[run.status].route}/${run.id}`);

  return (
    <div className="min-h-screen w-full flex bg-canvas overflow-x-hidden">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="p-4 border-b border-border flex items-center justify-between gap-4">
          <div>
            <h1 className="text-md font-semibold text-text-primary">Experiments</h1>
            <p className="text-xs text-text-secondary">Most recent 100 runs from SQLite</p>
          </div>
          <button type="button" onClick={() => { resetWorkspaceEmpty(); navigate('/workspace/empty'); }}
            className="px-3 py-1.5 rounded bg-accent text-on-accent text-sm font-medium">New experiment</button>
        </header>
        <section className="grid grid-cols-2 md:grid-cols-5 bg-panel border-b border-border divide-x divide-border">
          {[
            ['Total shown', experiments.length],
            ['Queued / running', experiments.filter(e => e.status === 'queued' || e.status === 'running').length],
            ['Completed', experiments.filter(e => e.status === 'completed').length],
            ['Awaiting approval', experiments.filter(e => e.status === 'awaiting_approval').length],
            ['Failed / partial', experiments.filter(e => e.status === 'failed' || e.status === 'partial_success').length],
          ].map(([label, count]) => (
            <div key={label} className="p-3 flex items-center justify-between gap-2">
              <span className="text-xs text-text-secondary">{label}</span>
              <span className="font-mono text-text-primary">{count}</span>
            </div>
          ))}
        </section>
        <div className="p-4 flex flex-wrap gap-2 items-center border-b border-border bg-panel">
          <input aria-label="Search runs" placeholder="Search ID, model, task, metric…" value={query}
            onChange={e => setQuery(e.target.value)} className="px-3 py-1.5 rounded bg-input border border-border text-sm text-text-primary" />
          <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}
            className="px-3 py-1.5 rounded bg-input border border-border text-sm text-text-primary">
            <option value="all">All statuses</option>
            {Object.entries(STATUS_META).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
          </select>
          <button type="button" onClick={() => void refreshExperiments()} className="px-3 py-1.5 rounded bg-input border border-border text-sm text-text-primary">Refresh</button>
        </div>
        {historyError && <p role="alert" className="p-4 text-sm text-status-err">Unable to refresh history: {historyError}</p>}
        <main className="p-4 overflow-auto">
          {historyLoading ? <p className="text-text-secondary text-sm">Loading experiments…</p> : rows.length === 0 ? (
            <p className="text-text-secondary text-sm">{historyError ? 'History unavailable.' : experiments.length ? 'No matching experiments.' : 'No experiments yet.'}</p>
          ) : (
            <div className="border border-border rounded bg-panel overflow-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-input text-xs text-text-secondary uppercase">
                  <tr>{['Experiment ID', 'Status', 'Task', 'Best model', 'CV score', 'Metric', 'Created'].map(label => <th key={label} className="px-3 py-2 font-medium">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map(run => (
                    <tr key={run.id} className="hover:bg-hover">
                      <td className="px-3 py-2"><button type="button" title={run.id} onClick={() => open(run)} className="font-mono text-accent-text hover:underline">{run.name}</button></td>
                      <td className={`px-3 py-2 ${STATUS_META[run.status].color}`}>{STATUS_META[run.status].label}</td>
                      <td className="px-3 py-2 text-text-label">{run.task === 'Unknown' ? '—' : run.task}</td>
                      <td className="px-3 py-2 font-mono text-text-primary">{run.bestModel}</td>
                      <td className="px-3 py-2 font-mono text-text-primary">{run.score === null ? '—' : run.score.toFixed(4)}</td>
                      <td className="px-3 py-2 text-text-label">{run.metric}</td>
                      <td className="px-3 py-2 text-text-secondary">{run.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
