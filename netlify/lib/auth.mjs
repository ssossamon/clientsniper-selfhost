// Self-hosted edition: licenses are checked with the seller's license server (https://clientsniper-ai.netlify.app unless CSN_LICENSE_SERVER says otherwise).
// An answer is kept for 10 minutes, and for 14 days if the license server cannot be reached, so a short outage never locks you out.
// The seller's own owner keys, sales and payment code are not part of this edition.
import { createHash, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

export const hash = (s) => createHash('sha256').update(String(s)).digest('hex').slice(0, 32);
const norm = (raw) => String(raw || '').trim().toUpperCase();
/** Compare secrets without leaking how much of them matched through timing. */
export function safeEq(a, b) {
  const x = createHash('sha256').update(String(a ?? '')).digest(); const y = createHash('sha256').update(String(b ?? '')).digest();
  return timingSafeEqual(x, y) && String(a ?? '') !== '';
}
export const isOwnerKey = () => false; // owner keys exist only on the seller's own site
export const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });
export const licenseServer = (env = process.env) => String(env.CSN_LICENSE_SERVER || 'https://clientsniper-ai.netlify.app').replace(/\/+$/, '');

const FRESH = 10 * 60000, GRACE = 14 * 86400000;
const cacheStore = () => getStore({ name: 'csn-license-cache', consistency: 'strong' });

/** { tier, owner } for a valid Pro or Agency key, otherwise null. `site` is this site's own address, reported to the license server. */
export async function licenseFor(raw, { site = '', fetchImpl = fetch, store = cacheStore, now = Date.now, server = licenseServer() } = {}) {
  const key = norm(raw); if (!key || key.length > 80) return null;
  const id = 'c:' + hash(key);
  let cached = null; try { cached = await store().get(id, { type: 'json' }); } catch {}
  if (cached && now() - cached.at < FRESH) return cached.lic;
  try {
    const r = await fetchImpl(server + '/api/license', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, site }), signal: AbortSignal.timeout(8000) });
    if ([400, 403, 404].includes(r.status)) { try { await store().delete(id); } catch {} return null; }
    if (!r.ok) throw new Error('license server ' + r.status);
    const j = await r.json();
    if (!j.valid || !['pro', 'agency'].includes(j.tier)) { try { await store().delete(id); } catch {} return null; }
    const lic = { tier: j.tier, owner: !!j.owner };
    try { await store().setJSON(id, { lic, at: now() }); } catch {}
    return lic;
  } catch { return cached && now() - cached.at < GRACE ? cached.lic : null; }
}
export async function tierForKey(raw, opts) { const l = await licenseFor(raw, opts); return l ? l.tier : null; }
