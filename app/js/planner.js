// ClientSniper AI — Planner: schedule personal messages and invites for a date and time, group people into segments.
// Nothing is ever sent for you. At the scheduled time a message shows up as "due"; you click Copy & open, press Send yourself, then Mark sent.
import { $, $$, esc, toast, copy, modal, prospects, saveProspects, updateProspect, logSent, sendUrl, channelReady, CH, DM_PLATS, platformOf, PLATFORMS, platformPill, get, set, go, uid, merge, tier, STATUS, statusPill } from './core.js';
import { openContact } from './contact.js';

export const SCHED_KINDS = { invite: 'Invite', follow: 'Follow-up', custom: 'Message' };
export const TEMPLATES = {
  invite: 'Hi {{first}}, I’m building a small community around survival and preparedness, and since you already follow me I thought of you. It’s free to join: {{link}}. No pressure at all, and happy to answer any questions.',
  follow: 'Hi {{first}}, just checking in. Did you get a chance to look at what I sent? Happy to help with anything.',
  custom: 'Hi {{first}}, ',
};
// Which channel to use for a person: their saved channel details, in this order, limited to what the plan allows.
const ORDER = ['whatsapp', 'instagram', 'email', 'linkedin', 'telegram', ...DM_PLATS];

export function bestChannel(p, want = 'auto') {
  const ok = (c) => tier().channels.includes(c) && channelReady(c, p);
  if (want && want !== 'auto') return ok(want) ? want : '';
  return ORDER.find(ok) || '';
}
export const segments = () => get('segments', []);
export const saveSegments = (l) => set('segments', l);
export function segmentMembers(seg, all = prospects()) {
  const q = seg.q || {};
  return all.filter((p) => !p.dnc && (!q.status || p.status === q.status) && (!q.tag || (p.tags || []).includes(q.tag)) && (!q.camp || p.campaignId === q.camp) && (!q.plat || platformOf(p) === q.plat) && (!q.text || JSON.stringify([p.name, p.company, p.headline, p.email, p.location, p.notes]).toLowerCase().includes(String(q.text).toLowerCase())));
}
export const scheduled = () => prospects().filter((p) => p.sched && p.sched.at && !p.dnc).sort((a, b) => a.sched.at - b.sched.at);
export const dueNow = () => scheduled().filter((p) => p.sched.at <= Date.now());

/** Give each person a send time, `gap` minutes apart, starting at `start`. Returns how many were scheduled and why others were skipped. */
export function schedule(ids, { start, gap = 5, channel = 'auto', text, kind = 'custom', link = '' }) {
  const want = new Set(ids); let n = 0; const skipped = { dnc: 0, noChannel: 0 }; let t = start;
  const body = String(text || '').replace(/\{\{\s*link\s*\}\}/gi, link || '{{link}}');
  const l = prospects().map((p) => {
    if (!want.has(p.id)) return p;
    if (p.dnc) { skipped.dnc++; return p; }
    const ch = bestChannel(p, channel); if (!ch) { skipped.noChannel++; return p; }
    const q = { ...p, sched: { at: t, channel: ch, text: merge(body, p), kind } }; t += Math.max(0, gap) * 60000; n++; return q;
  });
  saveProspects(l); return { n, skipped, last: t - Math.max(0, gap) * 60000 };
}
export function markSent(id) {
  const p = prospects().find((x) => x.id === id); if (!p?.sched) return;
  const { channel, text, kind } = p.sched;
  logSent(id, { channel, text, stepAdvance: false });
  updateProspect(id, (x) => { delete x.sched; if (kind === 'invite' && ['new', 'paused'].includes(x.status)) x.status = 'invited'; return x; });
}
export const reschedule = (id, at) => updateProspect(id, (x) => (x.sched ? { ...x, sched: { ...x.sched, at } } : x));
export const unschedule = (id) => updateProspect(id, (x) => { delete x.sched; return x; });

// Reminder data for the Chrome extension: only the times (no names), so it can nudge you when something is due.
export function publishDue() { try { window.postMessage({ type: 'CSN_DUE', times: scheduled().map((p) => p.sched.at).slice(0, 300), url: location.origin + location.pathname }, '*'); } catch {} }
setInterval(publishDue, 30000);

