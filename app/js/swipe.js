// ClientSniper AI — Swipe File (saved messages you pick and send) and Conversation Finder (people posting about your topic).
import * as P from './prompts.js';
import {
  $, $$, esc, safeUrl, toast, busy, copy, ago, download, modal, uid, get, set, go, ai, CH, PLATFORMS, platformPill,
  settings, prospects, updateProspect, addProspects, sentToday, channelReady, missingFor, needChannel, sendUrl, prefills,
  withFooter, logSent, merge, gaps, campById, campCtx, active, uniq,
} from './core.js';

// ───────── Swipe File ─────────
export const SWIPE_CATS = { opener: '👋 Openers', followup: '🔁 Follow-ups', value: '🎁 Value drops', objection: '🛡️ Objections', booking: '📅 Booking', reengage: '♻️ Re-engage', referral: '🤝 Referrals & reviews', breakup: '👋 Break-up', public: '💬 Public replies', other: '📄 Other' };
const VARS = ['{{first}}', '{{name}}', '{{company}}', '{{city}}', '{{website}}', '{{sender}}', '{{link}}', '{{booking}}'];
const sw = (cat, channel, title, text, subject = '') => ({ cat, channel, title, text, subject });
const STARTER = [
  sw('opener', 'linkedin', 'Connection note: their work', 'Hi {{first}}, I came across your work at {{company}} and liked how you explain what you do. I help teams like yours with this too, so I\'d be glad to connect.'),
  sw('opener', 'linkedin', 'Connection note: shared audience', 'Hi {{first}}, we seem to work with a lot of the same kind of businesses. Always good to know people in the same space. Happy to connect.'),
  sw('opener', 'linkedin', 'First DM after connecting', 'Thanks for connecting, {{first}}. Quick question, no pitch: how are you handling new client enquiries at {{company}} right now? Curious what\'s working for you.'),
  sw('opener', 'email', 'Cold email: short question', 'Hi {{first}},\n\nI was looking at {{company}} and had one question: is bringing in new clients something you\'re focused on this quarter, or are you fully booked?\n\nIf it\'s a priority, I have an idea that might help. If not, no worries at all.\n\n{{sender}}', 'Quick question about {{company}}'),
  sw('opener', 'email', 'Cold email: local business', 'Hi {{first}},\n\nI help businesses in {{city}} get more booked appointments without spending more on ads. I had a couple of specific ideas for {{company}} after looking at your website.\n\nWould it be useful if I sent them over?\n\n{{sender}}', 'An idea for {{company}}'),
  sw('opener', 'instagram', 'Instagram DM: genuine compliment', 'Hey {{first}}, been enjoying your posts, the before-and-afters especially. Do you take on new clients through Instagram, or mostly by referral?'),
  sw('opener', 'whatsapp', 'WhatsApp: warm intro', 'Hi {{first}}, this is {{sender}}. We were introduced through a mutual contact. Is now a good time for a quick question about {{company}}?'),
  sw('followup', 'any', 'Follow-up 1: add something useful', 'Hi {{first}}, one more thought since my last note: the businesses I work with usually get the quickest win from following up with old enquiries first. Happy to share how, if useful.'),
  sw('followup', 'any', 'Follow-up 2: simpler question', 'Hi {{first}}, I\'ll keep this one short. Is getting more clients a priority for {{company}} right now, yes or no? Either answer is completely fine.'),
  sw('followup', 'email', 'Follow-up: resource', 'Hi {{first}},\n\nI put together a short guide on this that a few people found helpful. Want me to send it over? No strings attached.\n\n{{sender}}', 'Re: {{company}}'),
  sw('value', 'any', 'Value drop: quick tip', 'Hi {{first}}, quick tip I shared with another client this week: replying to new enquiries within 5 minutes roughly doubles how many turn into bookings. Thought it might be useful for {{company}}.'),
  sw('value', 'any', 'Value drop: free resource', 'Hi {{first}}, here\'s the free guide I mentioned: {{link}}. It takes about 5 minutes to read. Let me know if any of it is useful for {{company}}.'),
  sw('objection', 'any', 'Objection: too expensive', 'Totally fair, {{first}}. Most people say that before they see the numbers. Would it help if I showed you what it would need to bring in to pay for itself? If it doesn\'t add up, I\'ll tell you.'),
  sw('objection', 'any', 'Objection: bad timing', 'Understood, {{first}}, timing matters. When would be a better time to pick this up? I\'ll make a note and check back then, not before.'),
  sw('objection', 'any', 'Objection: "send me info"', 'Happy to, {{first}}. So I send the right thing: what\'s the one thing you\'d most want to improve at {{company}} right now?'),
  sw('objection', 'any', 'Objection: already have someone', 'Good to hear you\'re covered, {{first}}. If it ever helps to get a second opinion, I\'m happy to take a look, no obligation.'),
  sw('objection', 'any', 'Objection: not interested', 'No problem at all, {{first}}, thanks for letting me know. I won\'t follow up. All the best with {{company}}.'),
  sw('booking', 'any', 'Booking: offer a call', 'Sounds good, {{first}}. The easiest next step is a quick 15-minute call. Pick any time that suits you here: {{booking}}'),
  sw('booking', 'any', 'Booking: two times', 'Great, {{first}}. Would Tuesday at 10am or Thursday at 2pm work for a 15-minute call? Or grab any slot here: {{booking}}'),
  sw('booking', 'any', 'Booking: confirm', 'Thanks {{first}}, you\'re booked in. I\'ll send a reminder the day before. If anything changes, just reply here.'),
  sw('booking', 'any', 'Booking: no-show', 'Hi {{first}}, sorry we missed each other today. No problem at all. Want to pick a new time? {{booking}}'),
  sw('reengage', 'any', 'Re-engage: checking in', 'Hi {{first}}, it\'s been a while since we spoke. Has anything changed at {{company}} since then? Happy to pick up where we left off if useful.'),
  sw('reengage', 'any', 'Re-engage: new offer', 'Hi {{first}}, I\'ve put together something new that fixes the problem you mentioned last time. Want me to send the details?'),
  sw('referral', 'any', 'Ask for a referral', 'Hi {{first}}, really glad this has been working for you. Do you know one other business owner who might want the same result? An intro would mean a lot.'),
  sw('referral', 'any', 'Ask for a review', 'Hi {{first}}, would you mind leaving a short review about your experience? It really helps. Two sentences is plenty: {{link}}'),
  sw('breakup', 'any', 'Break-up message', 'Hi {{first}}, I haven\'t heard back, so I\'ll assume now isn\'t the right time and stop reaching out. If that changes, just reply to this message. Wishing {{company}} a great year.'),
  sw('public', 'any', 'Public reply: helpful answer', 'Had the same problem with a client last year. What fixed it was following up with every enquiry the same day. Out of curiosity, how are you handling follow-ups now?'),
  sw('public', 'any', 'Public reply: ask a question', 'Good question. It depends a lot on how many enquiries you get each week. Roughly how many are you seeing? Happy to share what\'s worked at different sizes.'),
  sw('public', 'any', 'Public reply: recommend options', 'A few options depending on budget: do it by hand with a simple spreadsheet, use a free CRM, or pay someone to handle it. Which way are you leaning?'),
  sw('other', 'any', 'Thank you after a call', 'Thanks for your time today, {{first}}. As promised, here\'s the summary and next steps. Any questions, just reply here.'),
];
export const swipes = () => get('swipes', null) ?? seedSwipes();
const saveSwipes = (l) => set('swipes', l);
function seedSwipes() { const l = STARTER.map((x) => ({ id: uid(), ...x, tags: [], starter: true, uses: 0, createdAt: Date.now() })); saveSwipes(l); return l; }

