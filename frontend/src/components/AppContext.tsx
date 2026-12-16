import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_DIABETES_DATASET, DEFAULT_SETTINGS } from '../data/mockData';
import { experimentsApi, settingsApi } from '../services/api';
import type {
  AppSettings,
  ExperimentConfig,
  ExperimentSummary,
  ParsedDataset,
} from '../types/iteraml';

interface AppContextValue {
  experiments: ExperimentSummary[];
  historyError: string | null;
  historyLoading: boolean;
  refreshExperiments: () => Promise<void>;
  deleteExperiment: (id: string) => Promise<void>;
  clearAllExperiments: () => Promise<void>;
  resetDemoExperiments: () => Promise<void>;
  settings: AppSettings;
  updateSettings: (next: AppSettings) => Promise<void>;
  resetSettings: () => Promise<void>;
  workspaceDataset: ParsedDataset | null;
  setWorkspaceDataset: (ds: ParsedDataset | null) => void;
  workspaceConfig: ExperimentConfig;
  setWorkspaceConfig: React.Dispatch<React.SetStateAction<ExperimentConfig>>;
  resetWorkspaceEmpty: () => void;
  loadSampleWorkspace: () => void;
  duplicateToWorkspace: (exp: ExperimentSummary) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}

const DEFAULT_WORKSPACE_CONFIG: ExperimentConfig = {
  name: '',
  objective: 'Predict Outcome. Prioritize recall and keep the model interpretable.',
  targetColumn: 'auto',
  evaluationMetric: 'auto',
  targetScore: '',
  maxIterations: '',
  provider: 'ollama',
  model: 'gpt-oss:20b',
};

const EMPTY_WORKSPACE_CONFIG: ExperimentConfig = {
  name: '',
  objective: '',
  targetColumn: 'auto',
  evaluationMetric: 'auto',
  targetScore: '',
  maxIterations: '',
  provider: 'ollama',
  model: 'gpt-oss:20b',
};

const AppContext = createContext<AppContextValue | null>(null);

function applyAppearanceToDom(appearance: AppSettings['appearance']) {
  const root = document.documentElement;
  let useDark = true;
  if (appearance.theme === 'light') {
    useDark = false;
  } else if (appearance.theme === 'system') {
    useDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  root.classList.toggle('dark', useDark);
  root.setAttribute('data-density', appearance.density);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [experiments, setExperiments] = useState<ExperimentSummary[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [workspaceDataset, setWorkspaceDataset] =
  useState<ParsedDataset | null>(DEFAULT_DIABETES_DATASET);
  
  const [workspaceConfig, setWorkspaceConfig] =
  useState<ExperimentConfig>(DEFAULT_WORKSPACE_CONFIG);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const refreshExperiments = useCallback(async () => {
    try {
      const list = await experimentsApi.listExperiments();
      setExperiments(list);
      setHistoryError(null);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Unable to load history');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void settingsApi.getSettings().then((loaded) => {
      setSettings(loaded);
      applyAppearanceToDom(loaded.appearance);
    });
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      await refreshExperiments();
      if (!stopped) timer = setTimeout(poll, 5000);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [refreshExperiments]);

  useEffect(() => {
    applyAppearanceToDom(settings.appearance);
    if (settings.appearance.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyAppearanceToDom(settings.appearance);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [settings.appearance]);

  const deleteExperiment = useCallback(async (id: string) => {
    const next = await experimentsApi.deleteExperiment(id);
    setExperiments(next);
  }, []);

  const clearAllExperiments = useCallback(async () => {
    const next = await experimentsApi.clearAllExperiments();
    setExperiments(next);
  }, []);

  const resetDemoExperiments = useCallback(async () => {
    const next = await experimentsApi.resetDemoExperiments();
    setExperiments(next);
  }, []);

  const updateSettings = useCallback(async (next: AppSettings) => {
    const saved = await settingsApi.saveSettings(next);
    setSettings(saved);
    applyAppearanceToDom(saved.appearance);
  }, []);

  const resetSettings = useCallback(async () => {
    const reset = await settingsApi.resetDefaults();
    setSettings(reset);
    applyAppearanceToDom(reset.appearance);
  }, []);

  const resetWorkspaceEmpty = useCallback(() => {
    setWorkspaceDataset(null);

    setWorkspaceConfig({
      ...EMPTY_WORKSPACE_CONFIG,
      provider: settings.defaults.provider,
      model: settings.defaults.model,
    });
  }, [settings.defaults]);

  const loadSampleWorkspace = useCallback(() => {
    setWorkspaceDataset(DEFAULT_DIABETES_DATASET);
    setWorkspaceConfig(DEFAULT_WORKSPACE_CONFIG);
  }, []);

  const duplicateToWorkspace = useCallback((exp: ExperimentSummary) => {
    setWorkspaceDataset(DEFAULT_DIABETES_DATASET);
    const providerMap: Record<string, ExperimentConfig['provider']> = {
      Ollama: 'ollama',
      Groq: 'groq',
      OpenAI: 'openai',
      OpenRouter: 'openrouter',
    };
    setWorkspaceConfig({
      name: `${exp.name}-copy`,
      objective: `Predict ${exp.task === 'Regression' ? 'target value' : 'Outcome'} on ${exp.dataset}. Optimize ${exp.metric}.`,
      targetColumn: 'auto',
      evaluationMetric: exp.metric.toLowerCase().includes('recall')
        ? 'recall'
        : exp.metric.toLowerCase().includes('roc')
          ? 'roc_auc'
          : exp.metric.toLowerCase().includes('rmse')
            ? 'rmse'
            : 'auto',
      targetScore: '',
      maxIterations: '5',
      provider: providerMap[exp.provider] ?? 'ollama',
      model: exp.llm,
    });
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  return (
    <AppContext.Provider
      value={{
        experiments,
        historyError,
        historyLoading,
        refreshExperiments,
        deleteExperiment,
        clearAllExperiments,
        resetDemoExperiments,
        settings,
        updateSettings,
        resetSettings,
        workspaceDataset,
        setWorkspaceDataset,
        workspaceConfig,
        setWorkspaceConfig,
        resetWorkspaceEmpty,
        loadSampleWorkspace,
        duplicateToWorkspace,
        sidebarCollapsed,
        toggleSidebar,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
