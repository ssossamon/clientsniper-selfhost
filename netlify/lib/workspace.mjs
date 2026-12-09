// Encrypted cloud copy of a ClientSniper workspace (opt-in backup and restore).
//
//  GET    /api/workspace?ws=<id>            the stored encrypted copy:   { exists, rev, updatedAt, size, blob }   (?meta=1 leaves out the blob)
//  GET    /api/workspace?list=1             the workspaces you have stored: { items: [{ ws, rev, updatedAt, size }] }
//  PUT    /api/workspace?ws=<id>            body { expectedRev, blob }:  { rev, updatedAt }, or 409 { current } if the cloud copy is newer
//  DELETE /api/workspace?ws=<id>            removes the cloud copy
//
// Security model
//  - Sign-in is the existing license key, sent as "Authorization: Bearer <key>", checked on every request with licenseFor()
//    (so a refunded or revoked key stops working at once). Pro and Agency only. The storage path is derived from the key's hash,
//    so one customer can never name another customer's data.
//  - Zero knowledge: the browser encrypts everything with the customer's own passphrase (AES-256-GCM, key from PBKDF2) before it is
//    sent. This server only ever stores and returns ciphertext. It cannot read contacts, and nobody (including us) can recover a
//    forgotten passphrase.
//  - Saves carry the revision they were based on; if the cloud copy changed since, the save is refused with 409 instead of
//    silently overwriting. (Netlify Blobs 8.x has no atomic compare-and-set, so two saves landing in the same instant could still
//    race; for one person backing up from one or two devices that window is negligible.)
//  - Limits: 5 MB per workspace, workspace ids are [a-z0-9_-] up to 40 characters, strict shape checks, rate limit, no CORS.
import { getStore } from '@netlify/blobs';
import { licenseFor, hash, json } from './auth.mjs';

export const MAX_BYTES = 5 * 1024 * 1024;
const WS = /^[a-z0-9_-]{1,40}$/i;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const bearer = (req) => { const m = String(req.headers.get('authorization') || '').match(/^Bearer\s+(\S{1,100})$/i); return m ? m[1] : ''; };

/** Check the encrypted blob has exactly the expected shape. The server never looks inside it. */
export function validBlob(b) {
  return !!b && typeof b === 'object' && b.v === 1 && b.alg === 'AES-256-GCM' && b.kdf === 'PBKDF2-SHA256' && Number.isInteger(b.iter) && b.iter >= 100000 && b.iter <= 2000000
    && ['salt', 'iv', 'ct'].every((k) => typeof b[k] === 'string' && b[k].length > 0 && B64.test(b[k])) && b.salt.length <= 64 && b.iv.length <= 32 && Object.keys(b).length === 7;
}

export function makeHandler({ store = () => getStore({ name: 'csn-workspaces', consistency: 'strong' }), license = licenseFor, now = () => Date.now() } = {}) {
  return async (req) => {
    const url = new URL(req.url);
    const key = bearer(req);
    const lic = key ? await license(key, { site: url.origin }) : null;
    if (!lic || !['pro', 'agency'].includes(lic.tier)) return json({ error: 'A valid Pro or Agency license key is required.' }, 401, { 'WWW-Authenticate': 'Bearer' });
    const owner = hash(String(key).trim().toUpperCase());
    const s = store();
    const path = (ws) => `${owner}/${ws}`;

    if (req.method === 'GET' && url.searchParams.get('list') === '1') {
      const out = await s.list({ prefix: owner + '/' });
      const items = [];
      for (const b of out.blobs || []) { const m = await s.getMetadata(b.key); if (m?.metadata) items.push({ ws: b.key.slice(owner.length + 1), rev: m.metadata.rev, updatedAt: m.metadata.updatedAt, size: m.metadata.size }); }
      return json({ items });
    }

    const ws = url.searchParams.get('ws') || '';
    if (!WS.test(ws)) return json({ error: 'Bad workspace id.' }, 400);

    if (req.method === 'GET') {
      const rec = await s.getWithMetadata(path(ws), { type: 'json' });
      if (!rec || !rec.data) return json({ exists: false }, 404);
      const meta = { exists: true, rev: rec.metadata?.rev || 0, updatedAt: rec.metadata?.updatedAt || 0, size: rec.metadata?.size || 0 };
      return json(url.searchParams.get('meta') === '1' ? meta : { ...meta, blob: rec.data });
    }

    if (req.method === 'PUT') {
      const len = Number(req.headers.get('content-length') || 0);
      if (len > MAX_BYTES + 4096) return json({ error: 'Too large (5 MB limit).' }, 413);
      let body; const text = await req.text();
      if (text.length > MAX_BYTES + 4096) return json({ error: 'Too large (5 MB limit).' }, 413);
      try { body = JSON.parse(text); } catch { return json({ error: 'Bad request.' }, 400); }
      if (!body || typeof body !== 'object' || !Number.isInteger(body.expectedRev) || body.expectedRev < 0) return json({ error: 'expectedRev is required.' }, 400);
      if (!validBlob(body.blob)) return json({ error: 'Not a valid encrypted workspace.' }, 400);
      const size = JSON.stringify(body.blob).length;
      if (size > MAX_BYTES) return json({ error: 'Too large (5 MB limit).' }, 413);
      const cur = await s.getMetadata(path(ws));
      const curRev = cur?.metadata?.rev || 0;
      if (curRev !== body.expectedRev) return json({ error: 'The cloud copy changed since you last looked.', current: { rev: curRev, updatedAt: cur?.metadata?.updatedAt || 0 } }, 409);
      const meta = { rev: curRev + 1, updatedAt: now(), size };
      await s.setJSON(path(ws), body.blob, { metadata: meta });
      return json({ rev: meta.rev, updatedAt: meta.updatedAt, size });
    }

    if (req.method === 'DELETE') { await s.delete(path(ws)); return json({ ok: true }); }
    return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, PUT, DELETE' });
  };
}

