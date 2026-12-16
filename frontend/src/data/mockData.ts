import type {
  ActiveExperimentDetail,
  AppSettings,
  DatasetColumn,
  ExperimentResultsDetail,
  ExperimentSummary,
  ParsedDataset,
  ProviderId,
} from '../types/iteraml';

export const PROVIDER_MODELS: Record<ProviderId, string[]> = {
  ollama: ['gpt-oss:20b', 'qwen2.5-coder:32b', 'llama3.3:70b'],
  groq: ['llama-3.3-70b-versatile', 'deepseek-r1-distill-llama-70b', 'mixtral-8x7b-32768'],
  openai: ['gpt-4o', 'o3-mini', 'gpt-4.1'],
  openrouter: [
    'anthropic/claude-3.7-sonnet',
    'google/gemini-2.5-pro',
    'meta-llama/llama-3.3-70b-instruct',
  ],
};

export const SETTINGS_PROVIDER_MODELS: Record<ProviderId, string[]> = {
  ollama: ['qwen2.5-coder:14b', 'llama3.1:8b', 'deepseek-r1:14b', 'gpt-oss:20b'],
  openai: ['gpt-4.1', 'gpt-4o', 'gpt-4o-mini', 'o3-mini'],
  groq: ['llama-3.3-70b-versatile', 'mixtral-8x7b-32768', 'gemma2-9b-it'],
  openrouter: [
    'anthropic/claude-3.7-sonnet',
    'deepseek/deepseek-r1',
    'google/gemini-2.5-pro',
  ],
};

const DIABETES_FIRST_10_ROWS: Record<string, string>[] = [
  { Pregnancies: '6', Glucose: '148', BloodPressure: '72', SkinThickness: '35', Insulin: '0', BMI: '33.6', DiabetesPedigreeFunction: '0.627', Age: '50', Outcome: '1' },
  { Pregnancies: '1', Glucose: '85', BloodPressure: '66', SkinThickness: '29', Insulin: '0', BMI: '26.6', DiabetesPedigreeFunction: '0.351', Age: '31', Outcome: '0' },
  { Pregnancies: '8', Glucose: '183', BloodPressure: '64', SkinThickness: '0', Insulin: '0', BMI: '23.3', DiabetesPedigreeFunction: '0.672', Age: '32', Outcome: '1' },
  { Pregnancies: '1', Glucose: '89', BloodPressure: '66', SkinThickness: '23', Insulin: '94', BMI: '28.1', DiabetesPedigreeFunction: '0.167', Age: '21', Outcome: '0' },
  { Pregnancies: '0', Glucose: '137', BloodPressure: '40', SkinThickness: '35', Insulin: '168', BMI: '43.1', DiabetesPedigreeFunction: '2.288', Age: '33', Outcome: '1' },
  { Pregnancies: '5', Glucose: '116', BloodPressure: '74', SkinThickness: '0', Insulin: '0', BMI: '25.6', DiabetesPedigreeFunction: '0.201', Age: '30', Outcome: '0' },
  { Pregnancies: '3', Glucose: '78', BloodPressure: '50', SkinThickness: '32', Insulin: '88', BMI: '31.0', DiabetesPedigreeFunction: '0.248', Age: '26', Outcome: '1' },
  { Pregnancies: '10', Glucose: '115', BloodPressure: '0', SkinThickness: '0', Insulin: '0', BMI: '35.3', DiabetesPedigreeFunction: '0.134', Age: '29', Outcome: '0' },
  { Pregnancies: '2', Glucose: '197', BloodPressure: '70', SkinThickness: '45', Insulin: '543', BMI: '30.5', DiabetesPedigreeFunction: '0.158', Age: '53', Outcome: '1' },
  { Pregnancies: '8', Glucose: '125', BloodPressure: '96', SkinThickness: '0', Insulin: '0', BMI: '0.0', DiabetesPedigreeFunction: '0.232', Age: '54', Outcome: '1' },
];

