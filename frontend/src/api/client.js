const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  let response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch {
    throw new Error(
      'Unable to reach the CodeDNA API server. Confirm FastAPI is running on 127.0.0.1:8000.'
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const detail =
      (data && typeof data.detail === 'string' && data.detail) ||
      (data && Array.isArray(data.detail) && data.detail[0]?.msg) ||
      `Request failed with status ${response.status}.`;
    const err = new Error(detail);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export function checkHealth(signal) {
  return request('/api/health', { method: 'GET', signal });
}

export function analyzeCode({
  code,
  filename = null,
  model_id = 'decision_tree',
  threshold = 0.5,
}) {
  return request('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({ code, filename, model_id, threshold }),
  });
}

export function compareCode({ before, after, before_filename = null, after_filename = null }) {
  return request('/api/compare', {
    method: 'POST',
    body: JSON.stringify({ before, after, before_filename, after_filename }),
  });
}

export function fetchEvaluation(signal) {
  return request('/api/evaluation', { method: 'GET', signal });
}

export function fetchModels(signal) {
  return request('/api/evaluation/models', { method: 'GET', signal });
}

export function fetchHoldoutExamples(signal) {
  return request('/api/evaluation/examples', { method: 'GET', signal });
}

export function predictOfflineMetrics(
  features,
  { model_id = 'decision_tree', threshold = 0.5 } = {}
) {
  return request('/api/evaluation/predict', {
    method: 'POST',
    body: JSON.stringify({ features, model_id, threshold }),
  });
}

export function fetchReferenceExplanation(
  features,
  { model_id = 'decision_tree', threshold = 0.5 } = {}
) {
  return request('/api/evaluation/explain', {
    method: 'POST',
    body: JSON.stringify({ features, model_id, threshold }),
  });
}

export const INPUT_BYTE_LIMIT = 102400;
export const INPUT_LINE_LIMIT = 5000;
