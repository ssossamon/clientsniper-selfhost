// Local persistence (this browser only): campaigns, prospects, settings, license.
const ws = () => { try { return localStorage.getItem("csn.ws") || "main"; } catch { return "main"; } };
const k = (key) => (ws() === "main" ? "csn." : `csn.ws.${ws()}.`) + key;
// Parsed values are reused while the stored text is unchanged, so big contact lists aren't re-parsed on every read.
const cache = new Map();
export const get = (key, d) => {
  try {
    const kk = k(key); const raw = localStorage.getItem(kk); if (raw === null) return d;
    const c = cache.get(kk); if (c && c.raw === raw) return c.val ?? d;
    const v = JSON.parse(raw); cache.set(kk, { raw, val: v }); return v ?? d;
  } catch { return d; }
};
export const set = (key, v) => {
  const kk = k(key);
  try { const raw = JSON.stringify(v); localStorage.setItem(kk, raw); cache.set(kk, { raw, val: v }); }
  catch (e) { cache.delete(kk); throw new Error("Browser storage is full — export a backup and delete old contacts."); }
};
export const workspace = ws;
export const setWorkspace = (id) => localStorage.setItem("csn.ws", id || "main");
export const gget = (key, d) => { try { return JSON.parse(localStorage.getItem("csn.g." + key)) ?? d; } catch { return d; } };
export const gset = (key, v) => { try { localStorage.setItem("csn.g." + key, JSON.stringify(v)); } catch { throw new Error("Browser storage is full — export a backup and delete old contacts."); } };
/** Characters this site keeps in localStorage. Browsers allow about 5 million. */
export const STORAGE_LIMIT = 5e6;
export function storageUsed() { let n = 0; for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); n += key.length + (localStorage.getItem(key) || '').length; } return n; }
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// Provider credentials, licenses, payment sessions and usage counters stay on this device.
function portable(key) {
  return key.startsWith('csn.') && !['csn.license', 'csn.usage', 'csn.g.credentials'].includes(key)
    && !/\.(lastSession|pendingPlan)$/.test(key);
}

function sanitized(key, value) {
  if (typeof value !== 'string') throw new Error('Invalid backup entry');
  if (key === 'csn.ws' || key.startsWith('csn.auto.')) return value;
  const data = JSON.parse(value);
  if (key.endsWith('.settings')) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid settings');
    delete data.key;
    return JSON.stringify(data);
  }
  if (/\.(prospects|campaigns|agents|meetings|posts|chat|workspaces|communityInteractions|communityFollowers|communityPosts)$/.test(key) && !Array.isArray(data)) {
    throw new Error('Invalid record list');
  }
  return value;
}

export function backupData() {
  const records = Object.fromEntries(Object.keys(localStorage).filter(portable)
    .map(key => [key, sanitized(key, localStorage.getItem(key))]));
  return { format: 'clientsniper-backup', version: 1, records };
}

export function readBackup(text) {
  const file = JSON.parse(text);
  const versioned = file?.format === 'clientsniper-backup' && file.version === 1;
  const data = versioned ? file.records : file;
  if (!data || typeof data !== 'object' || Array.isArray(data) || (!versioned && !Object.keys(data).length) ||
      Object.keys(data).some(key => !key.startsWith('csn.'))) throw new Error('Invalid backup');
  return Object.fromEntries(Object.entries(data).filter(([key]) => portable(key))
    .map(([key, value]) => [key, sanitized(key, value)]));
}

export function restoreBackup(data) {
  const previous = Object.keys(localStorage).filter(portable).map(key => [key, localStorage.getItem(key)]);
  try {
    for (const [key] of previous) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
  } catch (error) {
    for (const key of Object.keys(data)) localStorage.removeItem(key);
    for (const [key, value] of previous) localStorage.setItem(key, value);
    throw error;
  }
}
