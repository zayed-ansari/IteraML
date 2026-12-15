import { Link, useLocation } from '../lib/router';
import type { ExperimentSummary } from '../types/iteraml';
import { useApp } from './AppContext';

function getRunHref(exp: ExperimentSummary): string {
  if (exp.status === 'awaiting_approval') return `/experiments/paused/${exp.id}`;
  if (exp.status === 'completed' || exp.status === 'partial_success') return `/experiments/results/${exp.id}`;
  return `/experiments/active/${exp.id}`;
}

function getRunDotClass(status: ExperimentSummary['status']): string {
  if (status === 'completed') return 'bg-status-ok';
  if (status === 'awaiting_approval') return 'bg-status-warn';
  if (status === 'failed') return 'bg-status-err';
  if (status === 'running') return 'bg-accent';
  return 'bg-status-muted';
}

export function Sidebar({ footerLabel = 'Local workspace' }: { footerLabel?: string }) {
  const { pathname } = useLocation();
  const { experiments, sidebarCollapsed, toggleSidebar } = useApp();

  const isWorkspace = pathname === '/' || pathname === '/workspace' || pathname === '/workspace/empty';
  const isExperiments = pathname.startsWith('/experiments');
  const isSettings = pathname.startsWith('/settings');

  // Show top 2-3 recent runs in sidebar matching design
  const recentRuns = experiments.slice(0, 3);

  return (
    <aside
      id="sidebar"
      className={`min-h-screen shrink-0 bg-panel border-r border-border flex flex-col justify-between transition-[width] duration-150 ${
        sidebarCollapsed ? 'w-sidebar-sm' : 'w-sidebar'
      }`}
    >
      <div className="flex flex-col">
        {/* Wordmark & Collapse Button */}
        <div
          id="sidebar-header"
          className={`border-b border-border flex items-center ${
            sidebarCollapsed
              ? 'py-2.5 px-0 flex-col justify-center gap-2'
              : 'h-topbar px-3 justify-between'
          }`}
        >
          <Link
            to="/"
            title="IteraML"
            className={`flex items-center min-w-0 ${
              sidebarCollapsed ? 'justify-center' : 'gap-2'
            }`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="shrink-0 text-accent"
            >
              <rect
                x="1.5"
                y="1.5"
                width="5"
                height="5"
                rx="1"
                stroke="currentColor"
                strokeWidth="1.25"
              />
              <rect
                x="9.5"
                y="1.5"
                width="5"
                height="5"
                rx="1"
                stroke="currentColor"
                strokeWidth="1.25"
              />
              <rect
                x="1.5"
                y="9.5"
                width="5"
                height="5"
                rx="1"
                stroke="currentColor"
                strokeWidth="1.25"
              />
              <path
                d="M9.5 12H14.5M12 9.5V14.5"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="square"
              />
            </svg>
            {!sidebarCollapsed && (
              <span className="font-sans font-semibold text-md text-text-primary tracking-tight truncate">
                IteraML
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent shrink-0"
          >
            <span className="material-symbols-outlined">dock_to_right</span>
          </button>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Main navigation" className="p-2 flex flex-col gap-1 border-b border-border">
          <Link
            to="/"
            title="Workspace"
            aria-current={isWorkspace ? 'page' : undefined}
            className={`flex items-center py-1.5 rounded ${
              sidebarCollapsed ? 'justify-center px-0' : 'gap-2 px-2'
            } ${
              isWorkspace
                ? 'bg-input border border-border text-text-primary font-medium'
                : 'text-text-secondary hover:text-text-primary hover:bg-hover'
            }`}
          >
            <span
              className={`material-symbols-outlined shrink-0 ${isWorkspace ? 'text-accent' : ''}`}
              aria-hidden="true"
            >
              terminal
            </span>
            {!sidebarCollapsed && <span className="truncate">Workspace</span>}
          </Link>
          <Link
            to="/experiments"
            title="Experiments"
            aria-current={isExperiments ? 'page' : undefined}
            className={`flex items-center py-1.5 rounded ${
              sidebarCollapsed ? 'justify-center px-0' : 'gap-2 px-2'
            } ${
              isExperiments
                ? 'bg-input border border-border text-text-primary font-medium'
                : 'text-text-secondary hover:text-text-primary hover:bg-hover'
            }`}
          >
            <span
              className={`material-symbols-outlined shrink-0 ${isExperiments ? 'text-accent' : ''}`}
              aria-hidden="true"
            >
              science
            </span>
            {!sidebarCollapsed && <span className="truncate">Experiments</span>}
          </Link>
          <Link
            to="/settings"
            title="Settings"
            aria-current={isSettings ? 'page' : undefined}
            className={`flex items-center py-1.5 rounded ${
              sidebarCollapsed ? 'justify-center px-0' : 'gap-2 px-2'
            } ${
              isSettings
                ? 'bg-input border border-border text-text-primary font-medium'
                : 'text-text-secondary hover:text-text-primary hover:bg-hover'
            }`}
          >
            <span
              className={`material-symbols-outlined shrink-0 ${isSettings ? 'text-accent' : ''}`}
              aria-hidden="true"
            >
              tune
            </span>
            {!sidebarCollapsed && <span className="truncate">Settings</span>}
          </Link>
        </nav>

        {/* Recent Runs */}
        {!sidebarCollapsed && (
          <div className="p-3 flex flex-col gap-2">
            <span className="font-sans text-xs font-medium text-text-secondary uppercase tracking-wider">
              Recent runs
            </span>
            {recentRuns.length === 0 ? (
              <p className="px-2 py-1 text-xs text-text-secondary">No runs yet</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {recentRuns.map((run) => {
                  const href = getRunHref(run);
                  const activeRun = pathname === href;
                  return (
                    <li key={run.id}>
                      <Link
                        to={href}
                        className={`flex items-center justify-between gap-2 px-2 py-1 rounded text-sm ${
                          activeRun ? 'bg-input' : 'hover:bg-hover'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${getRunDotClass(
                              run.status
                            )}`}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-sm text-text-primary truncate">
                            {run.name}
                          </span>
                        </span>
                        <span
                          className={`font-mono text-sm tabular-nums shrink-0 ${
                            run.status === 'completed' && run.score !== null
                              ? 'text-status-ok'
                              : 'text-text-secondary'
                          }`}
                        >
                          {run.score !== null ? run.score.toFixed(2) : '—'}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {!sidebarCollapsed && (
        <div className="px-3 py-2 border-t border-border text-xs text-text-secondary flex items-center justify-between">
          <span className="truncate">{footerLabel}</span>
          <span className="font-mono text-text-label">v2.0-dev</span>
        </div>
      )}
    </aside>
  );
}