function buildDiabetesRows(): Record<string, string>[] {
  const rows = [...DIABETES_FIRST_10_ROWS];
  // Deterministic PRNG so pagination through all 768 rows shows realistic Pima Diabetes records
  let seed = 421337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 10; i < 768; i++) {
    const outcome = nextRand() < 0.349 ? 1 : 0;
    const pregnancies = Math.min(17, Math.floor(nextRand() * (outcome ? 11 : 8)));
    const glucose = Math.min(199, Math.max(44, Math.round((outcome ? 141 : 109) + (nextRand() - 0.5) * 58)));
    const bp = nextRand() < 0.045 ? 0 : Math.min(122, Math.max(38, Math.round(70 + (nextRand() - 0.5) * 32)));
    const skin = nextRand() < 0.29 ? 0 : Math.min(99, Math.max(7, Math.round(28 + (nextRand() - 0.5) * 28)));
    const insulin = nextRand() < 0.48 ? 0 : Math.min(846, Math.max(14, Math.round(130 + nextRand() * 240)));
    const bmi = nextRand() < 0.015 ? 0.0 : Number(Math.min(67.1, Math.max(18.2, (outcome ? 35.1 : 30.3) + (nextRand() - 0.5) * 14)).toFixed(1));
    const dpf = Number(Math.min(2.42, Math.max(0.078, 0.16 + Math.pow(nextRand(), 2) * 1.4)).toFixed(3));
    const age = Math.min(81, Math.max(21, Math.round(21 + Math.pow(nextRand(), 1.6) * 45)));
    rows.push({
      Pregnancies: String(pregnancies),
      Glucose: String(glucose),
      BloodPressure: String(bp),
      SkinThickness: String(skin),
      Insulin: String(insulin),
      BMI: bmi.toFixed(1),
      DiabetesPedigreeFunction: dpf.toFixed(3),
      Age: String(age),
      Outcome: String(outcome),
    });
  }
  return rows;
}

const DIABETES_COLUMNS: DatasetColumn[] = [
  { name: 'Pregnancies', dtype: 'int64', isNumeric: true, missing: 0, mean: '3.85', min: '0', max: '17', uniqueCount: 17, histogram: [8, 10, 7, 5, 4, 2, 1] },
  { name: 'Glucose', dtype: 'int64', isNumeric: true, missing: 0, mean: '120.89', min: '0', max: '199', uniqueCount: 136, histogram: [1, 4, 8, 10, 8, 5, 3] },
  { name: 'BloodPressure', dtype: 'int64', isNumeric: true, missing: 0, mean: '69.11', min: '0', max: '122', uniqueCount: 47, histogram: [2, 4, 9, 10, 7, 3, 1] },
  { name: 'SkinThickness', dtype: 'int64', isNumeric: true, missing: 0, mean: '20.54', min: '0', max: '99', uniqueCount: 51, histogram: [10, 4, 7, 8, 5, 2, 1] },
  { name: 'Insulin', dtype: 'int64', isNumeric: true, missing: 0, mean: '79.80', min: '0', max: '846', uniqueCount: 186, histogram: [10, 6, 4, 2, 2, 1, 1] },
  { name: 'BMI', dtype: 'float64', isNumeric: true, missing: 0, mean: '31.99', min: '0.0', max: '67.1', uniqueCount: 248, histogram: [1, 5, 9, 10, 7, 3, 1] },
  { name: 'DiabetesPedigreeFunction', dtype: 'float64', isNumeric: true, missing: 0, mean: '0.47', min: '0.078', max: '2.42', uniqueCount: 517, histogram: [10, 8, 5, 3, 2, 1, 1] },
  { name: 'Age', dtype: 'int64', isNumeric: true, missing: 0, mean: '33.24', min: '21', max: '81', uniqueCount: 52, histogram: [10, 8, 6, 4, 3, 2, 1] },
  { name: 'Outcome', dtype: 'int64', isNumeric: true, missing: 0, mean: '0.35', min: '0', max: '1', uniqueCount: 2, histogram: [10, 6] },
];

export const DEFAULT_DIABETES_DATASET: ParsedDataset = {
  fileName: 'diabetes.csv',
  rows: buildDiabetesRows(),
  columns: DIABETES_COLUMNS,
  totalRows: 768,
  totalColumns: 9,
  numericCount: 9,
  categoricalCount: 0,
  missingCount: 0,
  duplicateCount: 0,
  inferredTarget: 'Outcome',
};

