import { useEffect, useRef, useState } from 'react';
import { PythonCodeViewer } from '../components/PythonCodeViewer';
import { Sidebar } from '../components/Sidebar';
import { useNavigate } from '../lib/router';
import { experimentsApi } from '../services/api';
import type { ActiveExperimentDetail, AgentStepStatus, ApprovalDecision, ApprovalResponse, ExperimentStatusResponse } from '../types/iteraml';
import type { ProgressEvent } from '../types/iteraml';
interface ActiveExperimentPageProps {
  mode: 'running' | 'paused';
  experimentId?: string;
}

type ExecTab = 'activity' | 'logs' | 'code' | 'plan';

function getStepDotClass(status: AgentStepStatus): string {
  switch (status) {
    case 'completed':
      return 'w-2.5 h-2.5 rounded-full bg-status-ok border-2 border-panel';
    case 'failed':
      return 'w-2.5 h-2.5 rounded-full bg-status-err border-2 border-panel';
    case 'skipped':
      return 'w-2.5 h-2.5 rounded-full bg-status-muted border-2 border-panel';
    case 'running':
      return 'w-2.5 h-2.5 rounded-full bg-accent border-2 border-panel';
    case 'paused':
      return 'w-2.5 h-2.5 rounded-full bg-status-warn border-2 border-panel';
    default:
      return 'w-2.5 h-2.5 rounded-full bg-input border border-border';
  }
}

function getStepStatusLabel(status: AgentStepStatus): { text: string; className: string } {
  switch (status) {
    case 'completed':
      return { text: 'Completed', className: 'text-status-ok' };
    case 'failed':
      return { text: 'Failed', className: 'text-status-err' };
    case 'skipped':
      return { text: 'Skipped', className: 'text-text-secondary' };
    case 'running':
      return { text: 'Running', className: 'text-accent-text font-medium' };
    case 'paused':
      return { text: 'Paused', className: 'text-status-warn font-medium' };
    default:
      return { text: 'Pending', className: 'text-text-secondary' };
  }
}

function getLogLevelClass(level: string): string {
  if (level === '[WARN]' || level === '[PAUSE]') return 'text-status-warn';
  if (level === '[ERROR]') return 'text-status-err';
  if (level === '[OK]') return 'text-status-ok';
  if (level === '[RUN]') return 'text-accent-text';
  return 'text-text-secondary';
}

