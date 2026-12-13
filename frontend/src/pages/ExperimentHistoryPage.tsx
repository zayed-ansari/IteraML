import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../components/AppContext';
import { Sidebar } from '../components/Sidebar';
import { useNavigate } from '../lib/router';
import type { ExperimentStatus, ExperimentSummary } from '../types/iteraml';

const STATUS_META: Record<
  ExperimentStatus,
  { label: string; dot: string; text: string; routePrefix: string }
> = {
  running: {
    label: 'Running',
    dot: 'bg-accent',
    text: 'text-accent-text',
    routePrefix: '/experiments/active',
  },
  awaiting_approval: {
    label: 'Awaiting approval',
    dot: 'bg-status-warn',
    text: 'text-status-warn',
    routePrefix: '/experiments/paused',
  },
  completed: {
    label: 'Completed',
    dot: 'bg-status-ok',
    text: 'text-status-ok',
    routePrefix: '/experiments/results',
  },
  failed: {
    label: 'Failed',
    dot: 'bg-status-err',
    text: 'text-status-err',
    routePrefix: '/experiments/active',
  },
  cancelled: {
    label: 'Cancelled',
    dot: 'bg-status-muted',
    text: 'text-text-secondary',
    routePrefix: '/experiments/active',
  },
  queued: {
  label: 'Queued',
  dot: 'bg-gray-400',
  text: 'text-gray-400',
  routePrefix: '/active',
},
partial_success: {
  label: 'Partial Success',
  dot: 'bg-amber-400',
  text: 'text-amber-400',
  routePrefix: '/results',
},
};

const PAGE_SIZE = 8;

