import { buildSeedData } from '../../shared/seedData.js';

const KEYS = {
  deviceId: 'medicheck_device_id',
  history: 'medicheck_history_v1',
  offlineDb: 'medicheck_offline_db_v1',
  lang: 'medicheck_lang',
  voiceFirst: 'medicheck_voice_first',
  demoMode: 'medicheck_demo_mode',
  inspectorToken: 'medicheck_inspector_token',
  pendingReview: 'medicheck_pending_review',
  lastResult: 'medicheck_last_result',
};

export function getDeviceId() {
  let id = localStorage.getItem(KEYS.deviceId);
  if (!id) {
    id = 'dev-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem(KEYS.deviceId, id);
  }
  return id;
}

export function getOfflineDb() {
  try {
    const raw = localStorage.getItem(KEYS.offlineDb);
    if (raw) return JSON.parse(raw);
  } catch {
    // rebuild below
  }
  const seed = buildSeedData();
  localStorage.setItem(KEYS.offlineDb, JSON.stringify(seed));
  return seed;
}

export function saveOfflineDb(db) {
  try {
    localStorage.setItem(KEYS.offlineDb, JSON.stringify(db));
  } catch {
    // ignore quota issues
  }
}

export function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.history) || '[]');
  } catch {
    return [];
  }
}

export function addHistoryItem(item) {
  const list = getHistory();
  const entry = {
    id: 'scan-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    createdAt: new Date().toISOString(),
    ...item,
  };
  const next = [entry, ...list].slice(0, 100);
  localStorage.setItem(KEYS.history, JSON.stringify(next));
  return entry;
}

export function clearHistory() {
  localStorage.removeItem(KEYS.history);
}

export function getPref(key, fallback) {
  const v = localStorage.getItem(KEYS[key] || key);
  if (v === null) return fallback;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}

export function setPref(key, value) {
  localStorage.setItem(KEYS[key] || key, String(value));
}

export function savePendingReview(data) {
  try {
    sessionStorage.setItem(KEYS.pendingReview, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function loadPendingReview() {
  try {
    const raw = sessionStorage.getItem(KEYS.pendingReview);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLastResult(data) {
  try {
    sessionStorage.setItem(KEYS.lastResult, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function loadLastResult() {
  try {
    const raw = sessionStorage.getItem(KEYS.lastResult);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const STORAGE_KEYS = KEYS;
