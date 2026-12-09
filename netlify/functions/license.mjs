// Self-hosted edition: the app asks THIS site to check a license key, and this site asks the seller's license server.
// The answer (including the signed 14-day token the app checks offline) is passed straight back. This site's own address is reported
// to the license server so the key's install limit can be applied.
import { json, licenseServer } from '../lib/auth.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ valid: false, error: 'POST only' }, 405);
  let key = '';
  try { key = String((await req.json()).key || '').trim(); } catch { return json({ valid: false, error: 'Bad request' }, 400); }
  if (!key || key.length > 80) return json({ valid: false, error: 'Missing key' }, 400);
  try {
    const r = await fetch(licenseServer() + '/api/license', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, site: new URL(req.url).origin }), signal: AbortSignal.timeout(8000) });
    const j = await r.json().catch(() => ({}));
    return json(r.ok ? j : { valid: false, error: j.error || 'The license server did not accept that key.', used: j.used, limit: j.limit }, r.ok ? 200 : (r.status >= 500 ? 503 : r.status));
  } catch { return json({ valid: false, error: 'The license server could not be reached. Try again in a minute.' }, 503); }
};
export const config = { path: '/api/license', rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
