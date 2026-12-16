import {
  DEFAULT_ACTIVE_PAUSED,
  DEFAULT_ACTIVE_RUNNING,
  DEFAULT_DIABETES_DATASET,
  DEFAULT_RESULTS_DETAIL,
  DEFAULT_SETTINGS,
  BEST_MODEL_CODE,
  PROVIDER_MODELS,
} from '../data/mockData';

import type {
  AppSettings,
  ExperimentConfig,
  ExperimentSummary,
  ExperimentStatus,
  ExperimentStatusResponse,
  ExperimentResultsResponse,
  ExperimentLogsResponse,
  ExperimentStartResponse,
  ApprovalResponse,
  ApprovalDecision,
  ParsedDataset,
  ProviderId,
  ProgressEvent,
} from '../types/iteraml';

import { parseCsvContent } from '../utils/csvParser';

const SAMPLE_ID = 'demo-sample-001';

const SAMPLE: ExperimentSummary = {
  id: SAMPLE_ID,
  name: 'Diabetes Classification — Sample',
  dataset: 'diabetes.csv',
  task: 'Classification',
  status: 'completed',
  bestModel: 'LogisticRegression',
  metric: 'recall',
  score: 0.831,
  provider: 'Ollama',
  llm: 'gpt-oss:20b',
  durationSec: 15,
  duration: '15s',
  createdOrder: 1,
  createdAt: new Date().toLocaleString(),
};

const STAGES = [
  ['analyst', 'Analyzing sample dataset'],
  ['validator', 'Validating project plan'],
  ['coder', 'Preparing sample Python code'],
  ['requirements', 'Checking sample dependencies'],
  ['executor', 'Simulating model training'],
  ['diagnose', 'Reviewing sample evaluation'],
  ['improve', 'Simulating model improvement'],
  ['finalize', 'Preparing sample results'],
];

let experiments = [structuredClone(SAMPLE)];
let settings = structuredClone(DEFAULT_SETTINGS);
const startedAt = new Map<string, number>();

function safeSettings(value: AppSettings): AppSettings {
  const copy = structuredClone(value);

  for (const provider of Object.values(copy.providers)) {
    delete provider.apiKey;
    provider.status = 'not_configured';
    provider.statusText = 'Demo mode — offline';
  }

  copy.environment.dockerStatus = 'Simulated';
  copy.environment.healthStatus = 'Demo mode';

  return copy;
}

settings = safeSettings(settings);

function findExperiment(id: string): ExperimentSummary {
  const experiment = experiments.find(e => e.id === id);

  if (!experiment) {
    throw new Error('Sample experiment not found.');
  }

  return experiment;
}

function elapsed(id: string): number {
  const start = startedAt.get(id);
  return start === undefined
    ? 15
    : (Date.now() - start) / 1000;
}

function updateStatuses() {
  for (const experiment of experiments) {
    if (
      experiment.status === 'running' &&
      elapsed(experiment.id) >= 15
    ) {
      experiment.status = 'completed';
      experiment.bestModel = 'LogisticRegression';
      experiment.score = 0.831;
      experiment.duration = '15s';
      experiment.durationSec = 15;
    }
  }
}

export const workspaceApi = {
  async getSampleDataset(): Promise<ParsedDataset> {
    return structuredClone(DEFAULT_DIABETES_DATASET);
  },

  async parseCsvFile(file: File): Promise<ParsedDataset> {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Demo CSV limit is 10 MB.');
    }

    return {
      ...parseCsvContent(await file.text(), file.name),
      datasetId: 'browser-local',
    };
  },

  async parseCsvText(
    csvText: string,
    fileName: string
  ): Promise<ParsedDataset> {
    return parseCsvContent(csvText, fileName);
  },
};

