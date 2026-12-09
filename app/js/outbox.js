// ClientSniper AI — importing the extension's queue, one record at a time.
// A record counts as delivered only if it is now in the CRM (added, or matched to a person who was already there).
// Anything else is reported back as failed with a reason, so the extension keeps it and tries again.
import { addProspects, prospects, idsOf, uniq } from './core.js';

export function importBatch(items) {
  const clean = [], qids = [];
  for (const raw of Array.isArray(items) ? items : []) {
    if (!raw || typeof raw !== 'object') continue;
    const { _q, tag, ...x } = raw; // the queue's bookkeeping never goes into the CRM
    clean.push({ ...x, tags: uniq([...(x.tags || []), tag || 'extension']) });
    qids.push(_q && typeof _q.id === 'string' ? _q.id : '');
  }
  if (!clean.length) return { n: 0, ids: [], failed: [], added: [] };
  const known = new Set(prospects().map((p) => p.id));
  const n = addProspects(clean, { source: 'extension' });
  const added = prospects().filter((p) => !known.has(p.id)).map((p) => p.id);
  const have = new Set(prospects().flatMap(idsOf));
  const ids = [], failed = [];
  clean.forEach((x, i) => {
    const id = qids[i]; if (!id) return;
    const named = !!(x.name || x.email || x.linkedin); // addProspects skips records with none of these
    if (!named) { failed.push({ id, reason: 'missing_name', permanent: true }); return; }
    if (idsOf(x).some((k) => have.has(k))) ids.push(id);
    else failed.push({ id, reason: 'plan_limit', permanent: false });
  });
  return { n, ids, failed, added };
}
