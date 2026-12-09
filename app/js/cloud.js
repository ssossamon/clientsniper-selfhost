// ClientSniper AI — encrypted cloud backup and restore of this workspace.
// Everything is encrypted HERE, in the browser, with a passphrase only you know (PBKDF2-SHA256 → AES-256-GCM).
// The server (netlify/lib/workspace.mjs) only ever stores ciphertext: it cannot read your contacts, and a forgotten passphrase cannot be recovered.
// Your license, AI keys and payment data are never part of a backup (store.js leaves them out).
import { backupData, readBackup, restoreBackup, gget, gset } from './store.js';
import { getLicense, tierId } from './license.js';
import { $, esc, toast, busy, go } from './core.js';

// The backup covers everything in this browser (every client workspace), so the cloud copy is one whole-account copy.
const WS = 'all';

export const KDF_ITER = 310000;
const ENC = new TextEncoder(), DEC = new TextDecoder();
const toB64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const aad = (ws) => ENC.encode(`clientsniper:v1:${ws}`); // binds the ciphertext to this workspace, so the server cannot swap one for another

async function deriveKey(pass, salt, iter) {
  const base = await crypto.subtle.importKey('raw', ENC.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function gzip(bytes) { if (typeof CompressionStream === 'undefined') return null; const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); }
async function gunzip(bytes) { const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); }

/** text → { v, alg, kdf, iter, salt, iv, ct } (all base64). The first plaintext byte says whether the rest is gzip-compressed. */
export async function encryptText(text, pass, ws) {
  if (String(pass || '').length < 10) throw new Error('Use a passphrase of at least 10 characters.');
  const raw = ENC.encode(text); const z = await gzip(raw); const useZ = !!z && z.length < raw.length; const payload = useZ ? z : raw;
  const plain = new Uint8Array(payload.length + 1); plain[0] = useZ ? 1 : 0; plain.set(payload, 1);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, KDF_ITER);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(ws) }, key, plain);
  return { v: 1, alg: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iter: KDF_ITER, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}
export async function decryptText(blob, pass, ws) {
  try {
    const key = await deriveKey(pass, fromB64(blob.salt), blob.iter);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(blob.iv), additionalData: aad(ws) }, key, fromB64(blob.ct)));
    return DEC.decode(plain[0] === 1 ? await gunzip(plain.subarray(1)) : plain.subarray(1));
  } catch { throw new Error('Wrong passphrase, or the backup was changed. Nothing was restored.'); }
}