/** Fill a swipe for one contact: the app's {{first}}/{{company}}/{{link}}… plus {{city}} and {{website}}. */
export function fillSwipe(text, p) {
  const t = String(text || '')
    .replace(/\{\{\s*city\s*\}\}/gi, (m) => (p.location || '').split(',')[0].trim() || m)
    .replace(/\{\{\s*website\s*\}\}/gi, (m) => p.website || m)
    .replace(/\{\{\s*company\s*\}\}/gi, (m) => p.company || m); // flagged for you to fill in, never "your team"
  return merge(t, p, campById(p.campaignId) || active());
}

/** How often each swipe was sent, and how many of those got a reply afterwards. */
export function swipeStats() {
  const st = {};
  for (const p of prospects()) {
    const msgs = p.messages || [];
    msgs.forEach((m, i) => {
      if (m.dir !== 'out' || !m.swipeId) return;
      const s = (st[m.swipeId] ||= { sent: 0, replies: 0 }); s.sent++;
      if (msgs.slice(i + 1).some((x) => x.dir === 'in')) s.replies++;
    });
  }
  return st;
}

/** Add or edit one swipe. Pass a partial object to prefill (e.g. from an AI draft). */
export function editSwipe(x = {}, after = () => go()) {
  const cur = { id: '', title: '', cat: 'other', channel: 'any', subject: '', text: '', tags: [], ...x };
  const m = modal(`<h2>${cur.id ? 'Edit' : 'Save to'} swipe file</h2>
    <label>Title</label><input type="text" id="swT" value="${esc(cur.title)}" placeholder="e.g. Follow-up with a tip">
    <div class="grid2"><div><label>Category</label><select id="swC">${Object.entries(SWIPE_CATS).map(([k, v]) => `<option value="${k}" ${cur.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div><label>Channel</label><select id="swH"><option value="any">Any channel</option>${Object.keys(CH).filter((k) => k !== 'call').map((k) => `<option value="${k}" ${cur.channel === k ? 'selected' : ''}>${CH[k].icon} ${CH[k].name}</option>`).join('')}</select></div></div>
    <label>Email subject (email only)</label><input type="text" id="swS" value="${esc(cur.subject)}">
    <label>Message</label><textarea id="swX" style="min-height:150px">${esc(cur.text)}</textarea>
    <p class="small muted">Fill-in fields: ${VARS.map((v) => `<code class="chip" data-var="${v}" style="cursor:pointer">${v}</code>`).join(' ')}. Click one to add it.</p>
    <label>Tags (comma separated)</label><input type="text" id="swG" value="${esc((cur.tags || []).join(', '))}">
    <div class="row" style="margin-top:12px"><button class="btn fit" id="swOk">Save</button><button class="btn ghost fit" id="swNo">Cancel</button></div>`);
  $$('[data-var]', m).forEach((c) => c.onclick = () => { const t = $('#swX', m); const at = t.selectionStart ?? t.value.length; t.value = t.value.slice(0, at) + c.dataset.var + t.value.slice(t.selectionEnd ?? at); t.focus(); });
  $('#swNo', m).onclick = () => m.remove();
  $('#swOk', m).onclick = () => {
    const text = $('#swX', m).value.trim(); if (!text) return toast('Write the message first', true);
    const item = { ...cur, id: cur.id || uid(), title: $('#swT', m).value.trim() || text.slice(0, 40), cat: $('#swC', m).value, channel: $('#swH', m).value, subject: $('#swS', m).value.trim(), text, tags: uniq($('#swG', m).value.split(',').map((t) => t.trim()).filter(Boolean)), createdAt: cur.createdAt || Date.now(), updatedAt: Date.now() };
    const l = swipes(); const i = l.findIndex((y) => y.id === item.id); if (i >= 0) l[i] = item; else l.unshift(item);
    saveSwipes(l); m.remove(); toast('Saved to your swipe file'); after();
  };
}

/** Pick a swipe and send it to one or more contacts, one at a time. You press Send in each app. */
export function sendFromSwipe(ids, preset = '') {
  const queue = ids.map((id) => prospects().find((p) => p.id === id)).filter(Boolean).filter((p) => !p.dnc);
  if (!queue.length) return toast('No contacts to send to (contacts marked Do not contact are skipped)', true);
  let at = 0, chosen = preset, q = '', cat = '';
  const m = modal('<div id="swp"></div>'); m.querySelector('.card').style.maxWidth = '880px';
  const stats = swipeStats();
  const render = () => {
    const p = queue[at]; if (!p) { m.remove(); toast('Done — every message is logged on its contact'); go(); return; }
    const list = swipes().filter((s) => (!cat || s.cat === cat) && (!q || JSON.stringify([s.title, s.text, s.tags]).toLowerCase().includes(q.toLowerCase())));
    const s = swipes().find((x) => x.id === chosen);
    const ready = Object.keys(CH).filter((k) => k !== 'call' && channelReady(k, p));
    const ch = s && s.channel !== 'any' && ready.includes(s.channel) ? s.channel : (ready.includes(get('swCh', 'linkedin')) ? get('swCh', 'linkedin') : ready[0] || '');
    $('#swp', m).innerHTML = `<div class="row"><h2 style="margin:0">🗂️ Send from swipe file</h2><span class="small muted fit">${queue.length > 1 ? `Contact ${at + 1} of ${queue.length}` : ''}</span></div>
      <p class="small"><b>To:</b> ${esc(p.name || p.email)} ${platformPill(p)} <span class="muted">${esc([p.headline, p.company].filter(Boolean).join(' · ').slice(0, 90))}</span></p>
      <div class="grid2"><div><div class="row"><input type="text" id="swQ" placeholder="Search your swipes…" value="${esc(q)}"><select id="swK" class="fit" style="width:auto"><option value="">All</option>${Object.entries(SWIPE_CATS).map(([k, v]) => `<option value="${k}" ${cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div style="max-height:340px;overflow:auto;margin-top:8px">${list.map((x) => `<div class="pitem ${x.id === chosen ? '' : 'dim'}" data-pick="${x.id}" style="cursor:pointer;margin:4px 0"><b>${esc(x.title)}</b> <span class="small muted">${x.channel === 'any' ? '' : CH[x.channel]?.icon || ''} ${stats[x.id] ? `· sent ${stats[x.id].sent}, ${stats[x.id].replies} replied` : ''}</span><div class="small muted">${esc(x.text.slice(0, 90))}…</div></div>`).join('') || '<p class="small muted">No swipes match.</p>'}</div></div>
      <div>${s ? `<label>Channel</label><select id="swCh">${ready.map((k) => `<option value="${k}" ${k === ch ? 'selected' : ''}>${CH[k].icon} ${CH[k].name}</option>`).join('')}</select>${ready.length ? '' : `<p class="small warn">This contact has no email, LinkedIn, phone, Instagram or Telegram yet. Open their card to add one, or copy the message.</p>`}
        <div id="swSubW" ${ch === 'email' ? '' : 'hidden'}><label>Subject</label><input type="text" id="swSub" value="${esc(fillSwipe(s.subject || s.title, p))}"></div>
        <label>Message (edit anything)</label><textarea id="swMsg" style="min-height:190px">${esc(fillSwipe(s.text, p))}</textarea><p class="small warn" id="swGap"></p>
        <div class="row" style="justify-content:flex-start;gap:6px"><button class="btn sm fit" id="swSend">Copy &amp; open</button><button class="btn sm ghost fit" id="swDone">✓ Mark sent${queue.length > 1 ? ' &amp; next' : ''}</button>${queue.length > 1 ? '<button class="btn sm ghost fit" id="swSkip">Skip →</button>' : ''}</div>` : '<p class="muted small" style="margin-top:30px">← Pick a message. It fills in this contact’s name, company and city, and you can edit every word before sending.</p>'}</div></div>`;
    const gap = () => { const g = gaps($('#swMsg', m)?.value || '', $('#swSub', m)?.value || ''); if ($('#swGap', m)) $('#swGap', m).textContent = g.length ? `Still to fill in: ${g.join(', ')}` : ''; return g; };
    gap();
    $('#swQ', m).oninput = (e) => { q = e.target.value; const pos = e.target.selectionStart; render(); const i = $('#swQ', m); i.focus(); i.setSelectionRange(pos, pos); };
    $('#swK', m).onchange = (e) => { cat = e.target.value; render(); };
    $$('[data-pick]', m).forEach((d) => d.onclick = () => { chosen = d.dataset.pick; render(); });
    if (!s) return;
    $('#swMsg', m).oninput = gap;
    $('#swCh', m).onchange = (e) => { set('swCh', e.target.value); $('#swSubW', m).hidden = e.target.value !== 'email'; };
    const msg = () => { const c = $('#swCh', m).value; let t = $('#swMsg', m).value.trim(); if (c === 'email') t = withFooter(t); return { c, t, sub: c === 'email' ? $('#swSub', m).value.trim() : '' }; };
    $('#swSend', m).onclick = async () => {
      const { c, t, sub } = msg(); if (!c) { await copy(t, 'Copied'); return; }
      if (gap().length) return toast('Fill in the {{fields}} first', true);
      if (!needChannel(c)) return; if (sentToday(c) >= settings().caps[c]) return toast(`Today’s ${CH[c].name} limit is reached (Settings)`, true);
      try { const url = sendUrl(c, p, { subject: sub, text: t }); if (!prefills(c)) await copy(t, 'Message copied — paste it and press Send'); window.open(url, '_blank'); } catch (e) { toast(e.message, true); }
    };
    $('#swDone', m).onclick = () => {
      const { c, t, sub } = msg(); if (!c) return toast('Pick a channel first', true);
      logSent(p.id, { channel: c, text: t, subject: sub, stepAdvance: false });
      updateProspect(p.id, (x) => { const last = x.messages[x.messages.length - 1]; if (last) last.swipeId = s.id; return x; });
      const l = swipes(); const i = l.findIndex((y) => y.id === s.id); if (i >= 0) { l[i].uses = (l[i].uses || 0) + 1; saveSwipes(l); }
      toast(`Logged on ${p.name || 'contact'}`); at++; render();
    };
    if ($('#swSkip', m)) $('#swSkip', m).onclick = () => { at++; render(); };
  };
  render();
}

/** Choose contacts for a swipe from the Swipe File page. */
function chooseContacts(swipeId) {
  const all = prospects().filter((p) => !p.dnc); let q = '';
  const m = modal('<div id="chc"></div>');
  const render = () => {
    const l = all.filter((p) => !q || JSON.stringify([p.name, p.company, p.headline, p.tags]).toLowerCase().includes(q.toLowerCase())).slice(0, 200);
    $('#chc', m).innerHTML = `<h2>Send to which contacts?</h2><input type="text" id="chQ" placeholder="Search contacts…" value="${esc(q)}">
      <div style="max-height:320px;overflow:auto;margin:8px 0">${l.map((p) => `<label class="row" style="justify-content:flex-start;gap:8px;margin:4px 0"><input type="checkbox" class="fit" value="${p.id}"> <span>${esc(p.name || p.email)} <span class="small muted">${esc(p.company || '')}</span></span></label>`).join('') || '<p class="small muted">No contacts yet.</p>'}</div>
      <button class="btn fit" id="chGo">Next →</button>`;
    $('#chQ', m).oninput = (e) => { q = e.target.value; render(); const i = $('#chQ', m); i.focus(); i.setSelectionRange(q.length, q.length); };
    $('#chGo', m).onclick = () => { const ids = $$('input[type=checkbox]:checked', m).map((c) => c.value); if (!ids.length) return toast('Tick at least one contact', true); m.remove(); sendFromSwipe(ids, swipeId); };
  };
  render();
}

export function viewSwipe(el) {
  const f = get('swQ', { q: '', cat: '' }); const stats = swipeStats(); const all = swipes();
  const list = all.filter((s) => (!f.cat || s.cat === f.cat) && (!f.q || JSON.stringify([s.title, s.text, s.tags]).toLowerCase().includes(f.q.toLowerCase())));
  const rate = (s) => { const x = stats[s.id]; return x?.sent ? `<span class="pill" title="Sent ${x.sent} times; ${x.replies} of those people replied">${x.sent} sent · ${Math.round((x.replies / x.sent) * 100)}% replied</span>` : ''; };
  el.innerHTML = `<h1>🗂️ Swipe File</h1><p class="sub">Your library of proven messages. Pick one, and it fills in each person’s name, company and city. Edit it, then press Send yourself. Every send is logged, so you can see which messages get replies.</p>
  <div class="card"><div class="row"><input type="text" id="sQ" placeholder="Search messages…" value="${esc(f.q)}"><select id="sC" class="fit" style="width:auto"><option value="">All categories (${all.length})</option>${Object.entries(SWIPE_CATS).map(([k, v]) => { const n = all.filter((s) => s.cat === k).length; return n ? `<option value="${k}" ${f.cat === k ? 'selected' : ''}>${v} (${n})</option>` : ''; }).join('')}</select>
  <button class="btn fit" id="sNew">＋ New message</button><button class="btn ghost fit" id="sExp">⬇ Export</button><label class="btn ghost fit" style="margin:0">⬆ Import<input type="file" id="sImp" accept=".json" hidden></label></div>
  <p class="small muted" style="margin-bottom:0">Tip: in the CRM, tick several contacts and click <b>🗂️ Send from swipe file</b> to work through them one by one. In the Inbox and Conversations, click <b>🗂️ Save</b> on any AI draft you like.</p></div>
  ${list.length ? `<div class="grid2">${list.map((s) => `<div class="card"><div class="row"><h3 style="margin:0">${esc(s.title)}</h3><span class="fit small muted">${SWIPE_CATS[s.cat] || ''}</span></div>
    <div class="small" style="margin:6px 0">${s.channel === 'any' ? '<span class="pill">Any channel</span>' : `<span class="pill">${CH[s.channel]?.icon || ''} ${CH[s.channel]?.name || s.channel}</span>`} ${rate(s)} ${(s.tags || []).map((t) => `<span class="pill">${esc(t)}</span>`).join(' ')}</div>
    ${s.subject ? `<p class="small"><b>Subject:</b> ${esc(s.subject)}</p>` : ''}<p class="small" style="white-space:pre-wrap">${esc(s.text)}</p>
    <div class="row" style="justify-content:flex-start;gap:6px"><button class="btn sm fit" data-send="${s.id}">📤 Send to…</button><button class="btn sm ghost fit" data-cp="${s.id}">Copy</button><button class="btn sm ghost fit" data-ed="${s.id}">Edit</button><button class="btn sm ghost fit" data-dup="${s.id}">Duplicate</button><button class="btn sm ghost fit danger-t" data-del="${s.id}">Delete</button></div></div>`).join('')}</div>` : `<div class="card empty">No messages match. ${all.length ? '' : '<button class="btn sm" id="sSeed">Load the 30 starter messages</button>'}</div>`}`;
  const save = () => set('swQ', { q: $('#sQ').value, cat: $('#sC').value });
  let t; $('#sQ').oninput = () => { clearTimeout(t); t = setTimeout(() => { save(); go(); const i = $('#sQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  $('#sC').onchange = () => { save(); go(); };
  $('#sNew').onclick = () => editSwipe();
  if ($('#sSeed')) $('#sSeed').onclick = () => { set('swipes', null); seedSwipes(); go(); };
  $('#sExp').onclick = () => download(JSON.stringify({ format: 'clientsniper-swipes', version: 1, swipes: swipes().map(({ id, uses, ...x }) => x) }, null, 2), 'clientsniper-swipe-file.json', 'application/json');
  $('#sImp').onchange = async (e) => {
    try {
      const j = JSON.parse(await e.target.files[0].text()); const items = (j.format === 'clientsniper-swipes' ? j.swipes : []).filter((x) => x && typeof x.text === 'string');
      if (!items.length) throw new Error('That file has no ClientSniper swipes in it.');
      const have = new Set(swipes().map((s) => s.text.trim()));
      const add = items.filter((x) => !have.has(x.text.trim())).map((x) => ({ id: uid(), title: String(x.title || x.text.slice(0, 40)).slice(0, 120), cat: SWIPE_CATS[x.cat] ? x.cat : 'other', channel: CH[x.channel] ? x.channel : 'any', subject: String(x.subject || '').slice(0, 200), text: x.text.slice(0, 5000), tags: Array.isArray(x.tags) ? x.tags.map(String).slice(0, 10) : [], uses: 0, createdAt: Date.now() }));
      saveSwipes([...add, ...swipes()]); toast(`${add.length} messages imported${items.length > add.length ? ` (${items.length - add.length} you already had)` : ''}`); go();
    } catch (err) { toast(err.message || 'Could not read that file', true); }
  };
  const find = (id) => swipes().find((s) => s.id === id);
  $$('[data-send]').forEach((b) => b.onclick = () => chooseContacts(b.dataset.send));
  $$('[data-cp]').forEach((b) => b.onclick = () => copy(find(b.dataset.cp).text, 'Copied'));
  $$('[data-ed]').forEach((b) => b.onclick = () => editSwipe(find(b.dataset.ed)));
  $$('[data-dup]').forEach((b) => b.onclick = () => { const s = find(b.dataset.dup); editSwipe({ ...s, id: '', title: s.title + ' (copy)', createdAt: 0 }); });
  $$('[data-del]').forEach((b) => b.onclick = () => { const s = find(b.dataset.del); if (!confirm(`Delete “${s.title}” from your swipe file?`)) return; saveSwipes(swipes().filter((x) => x.id !== s.id)); go(); });
}

// ───────── Conversation Finder ─────────
const enc = encodeURIComponent;
const redditUser = (p) => (String(p.profile || '').match(/reddit\.com\/(?:user|u)\/([^/?#]+)/i) || [])[1] || '';
const xHandle = (p) => (String(p.profile || '').match(/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})/i) || [])[1] || '';
const platOf = (p) => p.source === 'reddit' ? 'reddit' : p.source === 'youtube-comment' ? 'youtube' : p.source === 'x' ? 'x' : p.source === 'quora' ? 'quora' : (p.source || 'other');
export const isPost = (p) => !!p.postText;

function searchLinks(ideas) {
  const k = ideas.keywords || [], subs = ideas.subreddits || [], yt = ideas.youtube || [];
  const a = (href, label) => `<a class="chip" target="_blank" rel="noopener" href="${safeUrl(href)}">${esc(label)}</a>`;
  return `<p class="small"><b>Reddit, newest first:</b> ${k.map((x) => a(`https://www.reddit.com/search/?q=${enc(x)}&sort=new`, x)).join(' ')}</p>
    <p class="small"><b>Subreddits:</b> ${subs.map((s) => a(`https://www.reddit.com/r/${enc(String(s).replace(/^r\//, ''))}/new/`, 'r/' + String(s).replace(/^r\//, ''))).join(' ')}</p>
    <p class="small"><b>X, latest:</b> ${k.map((x) => a(`https://x.com/search?q=${enc(x)}&f=live`, x)).join(' ')}</p>
    <p class="small"><b>YouTube videos (people ask questions in the comments):</b> ${yt.map((x) => a(`https://www.youtube.com/results?search_query=${enc(x)}`, x)).join(' ')}</p>`;
}

export function viewConversations(el) {
  const c = active() || {}; const ideas = get('convIdeas', null); const f = get('convF', { min: 0, show: 'open' });
  const posts = prospects().filter(isPost).filter((p) => (f.show === 'all' || !(p.messages || []).length) && (p.intent?.score || 0) >= f.min)
    .sort((a, b) => (b.intent?.score || 0) - (a.intent?.score || 0) || (b.createdAt || 0) - (a.createdAt || 0));
  const unscored = prospects().filter((p) => isPost(p) && !p.intent).length;
  el.innerHTML = `<h1>💬 Conversation Finder</h1><p class="sub">Find people who are posting about the problem you solve, see who’s most ready for help, and start a real conversation: a helpful reply in the thread, or a DM. The first message never has a link or a pitch. Share your link only once they ask.</p>
  <div class="grid2"><div class="card"><h2>1. Where to look</h2><label>Topic</label><input type="text" id="cvT" value="${esc(get('convTopic', c.offerWhat || c.audience || ''))}" placeholder="e.g. getting more clients for a med spa">
    <button class="btn sm" id="cvIdeas" style="margin-top:8px">✨ Find search ideas</button>${ideas ? `<div style="margin-top:10px">${searchLinks(ideas)}</div>` : '<p class="small muted">The AI suggests what people type when they have this problem, and where they post. Each idea opens the search in a new tab.</p>'}</div>
  <div class="card"><h2>2. Save the posts worth answering</h2><p class="small">On a <b>Reddit post</b>, an <b>X post</b> or a <b>YouTube comment</b> (click the comment’s date to open its own link), click the orange <b>＋ Save to ClientSniper</b> button (extension 1.5 or newer). It saves that one post and its author. Or paste one here:</p>
    <div class="grid2"><div><label>Their name or @username</label><input type="text" id="cvA"></div><div><label>Link to the post</label><input type="text" id="cvU" placeholder="https://…"></div></div>
    <label>What they wrote</label><textarea id="cvX" style="min-height:70px"></textarea><button class="btn sm ghost" id="cvAdd">Add post</button></div></div>
  <div class="card"><div class="row"><h2 style="margin:0">3. Answer them</h2><select id="cvMin" class="fit" style="width:auto">${[0, 5, 7].map((n) => `<option value="${n}" ${+f.min === n ? 'selected' : ''}>${n ? `Score ${n}+` : 'Any score'}</option>`).join('')}</select><select id="cvShow" class="fit" style="width:auto"><option value="open" ${f.show === 'open' ? 'selected' : ''}>Not contacted yet</option><option value="all" ${f.show === 'all' ? 'selected' : ''}>All saved posts</option></select>${unscored ? `<button class="btn sm fit" id="cvScore">✨ Score ${unscored} for buying intent</button>` : ''}</div>
  ${posts.length ? posts.slice(0, 60).map((p) => { const pl = platOf(p); const v = p.postDraft; return `<div class="caption" style="margin-top:12px"><header><span>${p.intent ? `<span class="score s${Math.max(1, Math.min(10, Math.round(p.intent.score / 2) * 2))}" title="${esc(p.intent.why || '')}">${p.intent.score}/10</span> ` : ''}<b>${esc(p.name)}</b> ${platformPill(p)} <span class="small muted">${esc(p.community || '')} · ${ago(p.createdAt)}</span></span>${p.postUrl ? `<a class="btn sm ghost" target="_blank" rel="noopener" href="${safeUrl(p.postUrl)}">Open post</a>` : ''}</header>
    <p class="small" style="white-space:pre-wrap">${esc(String(p.postText).slice(0, 500))}${String(p.postText).length > 500 ? '…' : ''}</p>${p.intent?.why ? `<p class="small muted">Why: ${esc(p.intent.why)} (${esc(p.intent.intent || '')})</p>` : ''}
    <div class="row" style="justify-content:flex-start;gap:6px"><button class="btn sm fit" data-wr="${p.id}" data-mode="public">✍️ Write a reply</button>${pl !== 'youtube' ? `<button class="btn sm ghost fit" data-wr="${p.id}" data-mode="dm">✉️ Write a DM</button>` : ''}<button class="btn sm ghost fit" data-sw="${p.id}">🗂️ Use a swipe</button>${(p.messages || []).length ? `<span class="pill">Contacted ${ago(p.lastContact)}</span>` : ''}</div>
    ${v ? v.versions.map((x, i) => `<div class="caption" style="margin-top:8px"><header>${esc(x.angle || 'Option ' + (i + 1))} · ${v.mode === 'dm' ? 'DM' : 'public reply'}<span><button class="btn sm ghost" data-svs="${p.id}" data-i="${i}">🗂️ Save</button></span></header><textarea data-txt="${p.id}-${i}" style="min-height:90px">${esc(x.text)}</textarea>
      <div class="row" style="justify-content:flex-start;gap:6px"><button class="btn sm fit" data-go="${p.id}" data-i="${i}">Copy &amp; open ${v.mode === 'dm' ? 'DM' : 'post'}</button><button class="btn sm ghost fit" data-ok="${p.id}" data-i="${i}">✓ Mark sent</button></div></div>`).join('') : ''}</div>`; }).join('') : '<p class="small muted" style="margin-top:12px">No saved posts yet. Use step 1 to find conversations, then save the ones worth answering.</p>'}</div>`;

  $('#cvIdeas').onclick = (e) => busy(e.currentTarget, async () => {
    const topic = $('#cvT').value.trim(); if (!topic) return toast('Type your topic first', true); set('convTopic', topic);
    const j = await ai(P.keywordPrompt({ topic, audience: c.audience, offerWhat: c.offerWhat }));
    set('convIdeas', { keywords: (j.keywords || []).map(String).slice(0, 14), subreddits: (j.subreddits || []).map(String).slice(0, 10), youtube: (j.youtube || []).map(String).slice(0, 6) }); go();
  });
  $('#cvAdd').onclick = () => {
    const name = $('#cvA').value.trim(), url = $('#cvU').value.trim(), text = $('#cvX').value.trim(); if (!name || !text) return toast('Add their name and what they wrote', true);
    let source = 'other', profile = ''; try { const u = new URL(url); if (/reddit\.com$/.test(u.hostname.replace(/^www\.|^old\./, '')) || /reddit\.com/.test(u.hostname)) { source = 'reddit'; const au = name.replace(/^u\/|^@/, ''); profile = `https://www.reddit.com/user/${au}`; } else if (/(^|\.)(x|twitter)\.com$/.test(u.hostname)) { source = 'x'; profile = `https://x.com/${(u.pathname.split('/')[1] || name.replace(/^@/, ''))}`; } else if (/youtube\.com$/.test(u.hostname.replace(/^www\./, ''))) source = 'youtube-comment'; else if (/(^|\.)quora\.com$/.test(u.hostname)) { source = 'quora'; const a = u.pathname.match(/\/answer\/([^/]+)/); profile = a ? `https://www.quora.com/profile/${a[1]}` : ''; } } catch {}
    addProspects([{ name, postUrl: url, postText: text.slice(0, 3000), profile, source, community: '', tags: ['conversation'] }], { source }); toast('Post added'); go();
  };
  const sv = () => set('convF', { min: +$('#cvMin').value, show: $('#cvShow').value });
  $('#cvMin').onchange = () => { sv(); go(); }; $('#cvShow').onchange = () => { sv(); go(); };
  if ($('#cvScore')) $('#cvScore').onclick = (e) => busy(e.currentTarget, async () => {
    const todo = prospects().filter((p) => isPost(p) && !p.intent).slice(0, 15);
    const j = await ai(P.intentPrompt({ campaign: campCtx(c), posts: todo.map((p) => ({ platform: platOf(p), community: p.community, author: p.name, text: p.postText })) }));
    for (const s of j.scores || []) { const p = todo[+s.i]; if (!p) continue; const score = Math.max(1, Math.min(10, Math.round(+s.score) || 1)); updateProspect(p.id, (x) => { x.intent = { score, why: String(s.why || '').slice(0, 200), intent: String(s.intent || '').slice(0, 20) }; return x; }); }
    toast(`Scored ${todo.length} posts`); go();
  });
  const get1 = (id) => prospects().find((p) => p.id === id);
  $$('[data-wr]').forEach((b) => b.onclick = () => busy(b, async () => {
    const p = get1(b.dataset.wr); const mode = b.dataset.mode;
    const j = await ai(P.postReplyPrompt({ campaign: campCtx(campById(p.campaignId) || c), post: { platform: platOf(p), community: p.community, author: p.name, text: p.postText }, mode }));
    updateProspect(p.id, (x) => { x.postDraft = { mode, versions: (j.versions || []).filter((v) => v && v.text).slice(0, 3).map((v) => ({ angle: String(v.angle || ''), text: String(v.text) })) }; return x; }); go();
  }));
  $$('[data-sw]').forEach((b) => b.onclick = () => sendFromSwipe([b.dataset.sw]));
  const txt = (b) => $(`[data-txt="${b.dataset.go || b.dataset.ok || b.dataset.svs}-${b.dataset.i}"]`).value.trim();
  $$('[data-svs]').forEach((b) => b.onclick = () => { const p = get1(b.dataset.svs); editSwipe({ text: txt(b), cat: p.postDraft.mode === 'dm' ? 'opener' : 'public', title: (p.postDraft.versions[+b.dataset.i]?.angle || 'Reply') + ' (' + platOf(p) + ')' }); });
  $$('[data-go]').forEach((b) => b.onclick = async () => {
    const p = get1(b.dataset.go); const t = txt(b); const mode = p.postDraft.mode; const pl = platOf(p);
    if (p.dnc) return toast('This contact is marked Do not contact', true);
    if (mode === 'dm' && pl === 'reddit' && redditUser(p)) { window.open(`https://www.reddit.com/message/compose/?to=${enc(redditUser(p))}&message=${enc(t)}`, '_blank'); return; }
    await copy(t, mode === 'dm' ? 'Copied — paste it in the DM and press Send' : 'Copied — paste it as a reply and press Send');
    const url = mode === 'dm' ? (pl === 'x' && xHandle(p) ? `https://x.com/${xHandle(p)}` : p.profile || p.postUrl) : p.postUrl;
    if (/^https?:\/\//i.test(url || '')) window.open(url, '_blank');
  });
  $$('[data-ok]').forEach((b) => b.onclick = () => {
    const p = get1(b.dataset.ok); const t = txt(b);
    updateProspect(p.id, (x) => { x.messages = [...(x.messages || []), { dir: 'out', channel: platOf(p), text: (x.postDraft.mode === 'dm' ? '' : '[Public reply] ') + t, at: Date.now() }]; x.lastContact = Date.now(); x.postDraft = null; return x; });
    toast('Logged. When they answer, add their reply in the Inbox.'); go();
  });
}
