import {
  DEFAULT_ACTIVE_PAUSED,
  DEFAULT_ACTIVE_RUNNING,
  DEFAULT_DIABETES_DATASET,
  DEFAULT_RESULTS_DETAIL,
  DEFAULT_SETTINGS,
  INITIAL_EXPERIMENTS,
} from '../data/mockData';
import type {
  ActiveExperimentDetail,
  AppSettings,
  ExperimentConfig,
  ExperimentResultsDetail,
  ExperimentSummary,
  ExperimentHistoryResponse,
  ParsedDataset,
  ProviderId,
  ProviderLabel,
} from '../types/iteraml';
import { parseCsvContent } from '../utils/csvParser';
import type { ExperimentStartResponse } from '../types/iteraml';
import type {
  DatasetUploadResponse,
  ProviderModelsResponse,
} from '../types/iteraml';


import type {
  ExperimentLogsResponse,
} from '../types/iteraml';

import type {
  ExperimentStatusResponse,
  ApprovalDecision,
  ApprovalResponse,
} from '../types/iteraml';

import type {
  ExperimentResultsResponse,
} from '../types/iteraml';

const API_BASE_URL = '/api';

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(
    `${API_BASE_URL}${endpoint}`,
    options
  );

  if (!response.ok) {
    const error = await response.json().catch(() => null);

    throw new Error(
      typeof error?.detail === 'string'
        ? error.detail
        : `API request failed: ${response.status}`
    );
  }

  return response.json() as Promise<T>;
}
const STORAGE_KEYS = {
  settings: 'iteraml_settings_v1',
  experiments: 'iteraml_experiments_v1',
};

const PROVIDER_LABELS: Record<ProviderId, ProviderLabel> = {
  ollama: 'Ollama',
  groq: 'Groq',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
};

function loadStoredExperiments(): ExperimentSummary[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.experiments);
    if (raw) {
      const parsed = JSON.parse(raw) as ExperimentSummary[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return structuredClone(INITIAL_EXPERIMENTS);
}

function saveStoredExperiments(list: ExperimentSummary[]) {
  try {
    localStorage.setItem(STORAGE_KEYS.experiments, JSON.stringify(list));
  } catch {
    // Ignore storage write errors
  }
}

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (raw) {
      return JSON.parse(raw) as AppSettings;
    }
  } catch {
    // Ignore storage read errors
  }
  return structuredClone(DEFAULT_SETTINGS);
}

function saveStoredSettings(settings: AppSettings) {
  try {
    const safeSettings = structuredClone(settings);

    for (const provider of Object.values(safeSettings.providers)) {
      delete provider.apiKey;
    }

    localStorage.setItem(
      STORAGE_KEYS.settings,
      JSON.stringify(safeSettings)
    );
  } catch {
    // Ignore storage write errors
  }
}

let experimentsCache: ExperimentSummary[] = loadStoredExperiments();
let settingsCache: AppSettings = loadStoredSettings();

export const workspaceApi = {
  async getSampleDataset(): Promise<ParsedDataset> {
    return DEFAULT_DIABETES_DATASET;
  },

  async parseCsvFile(file: File): Promise<ParsedDataset> {
  const text = await file.text();
  const parsed = parseCsvContent(text, file.name);

  const formData = new FormData();
  formData.append('file', file);

  const uploaded = await apiRequest<DatasetUploadResponse>(
    '/datasets',
    {
      method: 'POST',
      body: formData,
    }
  );

  return {
    ...parsed,
    datasetId: uploaded.dataset_id,
    totalRows: uploaded.rows,
    totalColumns: uploaded.columns,
  };
},
  async parseCsvText(csvText: string, fileName: string): Promise<ParsedDataset> {
    return parseCsvContent(csvText, fileName);
  },
};