export function ActiveExperimentPage({ experimentId }: ActiveExperimentPageProps) {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [snapshot, setSnapshot] = useState<ExperimentStatusResponse | null>(null);
  const [progressEvents, setProgressEvents] =useState<ProgressEvent[]>([]);
  const [approval, setApproval] = useState<ApprovalResponse['approval'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<ExecTab>('logs');
  const [autoScroll, setAutoScroll] = useState(true);
  const terminalEndRef = useRef<HTMLDivElement | null>(null);
  const approvalLock = useRef(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    setSnapshot(null);
    setApproval(null);
    setError(null);
    setProgressEvents([]);
    if (!experimentId) {
      setError('Missing experiment ID.');
      return;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const data = await experimentsApi.getExperimentStatus(experimentId, controller.signal);
        if (controller.signal.aborted) return;
        setSnapshot(data);
        const logResponse = await experimentsApi.getLogs(
                experimentId,
                controller.signal
              );

              if (controller.signal.aborted) return;

              setProgressEvents(logResponse.logs);
        setError(null);
        if (data.status === 'completed' || data.status === 'partial_success') {
          navigateRef.current(`/experiments/results/${experimentId}`);
          return;
        }
        if (data.status === 'awaiting_approval') {
          const response = await experimentsApi.getApproval(experimentId, controller.signal);
          if (controller.signal.aborted) return;
          setApproval(response.approval);
        } else {
          setApproval(null);
        }
        if (data.status === 'failed' || data.status === 'cancelled') return;
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to retrieve experiment.');
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 2000);
    };
    void poll();
    return () => {
      controller.abort();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [experimentId, refresh]);

  
    useEffect(() => {
      if (activeTab === 'logs' && autoScroll) {
        const terminal = document.getElementById('terminal-output');

        if (terminal) {
          terminal.scrollTop = terminal.scrollHeight;
        }
      }
    }, [progressEvents.length, activeTab, autoScroll]);
    const handleApprovalDecision = async (
    decision: ApprovalDecision
  ) => {
    if (!experimentId || approvalLock.current) return;
    approvalLock.current = true;
    setSubmitting(true);
    try {
      await experimentsApi.submitOutlierDecision(experimentId, decision);
      setApproval(null);
      setRefresh(value => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit approval.');
    } finally {
      approvalLock.current = false;
      setSubmitting(false);
    }
  };

  if (!snapshot || snapshot.experiment_id !== experimentId) {
    return (
      <div className="min-h-screen w-full flex bg-canvas overflow-x-hidden">
        <Sidebar footerLabel="Local workspace" />
        <div className="flex-1 flex items-center justify-center text-sm text-text-secondary">
          {error ?? 'Loading experiment status…'}
        </div>
      </div>
    );
  }

  const detail: ActiveExperimentDetail = {
    id: snapshot.experiment_id,
    name: snapshot.experiment_id,
    status: snapshot.status,
    statusLabel: snapshot.status.replaceAll('_', ' '),
    currentIteration: 0,
    maxIterations: 0,
    elapsedTime: '—',
    llmCalls: 0,
    bestCvScore: '—',
    metricLabel: '',
    timelineHeaderRight: 'Not available',
    iterationGroups: [],
    activityEvents: [],
    terminalLogs: progressEvents,
    codeFileName: '—',
    generatedCode: '',
    projectPlan: {
      inferredTask: '—', targetColumn: '—', primaryMetric: '—',
      validation: '—', preprocessing: [], candidateModels: [],
    },
  };
  const isPausedView = snapshot.status === 'awaiting_approval';
  const statusPillBorder = snapshot.status === 'failed'
    ? 'border-status-err/50 text-status-err'
    : isPausedView ? 'border-status-warn/50 text-status-warn' : 'border-border text-text-primary';
  const statusDotColor = snapshot.status === 'failed' ? 'bg-status-err' : isPausedView ? 'bg-status-warn' : 'bg-accent';
  const statusPillLabel = detail.statusLabel;

  return (
    <div className="min-h-screen w-full flex bg-canvas overflow-x-hidden">
      <Sidebar footerLabel="Local workspace" />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-canvas">
        {/* Top Bar (44px) */}
        <header className="h-topbar shrink-0 px-4 border-b border-border bg-canvas flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <button
                type="button"
                onClick={() => navigate('/experiments')}
                className="text-text-secondary hover:text-text-primary"
              >
                Experiments
              </button>
              <span className="text-status-muted">/</span>
              <span className="font-mono text-text-primary font-medium truncate">
                {detail.name}
              </span>
            </nav>
            <span className="text-border">|</span>
            <div
              id="run-status-pill"
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-panel border text-xs font-medium shrink-0 ${statusPillBorder}`}
            >
              <span id="run-status-dot" className={`w-1.5 h-1.5 rounded-full ${statusDotColor}`} />
              <span id="run-status-text">{statusPillLabel}</span>
            </div>
          </div>

          <span className="text-xs text-text-secondary">Status polling</span>
        </header>

        {/* Compact Statistics Strip */}
        <section
          aria-label="Experiment metrics"
          className="shrink-0 bg-panel border-b border-border grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border"
        >
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Elapsed time</span>
            <span className="font-mono text-sm font-medium text-text-primary tabular-nums shrink-0">
              {detail.elapsedTime}
            </span>
          </div>
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">LLM calls</span>
            <span className="font-mono text-sm font-medium text-text-primary tabular-nums shrink-0">
              —
            </span>
          </div>
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Improvement iteration</span>
            <span className="font-mono text-sm font-medium text-text-primary tabular-nums shrink-0">
              —
            </span>
          </div>
          <div className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-text-secondary truncate">Best CV score</span>
            <span
              className={`font-mono text-sm font-medium tabular-nums shrink-0 ${
                detail.bestCvScore === '—' ? 'text-text-secondary' : 'text-status-ok'
              }`}
            >
              {detail.bestCvScore}{' '}
              <span className="text-text-secondary font-sans text-xs font-normal">
                {detail.metricLabel}
              </span>
            </span>
          </div>
        </section>

        {/* Main Split Workspace */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: Agent Activity Timeline (380px) */}
          <section
            aria-label="Agent activity"
            className="w-full lg:w-[380px] shrink-0 bg-panel border-b lg:border-b-0 lg:border-r border-border flex flex-col min-h-0"
          >
            <div className="px-4 py-2.5 border-b border-border flex items-center justify-between shrink-0">
              <h1 className="text-xs font-medium text-text-label uppercase tracking-wider">
                Agent activity
              </h1>
              <span
                className={`font-mono text-xs ${
                  isPausedView ? 'text-status-warn' : 'text-text-secondary'
                }`}
              >
                {detail.timelineHeaderRight}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto table-scroll p-4">
              {progressEvents.length === 0 && (
                <p className="text-sm text-text-secondary">
                  Waiting for agents…
                </p>
              )}

              {progressEvents.map((event) => (
                <div
                  key={event.id}
                  className="py-3 border-b border-border"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-text-primary">
                      {event.stage}
                    </span>

                    <span className="text-xs text-text-secondary">
                      {new Date(event.timestamp).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-text-secondary">
                    {event.message}
                  </p>
                </div>
              ))}
              <ol className="relative flex flex-col gap-0">
                {detail.iterationGroups.map((group, gIdx) => {
                  const groupToneClass =
                    group.statusTone === 'err'
                      ? 'text-status-err'
                      : group.statusTone === 'warn'
                        ? 'text-status-warn'
                        : 'text-accent-text';

                  return (
                    <div key={group.iteration}>
                      <li
                        className={`pb-2 flex items-center justify-between ${
                          gIdx > 0 ? 'pt-1 border-t border-border' : ''
                        }`}
                      >
                        <span
                          className={`font-mono text-xs font-medium ${
                            group.iteration > 1 || isPausedView
                              ? 'text-text-primary'
                              : 'text-text-secondary'
                          }`}
                        >
                          {group.label}
                        </span>
                        <span className={`font-mono text-xs ${groupToneClass}`}>
                          {group.statusText}
                        </span>
                      </li>

                      {group.steps.map((step, sIdx) => {
                        const isLastInAll =
                          gIdx === detail.iterationGroups.length - 1 &&
                          sIdx === group.steps.length - 1;

                        const effectiveStatus: AgentStepStatus =
                          step.status;
                        const statusMeta = getStepStatusLabel(effectiveStatus);

                        return (
                          <li key={step.id} className="relative">
                            <span
                              className={`absolute -left-[5px] top-1 ${getStepDotClass(
                                effectiveStatus
                              )}`}
                              aria-hidden="true"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`font-medium truncate ${
                                    effectiveStatus === 'pending'
                                      ? 'text-text-secondary'
                                      : effectiveStatus === 'skipped'
                                        ? 'text-text-label'
                                        : 'text-text-primary'
                                  }`}
                                >
                                  {step.name}
                                </span>
                                {(!isPausedView ||
                                  step.name === 'Analyst' ||
                                  step.name === 'Validator') && (
                                  <span
                                    className={`font-mono text-xs px-1.5 py-0.2 rounded-sm bg-input border ${
                                      effectiveStatus === 'running'
                                        ? 'border-border text-accent-text'
                                        : effectiveStatus === 'paused'
                                          ? 'border-status-warn/50 text-status-warn'
                                          : 'border-border text-text-secondary'
                                    }`}
                                  >
                                    Iter {step.iteration}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {step.duration && (
                                  <span
                                    className={`font-mono text-xs tabular-nums ${
                                      effectiveStatus === 'running' || effectiveStatus === 'paused'
                                        ? 'text-text-primary'
                                        : 'text-text-secondary'
                                    }`}
                                  >
                                    {step.duration}
                                  </span>
                                )}
                                <span className={`text-xs ${statusMeta.className}`}>
                                  {statusMeta.text}
                                </span>
                              </div>
                            </div>

                            {step.summary && (
                              <p
                                className={`mt-0.5 text-xs truncate ${
                                  effectiveStatus === 'failed'
                                    ? 'text-status-err'
                                    : effectiveStatus === 'paused'
                                      ? 'text-status-warn'
                                      : effectiveStatus === 'running'
                                        ? 'text-text-label'
                                        : 'text-text-secondary'
                                }`}
                              >
                                {step.summary}
                              </p>
                            )}

                            {step.routeBadge && (
                              <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-input border border-border font-mono text-xs text-accent-text">
                                <span
                                  className="material-symbols-outlined text-xs"
                                  aria-hidden="true"
                                >
                                  alt_route
                                </span>
                                <span>{step.routeBadge}</span>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </div>
                  );
                })}
              </ol>
            </div>
          </section>

          {/* RIGHT: Human Approval Panel (if paused) + Execution Details */}
          <section
            aria-label="Execution details"
            className="flex-1 min-w-0 bg-canvas flex flex-col min-h-0"
          >
            {(error || snapshot.error) && (
              <div role="alert" className="p-4 text-sm text-status-err">{error ?? snapshot.error}</div>
            )}
            {isPausedView && approval && (
              <div className="p-4 bg-panel border-b border-border space-y-3">
                <h2 className="font-medium text-status-warn">Outlier approval required</h2>
                <pre className="whitespace-pre-wrap text-sm text-text-label">{approval.message}</pre>
                <p className="text-sm">{approval.question}</p>
                <div className="flex flex-wrap gap-2">
                  {(['1', '2', '3', '4', '5', '6'] as const).map((decision, index) => (
                    <button key={decision} type="button" disabled={submitting}
                      onClick={() => void handleApprovalDecision(decision)}
                      className="px-3 py-2 rounded border border-border bg-input text-sm hover:bg-hover disabled:opacity-50">
                      {['1.5 IQR', '3 IQR', '5 IQR', '10 IQR', '20 IQR', 'Keep all rows'][index]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* Tabs Header */}
            <div className="px-4 border-b border-border bg-panel flex items-center justify-between gap-4 shrink-0">
              <div
                role="tablist"
                aria-label="Execution detail views"
                className="flex items-center gap-1 -mb-px"
              >
                {(
                  [
                    { id: 'activity', label: 'Activity' },
                    { id: 'logs', label: 'Terminal Logs' },
                    { id: 'code', label: 'Generated Code' },
                    { id: 'plan', label: 'Project Plan' },
                  ] as const
                ).map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(t.id)}
                      className={`px-3 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                        active
                          ? 'border-accent text-text-primary'
                          : 'border-transparent text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {activeTab === 'logs' && (
                <div id="logs-controls" className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs text-text-label cursor-pointer select-none">
                    <input
                      id="autoscroll-toggle"
                      type="checkbox"
                      checked={autoScroll}
                      onChange={(e) => setAutoScroll(e.target.checked)}
                      className="rounded-sm bg-input border-border text-accent focus:ring-accent focus:ring-offset-0 w-3.5 h-3.5"
                    />
                    <span>Auto-scroll</span>
                  </label>
                </div>
              )}

            </div>

            {/* Tab 1: Activity */}
            {activeTab === 'activity' && (
              <div
                id="panel-activity"
                role="tabpanel"
                className="flex-1 min-h-0 overflow-y-auto table-scroll p-4"
              >
                <div className="border border-border rounded bg-panel overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-input text-xs text-text-secondary uppercase tracking-wider">
                        <th className="px-3 py-2 font-medium">Time</th>
                        <th className="px-3 py-2 font-medium">Agent</th>
                        <th className="px-3 py-2 font-medium">Iter</th>
                        <th className="px-3 py-2 font-medium">Event</th>
                        <th className="px-3 py-2 font-medium text-right">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-sm">
                      <tr><td colSpan={5} className="p-3 text-text-secondary">Live events are not available yet.</td></tr>
                      {detail.activityEvents.map((row) => (
                        <tr key={row.id} className="hover:bg-hover">
                          <td className="px-3 py-2 font-mono text-xs text-text-secondary">
                            {row.time}
                          </td>
                          <td
                            className={`px-3 py-2 font-medium ${
                              row.tone === 'err'
                                ? 'text-status-err'
                                : row.tone === 'warn'
                                  ? 'text-status-warn'
                                  : row.tone === 'accent'
                                    ? 'text-accent'
                                    : 'text-text-primary'
                            }`}
                          >
                            {row.agent}
                          </td>
                          <td className="px-3 py-2 font-mono text-xs text-text-secondary">
                            {row.iteration}
                          </td>
                          <td
                            className={`px-3 py-2 ${
                              row.tone === 'err'
                                ? 'text-status-err'
                                : row.tone === 'warn'
                                  ? 'text-status-warn'
                                  : row.tone === 'ok'
                                    ? 'text-status-ok'
                                    : row.tone === 'accent'
                                      ? 'text-text-primary'
                                      : 'text-text-label'
                            }`}
                          >
                            {row.event}
                          </td>
                          <td
                            className={`px-3 py-2 font-mono text-xs text-right tabular-nums ${
                              row.tone === 'accent'
                                ? 'text-accent'
                                : row.tone === 'warn'
                                  ? 'text-status-warn'
                                  : 'text-text-secondary'
                            }`}
                          >
                            {row.duration}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 2: Terminal Logs */}
            {activeTab === 'logs' && (
              <div
                id="panel-logs"
                role="tabpanel"
                className="flex-1 min-h-0 flex flex-col bg-canvas"
              >
                <div
                  id="terminal-output"
                  className="flex-1 overflow-y-auto table-scroll p-4 font-mono text-sm leading-relaxed space-y-1"
                >
                  {progressEvents.length === 0 && (
                    <p className="text-text-secondary">
                      Waiting for agent activity…
                    </p>
                  )}
                  {detail.terminalLogs.map((log) => (
                    <div key={log.id} className="flex gap-3">
                      <span className="text-text-secondary shrink-0">{log.timestamp}</span>
                      <span
                        className={`shrink-0 min-w-[68px] ${getLogLevelClass(log.level)}`}
                      >
                        {log.level}
                      </span>
                      <span
                        className={
                          log.level === '[ERROR]'
                            ? 'text-status-err'
                            : log.level === '[WARN]' || log.level === '[PAUSE]'
                              ? 'text-status-warn'
                              : log.level === '[OK]'
                                ? 'text-status-ok'
                                : log.level === '[RUN]'
                                  ? 'text-text-primary'
                                  : 'text-text-label'
                        }
                      >
                        {log.message}
                      </span>
                    </div>
                  ))}
                  <div ref={terminalEndRef} />
                </div>
              </div>
            )}

            {/* Tab 3: Generated Code */}
            {activeTab === 'code' && (
              <div
                id="panel-code"
                role="tabpanel"
                className="flex-1 min-h-0 overflow-auto table-scroll bg-canvas p-4"
              >
                {!detail.generatedCode ? (
                  <div className="border border-border rounded bg-panel p-4 font-mono text-xs text-text-secondary">
                    Generated code is not available while monitoring.
                  </div>
                ) : (
                  <PythonCodeViewer code={detail.generatedCode} />
                )}
              </div>
            )}

            {/* Tab 4: Project Plan */}
            {activeTab === 'plan' && (
              <div
                id="panel-plan"
                role="tabpanel"
                className="flex-1 min-h-0 overflow-y-auto table-scroll p-4"
              >
                <p className="mb-3 text-sm text-text-secondary">Live project plan is not available yet.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-border rounded bg-panel p-4 flex flex-col gap-3">
                    <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                      Task &amp; Objective
                    </h2>
                    <dl className="grid grid-cols-2 gap-y-2.5 text-sm">
                      <dt className="text-text-secondary">Inferred task</dt>
                      <dd className="font-mono text-text-primary">
                        {detail.projectPlan.inferredTask}
                      </dd>
                      <dt className="text-text-secondary">Target column</dt>
                      <dd className="font-mono text-accent">{detail.projectPlan.targetColumn}</dd>
                      <dt className="text-text-secondary">Primary metric</dt>
                      <dd className="font-mono text-text-primary">
                        {detail.projectPlan.primaryMetric}
                      </dd>
                      {detail.projectPlan.secondaryMetric && (
                        <>
                          <dt className="text-text-secondary">Secondary metric</dt>
                          <dd className="font-mono text-text-primary">
                            {detail.projectPlan.secondaryMetric}
                          </dd>
                        </>
                      )}
                      <dt className="text-text-secondary">Validation</dt>
                      <dd className="font-mono text-text-primary">
                        {detail.projectPlan.validation}
                      </dd>
                    </dl>
                  </div>

                  <div className="border border-border rounded bg-panel p-4 flex flex-col gap-3">
                    <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                      Preprocessing Strategy
                    </h2>
                    <ul className="space-y-2 text-sm text-text-label">
                      {detail.projectPlan.preprocessing.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-status-ok mt-1.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="md:col-span-2 border border-border rounded bg-panel p-4 flex flex-col gap-3">
                    <h2 className="text-xs font-medium text-text-label uppercase tracking-wider">
                      Candidate Models
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {detail.projectPlan.candidateModels.map((m) => (
                        <div
                          key={m.name}
                          className={`p-3 rounded bg-input border ${
                            m.isBest ? 'border-accent/60' : 'border-border'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-sm font-medium text-text-primary">
                              {m.name}
                            </span>
                            <span
                              className={`font-mono text-xs ${
                                m.statusTone === 'ok' ? 'text-status-ok' : 'text-text-secondary'
                              }`}
                            >
                              {m.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-text-secondary">{m.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}