const pad = (n) => String(n).padStart(2, '0');
export const toLocalInput = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const nextHour = () => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d.getTime(); };
const fmt = (t) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** The Schedule window: who (the ticked people or a segment), what to say, when to start, how far apart. */
export function openSchedule(ids, label = '', pre = {}) {
  const people = prospects().filter((p) => ids.includes(p.id) && !p.dnc);
  if (!people.length) return toast('Nobody to schedule (do-not-contact people are skipped).', true);
  const chans = Object.keys(CH).filter((c) => c !== 'call' && tier().channels.includes(c));
  const m = modal(`<h3>📅 Schedule a message for ${people.length} ${people.length === 1 ? 'person' : 'people'}${label ? ' · ' + esc(label) : ''}</h3>
  <p class="small muted">At the time you pick, it shows up in your Planner as due. You press Send yourself. Nothing is sent automatically.</p>
  <label>What is it?</label><select id="sK">${Object.entries(SCHED_KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
  <label>Message ({{first}} becomes their first name)</label><textarea id="sT" style="min-height:110px">${esc(TEMPLATES.invite)}</textarea>
  <div id="sLinkRow"><label>Your invite link ({{link}})</label><input type="text" id="sL" placeholder="https://… your group, page or signup link" value="${esc(get('inviteLink', ''))}"></div>
  <div class="row"><div><label>Send through</label><select id="sC"><option value="auto">Best way for each person</option>${chans.map((c) => `<option value="${c}">${CH[c].icon} ${CH[c].name}</option>`).join('')}</select></div>
  <div><label>First one at</label><input type="datetime-local" id="sD" value="${toLocalInput(nextHour())}"></div>
  <div><label>Minutes between people</label><input type="number" id="sG" min="0" value="5"></div></div>
  <p class="small muted" id="sSum"></p><button class="btn" id="sGo" style="margin-top:10px">Schedule</button>`);
  const sum = () => { const g = +$('#sG', m).value || 0; const t0 = new Date($('#sD', m).value).getTime(); $('#sSum', m).textContent = isNaN(t0) ? 'Pick a date and time.' : `${people.length} message${people.length === 1 ? '' : 's'}, from ${fmt(t0)} to ${fmt(t0 + g * 60000 * (people.length - 1))}.`; };
  const kindUI = () => { const k = $('#sK', m).value; $('#sT', m).value = TEMPLATES[k]; $('#sLinkRow', m).hidden = k !== 'invite'; };
  if (pre.text) { $('#sK', m).value = pre.kind || 'custom'; $('#sT', m).value = pre.text; $('#sLinkRow', m).hidden = !/\{\{\s*link/i.test(pre.text); }
  $('#sK', m).onchange = kindUI; $('#sD', m).oninput = sum; $('#sG', m).oninput = sum; sum();
  $('#sGo', m).onclick = () => {
    const start = new Date($('#sD', m).value).getTime(); if (isNaN(start)) return toast('Pick a date and time first', true);
    const text = $('#sT', m).value.trim(); if (!text) return toast('Write the message first', true);
    const kind = $('#sK', m).value; const link = $('#sL', m).value.trim();
    if (/\{\{\s*link\s*\}\}/i.test(text) && !link) return toast('Add your invite link, or take {{link}} out of the message', true);
    if (link) { if (!/^https?:\/\//i.test(link)) return toast('The link should start with https://', true); set('inviteLink', link); }
    const r = schedule(people.map((p) => p.id), { start, gap: +$('#sG', m).value || 0, channel: $('#sC', m).value, text, kind, link });
    m.remove(); publishDue();
    toast(`${r.n} scheduled${r.skipped.noChannel ? ` · ${r.skipped.noChannel} skipped (no way to message them on that channel)` : ''}${r.skipped.dnc ? ` · ${r.skipped.dnc} do-not-contact skipped` : ''}`, !r.n);
    if (r.n) location.hash = 'planner'; go();
  };
}

export function viewPlanner(el) {
  const all = prospects(); const now = Date.now(); const list = scheduled(); const segs = segments();
  const due = list.filter((p) => p.sched.at <= now); const later = list.filter((p) => p.sched.at > now);
  const row = (p) => `<div class="qitem" data-r="${p.id}"><div class="who"><b><a href="#" data-open="${p.id}">${esc(p.name || p.email)}</a></b> ${platformPill(p)}<div class="small muted">${esc(p.headline || '')}</div>
    <div class="small" style="margin-top:6px">${CH[p.sched.channel]?.icon || ''} ${esc(CH[p.sched.channel]?.name || p.sched.channel)} · ${esc(SCHED_KINDS[p.sched.kind] || 'Message')} · <b>${p.sched.at <= now ? 'due now' : esc(fmt(p.sched.at))}</b></div>${p.status && p.status !== 'new' ? `<div style="margin-top:4px">${statusPill(p.status)}</div>` : ''}</div>
    <div><textarea data-tx="${p.id}">${esc(p.sched.text)}</textarea><div class="row" style="margin-top:8px;justify-content:flex-start;gap:6px">
    <button class="btn sm fit" data-go="${p.id}">${CH[p.sched.channel]?.icon || ''} Copy &amp; open ${esc(CH[p.sched.channel]?.name || '')}</button><button class="btn sm ghost fit" data-done="${p.id}">✓ Mark sent</button>
    <input type="datetime-local" class="fit" style="width:auto" data-at="${p.id}" value="${toLocalInput(p.sched.at)}" title="Change the time"><button class="btn sm ghost fit danger-t" data-rm="${p.id}">Remove</button></div></div></div>`;
  el.innerHTML = `<h1>📅 Planner</h1><p class="sub">Messages and invites you scheduled for a date and time. When one is due, click Copy &amp; open, press Send yourself, then Mark sent. Nothing is sent for you. Schedule from the CRM: tick people (or open a segment) and click <b>📅 Schedule</b>.</p>
  <div class="card ${due.length ? 'hl' : ''}"><h2>Due now (${due.length})</h2>${due.map(row).join('') || '<p class="muted small">Nothing is due right now.</p>'}</div>
  <div class="card"><h2>Coming up (${later.length})</h2>${later.map(row).join('') || '<p class="muted small">Nothing scheduled. In the CRM, tick people and click 📅 Schedule.</p>'}</div>
  <div class="card"><h2>Segments</h2><p class="small muted">A segment is a saved group, such as “Facebook · Invited” or “survival · New”. Save one from the CRM filters with <b>💾 Save as segment</b>.</p>
  ${segs.map((s) => { const n = segmentMembers(s, all).length; const q = s.q || {}; return `<div class="row" style="justify-content:flex-start;gap:8px;margin:6px 0"><b class="fit">${esc(s.name)}</b><span class="small muted fit">${n} ${n === 1 ? 'person' : 'people'} · ${esc([q.plat && PLATFORMS[q.plat], q.status && STATUS[q.status], q.tag, q.text && '“' + q.text + '”'].filter(Boolean).join(' · ') || 'everyone')}</span><button class="btn sm fit" data-sg="${s.id}">📅 Schedule…</button><button class="btn sm ghost fit" data-sv="${s.id}">View in CRM</button><button class="btn sm ghost fit danger-t" data-sd="${s.id}">Delete</button></div>`; }).join('') || '<p class="muted small">No segments yet.</p>'}</div>`;
  $$('[data-open]', el).forEach((a) => (a.onclick = (e) => { e.preventDefault(); openContact(a.dataset.open); }));
  $$('[data-tx]', el).forEach((t) => (t.onchange = () => updateProspect(t.dataset.tx, (x) => ({ ...x, sched: { ...x.sched, text: t.value } }))));
  $$('[data-go]', el).forEach((b) => (b.onclick = async () => { const p = prospects().find((x) => x.id === b.dataset.go); const text = $(`[data-tx="${p.id}"]`, el).value; try { const url = sendUrl(p.sched.channel, p, { text }); await copy(text, 'Message copied. Paste it and press Send.'); window.open(url, '_blank'); b.textContent = '✓ Opened. Now Mark sent'; } catch (e) { toast(e.message, true); } }));
  $$('[data-done]', el).forEach((b) => (b.onclick = () => { markSent(b.dataset.done); toast('Logged as sent'); publishDue(); go(); }));
  $$('[data-at]', el).forEach((i) => (i.onchange = () => { const t = new Date(i.value).getTime(); if (isNaN(t)) return; reschedule(i.dataset.at, t); publishDue(); go(); }));
  $$('[data-rm]', el).forEach((b) => (b.onclick = () => { unschedule(b.dataset.rm); publishDue(); go(); }));
  $$('[data-sg]', el).forEach((b) => (b.onclick = () => { const s = segs.find((x) => x.id === b.dataset.sg); openSchedule(segmentMembers(s, all).map((p) => p.id), s.name); }));
  $$('[data-sv]', el).forEach((b) => (b.onclick = () => { const s = segs.find((x) => x.id === b.dataset.sv); set('crmQ', { text: '', status: '', tag: '', camp: '', plat: '', ...(s.q || {}) }); location.hash = 'crm'; go(); }));
  $$('[data-sd]', el).forEach((b) => (b.onclick = () => { if (!confirm('Delete this segment? The people stay in your CRM.')) return; saveSegments(segs.filter((x) => x.id !== b.dataset.sd)); go(); }));
  publishDue();
}

/** CRM helpers: the segment picker and the Save as segment / Schedule buttons. */
export function segmentOptions(selected = '') { return `<option value="">All segments</option>${segments().map((s) => `<option value="${s.id}" ${selected === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}`; }
export function saveSegmentFrom(q) {
  const name = prompt('Name this segment (for example “Facebook followers”):'); if (!name) return;
  saveSegments([...segments(), { id: uid(), name: name.trim().slice(0, 60), q: { text: q.text || '', status: q.status || '', tag: q.tag || '', camp: q.camp || '', plat: q.plat || '' } }]);
  toast(`Segment “${name.trim()}” saved`); go();
}