// ── talking to the server ──
class CloudError extends Error { constructor(msg, status, extra) { super(msg); this.status = status; Object.assign(this, extra || {}); } }
async function api(method, query, body) {
  const key = getLicense().key; if (!key) throw new CloudError('Cloud backup needs a Pro or Agency license key. Add yours under Settings → License.', 401);
  const res = await fetch('/api/workspace?' + new URLSearchParams(query), { method, headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const j = await res.json().catch(() => ({}));
  if (res.status === 404 && j.exists === false) return { exists: false };
  if (!res.ok) throw new CloudError(j.error || `Cloud backup failed (${res.status}).`, res.status, { current: j.current });
  return j;
}
export const cloudStatus = () => api('GET', { ws: WS, meta: '1' });
export const localRev = () => gget('cloudRev', 0);

/** Encrypt this workspace and store it. Refuses (status 409) if the cloud copy is newer than what this browser last saw, unless force. */
export async function cloudBackup(pass, { force = false } = {}) {
  const ws = WS; const meta = await api('GET', { ws, meta: '1' });
  const cloudRev = meta.exists ? meta.rev : 0;
  if (cloudRev !== localRev() && !force) throw new CloudError('The cloud copy is newer than this browser’s. Restore it first, or back up anyway to replace it.', 409, { current: { rev: cloudRev, updatedAt: meta.updatedAt } });
  const blob = await encryptText(JSON.stringify(backupData()), pass, ws);
  const r = await api('PUT', { ws }, { expectedRev: cloudRev, blob });
  gset('cloudRev', r.rev); gset('cloudAt', r.updatedAt); return r;
}
/** Download, decrypt, validate and restore. Nothing changes locally unless the passphrase is right and the data is a valid backup. */
export async function cloudRestore(pass) {
  const ws = WS; const r = await api('GET', { ws });
  if (!r.exists) throw new CloudError('There is no cloud copy of this workspace yet.', 404);
  const text = await decryptText(r.blob, pass, ws);
  const data = readBackup(text); restoreBackup(data);
  gset('cloudRev', r.rev); gset('cloudAt', r.updatedAt); return r;
}
export async function cloudDelete() { await api('DELETE', { ws: WS }); gset('cloudRev', 0); gset('cloudAt', 0); }

// ── the Settings card ──
export async function mountCloudCard(after) {
  after.insertAdjacentHTML('afterend', `<div class="card" id="cloudCard"><h2>☁️ Encrypted cloud backup</h2>
  <p class="small muted">Back up all your data to the cloud, encrypted in this browser with a passphrase only you know. We can’t read it, and nobody can recover a forgotten passphrase. Your license, AI keys and payment details are never included.</p>
  <p class="small" id="cloudInfo">Checking…</p>
  <label>Passphrase (10 or more characters)</label><input type="password" id="cloudPass" autocomplete="new-password">
  <div class="row" style="justify-content:flex-start;gap:8px;margin-top:8px"><button class="btn sm fit" id="cloudBk">⬆ Back up now</button><button class="btn sm ghost fit" id="cloudRs">⬇ Restore from cloud</button><button class="btn sm ghost fit danger-t" id="cloudDel">Delete cloud copy</button></div></div>`);
  const info = $('#cloudInfo'); const fmt = (t) => new Date(t).toLocaleString();
  let exists = false;
  const refresh = async () => {
    if (!['pro', 'agency'].includes(tierId())) { info.textContent = 'Cloud backup is part of Pro and Agency. Add your license key above to use it.'; ['#cloudBk', '#cloudRs', '#cloudDel'].forEach((x) => ($(x).disabled = true)); return; }
    try { const m = await cloudStatus(); exists = !!m.exists; info.textContent = m.exists ? `Cloud copy: saved ${fmt(m.updatedAt)} (version ${m.rev}). This browser last synced version ${localRev()}.` : 'No cloud copy yet.'; }
    catch (e) { info.textContent = e.message; }
  };
  const pass = () => { const p = $('#cloudPass').value; if (p.length < 10) throw new Error('Type a passphrase of at least 10 characters.'); return p; };
  $('#cloudBk').onclick = (e) => busy(e.currentTarget, async () => {
    const p = pass();
    if (!exists) { const again = prompt('First backup: type the passphrase again to confirm. It cannot be recovered if you forget it.'); if (again !== p) throw new Error('The passphrases did not match. Nothing was backed up.'); }
    try { await cloudBackup(p); } catch (err) {
      if (err.status !== 409 || !confirm(`${err.message}

Replace the cloud copy with what is in this browser?`)) throw err;
      await cloudBackup(p, { force: true });
    }
    toast('Backed up (encrypted)'); await refresh();
  });
  $('#cloudRs').onclick = (e) => busy(e.currentTarget, async () => {
    const p = pass(); if (!confirm('Replace ALL data in this browser, including every client workspace, with the cloud copy? Download a local backup first if you are unsure.')) return;
    await cloudRestore(p); toast('Restored from the cloud'); go();
  });
  $('#cloudDel').onclick = (e) => busy(e.currentTarget, async () => { if (!confirm('Delete the cloud copy? Your data in this browser is not affected.')) return; await cloudDelete(); toast('Cloud copy deleted'); await refresh(); });
  refresh();
}
