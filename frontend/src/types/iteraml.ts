export type ProviderId = 'ollama' | 'groq' | 'openai' | 'openrouter';

export type ProviderLabel = 'Ollama' | 'Groq' | 'OpenAI' | 'OpenRouter';

export type ExperimentStatus =
  | 'queued'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'partial_success'
  | 'failed'
  | 'cancelled';

export type TaskType = 'Classification' | 'Regression';

export type ColumnDtype = 'int64' | 'float64' | 'object' | 'bool';

export interface DatasetColumn {
  name: string;
  dtype: ColumnDtype;
  isNumeric: boolean;
  missing: number;
  mean: string | null;
  min: string | null;
  max: string | null;
  uniqueCount: number;
  histogram: number[]; // 7 or 2 normalized bar heights (0..10)
}

export interface ParsedDataset {
  fileName: string;
  rows: Record<string, string>[];
  columns: DatasetColumn[];
  totalRows: number;
  totalColumns: number;
  numericCount: number;
  categoricalCount: number;
  missingCount: number;
  duplicateCount: number;
  inferredTarget: string | null;
  datasetId?: string;
}

export interface ExperimentConfig {
  name: string;
  objective: string;
  targetColumn: string;
  evaluationMetric: string;
  targetScore: string;
  maxIterations: string;
  provider: ProviderId;
  model: string;
}

export type AgentStepStatus =
  | 'completed'
  | 'skipped'
  | 'failed'
  | 'running'
  | 'paused'
  | 'pending';

export interface AgentTimelineStep {
  id: string;
  name: string;
  iteration: number;
  status: AgentStepStatus;
  duration: string;
  summary?: string;
  routeBadge?: string;
}

export interface ActivityEventRow {
  id: string;
  time: string;
  agent: string;
  iteration: number;
  event: string;
  eventHighlight?: string;
  duration: string;
  tone?: 'default' | 'ok' | 'warn' | 'err' | 'accent';
}

export interface TerminalLogEntry {
  id: string;
  timestamp: string;
  level: '[INFO]' | '[WARN]' | '[ERROR]' | '[OK]' | '[RUN]' | '[PAUSE]';
  message: string;
}

export interface OutlierColumnDetail {
  column: string;
  outliers: number;
  threshold: string;
  maxObserved: string;
}

export interface OutlierApprovalPayload {
  flaggedRows: number;
  totalRows: number;
  retainedRows: number;
  flaggedPercent: string;
  description: string;
  columns: OutlierColumnDetail[];
}

export interface ActiveExperimentDetail {
  id: string;
  name: string;
  status: ExperimentStatus;
  statusLabel: string;
  currentIteration: number;
  maxIterations: number;
  elapsedTime: string;
  llmCalls: number;
  bestCvScore: string;
  metricLabel: string;
  timelineHeaderRight: string;
  iterationGroups: {
    iteration: number;
    label: string;
    statusText: string;
    statusTone: 'err' | 'accent' | 'warn' | 'ok';
    steps: AgentTimelineStep[];
  }[];
  activityEvents: ActivityEventRow[];
  terminalLogs: TerminalLogEntry[];
  codeFileName: string;
  generatedCode: string;
  projectPlan: {
    inferredTask: string;
    targetColumn: string;
    primaryMetric: string;
    secondaryMetric?: string;
    validation: string;
    preprocessing: string[];
    candidateModels: {
      name: string;
      status: string;
      statusTone: 'ok' | 'secondary';
      description: string;
      isBest?: boolean;
    }[];
  };
  outlierApproval?: OutlierApprovalPayload;
}
export interface ExperimentStartResponse {
  experiment_id: string;
  status: ExperimentStatus;
}
export type ApprovalDecision =
  | '1' | '2' | '3' | '4' | '5' | '6';

export interface ApprovalResponse {
  experiment_id: string;
  status: ExperimentStatus;
  approval: {
    message: string;
    question: string;
  };
}
export interface ExperimentStatusResponse {
  experiment_id: string;
  status: ExperimentStatus;
  created_at: string;
  error: string | null;
}
export interface DatasetUploadResponse {
  dataset_id: string;
  filename: string;
  rows: number;
  columns: number;
  column_names: string[];
}