export const INITIAL_EXPERIMENTS: ExperimentSummary[] = [
  { id: 'exp-1', name: 'pima-diabetes-recall', dataset: 'diabetes.csv', task: 'Classification', status: 'running', bestModel: 'LogisticRegression', metric: 'Recall', score: 0.784, provider: 'OpenAI', llm: 'gpt-4.1', durationSec: 102, duration: '01m 42s', createdOrder: 10, createdAt: 'Today, 09:04' },
  { id: 'exp-2', name: 'housing-outliers-check', dataset: 'california_housing.csv', task: 'Regression', status: 'awaiting_approval', bestModel: '—', metric: 'RMSE', score: null, provider: 'OpenAI', llm: 'gpt-4.1', durationSec: 9, duration: '00m 09s', createdOrder: 9, createdAt: 'Today, 08:51' },
  { id: 'exp-3', name: 'pima-diabetes', dataset: 'diabetes.csv', task: 'Classification', status: 'completed', bestModel: 'LogisticRegression (L2)', metric: 'Recall', score: 0.831, provider: 'OpenAI', llm: 'gpt-4.1', durationSec: 198, duration: '03m 18s', createdOrder: 8, createdAt: 'Yesterday, 18:22' },
  { id: 'exp-4', name: 'titanic-survival', dataset: 'titanic.csv', task: 'Classification', status: 'completed', bestModel: 'LightGBMClassifier', metric: 'ROC-AUC', score: 0.842, provider: 'OpenRouter', llm: 'claude-3.7-sonnet', durationSec: 254, duration: '04m 14s', createdOrder: 7, createdAt: 'Yesterday, 14:10' },
  { id: 'exp-5', name: 'ames-housing-price', dataset: 'housing_train.csv', task: 'Regression', status: 'completed', bestModel: 'XGBRegressor', metric: 'R²', score: 0.912, provider: 'Groq', llm: 'llama-3.3-70b', durationSec: 165, duration: '02m 45s', createdOrder: 6, createdAt: 'Dec 09, 16:40' },
  { id: 'exp-6', name: 'palmer-penguins-species', dataset: 'penguins.csv', task: 'Classification', status: 'completed', bestModel: 'RandomForestClassifier', metric: 'F1-Macro', score: 0.985, provider: 'Ollama', llm: 'qwen2.5-coder:14b', durationSec: 118, duration: '01m 58s', createdOrder: 5, createdAt: 'Dec 09, 11:15' },
  { id: 'exp-7', name: 'titanic-baseline-local', dataset: 'titanic.csv', task: 'Classification', status: 'failed', bestModel: '—', metric: 'Accuracy', score: null, provider: 'Ollama', llm: 'llama3.1:8b', durationSec: 47, duration: '00m 47s', createdOrder: 4, createdAt: 'Dec 08, 19:05' },
  { id: 'exp-8', name: 'housing-median-value', dataset: 'california_housing.csv', task: 'Regression', status: 'completed', bestModel: 'HistGradientBoosting', metric: 'R²', score: 0.838, provider: 'OpenRouter', llm: 'deepseek-r1', durationSec: 312, duration: '05m 12s', createdOrder: 3, createdAt: 'Dec 08, 13:30' },
  { id: 'exp-9', name: 'penguins-ablation', dataset: 'penguins.csv', task: 'Classification', status: 'cancelled', bestModel: 'LogisticRegression', metric: 'F1-Macro', score: 0.941, provider: 'Groq', llm: 'mixtral-8x7b', durationSec: 64, duration: '01m 04s', createdOrder: 2, createdAt: 'Dec 07, 17:48' },
  { id: 'exp-10', name: 'pima-feature-sweep', dataset: 'diabetes.csv', task: 'Classification', status: 'completed', bestModel: 'GradientBoosting', metric: 'Recall', score: 0.806, provider: 'OpenAI', llm: 'gpt-4o-mini', durationSec: 210, duration: '03m 30s', createdOrder: 1, createdAt: 'Dec 07, 10:12' },
];

export const ACTIVE_RUNNING_CODE = `# Iter 2 — Interpretable Logistic Regression Pipeline (Stratified 5-Fold CV)
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_validate
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ZERO_AS_MISSING = ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"]

df = pd.read_csv("diabetes.csv")
X = df.drop(columns=["Outcome"])
y = df["Outcome"]

X[ZERO_AS_MISSING] = X[ZERO_AS_MISSING].replace(0, np.nan)

preprocessor = ColumnTransformer(
    transformers=[
        ("num", Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]), X.columns.tolist())
    ]
)

model = Pipeline([
    ("prep", preprocessor),
    ("clf", LogisticRegression(C=0.5, class_weight="balanced", max_iter=1000, random_state=42)),
])

cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
scores = cross_validate(model, X, y, cv=cv, scoring=["recall", "roc_auc"])
print(f"CV Recall: {scores['test_recall'].mean():.3f}")`;

