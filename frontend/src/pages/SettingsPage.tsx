import { useEffect, useState } from 'react';
import { useApp } from '../components/AppContext';
import { Sidebar } from '../components/Sidebar';
import { settingsApi } from '../services/api';
import type { AppSettings, ProviderId } from '../types/iteraml';

export function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useApp();
  const [draft, setDraft] = useState<AppSettings>(() => structuredClone(settings));
  const [unsaved, setUnsaved] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [editableKeys, setEditableKeys] = useState<Record<string, boolean>>({
    openrouter: true,
  });

  useEffect(() => {
    setDraft(structuredClone(settings));
  }, [settings]);

  const markDirty = (next: AppSettings) => {
    setDraft(next);
    setUnsaved(true);
    setSavedNotice(false);
  };

  const handleTestConnection = async (providerId: ProviderId) => {
    const p = draft.providers[providerId];

    const res = await settingsApi.testConnection(
      providerId,
      p.apiKey,
      p.serverUrl
    );

    setDraft((prev) => {
      const provider = prev.providers[providerId];

      const models = res.ok
        ? res.models
        : provider.availableModels;

      const defaultModel = models.includes(provider.defaultModel)
        ? provider.defaultModel
        : models[0] ?? '';

      return {
        ...prev,
        providers: {
          ...prev.providers,
          [providerId]: {
            ...provider,
            status: res.ok ? 'verified' : 'error',
            statusText: res.message,
            availableModels: models,
            defaultModel,
          },
        },
        defaults: {
          ...prev.defaults,
          model:
            prev.defaults.provider === providerId &&
            !models.includes(prev.defaults.model)
              ? defaultModel
              : prev.defaults.model,
        },
      };
    });

    setUnsaved(true);
    setSavedNotice(false);
  };
  const handleReplaceKey = (providerId: ProviderId) => {
    setEditableKeys((prev) => ({ ...prev, [providerId]: true }));
    markDirty({
      ...draft,
      providers: {
        ...draft.providers,
        [providerId]: {
          ...draft.providers[providerId],
          apiKey: '',
        },
      },
    });
  };

  const handleRemoveKey = (providerId: ProviderId) => {
    setEditableKeys((prev) => ({ ...prev, [providerId]: true }));
    markDirty({
      ...draft,
      providers: {
        ...draft.providers,
        [providerId]: {
          ...draft.providers[providerId],
          apiKey: '',
          status: 'not_configured',
          statusText: 'Not configured',
        },
      },
    });
  };

  const handleSave = async () => {
    await updateSettings(draft);
    setUnsaved(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleReset = async () => {
    await resetSettings();
    setEditableKeys({ openrouter: true });
    setUnsaved(false);
    setSavedNotice(false);
  };

  const getStatusDisplay = (status: AppSettings['providers'][ProviderId]['status']) => {
    if (status === 'error') {
      return { textClass: 'text-status-err', dotClass: 'bg-status-err' };
    }
    if (status === 'not_configured') {
      return { textClass: 'text-text-secondary', dotClass: 'bg-status-muted' };
    }
    return { textClass: 'text-status-ok', dotClass: 'bg-status-ok' };
  };

  return (
    <div className="min-h-screen w-full flex bg-canvas overflow-x-hidden">
      <Sidebar footerLabel="Sample config" />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-canvas">
        {/* Top Header */}
        <header className="h-topbar shrink-0 px-6 border-b border-border bg-canvas flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-md font-semibold text-text-primary tracking-tight">Settings</h1>
            {unsaved && (
              <span
                id="unsaved-indicator"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-panel border border-status-warn/50 text-xs font-medium text-status-warn"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-status-warn shrink-0" aria-hidden="true" />
                <span>Unsaved changes</span>
              </span>
            )}
            {savedNotice && (
              <span
                id="saved-indicator"
                className="inline-flex items-center gap-1 text-xs font-medium text-status-ok"
              >
                <span className="material-symbols-outlined text-xs" aria-hidden="true">
                  check
                </span>
                <span>Saved</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="reset-defaults-btn"
              type="button"
              onClick={() => void handleReset()}
              className="px-3 py-1 rounded bg-input border border-border text-sm text-text-label hover:text-text-primary hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            >
              Reset Defaults
            </button>
            <button
              id="save-changes-btn"
              type="button"
              onClick={() => void handleSave()}
              className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-sm font-medium text-on-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            >
              Save Changes
            </button>
          </div>
        </header>

        {/* Scrollable Settings Content */}
        <main className="flex-1 min-h-0 overflow-y-auto table-scroll px-6 py-5">
          <div className="max-w-4xl divide-y divide-border">
            {/* SECTION 1: LLM Providers */}
            <section aria-labelledby="sec-providers" className="pb-6">
              <div className="mb-4">
                <h2 id="sec-providers" className="text-md font-semibold text-text-primary">
                  LLM Providers
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Configure endpoints, credentials, and default models for autonomous agents.
                </p>
              </div>

              <div className="border border-border rounded bg-panel divide-y divide-border">
                {/* Ollama */}
                {(() => {
                  const p = draft.providers.ollama;
                  const st = getStatusDisplay(p.status);
                  return (
                    <div className="p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-medium text-text-primary">Ollama</span>
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs ${st.textClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dotClass}`}
                              aria-hidden="true"
                            />
                            <span>{p.statusText}</span>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleTestConnection('ollama')}
                          className="px-2.5 py-1 rounded bg-input border border-border text-xs text-text-label hover:text-text-primary hover:bg-hover"
                        >
                          Test Connection
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                          <label htmlFor="ollama-url" className="text-xs font-medium text-text-label">
                            Server URL
                          </label>
                          <input
                            id="ollama-url"
                            type="url"
                            value={p.serverUrl ?? ''}
                            onChange={(e) =>
                              markDirty({
                                ...draft,
                                providers: {
                                  ...draft.providers,
                                  ollama: { ...p, serverUrl: e.target.value },
                                },
                              })
                            }
                            className="px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor="ollama-model"
                            className="text-xs font-medium text-text-label"
                          >
                            Default model
                          </label>
                          <select
                            id="ollama-model"
                            value={p.defaultModel}
                            onChange={(e) =>
                              markDirty({
                                ...draft,
                                providers: {
                                  ...draft.providers,
                                  ollama: { ...p, defaultModel: e.target.value },
                                },
                              })
                            }
                            className="px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                          >
                            {p.availableModels.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* API Key Providers: OpenAI, Groq, OpenRouter */}
                {(['openai', 'groq', 'openrouter'] as const).map((pid) => {
                  const p = draft.providers[pid];
                  const st = getStatusDisplay(p.status);
                  const isEditable = Boolean(editableKeys[pid]);
                  return (
                    <div key={pid} className="p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-medium text-text-primary">{p.name}</span>
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs ${st.textClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dotClass}`}
                              aria-hidden="true"
                            />
                            <span>{p.statusText}</span>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleTestConnection(pid)}
                          className="px-2.5 py-1 rounded bg-input border border-border text-xs text-text-label hover:text-text-primary hover:bg-hover"
                        >
                          Test Connection
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor={`${pid}-key`}
                            className="text-xs font-medium text-text-label"
                          >
                            API key
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              id={`${pid}-key`}
                              type="password"
                              value={p.apiKey ?? ''}
                              readOnly={!isEditable}
                              placeholder={
                                pid === 'openrouter' ? 'Enter sk-or-v1-… key' : 'Paste new API key…'
                              }
                              onChange={(e) =>
                                markDirty({
                                  ...draft,
                                  providers: {
                                    ...draft.providers,
                                    [pid]: { ...p, apiKey: e.target.value },
                                  },
                                })
                              }
                              className={`flex-1 min-w-0 px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm placeholder:text-text-secondary focus:border-accent focus:ring-0 focus:outline-none ${
                                isEditable ? 'text-text-primary' : 'text-text-secondary'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => handleReplaceKey(pid)}
                              className="px-2 py-1.5 rounded bg-input border border-border text-xs text-text-label hover:text-text-primary hover:bg-hover shrink-0"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveKey(pid)}
                              className="px-2 py-1.5 rounded bg-input border border-border text-xs text-status-err hover:bg-hover shrink-0"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor={`${pid}-model`}
                            className="text-xs font-medium text-text-label"
                          >
                            Default model
                          </label>
                          <select
                            id={`${pid}-model`}
                            value={p.defaultModel}
                            onChange={(e) =>
                              markDirty({
                                ...draft,
                                providers: {
                                  ...draft.providers,
                                  [pid]: { ...p, defaultModel: e.target.value },
                                },
                              })
                            }
                            className="px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                          >
                            {p.availableModels.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* SECTION 2: Experiment Defaults */}
            <section aria-labelledby="sec-defaults" className="py-6">
              <div className="mb-4">
                <h2 id="sec-defaults" className="text-md font-semibold text-text-primary">
                  Experiment Defaults
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Initial parameters applied when creating a new experiment in the workspace.
                </p>
              </div>

              <div className="border border-border rounded bg-panel divide-y divide-border">
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="default-provider"
                      className="text-xs font-medium text-text-label"
                    >
                      Default LLM provider
                    </label>
                    <select
                      id="default-provider"
                      value={draft.defaults.provider}
                      onChange={(e) => {
                        const nextProvider = e.target.value as ProviderId;
                        const nextModels = draft.providers[nextProvider].availableModels;                        
                        markDirty({
                          ...draft,
                          defaults: {
                            ...draft.defaults,
                            provider: nextProvider,
                            model: nextModels[0] ?? draft.defaults.model,
                          },
                        });
                      }}
                      className="px-2.5 py-1.5 rounded bg-input border border-border text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                    >
                      <option value="openai">OpenAI</option>
                      <option value="ollama">Ollama</option>
                      <option value="groq">Groq</option>
                      <option value="openrouter">OpenRouter</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="default-model" className="text-xs font-medium text-text-label">
                      Default model
                    </label>
                    <select
                      id="default-model"
                      value={draft.defaults.model}
                      onChange={(e) =>
                        markDirty({
                          ...draft,
                          defaults: { ...draft.defaults, model: e.target.value },
                        })
                      }
                      className="px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                    >
                      {draft.providers[draft.defaults.provider].availableModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="max-iterations" className="text-xs font-medium text-text-label">
                      Maximum improvement iterations
                    </label>
                    <input
                      id="max-iterations"
                      type="number"
                      min="1"
                      max="20"
                      value={draft.defaults.maxIterations}
                      onChange={(e) =>
                        markDirty({
                          ...draft,
                          defaults: {
                            ...draft.defaults,
                            maxIterations: Number(e.target.value) || 1,
                          },
                        })
                      }
                      className="px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="exec-timeout" className="text-xs font-medium text-text-label">
                      Execution timeout (seconds)
                    </label>
                    <input
                      id="exec-timeout"
                      type="number"
                      min="30"
                      max="3600"
                      value={draft.defaults.executionTimeout}
                      onChange={(e) =>
                        markDirty({
                          ...draft,
                          defaults: {
                            ...draft.defaults,
                            executionTimeout: Number(e.target.value) || 30,
                          },
                        })
                      }
                      className="px-2.5 py-1.5 rounded bg-input border border-border font-mono text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="default-metric" className="text-xs font-medium text-text-label">
                      Default evaluation metric
                    </label>
                    <select
                      id="default-metric"
                      value={draft.defaults.evaluationMetric}
                      onChange={(e) =>
                        markDirty({
                          ...draft,
                          defaults: { ...draft.defaults, evaluationMetric: e.target.value },
                        })
                      }
                      className="px-2.5 py-1.5 rounded bg-input border border-border text-sm text-text-primary focus:border-accent focus:ring-0 focus:outline-none"
                    >
                      <option value="auto">Auto (inferred by Analyst agent)</option>
                      <option value="recall">Recall</option>
                      <option value="roc_auc">ROC-AUC</option>
                      <option value="f1_macro">F1-Macro</option>
                      <option value="rmse">RMSE</option>
                      <option value="r2">R²</option>
                    </select>
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <label
                      htmlFor="human-approval-toggle"
                      className="text-sm font-medium text-text-primary cursor-pointer"
                    >
                      Human approval for outlier removal
                    </label>
                    <p className="text-xs text-text-secondary">
                      Pause execution at Validator when statistical outliers are detected.
                    </p>
                  </div>
                  <input
                    id="human-approval-toggle"
                    type="checkbox"
                    checked={draft.defaults.humanApprovalOutliers}
                    onChange={(e) =>
                      markDirty({
                        ...draft,
                        defaults: { ...draft.defaults, humanApprovalOutliers: e.target.checked },
                      })
                    }
                    className="rounded-sm bg-input border-border text-accent focus:ring-accent focus:ring-offset-0 w-4 h-4 shrink-0"
                  />
                </div>
              </div>
            </section>

            {/* SECTION 3: Execution Environment (Read-Only) */}
            <section aria-labelledby="sec-env" className="py-6">
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <h2 id="sec-env" className="text-md font-semibold text-text-primary">
                    Execution Environment
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Read-only runtime status. Sandbox isolation is always enforced.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-panel border border-border font-mono text-xs text-text-secondary shrink-0">
                  <span className="material-symbols-outlined text-xs" aria-hidden="true">
                    lock
                  </span>
                  <span>Sandbox enforced</span>
                </span>
              </div>

              <div className="border border-border rounded bg-panel divide-y divide-border text-sm">
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-text-secondary">Docker sandbox availability</span>
                  <span className="font-mono text-status-ok">{draft.environment.dockerStatus}</span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-text-secondary">Python version</span>
                  <span className="font-mono text-text-primary">
                    {draft.environment.pythonVersion}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-text-secondary">CPU &amp; memory limits</span>
                  <span className="font-mono text-text-primary">
                    {draft.environment.resourceLimits}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-text-secondary">Execution environment status</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-status-ok">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-status-ok shrink-0"
                      aria-hidden="true"
                    />
                    <span>{draft.environment.healthStatus}</span>
                  </span>
                </div>
              </div>
            </section>

            {/* SECTION 4: Appearance */}
            <section aria-labelledby="sec-appearance" className="pt-6 pb-4">
              <div className="mb-4">
                <h2 id="sec-appearance" className="text-md font-semibold text-text-primary">
                  Appearance
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Interface theme and table/panel spacing density.
                </p>
              </div>

              <div className="border border-border rounded bg-panel divide-y divide-border">
                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-sm font-medium text-text-primary">Theme</span>
                    <p className="text-xs text-text-secondary">Select workspace color scheme.</p>
                  </div>
                  <div
                    className="inline-flex rounded bg-canvas border border-border p-0.5"
                    role="group"
                    aria-label="Theme selection"
                  >
                    {(['dark', 'light', 'system'] as const).map((themeOpt) => {
                      const active = draft.appearance.theme === themeOpt;
                      return (
                        <button
                          key={themeOpt}
                          type="button"
                          onClick={() => {
                            const next = {
                              ...draft,
                              appearance: { ...draft.appearance, theme: themeOpt },
                            };
                            markDirty(next);
                            void updateSettings(next);
                          }}
                          className={`px-2.5 py-1 rounded-sm text-xs capitalize ${
                            active
                              ? 'bg-input font-medium text-text-primary'
                              : 'text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {themeOpt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-sm font-medium text-text-primary">Interface density</span>
                    <p className="text-xs text-text-secondary">
                      Adjust row height and panel padding.
                    </p>
                  </div>
                  <div
                    className="inline-flex rounded bg-canvas border border-border p-0.5"
                    role="group"
                    aria-label="Interface density"
                  >
                    {(['compact', 'comfortable'] as const).map((densityOpt) => {
                      const active = draft.appearance.density === densityOpt;
                      return (
                        <button
                          key={densityOpt}
                          type="button"
                          onClick={() => {
                            const next = {
                              ...draft,
                              appearance: { ...draft.appearance, density: densityOpt },
                            };
                            markDirty(next);
                            void updateSettings(next);
                          }}
                          className={`px-2.5 py-1 rounded-sm text-xs capitalize ${
                            active
                              ? 'bg-input font-medium text-text-primary'
                              : 'text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {densityOpt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