export const experimentsApi = {
  async listExperiments(): Promise<ExperimentSummary[]> {
    const rows = await apiRequest<ExperimentHistoryResponse[]>('/experiments');
    return rows.map((row, index) => ({
      id: row.experiment_id,
      name: row.experiment_id.slice(0, 8),
      dataset: '—',
      task: row.task_type === 'classification' ? 'Classification'
        : row.task_type === 'regression' ? 'Regression' : 'Unknown',
      status: row.status,
      bestModel: row.best_model ?? '—',
      metric: row.metric ?? '—',
      score: row.best_score,
      provider: 'Unknown',
      llm: '—',
      durationSec: 0,
      duration: '—',
      createdOrder: rows.length - index,
      createdAt: new Date(row.created_at).toLocaleString(),
    }));
  },
  async getLogs(
      id: string,
      signal?: AbortSignal
    ): Promise<ExperimentLogsResponse> {
      return apiRequest<ExperimentLogsResponse>(
        `/experiments/${id}/logs`,
        { signal }
      );
    },

  async resetDemoExperiments(): Promise<ExperimentSummary[]> {
    experimentsCache = structuredClone(INITIAL_EXPERIMENTS);
    saveStoredExperiments(experimentsCache);
    return structuredClone(experimentsCache);
  },

  async clearAllExperiments(): Promise<ExperimentSummary[]> {
    experimentsCache = [];
    saveStoredExperiments(experimentsCache);
    return [];
  },
  async getRealResults(
    id: string,
    signal?: AbortSignal
  ): Promise<ExperimentResultsResponse> {
    return apiRequest<ExperimentResultsResponse>(
      `/experiments/${id}/results`,
      { signal }
    );
  },

  async getArtifact(
    id: string,
    filename: string,
    signal?: AbortSignal
  ): Promise<Blob | null> {
    const response = await fetch(
      `${API_BASE_URL}/experiments/${id}/artifacts/${encodeURIComponent(filename)}`,
      { signal }
    );

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(
        `Artifact request failed: ${response.status}`
      );
    }

    return response.blob();
  },
  async getExperimentStatus(
  id: string,
  signal?: AbortSignal
  ): Promise<ExperimentStatusResponse> {
    return apiRequest<ExperimentStatusResponse>(
      `/experiments/${id}`,
      { signal }
    );
  },

  async getApproval(
    id: string,
    signal?: AbortSignal
  ): Promise<ApprovalResponse> {
    return apiRequest<ApprovalResponse>(
      `/experiments/${id}/approval`,
      { signal }
    );
  },

  async deleteExperiment(id: string): Promise<ExperimentSummary[]> {
    experimentsCache = experimentsCache.filter((exp) => exp.id !== id);
    saveStoredExperiments(experimentsCache);
    return structuredClone(experimentsCache);
  },

  async startExperiment(
  config: ExperimentConfig,
  dataset: ParsedDataset | null
): Promise<{ experimentId: string; shouldPauseForOutliers: boolean }> {

  if (!dataset?.datasetId) {
    throw new Error('Upload a CSV file before starting an experiment.');
  }

  const apiKey = settingsCache.providers[config.provider].apiKey;

  if (config.provider !== 'ollama' && !apiKey?.trim()) {
    throw new Error('Configure your provider API key in Settings.');
  }

  const queryParts = [config.objective.trim()];

  if (config.targetColumn !== 'auto') {
    queryParts.push(`Target column: ${config.targetColumn}.`);
  }

  if (config.evaluationMetric !== 'auto') {
    queryParts.push(`Evaluation metric: ${config.evaluationMetric}.`);
  }

  const response = await apiRequest<ExperimentStartResponse>(
    '/experiments',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        dataset_id: dataset.datasetId,
        user_query: queryParts.join('\n'),
        provider: config.provider,
        model: config.model,
        api_key: apiKey || null,
        target_score: config.targetScore.trim()
          ? Number(config.targetScore)
          : 0.8,
      }),
    }
  );

  return {
    experimentId: response.experiment_id,
    shouldPauseForOutliers: false,
  };
},

  async getActiveExperiment(id?: string): Promise<ActiveExperimentDetail> {
    const summary = id ? experimentsCache.find((e) => e.id === id) : undefined;
    if (id === 'exp-2' || summary?.status === 'awaiting_approval') {
      const detail = structuredClone(DEFAULT_ACTIVE_PAUSED);
      if (summary) {
        detail.id = summary.id;
        detail.name = summary.name;
      }
      return detail;
    }

    const detail = structuredClone(DEFAULT_ACTIVE_RUNNING);
    if (summary) {
      detail.id = summary.id;
      detail.name = summary.name;
      if (summary.status === 'failed') {
        detail.status = 'failed';
        detail.statusLabel = 'Failed · Iteration 1';
      } else if (summary.status === 'cancelled') {
        detail.status = 'cancelled';
        detail.statusLabel = 'Cancelled · Iteration 2';
      }
    }
    return detail;
  },

  async getPausedExperiment(id?: string): Promise<ActiveExperimentDetail> {
    const summary = id ? experimentsCache.find((e) => e.id === id) : undefined;
    const detail = structuredClone(DEFAULT_ACTIVE_PAUSED);
    if (summary) {
      detail.id = summary.id;
      detail.name = summary.name;
    }
    return detail;
  },

  async submitOutlierDecision(
    id: string,
    decision: ApprovalDecision
  ): Promise<ExperimentStartResponse> {
    return apiRequest<ExperimentStartResponse>(
      `/experiments/${id}/approval`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ decision }),
      }
    );
  },
  async cancelExperiment(id: string): Promise<void> {
    experimentsCache = experimentsCache.map((e) =>
      e.id === id ? { ...e, status: 'cancelled' } : e
    );
    saveStoredExperiments(experimentsCache);
  },

  async getExperimentResults(id?: string): Promise<ExperimentResultsDetail> {
    const summary = id ? experimentsCache.find((e) => e.id === id) : undefined;
    const result = structuredClone(DEFAULT_RESULTS_DETAIL);
    if (summary) {
      result.id = summary.id;
      result.name = summary.name;
      result.dataset = summary.dataset;
      if (summary.task !== 'Unknown') result.task = summary.task;
      if (summary.score !== null) {
        result.bestCvScore = summary.score.toFixed(3);
      }
      if (summary.bestModel && summary.bestModel !== '—') {
        result.bestModel = summary.bestModel;
      }
    }
    return result;
  },
};

export const settingsApi = {
  async listModels(
  provider: ProviderId,
  apiKey?: string
): Promise<string[]> {
  const response = await apiRequest<ProviderModelsResponse>(
    '/providers/models',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        provider,
        api_key: apiKey || null,
      }),
    }
  );

  return response.models;
},
  async getSettings(): Promise<AppSettings> {
    return structuredClone(settingsCache);
  
  },

  async saveSettings(next: AppSettings): Promise<AppSettings> {
    settingsCache = structuredClone(next);
    saveStoredSettings(settingsCache);
    return structuredClone(settingsCache);
  },

  async resetDefaults(): Promise<AppSettings> {
    settingsCache = structuredClone(DEFAULT_SETTINGS);
    saveStoredSettings(settingsCache);
    return structuredClone(settingsCache);
  },

  async testConnection(
    provider: ProviderId,
    apiKey?: string,
    _serverUrl?: string
  ): Promise<{
    ok: boolean;
    message: string;
    models: string[];
  }> {
    try {
      const models = await this.listModels(provider, apiKey);

      return {
        ok: true,
        message: `Connection verified. ${models.length} models available.`,
        models,
      };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : 'Connection failed',
        models: [],
      };
    }
  },
};