export const experimentsApi = {
  async listExperiments(): Promise<ExperimentSummary[]> {
    updateStatuses();
    return structuredClone(experiments);
  },

  async startExperiment(
    config: ExperimentConfig,
    dataset: ParsedDataset | null
  ) {
    if (!dataset) {
      throw new Error('Select a dataset first.');
    }

    updateStatuses();

    if (experiments.some(e => e.status === 'running')) {
      throw new Error('A demo experiment is already running.');
    }

    const id = `demo-${crypto.randomUUID()}`;

    experiments.unshift({
      ...structuredClone(SAMPLE),
      id,
      name: config.name || 'Simulated diabetes experiment',
      status: 'running',
      bestModel: '—',
      score: null,
      duration: '—',
      durationSec: 0,
      createdOrder: Date.now(),
      createdAt: new Date().toLocaleString(),
    });

    startedAt.set(id, Date.now());

    return {
      experimentId: id,
      shouldPauseForOutliers: false,
    };
  },

  async getExperimentStatus(
    id: string,
    _signal?: AbortSignal
  ): Promise<ExperimentStatusResponse> {
    updateStatuses();

    return {
      experiment_id: id,
      status: findExperiment(id).status,
      created_at: new Date(
        startedAt.get(id) ?? Date.now()
      ).toISOString(),
      error: null,
    };
  },

  async getLogs(
    id: string,
    _signal?: AbortSignal
  ): Promise<ExperimentLogsResponse> {
    findExperiment(id);

    const count = Math.min(
      STAGES.length,
      Math.floor(elapsed(id) / 2) + 1
    );

    const logs: ProgressEvent[] = STAGES
      .slice(0, count)
      .map(([stage, message], index) => ({
        id: `${id}-${index}`,
        timestamp: new Date(
          (startedAt.get(id) ?? Date.now()) + index * 2000
        ).toLocaleTimeString(),
        stage,
        level: '[INFO]',
        message: `[DEMO] ${message}`,
      }));

    return { experiment_id: id, logs };
  },

  async getRealResults(
    id: string,
    _signal?: AbortSignal
  ): Promise<ExperimentResultsResponse> {
    findExperiment(id);

    return {
      experiment_id: id,
      status: 'completed',
      best_model: 'LogisticRegression',
      best_score: 0.831,
      target_score: 0.8,
      task_type: 'classification',
      target_column: 'Outcome',
      metric: 'recall',
      test_metrics: {
        recall: 0.818,
        note: 'Illustrative sample metrics — no live training',
      },
      history: [
        { round: 1, scores: { LogisticRegression: 0.742 } },
        { round: 2, scores: { LogisticRegression: 0.785 } },
        { round: 3, scores: { LogisticRegression: 0.812 } },
        { round: 4, scores: { LogisticRegression: 0.831 } },
      ],
      error: null,
    };
  },

  async getArtifact(
    id: string,
    filename: string,
    _signal?: AbortSignal
  ): Promise<Blob | null> {
    findExperiment(id);

    const files: Record<string, string> = {
      'best_model.py':
        '# DEMO: illustrative sample code\n' + BEST_MODEL_CODE,

      'plan.txt':
        'DEMO PROJECT PLAN\n\n' +
        'Task: Diabetes classification\n' +
        'Target: Outcome\n' +
        'Metric: Recall\n' +
        'Validation: Stratified 5-fold CV\n',

      'report.md':
        '# Sample Experiment Report\n\n' +
        'This is a simulated IteraML experiment.\n\n' +
        'Best model: LogisticRegression\n' +
        'Sample CV recall: 0.831\n' +
        'Sample test recall: 0.818\n\n' +
        'No model was trained during this demo.',

      'best_output.txt':
        'DEMO OUTPUT\nCV recall: 0.831\nTest recall: 0.818\n',

      'generated_requirements.txt':
        'numpy\npandas\nscikit-learn\n',
    };

    return Object.hasOwn(files, filename)
      ? new Blob([files[filename]], { type: 'text/plain' })
      : null;
  },

  async getApproval(
    id: string,
    _signal?: AbortSignal
  ): Promise<ApprovalResponse> {
    return {
      experiment_id: id,
      status: 'awaiting_approval',
      approval: {
        message: 'Sample outlier review',
        question: 'Continue the simulated experiment?',
      },
    };
  },

  async submitOutlierDecision(
    id: string,
    _decision: ApprovalDecision
  ): Promise<ExperimentStartResponse> {
    findExperiment(id).status = 'running';
    startedAt.set(id, Date.now());

    return {
      experiment_id: id,
      status: 'running',
    };
  },

  async getActiveExperiment(_id?: string) {
    return structuredClone(DEFAULT_ACTIVE_RUNNING);
  },

  async getPausedExperiment(_id?: string) {
    return structuredClone(DEFAULT_ACTIVE_PAUSED);
  },

  async getExperimentResults(_id?: string) {
    return structuredClone(DEFAULT_RESULTS_DETAIL);
  },

  async cancelExperiment(id: string) {
    findExperiment(id).status = 'cancelled';
  },

  async deleteExperiment(id: string) {
    experiments = experiments.filter(e => e.id !== id);
    startedAt.delete(id);
    return structuredClone(experiments);
  },

  async clearAllExperiments() {
    experiments = [];
    startedAt.clear();
    return [];
  },

  async resetDemoExperiments() {
    experiments = [structuredClone(SAMPLE)];
    startedAt.clear();
    return structuredClone(experiments);
  },
};

export const settingsApi = {
  async listModels(provider: ProviderId, _apiKey?: string) {
    return structuredClone(PROVIDER_MODELS[provider]);
  },

  async getSettings() {
    return structuredClone(settings);
  },

  async saveSettings(next: AppSettings) {
    settings = safeSettings(next);
    return structuredClone(settings);
  },

  async resetDefaults() {
    settings = safeSettings(DEFAULT_SETTINGS);
    return structuredClone(settings);
  },

  async testConnection(
    provider: ProviderId,
    _apiKey?: string,
    _serverUrl?: string
  ) {
    return {
      ok: false,
      message: 'External LLM connections are disabled in the public demo.',
      models: structuredClone(PROVIDER_MODELS[provider]),
    };
  },
};