export interface ProviderModelsResponse {
  provider: ProviderId;
  models: string[];
}
export interface ModelComparisonRow {
  model: string;
  iter: number;
  cvScore: string;
  cvStatus?: 'ok' | 'err' | 'default';
  testScore: string;
  secondaryScore: string;
  isBest?: boolean;
}
export interface ExperimentResultsResponse {
  experiment_id: string;
  status: ExperimentStatus;
  best_model: string | null;
  best_score: number | null;
  target_score: number | null;
  task_type: string | null;
  target_column: string | null;
  metric: string | null;
  test_metrics: Record<string, unknown> | null;
  history: {
    round: number;
    scores: Record<string, number | null>;
  }[];
  error: string | null;
}
export interface IterationScorePoint {
  iteration: number;
  score: number;
}

export interface ArtifactItem {
  filename: string;
  description: string;
  size: string;
  available?: boolean;
  content: string;
}

export interface ExperimentResultsDetail {
  id: string;
  name: string;
  dataset: string;
  task: TaskType;
  targetColumn: string;
  primaryMetric: string;
  targetScore: number;
  targetReached: boolean;
  bestModel: string;
  bestCvScore: string;
  heldOutTestScore: string;
  totalDuration: string;
  iterationsCompleted: number;
  maxIterations: number;
  llmCalls: number;
  cvSplitLabel: string;
  testSplitLabel: string;
  modelComparison: ModelComparisonRow[];
  iterationCurve: IterationScorePoint[];
  classificationEval: {
    testSampleCount: number;
    metrics: { label: string; value: string; note?: string; highlight?: boolean }[];
    confusionMatrix: { tn: number; fp: number; fn: number; tp: number };
    coefficients: { feature: string; value: string; positive: boolean }[];
  };
  regressionEval: {
    metrics: { label: string; value: string; note?: string; highlight?: boolean }[];
    residuals: { label: string; value: string; warn?: boolean }[];
  };
  codeFileName: string;
  generatedCode: string;
  projectPlan: {
    task: string;
    target: string;
    metric: string;
    split: string;
    preprocessingSummary: string;
  };
  finalReportParagraphs: string[];
  artifacts: ArtifactItem[];
}

export interface ExperimentSummary {
  id: string;
  name: string;
  dataset: string;
  task: TaskType | 'Unknown';
  status: ExperimentStatus;
  bestModel: string;
  metric: string;
  score: number | null;
  provider: ProviderLabel | 'Unknown';
  llm: string;
  durationSec: number;
  duration: string;
  createdOrder: number;
  createdAt: string;
}

export interface ProviderConfig {
  id: ProviderId;
  name: ProviderLabel;
  status: 'connected_local' | 'connected' | 'not_configured' | 'error' | 'verified';
  statusText: string;
  serverUrl?: string;
  apiKey?: string;
  defaultModel: string;
  availableModels: string[];
}

export interface AppSettings {
  providers: Record<ProviderId, ProviderConfig>;
  defaults: {
    provider: ProviderId;
    model: string;
    maxIterations: number;
    executionTimeout: number;
    evaluationMetric: string;
    humanApprovalOutliers: boolean;
  };
  environment: {
    dockerStatus: string;
    pythonVersion: string;
    resourceLimits: string;
    healthStatus: string;
  };
  appearance: {
    theme: 'dark' | 'light' | 'system';
    density: 'compact' | 'comfortable';
  };
}

export interface ExperimentHistoryResponse {
  experiment_id: string;
  status: ExperimentStatus;
  created_at: string;
  task_type: string | null;
  best_model: string | null;
  best_score: number | null;
  metric: string | null;
}

export interface ProgressEvent extends TerminalLogEntry {
  stage: string;
}

export interface ExperimentLogsResponse {
  experiment_id: string;
  logs: ProgressEvent[];
}