export function ExperimentHistoryPage() {
  const navigate = useNavigate();
  const {
    experiments,
    deleteExperiment,
    clearAllExperiments,
    resetDemoExperiments,
    resetWorkspaceEmpty,
    duplicateToWorkspace,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterTask, setFilterTask] = useState<string>('all');
  const [filterProvider, setFilterProvider] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'created_desc' | 'duration_desc' | 'score_desc'>(
    'created_desc'
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    const closeMenu = () => setOpenMenuId(null);
    document.addEventListener('click', closeMenu);
    return () => document.removeEventListener('click', closeMenu);
  }, []);

  const counts = useMemo(() => {
    return {
      total: experiments.length,
      running: experiments.filter((e) => e.status === 'running').length,
      completed: experiments.filter((e) => e.status === 'completed').length,
      failed: experiments.filter((e) => e.status === 'failed').length,
      paused: experiments.filter((e) => e.status === 'awaiting_approval').length,
    };
  }, [experiments]);

  const filteredExperiments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = experiments.filter((e) => {
      if (q && !e.name.toLowerCase().includes(q) && !e.dataset.toLowerCase().includes(q)) {
        return false;
      }
      if (filterStatus !== 'all' && e.status !== filterStatus) return false;
      if (filterTask !== 'all' && e.task !== filterTask) return false;
      if (filterProvider !== 'all' && e.provider !== filterProvider) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'duration_desc') return b.durationSec - a.durationSec;
      if (sortBy === 'score_desc') return (b.score ?? -1) - (a.score ?? -1);
      return b.createdOrder - a.createdOrder;
    });
  }, [experiments, searchQuery, filterStatus, filterTask, filterProvider, sortBy]);

  const totalFiltered = filteredExperiments.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = filteredExperiments.slice(startIdx, startIdx + PAGE_SIZE);
  const showStart = totalFiltered === 0 ? 0 : startIdx + 1;
  const showEnd = Math.min(startIdx + PAGE_SIZE, totalFiltered);

  const navigateToExperiment = (exp: ExperimentSummary) => {
    const meta = STATUS_META[exp.status];
    navigate(`${meta.routePrefix}/${exp.id}`);
  };

  const handleNewExperiment = () => {
    resetWorkspaceEmpty();
    navigate('/workspace/empty');
  };

  const isEmptyHistory = experiments.length === 0;

  return (
    <div className="min-h-screen w-full flex bg-canvas overflow-x-hidden">
      <Sidebar footerLabel={isEmptyHistory ? 'Local workspace' : 'Sample runs'} />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-canvas">
        {/* Header */}
        <header className="px-4 py-2.5 border-b border-border bg-canvas flex items-center justify-between gap-4 shrink-0">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h1 className="text-md font-semibold text-text-primary tracking-tight">Experiments</h1>
            <p className="text-xs text-text-secondary truncate">
              Manage and review machine learning experiments.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isEmptyHistory && (
              <button
                type="button"
                onClick={() => void clearAllExperiments()}
                className="px-2.5 py-1.5 rounded bg-panel border border-border text-xs text-text-secondary hover:text-text-primary hover:bg-hover"
              >
                Clear history
              </button>
            )}
            <button
              type="button"
              onClick={handleNewExperiment}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-accent hover:bg-accent-hover text-sm font-medium text-on-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                add
              </span>
              <span>New experiment</span>
            </button>
          </div>
        </header>

        {/* Compact Summary Strip (5 metrics) */}
        <section
          aria-label="Experiment counts"
          className="shrink-0 bg-panel border-b border-border grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-border"
        >
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Total experiments</span>
            <span
              className={`font-mono text-sm font-medium tabular-nums shrink-0 ${
                counts.total > 0 ? 'text-text-primary' : 'text-text-secondary'
              }`}
            >
              {counts.total}
            </span>
          </div>
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Running</span>
            <span
              className={`font-mono text-sm font-medium tabular-nums shrink-0 ${
                counts.running > 0 ? 'text-accent-text' : 'text-text-secondary'
              }`}
            >
              {counts.running}
            </span>
          </div>
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Completed</span>
            <span
              className={`font-mono text-sm font-medium tabular-nums shrink-0 ${
                counts.completed > 0 ? 'text-status-ok' : 'text-text-secondary'
              }`}
            >
              {counts.completed}
            </span>
          </div>
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Failed</span>
            <span
              className={`font-mono text-sm font-medium tabular-nums shrink-0 ${
                counts.failed > 0 ? 'text-status-err' : 'text-text-secondary'
              }`}
            >
              {counts.failed}
            </span>
          </div>
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Awaiting approval</span>
            <span
              className={`font-mono text-sm font-medium tabular-nums shrink-0 ${
                counts.paused > 0 ? 'text-status-warn' : 'text-text-secondary'
              }`}
            >
              {counts.paused}
            </span>
          </div>
        </section>

        {isEmptyHistory ? (
          /* Empty State Body */
          <main className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-md border border-dashed border-border rounded bg-panel p-6 flex flex-col items-center text-center gap-3">
              <div className="w-9 h-9 rounded bg-input border border-border flex items-center justify-center text-text-secondary">
                <span className="material-symbols-outlined" aria-hidden="true">
                  science
                </span>
              </div>
              <div className="space-y-1">
                <h2 className="text-md font-semibold text-text-primary">No experiments yet</h2>
                <p className="text-sm text-text-secondary">
                  Upload a CSV dataset and describe your ML objective in the workspace to start an
                  autonomous run.
                </p>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleNewExperiment}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-accent hover:bg-accent-hover text-sm font-medium text-on-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    add
                  </span>
                  <span>New experiment</span>
                </button>
                <button
                  type="button"
                  onClick={() => void resetDemoExperiments()}
                  className="px-3 py-1.5 rounded bg-input border border-border text-sm text-text-label hover:text-text-primary hover:bg-hover"
                >
                  Restore sample runs
                </button>
              </div>
            </div>
          </main>
        ) : (
          <>
            {/* Toolbar: Search, Filters, Sort */}
            <div className="px-4 py-2.5 border-b border-border bg-panel flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                <div className="relative w-64 min-w-0">
                  <span
                    className="material-symbols-outlined text-text-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    id="search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search experiment or dataset…"
                    aria-label="Search by experiment name or dataset"
                    className="w-full pl-8 pr-3 py-1 rounded bg-input border border-border text-sm text-text-primary placeholder:text-text-secondary focus:border-accent focus:ring-0 focus:outline-none"
                  />
                </div>

                <select
                  id="filter-status"
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="Filter by execution status"
                  className="px-2.5 py-1 rounded bg-input border border-border text-sm text-text-label focus:border-accent focus:ring-0 focus:outline-none"
                >
                  <option value="all">Status: All</option>
                  <option value="running">Running</option>
                  <option value="awaiting_approval">Awaiting approval</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <select
                  id="filter-task"
                  value={filterTask}
                  onChange={(e) => {
                    setFilterTask(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="Filter by task type"
                  className="px-2.5 py-1 rounded bg-input border border-border text-sm text-text-label focus:border-accent focus:ring-0 focus:outline-none"
                >
                  <option value="all">Task: All</option>
                  <option value="Classification">Classification</option>
                  <option value="Regression">Regression</option>
                </select>

                <select
                  id="filter-provider"
                  value={filterProvider}
                  onChange={(e) => {
                    setFilterProvider(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="Filter by LLM provider"
                  className="px-2.5 py-1 rounded bg-input border border-border text-sm text-text-label focus:border-accent focus:ring-0 focus:outline-none"
                >
                  <option value="all">Provider: All</option>
                  <option value="OpenAI">OpenAI</option>
                  <option value="Ollama">Ollama</option>
                  <option value="Groq">Groq</option>
                  <option value="OpenRouter">OpenRouter</option>
                </select>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="sort-select" className="text-xs text-text-secondary">
                  Sort:
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(
                      e.target.value as 'created_desc' | 'duration_desc' | 'score_desc'
                    );
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1 rounded bg-input border border-border text-sm text-text-label focus:border-accent focus:ring-0 focus:outline-none"
                >
                  <option value="created_desc">Creation date (newest)</option>
                  <option value="duration_desc">Duration (longest)</option>
                  <option value="score_desc">Evaluation score (highest)</option>
                </select>
              </div>
            </div>

            {/* Main Experiment Table */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-auto table-scroll">
                <table className="w-full text-left border-collapse min-w-[1040px]">
                  <thead className="sticky top-0 z-10 bg-panel border-b border-border text-xs text-text-secondary uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-2 font-medium">Experiment</th>
                      <th className="px-3 py-2 font-medium">Dataset</th>
                      <th className="px-3 py-2 font-medium">Task</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Best model</th>
                      <th className="px-3 py-2 font-medium text-right">CV score</th>
                      <th className="px-3 py-2 font-medium">Provider / Model</th>
                      <th className="px-3 py-2 font-medium text-right">Duration</th>
                      <th className="px-3 py-2 font-medium text-right">Created</th>
                      <th className="px-3 py-2 font-medium text-right w-10">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-sm">
                    {pageItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={10}
                          className="px-4 py-10 text-center text-sm text-text-secondary"
                        >
                          No experiments match the current search or filters.
                        </td>
                      </tr>
                    ) : (
                      pageItems.map((exp) => {
                        const meta = STATUS_META[exp.status];
                        const menuOpen = openMenuId === exp.id;
                        return (
                          <tr
                            key={exp.id}
                            onClick={(ev) => {
                              if ((ev.target as HTMLElement).closest('.action-cell')) return;
                              navigateToExperiment(exp);
                            }}
                            className="hover:bg-hover cursor-pointer transition-colors"
                          >
                            <td className="px-4 py-2 font-mono font-medium text-text-primary whitespace-nowrap">
                              {exp.name}
                            </td>
                            <td className="px-3 py-2 font-mono text-xs text-text-label whitespace-nowrap">
                              {exp.dataset}
                            </td>
                            <td className="px-3 py-2 text-text-label whitespace-nowrap">
                              {exp.task}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.text}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`}
                                  aria-hidden="true"
                                />
                                <span>{meta.label}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono text-xs text-text-label">
                              {exp.bestModel}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              {exp.score !== null ? (
                                <>
                                  <span className="font-mono text-text-primary tabular-nums">
                                    {exp.score.toFixed(3)}
                                  </span>{' '}
                                  <span className="text-xs text-text-secondary">{exp.metric}</span>
                                </>
                              ) : (
                                <span className="text-text-secondary">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-xs text-text-label whitespace-nowrap">
                              {exp.provider} ·{' '}
                              <span className="font-mono text-text-secondary">{exp.llm}</span>
                            </td>
                            <td className="px-3 py-2 font-mono text-xs text-text-secondary text-right tabular-nums">
                              {exp.duration}
                            </td>
                            <td className="px-3 py-2 text-xs text-text-secondary text-right whitespace-nowrap">
                              {exp.createdAt}
                            </td>
                            <td className="px-3 py-2 text-right relative action-cell">
                              <button
                                type="button"
                                aria-label={`Actions for ${exp.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(menuOpen ? null : exp.id);
                                }}
                                className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-input"
                              >
                                <span className="material-symbols-outlined">more_horiz</span>
                              </button>
                              {menuOpen && (
                                <div className="absolute right-4 top-8 z-20 w-44 rounded bg-panel border border-border py-1 text-left">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenMenuId(null);
                                      navigateToExperiment(exp);
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-text-primary hover:bg-hover flex items-center gap-2"
                                  >
                                    View experiment
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenMenuId(null);
                                      duplicateToWorkspace(exp);
                                      navigate('/');
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-text-label hover:bg-hover flex items-center gap-2"
                                  >
                                    Duplicate configuration
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenMenuId(null);
                                      void deleteExperiment(exp.id);
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-status-err hover:bg-hover flex items-center gap-2"
                                  >
                                    Delete experiment
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <footer className="shrink-0 px-4 py-2 border-t border-border bg-panel flex items-center justify-between gap-4 text-xs">
                <span className="text-text-secondary font-mono tabular-nums">
                  Showing {showStart}–{showEnd} of {totalFiltered} experiments
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-2 py-1 rounded bg-input border border-border text-text-label hover:text-text-primary hover:bg-hover disabled:opacity-40"
                  >
                    Previous
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`px-2.5 py-1 rounded border font-mono ${
                        pageNum === safePage
                          ? 'bg-input border-accent text-text-primary font-medium'
                          : 'bg-canvas border-border text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2 py-1 rounded bg-input border border-border text-text-label hover:text-text-primary hover:bg-hover disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </footer>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
