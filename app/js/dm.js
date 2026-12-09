// ClientSniper AI — the ✉️ Message box: write one personal message for one person, ready to copy and send yourself.
// Nothing is sent for you. The AI writes into the box; you edit it, click Copy & open, and press Send on the platform.
import * as P from './prompts.js';
import { ai, prospects, updateProspect, campCtx, channelReady, platformOf, tier, settings, CH, DM_PLATS, logSent, get } from './core.js';
import { canDraft } from './license.js';
export { DM_GOALS } from './prompts.js';

/** The ways to message this person that we have details for, best first (the platform they were saved from comes first). */
export function dmChannels(p) {
  const home = platformOf(p);
  const ok = Object.keys(CH).filter((k) => k !== 'call' && tier().channels.includes(k) && channelReady(k, p));
  return [...ok.filter((k) => k === home), ...ok.filter((k) => k !== home)];
}
// A saved group or community page is not a person.
export const isPerson = (p) => !/-group$/.test(String(p.source || '')) && !(p.tags || []).includes('group');

/** Ask the AI for a message and keep it on the contact as p.dm. Throws a readable error if it cannot. */
export async function generateDm(p, { goal = p.postText ? 'reply' : 'intro', channel, link } = {}) {
  const ch = channel || dmChannels(p)[0];
  if (!ch) throw new Error('No way to message them yet. Save them from their profile page, or add an email, phone or handle under Details.');
  const j = await ai(P.firstMessagePrompt({ campaign: campCtx(), prospect: p, channel: ch, goal, link: link ?? get('inviteLink', '') }));
  const text = String(j?.text || '').trim();
  if (!text) throw new Error('The AI sent back an empty message. Try again.');
  const dm = { channel: ch, goal, subject: String(j.subject || '').trim().slice(0, 200), text: text.slice(0, 3000), at: Date.now() };
  updateProspect(p.id, (x) => ({ ...x, dm }));
  return dm;
}

/** After people arrive from the extension: write a first message for up to `max` of the new ones. Quiet if AI is not set up. */
export async function autoDraftBatch(ids, { max = 3 } = {}) {
  const s = settings();
  if (s.autoDraft === false || !tier().ai || !s.key || !ids?.length) return { drafted: 0, names: [] };
  const want = new Set(ids);
  const list = prospects().filter((p) => want.has(p.id) && !p.dnc && !p.dm && isPerson(p) && dmChannels(p).length).slice(0, max);
  const names = []; let error = '';
  for (const p of list) {
    if (!canDraft()) break;
    try { await generateDm(p); names.push(p.name); } catch (e) { error = e.message; break; }
  }
  return { drafted: names.length, names, error };
}

/** The user sent it themselves: log it on the timeline and clear the draft. */
export function markDmSent(id) {
  const p = prospects().find((x) => x.id === id); if (!p?.dm) return false;
  logSent(id, { channel: p.dm.channel, subject: p.dm.subject, text: p.dm.text, stepAdvance: false });
  updateProspect(id, (x) => { delete x.dm; return x; });
  return true;
}
export const saveDmText = (id, text, subject) => updateProspect(id, (x) => (x.dm ? { ...x, dm: { ...x.dm, text, subject: subject ?? x.dm.subject } } : x));