export const DEFAULT_ACTIVE_RUNNING: ActiveExperimentDetail = {
  id: 'exp-1',
  name: 'pima-diabetes',
  status: 'running',
  statusLabel: 'Running · Iteration 2',
  currentIteration: 2,
  maxIterations: 5,
  elapsedTime: '01m 42s',
  llmCalls: 14,
  bestCvScore: '0.784',
  metricLabel: 'Recall',
  timelineHeaderRight: 'Conditional graph · 10 steps',
  iterationGroups: [
    {
      iteration: 1,
      label: 'ITERATION 1',
      statusText: 'Failed at execution · Re-routed',
      statusTone: 'err',
      steps: [
        { id: 's1', name: 'Analyst', iteration: 1, status: 'completed', duration: '4.2s', summary: 'Target Outcome · Binary classification · Recall' },
        { id: 's2', name: 'Validator', iteration: 1, status: 'completed', duration: '1.8s', summary: 'Schema verified · 768 rows · 0 leakage flags' },
        { id: 's3', name: 'Coder', iteration: 1, status: 'completed', duration: '6.4s', summary: 'Generated baseline LogisticRegression + LightGBM' },
        { id: 's4', name: 'Dependency Setup', iteration: 1, status: 'skipped', duration: '0.0s', summary: 'Packages satisfied in .venv (scikit-learn, lightgbm)' },
        { id: 's5', name: 'Code Execution', iteration: 1, status: 'failed', duration: '3.1s', summary: 'ConvergenceWarning + NaN recall on unscaled fold 3' },
        { id: 's6', name: 'Diagnose', iteration: 1, status: 'completed', duration: '2.9s', summary: 'Added StandardScaler + zero-imputation fix', routeBadge: 'Routed → Coder (Iter 2)' },
      ],
    },
    {
      iteration: 2,
      label: 'ITERATION 2',
      statusText: 'Active branch',
      statusTone: 'accent',
      steps: [
        { id: 's7', name: 'Coder', iteration: 2, status: 'completed', duration: '5.7s', summary: 'Patched pipeline with StratifiedKFold(5) + scaler' },
        { id: 's8', name: 'Code Execution', iteration: 2, status: 'completed', duration: '11.4s', summary: '5-fold CV Recall: 0.784 · ROC-AUC: 0.831' },
        { id: 's9', name: 'Improve', iteration: 2, status: 'running', duration: '14.2s', summary: 'Evaluating class_weight & Glucose/BMI interaction' },
        { id: 's10', name: 'Finalize', iteration: 2, status: 'pending', duration: '—', summary: 'Export best model & evaluation report' },
      ],
    },
  ],
  activityEvents: [
    { id: 'a1', time: '09:04:12', agent: 'Analyst', iteration: 1, event: 'Inferred binary classification on Outcome; selected Recall as primary metric.', duration: '4.2s' },
    { id: 'a2', time: '09:04:18', agent: 'Validator', iteration: 1, event: 'Verified 768 rows × 9 cols; flagged biological zeros in Insulin, Glucose.', duration: '1.8s' },
    { id: 'a3', time: '09:04:25', agent: 'Coder', iteration: 1, event: 'Wrote baseline train_pima_iter1.py (LogisticRegression + LightGBM).', duration: '6.4s' },
    { id: 'a4', time: '09:04:28', agent: 'Code Execution', iteration: 1, event: 'Failed: LogisticRegression failed to converge on unscaled features (fold 3).', duration: '3.1s', tone: 'err' },
    { id: 'a5', time: '09:04:31', agent: 'Diagnose', iteration: 1, event: 'Routed back to Coder (Iter 2) with StandardScaler + median zero-imputation.', duration: '2.9s' },
    { id: 'a6', time: '09:04:49', agent: 'Code Execution', iteration: 2, event: 'Completed 5-fold StratifiedCV: Recall 0.784, Precision 0.712, ROC-AUC 0.831.', duration: '11.4s', tone: 'ok' },
    { id: 'a7', time: '09:05:03', agent: 'Improve', iteration: 2, event: 'Running hyperparameter sweep on C and class_weight={0:1, 1:1.8}.', duration: '14.2s…', tone: 'accent' },
  ],
  terminalLogs: [
    { id: 't1', timestamp: '09:04:10.012', level: '[INFO]', message: 'Initializing experiment pima-diabetes (provider=openai, model=gpt-4.1)' },
    { id: 't2', timestamp: '09:04:12.104', level: '[INFO]', message: '[Analyst] Loaded diabetes.csv (768 rows, 9 columns). Inferred target=Outcome, metric=recall.' },
    { id: 't3', timestamp: '09:04:16.440', level: '[INFO]', message: '[Validator] Schema check passed. Class balance: 500 negative (65.1%), 268 positive (34.9%).' },
    { id: 't4', timestamp: '09:04:18.215', level: '[WARN]', message: '[Validator] Detected zero values in physiological columns: Insulin(374), SkinThickness(227), Glucose(5).' },
    { id: 't5', timestamp: '09:04:24.801', level: '[INFO]', message: '[Coder:1] Generated pipeline script artifacts/train_pima_iter1.py' },
    { id: 't6', timestamp: '09:04:24.832', level: '[INFO]', message: '[Dependency] Skipped: scikit-learn==1.5.2, lightgbm==4.5.0, pandas==2.2.3 already installed.' },
    { id: 't7', timestamp: '09:04:27.910', level: '[ERROR]', message: '[Exec:1] ConvergenceWarning: lbfgs failed to converge (status=1). Fold 3 recall=NaN due to zero-division.' },
    { id: 't8', timestamp: '09:04:30.844', level: '[INFO]', message: '[Diagnose:1] Root cause: unscaled features + missing zero-imputation. Routing → Coder (Iter 2).' },
    { id: 't9', timestamp: '09:04:36.512', level: '[INFO]', message: '[Coder:2] Updated artifacts/train_pima_iter2.py with SimpleImputer(median) + StandardScaler.' },
    { id: 't10', timestamp: '09:04:41.003', level: '[INFO]', message: '[Exec:2] Fold 1/5 — recall: 0.778, roc_auc: 0.824' },
    { id: 't11', timestamp: '09:04:43.118', level: '[INFO]', message: '[Exec:2] Fold 2/5 — recall: 0.796, roc_auc: 0.841' },
    { id: 't12', timestamp: '09:04:45.290', level: '[INFO]', message: '[Exec:2] Fold 3/5 — recall: 0.774, roc_auc: 0.819' },
    { id: 't13', timestamp: '09:04:47.412', level: '[INFO]', message: '[Exec:2] Fold 4/5 — recall: 0.792, roc_auc: 0.838' },
    { id: 't14', timestamp: '09:04:49.554', level: '[OK]', message: '[Exec:2] Mean 5-fold CV Recall = 0.784 (±0.009) · New best model saved.' },
    { id: 't15', timestamp: '09:05:03.120', level: '[RUN]', message: '[Improve:2] Testing interpretable interaction term Glucose*BMI and class_weight={0: 1.0, 1: 1.8}...' },
  ],
  codeFileName: 'train_pima_iter2.py',
  generatedCode: ACTIVE_RUNNING_CODE,
  projectPlan: {
    inferredTask: 'Binary Classification',
    targetColumn: 'Outcome',
    primaryMetric: 'Recall (positive=1)',
    secondaryMetric: 'ROC-AUC',
    validation: 'StratifiedKFold (k=5)',
    preprocessing: [
      'Replace impossible physiological zeros with NaN across 5 clinical columns.',
      'Fit SimpleImputer(median) inside CV folds to prevent leakage.',
      'Apply StandardScaler for linear interpretability.',
    ],
    candidateModels: [
      { name: 'LogisticRegression', status: '0.784', statusTone: 'ok', description: 'L2 penalty · balanced weights · current best', isBest: true },
      { name: 'DecisionTree', status: 'Queued', statusTone: 'secondary', description: 'max_depth=4 · explicit clinical rules' },
      { name: 'LightGBM', status: 'Queued', statusTone: 'secondary', description: 'SHAP-explained shallow trees (num_leaves=15)' },
    ],
  },
};

