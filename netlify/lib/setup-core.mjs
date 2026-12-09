// Self-hosted edition: the checks behind the /setup/ page. Plain results a non-technical owner can act on. Secret values are never returned.
import { getStore } from '@netlify/blobs';
import { json, safeEq, licenseFor, licenseServer } from './auth.mjs';

const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1; } return 0; };
export const newer = (latest, current) => cmp(latest, current) > 0;

export function makeSetupHandler({ env = process.env, store = () => getStore({ name: 'csn-setup', consistency: 'strong' }), fetchImpl = fetch, license = licenseFor, manifest = {} } = {}) {
  return async (req) => {
    if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const admin = String(env.CSN_ADMIN_KEY || '');
    if (admin.length < 16) return json({ error: 'Setup is locked because CSN_ADMIN_KEY is missing or shorter than 16 characters. In Netlify open your site, then Project configuration, then Environment variables, and add a variable. Put exactly CSN_ADMIN_KEY in the Key box and a long password (20+ letters and numbers) in the Value box under Production. If you tick secret, also tick Functions. Then open Deploys, Trigger deploy, Deploy project: a new password is only noticed after a rebuild.' }, 503);
    const sent = String(req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!safeEq(admin, sent)) return json({ error: 'That admin password is not right.' }, 401);

    const origin = new URL(req.url).origin; const server = licenseServer(env);
    const checks = [];
    const add = (id, label, ok, detail, fix = '') => checks.push({ id, label, ok, detail, ...(ok ? {} : { fix }) });
    add('https', 'Your site address uses https', origin.startsWith('https://') && !/localhost|127\.0\.0\.1/.test(origin), origin, 'Use your Netlify address (https://…netlify.app) or your own domain with the free Netlify certificate.');
    add('admin', 'Admin password is set', true, 'CSN_ADMIN_KEY is set (the value is never shown).');
    try { const s = store(); const id = 'check-' + Date.now(); await s.setJSON(id, { ok: true }); const back = await s.get(id, { type: 'json' }); await s.delete(id); add('storage', 'Storage works (your own private data store)', !!back?.ok, 'Wrote, read and deleted a test record.', 'Check that Netlify Blobs is available on your plan, then redeploy.'); }
    catch (e) { add('storage', 'Storage works (your own private data store)', false, String(e.message || e).slice(0, 120), 'Check that Netlify Blobs is available on your plan, then redeploy.'); }
    let latest = null;
    try { const r = await fetchImpl(server + '/byo/latest.json', { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error('HTTP ' + r.status); latest = await r.json(); add('server', 'The license server can be reached', true, server); }
    catch (e) { add('server', 'The license server can be reached', false, `${server}: ${String(e.message || e).slice(0, 80)}`, 'Check CSN_LICENSE_SERVER (leave it empty to use the default) and your internet access, then try again.'); }
    const key = String(req.headers.get('x-csn-license') || '').trim();
    if (key) {
      const l = await license(key, { site: origin });
      add('license', 'Your license key is accepted', !!l, l ? `${l.tier === 'agency' ? 'Agency' : 'Pro'} plan` : 'Not accepted', 'Check the key, that it was not refunded, and that it is not already used on more sites than your plan allows.');
    }
    const version = manifest.version || '';
    if (version && latest?.version) add('version', 'You have the latest version', !newer(latest.version, version), newer(latest.version, version) ? `You have ${version}; ${latest.version} is available.` : `Version ${version}`, 'Your copy keeps working as it is. When you want to update, download a backup first, then follow the update steps the seller sends you (a one-click update is planned).');
    return json({ ok: checks.every((c) => c.ok), version, checks });
  };
}
