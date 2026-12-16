import type { ColumnDtype, DatasetColumn, ParsedDataset } from '../types/iteraml';

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const cleanText = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r' && nextChar === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
        i++;
      } else if (char === '\n' || char === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function isMissingValue(val: string | undefined): boolean {
  if (val === undefined) return true;
  const trimmed = val.trim().toLowerCase();
  return trimmed === '' || trimmed === 'na' || trimmed === 'nan' || trimmed === 'null' || trimmed === 'none';
}

function computeHistogram(values: number[], binsCount: number): number[] {
  if (values.length === 0) return Array(binsCount).fill(1);
  const min = Math.min(...values);
  const max = Math.max(...values);

  if (min === max) {
    return Array.from({ length: binsCount }, (_, idx) => (idx === Math.floor(binsCount / 2) ? 10 : 1));
  }

  const bins = Array(binsCount).fill(0);
  const span = max - min;

  for (const val of values) {
    let binIdx = Math.floor(((val - min) / span) * binsCount);
    if (binIdx >= binsCount) binIdx = binsCount - 1;
    if (binIdx < 0) binIdx = 0;
    bins[binIdx]++;
  }

  const maxCount = Math.max(...bins, 1);
  return bins.map((count) => Math.max(1, Math.round((count / maxCount) * 10)));
}

function computeCategoricalHistogram(values: string[]): number[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const sorted = Array.from(counts.values())
    .sort((a, b) => b - a)
    .slice(0, 7);
  if (sorted.length === 0) return [1, 1, 1, 1, 1, 1, 1];
  const maxCount = Math.max(...sorted, 1);
  const normalized = sorted.map((c) => Math.max(1, Math.round((c / maxCount) * 10)));
  while (normalized.length < 7 && sorted.length > 2) {
    normalized.push(1);
  }
  return normalized;
}

function inferTargetColumn(columns: DatasetColumn[]): string | null {
  if (columns.length === 0) return null;
  const preferredNames = [
    'outcome',
    'target',
    'label',
    'class',
    'y',
    'survived',
    'species',
    'price',
    'median_house_value',
    'saleprice',
  ];
  for (const pref of preferredNames) {
    const match = columns.find((c) => c.name.toLowerCase() === pref);
    if (match) return match.name;
  }
  return columns[columns.length - 1].name;
}

export function parseCsvContent(text: string, fileName: string): ParsedDataset {
  const rawRows = parseCsvLines(text);
  if (rawRows.length === 0) {
    throw new Error('The selected CSV file is empty.');
  }

  const rawHeaders = rawRows[0];
  const headers = rawHeaders.map((h, idx) => (h.trim() ? h.trim() : `column_${idx + 1}`));
  const dataRows = rawRows.slice(1);

  if (dataRows.length === 0) {
    throw new Error('The CSV file contains headers but no data rows.');
  }

  const rowObjects: Record<string, string>[] = [];
  const rowSignatures = new Set<string>();
  let duplicateCount = 0;
  let totalMissing = 0;

  for (const raw of dataRows) {
    const obj: Record<string, string> = {};
    const signatureParts: string[] = [];
    for (let c = 0; c < headers.length; c++) {
      const val = raw[c] ?? '';
      obj[headers[c]] = val;
      signatureParts.push(val);
    }
    const sig = signatureParts.join('\u0001');
    if (rowSignatures.has(sig)) {
      duplicateCount++;
    } else {
      rowSignatures.add(sig);
    }
    rowObjects.push(obj);
  }

  const columns: DatasetColumn[] = headers.map((header) => {
    const rawVals: string[] = [];
    let missing = 0;

    for (const row of rowObjects) {
      const cell = row[header];
      if (isMissingValue(cell)) {
        missing++;
      } else {
        rawVals.push(cell.trim());
      }
    }
    totalMissing += missing;

    const uniqueValues = new Set(rawVals);
    let allNumbers = rawVals.length > 0;
    let hasDecimal = false;
    const numericVals: number[] = [];

    for (const val of rawVals) {
      const num = Number(val);
      if (Number.isNaN(num) || !Number.isFinite(num)) {
        allNumbers = false;
        break;
      }
      if (val.includes('.') || !Number.isInteger(num)) {
        hasDecimal = true;
      }
      numericVals.push(num);
    }

    let dtype: ColumnDtype = 'object';
    if (allNumbers) {
      dtype = hasDecimal ? 'float64' : 'int64';
    } else if (
      rawVals.length > 0 &&
      rawVals.every((v) => ['true', 'false', '0', '1'].includes(v.toLowerCase()))
    ) {
      dtype = 'bool';
    }

    const isNumeric = dtype === 'int64' || dtype === 'float64';

    let mean: string | null = null;
    let min: string | null = null;
    let max: string | null = null;
    let histogram: number[];

    if (isNumeric && numericVals.length > 0) {
      const sum = numericVals.reduce((acc, v) => acc + v, 0);
      const meanVal = sum / numericVals.length;
      const minVal = Math.min(...numericVals);
      const maxVal = Math.max(...numericVals);
      mean = meanVal.toFixed(2);
      min = dtype === 'float64' ? String(Number(minVal.toFixed(3))) : String(minVal);
      max = dtype === 'float64' ? String(Number(maxVal.toFixed(3))) : String(maxVal);
      histogram =
        uniqueValues.size === 2
          ? computeHistogram(numericVals, 2)
          : computeHistogram(numericVals, 7);
    } else {
      histogram = computeCategoricalHistogram(rawVals);
    }

    return {
      name: header,
      dtype,
      isNumeric,
      missing,
      mean,
      min,
      max,
      uniqueCount: uniqueValues.size,
      histogram,
    };
  });

  const numericCount = columns.filter((c) => c.isNumeric).length;
  const categoricalCount = columns.length - numericCount;

  return {
    fileName,
    rows: rowObjects,
    columns,
    totalRows: rowObjects.length,
    totalColumns: columns.length,
    numericCount,
    categoricalCount,
    missingCount: totalMissing,
    duplicateCount,
    inferredTarget: inferTargetColumn(columns),
  };
}