export const DEFAULT_ACTIVE_PAUSED: ActiveExperimentDetail = {
  id: 'exp-2',
  name: 'pima-diabetes',
  status: 'awaiting_approval',
  statusLabel: 'Paused · Awaiting approval',
  currentIteration: 1,
  maxIterations: 5,
  elapsedTime: '00m 09s',
  llmCalls: 2,
  bestCvScore: '—',
  metricLabel: 'Recall',
  timelineHeaderRight: 'Blocked at Validator',
  iterationGroups: [
    {
      iteration: 1,
      label: 'ITERATION 1',
      statusText: 'Awaiting human input',
      statusTone: 'warn',
      steps: [
        { id: 'p1', name: 'Analyst', iteration: 1, status: 'completed', duration: '4.1s', summary: 'Target Outcome · Binary classification · Recall' },
        { id: 'p2', name: 'Validator', iteration: 1, status: 'paused', duration: '5.2s', summary: '49 outliers detected across 3 columns' },
        { id: 'p3', name: 'Coder', iteration: 1, status: 'pending', duration: '', summary: 'Awaiting dataset row decision' },
        { id: 'p4', name: 'Dependency Setup', iteration: 1, status: 'pending', duration: '' },
        { id: 'p5', name: 'Code Execution', iteration: 1, status: 'pending', duration: '' },
        { id: 'p6', name: 'Diagnose', iteration: 1, status: 'pending', duration: '' },
        { id: 'p7', name: 'Improve', iteration: 1, status: 'pending', duration: '' },
        { id: 'p8', name: 'Finalize', iteration: 1, status: 'pending', duration: '' },
      ],
    },
  ],
  activityEvents: [
    { id: 'pa1', time: '09:04:12', agent: 'Analyst', iteration: 1, event: 'Inferred binary classification on Outcome; metric Recall.', duration: '4.1s' },
    { id: 'pa2', time: '09:04:17', agent: 'Validator', iteration: 1, event: 'Paused execution: 49 statistical outliers detected; awaiting user approval.', duration: '5.2s', tone: 'warn' },
  ],
  terminalLogs: [
    { id: 'pt1', timestamp: '09:04:10.012', level: '[INFO]', message: 'Initializing experiment pima-diabetes (provider=openai, model=gpt-4.1)' },
    { id: 'pt2', timestamp: '09:04:12.104', level: '[INFO]', message: '[Analyst] Loaded diabetes.csv (768 rows, 9 columns). Inferred target=Outcome, metric=recall.' },
    { id: 'pt3', timestamp: '09:04:15.882', level: '[INFO]', message: '[Validator] Running IQR (1.5×) and Z-score (>3.0) outlier checks on numeric features...' },
    { id: 'pt4', timestamp: '09:04:16.904', level: '[WARN]', message: '[Validator] Outlier counts: Insulin=34 (>318.0), SkinThickness=9 (>61.5), BMI=6 (>50.2).' },
    { id: 'pt5', timestamp: '09:04:17.210', level: '[PAUSE]', message: '[Validator] Graph paused at human_approval_gate(outliers). Waiting for Keep or Remove decision.' },
  ],
  codeFileName: 'train_pima_iter1.py',
  generatedCode: '# Code generation is queued behind Validator human_approval_gate(outliers).',
  projectPlan: {
    inferredTask: 'Binary Classification',
    targetColumn: 'Outcome',
    primaryMetric: 'Recall (5-fold StratifiedCV)',
    validation: 'StratifiedKFold (k=5)',
    preprocessing: [
      'Waiting for Validator outlier approval gate before finalizing row retention.',
    ],
    candidateModels: [
      { name: 'LogisticRegression', status: 'Queued', statusTone: 'secondary', description: 'Baseline linear classifier' },
      { name: 'DecisionTree', status: 'Queued', statusTone: 'secondary', description: 'Interpretable clinical decision rules' },
      { name: 'LightGBM', status: 'Queued', statusTone: 'secondary', description: 'Shallow gradient boosted trees' },
    ],
  },
  outlierApproval: {
    flaggedRows: 49,
    totalRows: 768,
    retainedRows: 719,
    flaggedPercent: '6.4%',
    description:
      'Validator detected extreme values that may skew linear model coefficients and scaling. Choose whether to drop flagged rows before code generation.',
    columns: [
      { column: 'Insulin', outliers: 34, threshold: '> 318.0 (IQR 1.5×)', maxObserved: '846.0' },
      { column: 'SkinThickness', outliers: 9, threshold: '> 61.5 (IQR 1.5×)', maxObserved: '99.0' },
      { column: 'BMI', outliers: 6, threshold: '> 50.2 (Z-score > 3.0)', maxObserved: '67.1' },
    ],
  },
};

