import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../components/AppContext';
import { Sidebar } from '../components/Sidebar';
import { Sparkline } from '../components/Sparkline';
import { useLocation, useNavigate } from '../lib/router';
import { experimentsApi, workspaceApi } from '../services/api';
import type { ProviderId } from '../types/iteraml';
import { DEFAULT_DIABETES_DATASET } from '../data/mockData';

const PAGE_SIZE = 10;

export function WorkspacePage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
  settings,
  workspaceDataset,
  setWorkspaceDataset,
  workspaceConfig,
  setWorkspaceConfig,
  resetWorkspaceEmpty,
  loadSampleWorkspace,
} = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<'preview' | 'columns'>('preview');
  const [currentPage, setCurrentPage] = useState(1);
  const [isDragOver, setIsDragOver] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  // Sync /workspace/empty route once on mount/navigation to empty route
  useEffect(() => {
    if (pathname === '/workspace/empty') {
      resetWorkspaceEmpty();
    }
  }, [pathname, resetWorkspaceEmpty]);

  useEffect(() => {
    setCurrentPage(1);
  }, [workspaceDataset?.fileName]);

  const dataset = workspaceDataset;

  const activeTargetCol = useMemo(() => {
    if (!dataset) return null;
    if (workspaceConfig.targetColumn === 'auto') {
      return dataset.inferredTarget;
    }
    return workspaceConfig.targetColumn;
  }, [dataset, workspaceConfig.targetColumn]);

  const totalRows = dataset?.totalRows ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const visibleRows = useMemo(() => {
    if (!dataset) return [];
    const start = (safePage - 1) * PAGE_SIZE;
    return dataset.rows.slice(start, start + PAGE_SIZE);
  }, [dataset, safePage]);

  const startRowNum = totalRows === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endRowNum = Math.min(safePage * PAGE_SIZE, totalRows);

  const handleFileSelected = async (file: File) => {
    setParseError(null);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setParseError('Only .csv files are supported.');
      return;
    }
    try {
      const parsed = await workspaceApi.parseCsvFile(file);
      setWorkspaceDataset(parsed);
      setWorkspaceConfig((prev) => ({
        ...prev,
        targetColumn: 'auto',
      }));
      if (pathname === '/workspace/empty') {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse CSV file.');
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  };

  const handleChipClick = (phrase: string) => {
    setFormError(null);
    setWorkspaceConfig((prev) => {
      if (prev.objective.includes(phrase)) return prev;
      const nextObj = prev.objective.trim()
        ? `${prev.objective.trim()} ${phrase}.`
        : `${phrase}.`;
      return { ...prev, objective: nextObj };
    });
  };

  const handleProviderChange = (provider: ProviderId) => {
  const providerConfig = settings.providers[provider];
  const models = providerConfig.availableModels;

  setWorkspaceConfig((prev) => ({
    ...prev,
    provider,
    model: models.includes(providerConfig.defaultModel)
      ? providerConfig.defaultModel
      : models[0] ?? '',
  }));
};

  const isTargetScoreValid = useMemo(() => {
    if (!workspaceConfig.targetScore.trim()) return true;
    const n = Number(workspaceConfig.targetScore);
    return !Number.isNaN(n) && n >= 0 && n <= 1;
  }, [workspaceConfig.targetScore]);

  const isMaxIterValid = useMemo(() => {
    if (!workspaceConfig.maxIterations.trim()) return true;
    const n = Number(workspaceConfig.maxIterations);
    return Number.isInteger(n) && n >= 1 && n <= 50;
  }, [workspaceConfig.maxIterations]);

  const canStart =
  Boolean(dataset?.datasetId) &&
  workspaceConfig.objective.trim().length > 0 &&
  Boolean(workspaceConfig.model.trim()) &&
  isTargetScoreValid &&
  isMaxIterValid &&
  !isStarting;

  const handleStartExperiment = async () => {
  if (isStarting) return;

  if (!dataset?.datasetId) {
    setFormError('Upload a CSV dataset before starting.');
    return;
  }

  if (!workspaceConfig.objective.trim()) {
    setFormError('Enter an experiment objective to continue.');
    return;
  }

  if (!isTargetScoreValid) {
    setFormError('Target score must be between 0 and 1.');
    return;
  }

  if (!isMaxIterValid) {
    setFormError('Max iterations must be between 1 and 50.');
    return;
  }

  setFormError(null);
  setIsStarting(true);

  try {
    const res = await experimentsApi.startExperiment(
      workspaceConfig,
      dataset
    );

    navigate(`/experiments/active/${res.experimentId}`);

  } catch (error) {
    setFormError(
      error instanceof Error
        ? error.message
        : 'Unable to start experiment.'
    );
  } finally {
    setIsStarting(false);
  }
};
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && canStart) {
        e.preventDefault();
        void handleStartExperiment();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  const providerModels =
    settings.providers[workspaceConfig.provider].availableModels;
    return (
    <div className="min-h-screen w-full flex bg-canvas overflow-x-hidden">
      <Sidebar footerLabel={dataset ? 'Sample runs' : 'Local workspace'} />

      {/* Main Column + Right Panel Wrapper */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (44px) */}
        <header className="h-topbar px-4 border-b border-border bg-canvas flex items-center justify-between shrink-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-base">
            <span className="text-text-secondary">Workspace</span>
            <span className="text-text-secondary" aria-hidden="true">
              /
            </span>
            <span className="text-text-primary font-medium">New experiment</span>
          </nav>

          {dataset ? (
            <button
              type="button"
              onClick={resetWorkspaceEmpty}
              className="px-2 py-1 rounded border border-border bg-panel text-xs text-text-secondary hover:text-text-primary hover:bg-hover transition-colors whitespace-nowrap shrink-0"
            >
              Clear workspace
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                loadSampleWorkspace();
                if (pathname === '/workspace/empty') navigate('/', { replace: true });
              }}
              className="px-2 py-1 rounded border border-border bg-panel text-xs text-text-label hover:text-text-primary hover:bg-hover transition-colors whitespace-nowrap shrink-0"
            >
              Load sample (diabetes.csv)
            </button>
          )}
        </header>

        {/* Workspace Body: Fluid Main Area + Responsive Right Panel */}
        <div className="flex-1 min-w-0 flex flex-col lg:flex-row">
          {/* 3. Main Area (Fluid): Dataset Section */}
          <main className="flex-1 min-w-0 flex flex-col p-4 gap-3 overflow-hidden">
            {/* Hidden shared file input */}
            <input
              ref={fileInputRef}
              id="csv-file-input"
              type="file"
              accept=".csv"
              className="sr-only"
              onChange={handleFileInputChange}
            />

            {/* Small Dataset Heading + CSV Drop Zone or Loaded Summary */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                  Dataset
                </h2>
              </div>

              {dataset ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  className={`rounded border border-dashed px-3 py-2 flex items-center justify-between gap-4 transition-colors ${
                    isDragOver ? 'border-accent bg-hover' : 'border-border bg-panel'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="material-symbols-outlined text-text-secondary shrink-0"
                      aria-hidden="true"
                    >
                      description
                    </span>
                    <span
                      id="file-summary"
                      className="font-mono text-sm text-text-primary truncate"
                    >
                      {dataset.fileName} · {dataset.totalRows} rows · {dataset.totalColumns} columns
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      id="replace-csv-btn"
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2 py-1 rounded border border-border bg-input text-sm text-text-primary hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent shrink-0"
                    >
                      Replace
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  id="csv-dropzone"
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  className={`rounded border border-dashed bg-panel px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 cursor-pointer transition-colors ${
                    isDragOver ? 'border-accent bg-hover' : 'border-border hover:border-accent/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded bg-input border border-border flex items-center justify-center text-text-secondary shrink-0">
                      <span className="material-symbols-outlined" aria-hidden="true">
                        upload_file
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span
                        id="dropzone-title"
                        className="text-sm font-medium text-text-primary truncate"
                      >
                        Drop a CSV dataset here to begin
                      </span>
                      <span
                        id="dropzone-subtitle"
                        className="text-xs text-text-secondary truncate"
                      >
                        UTF-8 comma-separated tabular files (.csv)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setWorkspaceDataset(DEFAULT_DIABETES_DATASET);
                        if (pathname === '/workspace/empty') navigate('/', { replace: true });
                      }}
                      className="px-2.5 py-1.5 rounded border border-border bg-canvas text-xs text-text-label hover:text-text-primary hover:bg-hover shrink-0"
                    >
                      Use Sample CSV
                    </button>
                    <button
                      id="browse-csv-btn"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="px-3 py-1.5 rounded border border-border bg-input text-sm font-medium text-text-primary hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent shrink-0"
                    >
                      Browse Files
                    </button>
                  </div>
                </div>
              )}

              {parseError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded border border-status-err/50 bg-panel text-xs text-status-err flex items-center justify-between gap-2"
                >
                  <span>{parseError}</span>
                  <button
                    type="button"
                    onClick={() => setParseError(null)}
                    className="text-text-secondary hover:text-text-primary"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>

            {/* Stats Strip */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border border-border rounded bg-panel divide-y md:divide-y-0 md:divide-x divide-border">
              <div className="px-2.5 py-2 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-sm text-text-secondary truncate">Rows</span>
                <span
                  className={`font-mono text-sm tabular-nums shrink-0 ${
                    dataset ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {dataset ? dataset.totalRows : '—'}
                </span>
              </div>
              <div className="px-2.5 py-2 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-sm text-text-secondary truncate">Columns</span>
                <span
                  className={`font-mono text-sm tabular-nums shrink-0 ${
                    dataset ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {dataset ? dataset.totalColumns : '—'}
                </span>
              </div>
              <div className="px-2.5 py-2 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-sm text-text-secondary truncate">Numeric</span>
                <span
                  className={`font-mono text-sm tabular-nums shrink-0 ${
                    dataset ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {dataset ? dataset.numericCount : '—'}
                </span>
              </div>
              <div className="px-2.5 py-2 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-sm text-text-secondary truncate">Categorical</span>
                <span
                  className={`font-mono text-sm tabular-nums shrink-0 ${
                    dataset ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {dataset ? dataset.categoricalCount : '—'}
                </span>
              </div>
              <div className="px-2.5 py-2 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-sm text-text-secondary truncate">Missing</span>
                <span
                  className={`font-mono text-sm tabular-nums shrink-0 ${
                    dataset ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {dataset ? dataset.missingCount : '—'}
                </span>
              </div>
              <div className="px-2.5 py-2 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-sm text-text-secondary truncate">Duplicates</span>
                <span
                  className={`font-mono text-sm tabular-nums shrink-0 ${
                    dataset ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {dataset ? dataset.duplicateCount : '—'}
                </span>
              </div>
            </div>

            {/* Tabs: Preview (active), Columns */}
            <div className="flex items-center justify-between border-b border-border">
              <div className="flex items-center gap-4" role="tablist" aria-label="Dataset views">
                <button
                  id="tab-preview"
                  role="tab"
                  aria-selected={activeTab === 'preview'}
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`pb-2 border-b-2 text-base whitespace-nowrap ${
                    activeTab === 'preview'
                      ? 'border-accent font-medium text-text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Preview
                </button>
                <button
                  id="tab-columns"
                  role="tab"
                  aria-selected={activeTab === 'columns'}
                  type="button"
                  onClick={() => setActiveTab('columns')}
                  className={`pb-2 border-b-2 text-base whitespace-nowrap ${
                    activeTab === 'columns'
                      ? 'border-accent font-medium text-text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Columns
                </button>
              </div>
              <span id="table-meta" className="font-mono text-xs text-text-secondary pb-2 tabular-nums">
                {!dataset
                  ? 'No dataset loaded'
                  : activeTab === 'preview'
                    ? `Showing ${startRowNum}–${endRowNum} of ${totalRows} rows`
                    : `${dataset.totalColumns} columns`}
              </span>
            </div>

            {/* Preview Tab Content */}
            {activeTab === 'preview' && (
              <>
                {dataset ? (
                  <div
                    id="panel-preview"
                    role="tabpanel"
                    aria-labelledby="tab-preview"
                    className="flex-1 w-full max-w-full min-w-0 min-h-[380px] max-h-[540px] overflow-auto table-scroll border border-border rounded bg-panel"
                  >
                    <table className="w-full border-collapse text-left">
                      <thead className="sticky top-0 bg-panel border-b border-border z-10">
                        <tr>
                          {dataset.columns.map((col) => {
                            const isTarget = col.name === activeTargetCol;
                            return (
                              <th
                                key={col.name}
                                scope="col"
                                className={`px-3 py-2 align-top whitespace-nowrap ${
                                  col.isNumeric ? 'text-right' : 'text-left'
                                }`}
                              >
                                <div
                                  className={`flex flex-col gap-1 ${
                                    col.isNumeric ? 'items-end' : 'items-start'
                                  }`}
                                >
                                  <span className="flex items-center gap-1.5">
                                    {isTarget && (
                                      <span className="px-1 py-0 rounded-sm border border-accent text-xs font-mono text-text-primary">
                                        {workspaceConfig.targetColumn === 'auto'
                                          ? 'target'
                                          : 'target'}
                                      </span>
                                    )}
                                    <span className="font-mono text-sm font-medium text-text-primary">
                                      {col.name}
                                    </span>
                                  </span>
                                  <span className="font-mono text-xs text-text-secondary font-normal">
                                    {col.dtype}
                                  </span>
                                  <Sparkline bins={col.histogram} accent={isTarget} />
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-mono text-sm tabular-nums">
                        {visibleRows.map((row, rIdx) => (
                          <tr key={rIdx} className="h-row hover:bg-hover">
                            {dataset.columns.map((col) => {
                              const rawVal = row[col.name] ?? '';
                              const isTarget = col.name === activeTargetCol;
                              const isZeroBinary = isTarget && rawVal === '0';
                              return (
                                <td
                                  key={col.name}
                                  className={`px-3 whitespace-nowrap ${
                                    col.isNumeric ? 'text-right' : 'text-left'
                                  } ${
                                    isTarget
                                      ? isZeroBinary
                                        ? 'text-text-secondary'
                                        : 'font-medium text-text-primary'
                                      : 'text-text-primary'
                                  }`}
                                >
                                  {rawVal === '' ? (
                                    <span className="text-text-secondary italic">null</span>
                                  ) : (
                                    rawVal
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div
                    id="panel-preview"
                    role="tabpanel"
                    aria-labelledby="tab-preview"
                    className="flex-1 w-full max-w-full min-w-0 min-h-[380px] border border-border rounded bg-panel flex flex-col items-center justify-center p-6 text-center"
                  >
                    <div className="max-w-xs flex flex-col items-center gap-2">
                      <span
                        className="material-symbols-outlined text-text-secondary"
                        aria-hidden="true"
                      >
                        table_rows
                      </span>
                      <p className="text-sm font-medium text-text-primary">No dataset preview</p>
                      <p className="text-xs text-text-secondary">
                        Upload a CSV file above to inspect sample rows, column types, and summary
                        distributions.
                      </p>
                    </div>
                  </div>
                )}

                {dataset && (
                  <div
                    id="pagination-bar"
                    className="flex items-center justify-between pt-1 text-sm text-text-secondary"
                  >
                    <span id="page-range-label" className="font-mono text-xs tabular-nums">
                      Rows {startRowNum}–{endRowNum} of {totalRows}
                    </span>
                    <div className="flex items-center gap-2">
                      <span id="page-num-label" className="font-mono text-xs tabular-nums">
                        Page {safePage} of {totalPages}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          id="prev-page-btn"
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          className="px-2 py-1 rounded border border-border bg-panel text-xs text-text-primary disabled:text-text-secondary disabled:opacity-50 hover:bg-hover"
                        >
                          Prev
                        </button>
                        <button
                          id="next-page-btn"
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          className="px-2 py-1 rounded border border-border bg-panel text-xs text-text-primary disabled:text-text-secondary disabled:opacity-50 hover:bg-hover"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Columns Tab Content */}
            {activeTab === 'columns' && (
              <>
                {dataset ? (
                  <div
                    id="panel-columns"
                    role="tabpanel"
                    aria-labelledby="tab-columns"
                    className="flex-1 w-full max-w-full min-w-0 min-h-[380px] max-h-[540px] overflow-auto table-scroll border border-border rounded bg-panel"
                  >
                    <table className="w-full border-collapse text-left">
                      <thead className="sticky top-0 bg-panel border-b border-border z-10">
                        <tr className="text-sm text-text-label">
                          <th scope="col" className="px-3 py-2 font-medium">
                            Column
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium">
                            Type
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium text-right">
                            Missing
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium text-right">
                            Mean
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium text-right">
                            Min
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium text-right">
                            Max
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-mono text-sm tabular-nums">
                        {dataset.columns.map((col) => {
                          const isTarget = col.name === activeTargetCol;
                          return (
                            <tr key={col.name} className="h-row hover:bg-hover">
                              <td className="px-3 text-text-primary">
                                {col.name}{' '}
                                {isTarget && (
                                  <span className="text-xs text-accent">
                                    {workspaceConfig.targetColumn === 'auto' ? '(auto)' : '(target)'}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 text-text-secondary">{col.dtype}</td>
                              <td className="px-3 text-right text-text-secondary">{col.missing}</td>
                              <td className="px-3 text-right">{col.mean ?? '—'}</td>
                              <td className="px-3 text-right">{col.min ?? '—'}</td>
                              <td className="px-3 text-right">{col.max ?? '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div
                    id="panel-columns"
                    role="tabpanel"
                    aria-labelledby="tab-columns"
                    className="flex-1 w-full max-w-full min-w-0 min-h-[380px] border border-border rounded bg-panel flex flex-col items-center justify-center p-6 text-center"
                  >
                    <div className="max-w-xs flex flex-col items-center gap-2">
                      <span
                        className="material-symbols-outlined text-text-secondary"
                        aria-hidden="true"
                      >
                        view_column
                      </span>
                      <p className="text-sm font-medium text-text-primary">No column statistics</p>
                      <p className="text-xs text-text-secondary">
                        Upload a CSV file above to inspect column data types, missing counts, and
                        ranges.
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </main>

          {/* 4. Right Panel (360px on desktop): Experiment Configuration */}
          <aside
            aria-label="Experiment configuration"
            className="w-full lg:w-right-panel shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-panel flex flex-col justify-between"
          >
            <div className="p-4 flex flex-col gap-3">
              {/* Section: Experiment */}
              <div className="flex flex-col gap-2.5">
                <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                  Experiment
                </h2>

                <label className="flex flex-col gap-1">
                  <span className="text-sm text-text-label">
                    Experiment name <span className="text-xs text-text-secondary">(optional)</span>
                  </span>
                  <input
                    id="experiment-name-input"
                    type="text"
                    value={workspaceConfig.name}
                    onChange={(e) =>
                      setWorkspaceConfig((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder={dataset ? 'Auto-generated' : 'e.g. pima-diabetes-recall'}
                    className="w-full px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                  />
                </label>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="objective-input" className="text-sm text-text-label">
                    Objective
                  </label>
                  <textarea
                    id="objective-input"
                    rows={3}
                    value={workspaceConfig.objective}
                    onChange={(e) => {
                      setFormError(null);
                      setWorkspaceConfig((prev) => ({ ...prev, objective: e.target.value }));
                    }}
                    placeholder="Describe what to predict, target evaluation metric, or interpretability constraints…"
                    className="w-full px-3 py-2 rounded bg-input border border-border text-base text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none"
                  />

                  {/* Suggestion Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['Classification', 'Regression', 'Maximize F1'].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleChipClick(chip)}
                        className="px-2 py-0.5 rounded border border-border bg-input text-xs text-text-label hover:text-text-primary hover:bg-hover"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section: Target & Evaluation */}
              <div className="pt-3 border-t border-border flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                    Target &amp; evaluation
                  </h2>
                  <span className="font-mono text-xs text-text-secondary">Auto-inferred</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-text-label">Target column</span>
                    <select
                      id="target-col-select"
                      value={workspaceConfig.targetColumn}
                      onChange={(e) =>
                        setWorkspaceConfig((prev) => ({ ...prev, targetColumn: e.target.value }))
                      }
                      className="w-full px-2 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                    >
                      <option value="auto">Auto (inferred)</option>
                      {dataset?.columns.map((col) => (
                        <option key={col.name} value={col.name}>
                          {col.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-text-label">Evaluation metric</span>
                    <select
                      id="metric-select"
                      value={workspaceConfig.evaluationMetric}
                      onChange={(e) =>
                        setWorkspaceConfig((prev) => ({
                          ...prev,
                          evaluationMetric: e.target.value,
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                    >
                      <option value="auto">Auto (inferred)</option>
                      <option value="recall">Recall</option>
                      <option value="f1">F1</option>
                      <option value="pr_auc">PR-AUC</option>
                      <option value="roc_auc">ROC-AUC</option>
                      <option value="accuracy">Accuracy</option>
                      <option value="rmse">RMSE</option>
                    </select>
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-xs text-text-label">Target score</span>
                  <input
                    id="target-score-input"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={workspaceConfig.targetScore}
                    onChange={(e) => {
                      setFormError(null);
                      setWorkspaceConfig((prev) => ({ ...prev, targetScore: e.target.value }));
                    }}
                    placeholder="Auto (inferred)"
                    className={`w-full px-2.5 py-1.5 rounded bg-input border font-mono text-sm text-text-primary placeholder:text-text-secondary tabular-nums focus:outline-none focus:ring-1 ${
                      isTargetScoreValid
                        ? 'border-border focus:border-accent focus:ring-accent'
                        : 'border-status-err focus:border-status-err focus:ring-status-err'
                    }`}
                  />
                </label>

                {/* Collapsible Advanced Settings */}
                <details className="group pt-1">
                  <summary className="flex items-center justify-between cursor-pointer list-none select-none text-xs text-text-label hover:text-text-primary">
                    <span className="flex items-center gap-1">
                      <span
                        className="material-symbols-outlined transition-transform group-open:rotate-90"
                        aria-hidden="true"
                      >
                        chevron_right
                      </span>
                      <span>Advanced settings</span>
                    </span>
                    <span className="text-text-secondary">optional</span>
                  </summary>
                  <div className="mt-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-text-label">Max improvement iterations</span>
                      <input
                        id="max-iterations-input"
                        type="number"
                        min="1"
                        max="50"
                        value={workspaceConfig.maxIterations}
                        onChange={(e) => {
                          setFormError(null);
                          setWorkspaceConfig((prev) => ({
                            ...prev,
                            maxIterations: e.target.value,
                          }));
                        }}
                        placeholder="5"
                        className={`w-full px-2.5 py-1.5 rounded bg-input border font-mono text-sm text-text-primary placeholder:text-text-secondary tabular-nums focus:outline-none focus:ring-1 ${
                          isMaxIterValid
                            ? 'border-border focus:border-accent focus:ring-accent'
                            : 'border-status-err focus:border-status-err focus:ring-status-err'
                        }`}
                      />
                    </label>
                  </div>
                </details>
              </div>

              {/* Section: Model & Runtime */}
              <div className="pt-3 border-t border-border flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                    Model &amp; runtime
                  </h2>
                  {!dataset && (
                    <span className="font-mono text-xs text-text-secondary">Default</span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-xs text-text-label">Provider</span>
                  <div
                    role="radiogroup"
                    aria-label="LLM provider"
                    className="grid grid-cols-4 p-0.5 rounded bg-canvas border border-border"
                  >
                    {(
                      [
                        { id: 'ollama', label: 'Ollama' },
                        { id: 'groq', label: 'Groq' },
                        { id: 'openai', label: 'OpenAI' },
                        { id: 'openrouter', label: 'OpenRouter' },
                      ] as const
                    ).map((p) => {
                      const active = workspaceConfig.provider === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleProviderChange(p.id)}
                          className={`py-1 rounded-sm text-xs transition-colors ${
                            active
                              ? 'font-medium bg-input text-text-primary border border-border'
                              : 'text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-xs text-text-label">Model</span>
                  <select
                    id="model-select"
                    value={workspaceConfig.model}
                    onChange={(e) =>
                      setWorkspaceConfig((prev) => ({ ...prev, model: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                  >
                    {providerModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Section: Agent Pipeline (Quiet Vertical List, All Pending) */}
              <div className="pt-3 border-t border-border flex flex-col gap-2">
                <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                  Agent pipeline
                </h2>
                <ol className="flex flex-col gap-1.5">
                  {['Analyze', 'Validate', 'Code', 'Execute', 'Improve'].map((stage) => (
                    <li key={stage} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-text-primary">
                        <span
                          className="w-1.5 h-1.5 rounded-full border border-status-muted"
                          aria-hidden="true"
                        />
                        <span>{stage}</span>
                      </span>
                      <span className="font-mono text-xs text-text-secondary">pending</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Pinned Bottom Action */}
            <div className="p-4 border-t border-border shrink-0 mt-auto flex flex-col gap-2">
              {formError && (
                <p role="alert" className="text-xs text-status-err">
                  {formError}
                </p>
              )}
              <button
                id="start-experiment-btn"
                type="button"
                disabled={!canStart}
                onClick={() => void handleStartExperiment()}
                title={
                  !canStart
                    ? 'Upload a CSV dataset and enter an objective to start'
                    : 'Start experiment (Ctrl+Enter)'
                }
                className={`w-full px-4 py-2 rounded font-medium text-base flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-colors ${
                  canStart
                    ? 'bg-accent hover:bg-accent-hover text-on-accent cursor-pointer'
                    : 'bg-input border border-border text-text-secondary cursor-not-allowed'
                }`}
              >
                <span>{isStarting ? 'Starting…' : 'Start experiment'}</span>
                <span className="font-mono text-xs">Ctrl+Enter</span>
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
