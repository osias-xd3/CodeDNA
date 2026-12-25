import { INPUT_BYTE_LIMIT } from '../api/client.js';

const encoder = new TextEncoder();

export function utf8ByteLength(text) {
  return encoder.encode(text || '').length;
}

export function physicalLineCount(text) {
  if (!text) return 0;
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  if (normalized.endsWith('\n')) lines.pop();
  return lines.length;
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

export function formatMetric(value, digits = 4) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return Number(value).toFixed(digits);
}

export function formatSignedDelta(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const num = Number(value);
  const formatted = digits > 0 ? num.toFixed(digits) : String(num);
  if (num > 0) return `+${formatted}`;
  return formatted;
}

export function readPythonFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file selected.'));
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.py') && !lower.endsWith('.py.txt')) {
      reject(new Error('Select a .py source file (or .py.txt sample).'));
      return;
    }
    if (file.size > INPUT_BYTE_LIMIT) {
      reject(new Error(`File exceeds the 100 KiB limit (${formatBytes(file.size)}).`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const decoder = new TextDecoder('utf-8', { fatal: true });
        const text = decoder.decode(reader.result);
        const bytes = utf8ByteLength(text);
        if (bytes > INPUT_BYTE_LIMIT) {
          reject(new Error(`File exceeds the 100 KiB UTF-8 limit (${formatBytes(bytes)}).`));
          return;
        }
        resolve({ filename: file.name, code: text });
      } catch {
        reject(new Error('File must be valid UTF-8 text.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsArrayBuffer(file);
  });
}

export function maxComplexity(functions) {
  if (!Array.isArray(functions) || functions.length === 0) return null;
  const values = functions
    .map((fn) => fn.cyclomatic_complexity)
    .filter((v) => typeof v === 'number' && Number.isFinite(v));
  return values.length > 0 ? Math.max(...values) : null;
}

export function sumConfusionMatrices(folds) {
  if (!Array.isArray(folds) || folds.length === 0) return null;
  const total = [
    [0, 0],
    [0, 0],
  ];
  for (const fold of folds) {
    const m = fold?.confusion_matrix;
    if (!Array.isArray(m) || m.length !== 2) return null;
    total[0][0] += Number(m[0][0] || 0);
    total[0][1] += Number(m[0][1] || 0);
    total[1][0] += Number(m[1][0] || 0);
    total[1][1] += Number(m[1][1] || 0);
  }
  return total;
}

export function classDistributionFromMatrix(matrix) {
  if (!Array.isArray(matrix) || matrix.length !== 2) return null;
  const negative = Number(matrix[0][0] || 0) + Number(matrix[0][1] || 0);
  const positive = Number(matrix[1][0] || 0) + Number(matrix[1][1] || 0);
  const total = negative + positive;
  return { negative, positive, total };
}