export const BEST_MODEL_CODE = `# best_model.py — Iter 4 (CV Recall: 0.831, Held-out Test Recall: 0.818)
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ZERO_AS_MISSING = ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"]

df = pd.read_csv("diabetes.csv")
X = df.drop(columns=["Outcome"])
y = df["Outcome"]
X[ZERO_AS_MISSING] = X[ZERO_AS_MISSING].replace(0, np.nan)

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)

pipeline = Pipeline([
    ("prep", ColumnTransformer([("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("scl", StandardScaler())]), X.columns.tolist())])),
    ("clf", LogisticRegression(C=0.35, class_weight={0: 1.0, 1: 1.8}, max_iter=1000, random_state=42)),
])
pipeline.fit(X_train, y_train)
joblib.dump(pipeline, "trained_model.joblib")`;

export const DEFAULT_RESULTS_DETAIL: ExperimentResultsDetail = {
  id: 'exp-3',
  name: 'pima-diabetes',
  dataset: 'diabetes.csv',
  task: 'Classification',
  targetColumn: 'Outcome',
  primaryMetric: 'Recall',
  targetScore: 0.82,
  targetReached: true,
  bestModel: 'LogisticRegression (L2)',
  bestCvScore: '0.831',
  heldOutTestScore: '0.818',
  totalDuration: '03m 18s',
  iterationsCompleted: 4,
  maxIterations: 5,
  llmCalls: 26,
  cvSplitLabel: 'CV = 5-fold Stratified · Test = 20% held-out (n=154)',
  testSplitLabel: 'n = 154',
  modelComparison: [
    { model: 'LogisticRegression (L2)', iter: 4, cvScore: '0.831', cvStatus: 'ok', testScore: '0.818', secondaryScore: '0.854', isBest: true },
    { model: 'LightGBM (num_leaves=15)', iter: 3, cvScore: '0.812', cvStatus: 'default', testScore: '0.794', secondaryScore: '0.841' },
    { model: 'DecisionTree (max_depth=4)', iter: 2, cvScore: '0.784', cvStatus: 'default', testScore: 'Not run', secondaryScore: '—' },
    { model: 'LogisticRegression (baseline)', iter: 1, cvScore: 'Failed', cvStatus: 'err', testScore: '—', secondaryScore: '—' },
  ],
  iterationCurve: [
    { iteration: 1, score: 0.715 },
    { iteration: 2, score: 0.784 },
    { iteration: 3, score: 0.812 },
    { iteration: 4, score: 0.831 },
  ],
  classificationEval: {
    testSampleCount: 154,
    metrics: [
      { label: 'Recall (primary)', value: '0.818', note: '(CV: 0.831)', highlight: true },
      { label: 'Precision', value: '0.746' },
      { label: 'F1 Score', value: '0.780' },
      { label: 'ROC-AUC', value: '0.854' },
      { label: 'PR-AUC', value: '0.792' },
    ],
    confusionMatrix: { tn: 84, fp: 16, fn: 10, tp: 44 },
    coefficients: [
      { feature: 'Glucose', value: '+0.94', positive: true },
      { feature: 'BMI', value: '+0.62', positive: true },
      { feature: 'Age', value: '+0.41', positive: true },
      { feature: 'DiabetesPedigreeFunction', value: '+0.33', positive: true },
      { feature: 'Pregnancies', value: '+0.24', positive: true },
    ],
  },
  regressionEval: {
    metrics: [
      { label: 'RMSE (primary)', value: '0.342', note: '(CV: 0.329)', highlight: true },
      { label: 'MAE', value: '0.268' },
      { label: 'R² Score', value: '0.794' },
      { label: 'MAPE', value: '11.4%' },
    ],
    residuals: [
      { label: 'Mean residual', value: '-0.012' },
      { label: 'Residual std dev', value: '0.341' },
      { label: '95th pct |error|', value: '0.614' },
      { label: 'Max |error|', value: '0.982', warn: true },
    ],
  },
  codeFileName: 'best_model.py',
  generatedCode: BEST_MODEL_CODE,
  projectPlan: {
    task: 'Binary Classification',
    target: 'Outcome',
    metric: 'Recall (≥ 0.820)',
    split: '80/20 Stratified + 5-fold CV',
    preprocessingSummary:
      'Zero-to-NaN replacement on 5 clinical features, fold-isolated SimpleImputer(median), and StandardScaler.',
  },
  finalReportParagraphs: [
    'IteraML completed pima-diabetes in 4 improvement iterations (3m 18s, 26 LLM calls). Target CV Recall (≥ 0.820) was reached at Iteration 4 with LogisticRegression (L2) achieving 0.831 5-fold CV Recall and 0.818 held-out Test Recall.',
    'Iteration 1 failed due to unscaled features; Diagnose routed to Coder to introduce median zero-imputation and standardization. Subsequent tuning of C=0.35 and class_weight={0:1.0, 1:1.8} outperformed shallow LightGBM while preserving full coefficient interpretability.',
  ],
  artifacts: [
    {
      filename: 'best_model.py',
      description: 'Reproducible training & inference script',
      size: '3.4 KB',
      content: BEST_MODEL_CODE,
    },
    {
      filename: 'trained_model.joblib',
      description: 'Available · Serialized scikit-learn pipeline',
      size: '18.2 KB',
      available: true,
      content: '# Serialized scikit-learn LogisticRegression(C=0.35) pipeline placeholder export from IteraML frontend.',
    },
    {
      filename: 'evaluation_report.json',
      description: 'CV & held-out test metrics, confusion matrix',
      size: '6.1 KB',
      content: JSON.stringify(
        {
          experiment: 'pima-diabetes',
          best_model: 'LogisticRegression (L2)',
          cv_recall: 0.831,
          test_recall: 0.818,
          precision: 0.746,
          f1_score: 0.78,
          roc_auc: 0.854,
          pr_auc: 0.792,
          confusion_matrix: { tn: 84, fp: 16, fn: 10, tp: 44 },
        },
        null,
        2
      ),
    },
    {
      filename: 'project_plan.json',
      description: 'Inferred task, target & preprocessing spec',
      size: '2.4 KB',
      content: JSON.stringify(
        {
          task: 'Binary Classification',
          target_column: 'Outcome',
          primary_metric: 'recall',
          target_score: 0.82,
          validation: '80/20 Stratified + 5-fold CV',
          zero_as_missing: ['Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI'],
        },
        null,
        2
      ),
    },
  ],
};

export const DEFAULT_SETTINGS: AppSettings = {
  providers: {
    ollama: {
      id: 'ollama',
      name: 'Ollama',
      status: 'not_configured',
      statusText: 'Not configured',
      serverUrl: 'http://localhost:11434',
      defaultModel: 'qwen2.5-coder:14b',
      availableModels: ['qwen2.5-coder:14b', 'llama3.1:8b', 'deepseek-r1:14b'],
    },
    openai: {
      id: 'openai',
      name: 'OpenAI',
      status: 'not_configured',
      statusText: 'Not configured',
      apiKey: '',
      defaultModel: 'gpt-4.1',
      availableModels: ['gpt-4.1', 'gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    },
    groq: {
      id: 'groq',
      name: 'Groq',
      status: 'not_configured',
      statusText: 'Not configured',
      apiKey: '',
      defaultModel: 'llama-3.3-70b',
      availableModels: ['llama-3.3-70b-versatile', 'mixtral-8x7b-32768', 'gemma2-9b-it'],
    },
    openrouter: {
      id: 'openrouter',
      name: 'OpenRouter',
      status: 'not_configured',
      statusText: 'Not configured',
      apiKey: '',
      defaultModel: 'anthropic/claude-3.7-sonnet',
      availableModels: [
        'anthropic/claude-3.7-sonnet',
        'deepseek/deepseek-r1',
        'google/gemini-2.5-pro',
      ],
    },
  },
  defaults: {
    provider: 'openai',
    model: 'gpt-4.1',
    maxIterations: 5,
    executionTimeout: 300,
    evaluationMetric: 'auto',
    humanApprovalOutliers: true,
  },
  environment: {
    dockerStatus: 'Available · Docker 27.3.1 (rootless)',
    pythonVersion: '3.11.10 (.venv)',
    resourceLimits: '4 vCPU · 8.0 GB RAM',
    healthStatus: 'Healthy · Network-isolated',
  },
  appearance: {
    theme: 'dark',
    density: 'compact',
  },
};
