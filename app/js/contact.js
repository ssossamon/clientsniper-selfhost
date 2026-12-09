// Contact drawer: details, research brief, timeline, enroll, log reply / call.
import * as P from './prompts.js';
import { sendFromSwipe } from './swipe.js';
import { $, $$, esc, toast, busy, copy, ago, when, DAY, dueAt, CH, STATUS, statusPill, chanPill, prospects, updateProspect, campaigns, campById, campCtx, ai, go, sendUrl, logReply, uniq, saveProspects, enhance, platformPill } from './core.js';

/** Start people on step 1. Bulk enrolls skip anyone already talking to you or mid-sequence; `force` is for one contact picked by hand. */
export function enroll(ids, campaignId, { force = false } = {}) {
  const c = campaigns().find((x) => x.id === campaignId); if (!c) return toast('Pick a campaign first', true);
  if (!c.steps?.length) return toast('That campaign has no steps yet — build them in Campaign Builder.', true);
  const want = new Set(ids); const skip = force ? [] : ['won', 'lost', 'meeting', 'replied', 'interested', 'in_sequence'];
  let n = 0, skipped = 0, dnc = 0; const l = prospects().map((p) => { if (!want.has(p.id)) return p; if (p.dnc) { dnc++; return p; } if (skip.includes(p.status)) { skipped++; return p; } n++; return { ...p, campaignId, status: 'in_sequence', stepIndex: 0, nextAt: dueAt(c.steps[0].waitDays), draft: null }; });
  saveProspects(l); toast(`${n} enrolled in “${c.name}” — they’re in your Send Queue${skipped ? ` · ${skipped} skipped (already replied, booked or in a sequence)` : ''}${dnc ? ` · ${dnc} skipped (Do not contact)` : ''}`, n === 0); return n;
}

import * as K from './core.js';
import { generateDm, dmChannels, DM_GOALS, markDmSent, saveDmText, isPerson } from './dm.js';

export function openContact(id) {
  const p = prospects().find((x) => x.id === id); if (!p) return;
  document.querySelector('.drawer')?.remove();
  if (p.unread) updateProspect(id, (x) => { x.unread = false; return x; });
  const d = document.createElement('div'); d.className = 'drawer';
  const c = campById(p.campaignId);
  const field = (k, label, type = 'text') => `<div><label>${label}</label><input type="${type}" data-f="${k}" value="${esc(p[k] || '')}"></div>`;
  const tl = [...(p.messages || []).map((m) => ({ at: m.at, html: `${m.dir === 'out' ? '➡️ You' : '⬅️ ' + esc(String(p.name || '').split(' ')[0] || 'Them')} · ${chanPill(m.channel)}<br>${esc(m.text)}` })), ...(p.calls || []).map((k) => ({ at: k.at, html: `📞 Call · <b>${esc(k.outcome || '')}</b><br>${esc(k.summary || k.notes || '')}` }))].sort((a, b) => b.at - a.at);
  d.innerHTML = `<button class="x" title="Close">✕</button>
  <h2 style="margin-right:30px">${esc(p.name || p.email || 'Contact')}</h2><p class="small muted">${esc(p.headline || '')}${p.company ? ' · ' + esc(p.company) : ''} ${p.score ? `· fit <b>${p.score}/10</b>` : ''}</p>
  <div class="row" style="justify-content:flex-start;gap:6px">${platformPill(p)}${p.dnc ? '<span class="pill warn">⛔ Do not contact</span>' : ''}${statusPill(p.status)} ${c && p.status === 'in_sequence' ? `<span class="small muted">“${esc(c.name)}” step ${(p.stepIndex || 0) + 1}/${c.steps?.length || 0} · ${when(p.nextAt)}</span>` : ''}</div>
  ${dmCard(p)}
  <div class="card" style="margin-top:12px"><h3>Status &amp; campaign</h3><div class="row"><select id="dStatus">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <select id="dCamp"><option value="">— campaign —</option>${campaigns().map((x) => `<option value="${x.id}" ${x.id === p.campaignId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button class="btn sm fit" id="dEnroll">Enroll</button></div><label class="row" style="justify-content:flex-start;gap:8px;margin-top:8px"><input type="checkbox" id="dDnc" style="width:auto" ${p.dnc ? 'checked' : ''}> ⛔ Do not contact: they opted out. Takes them out of every campaign and blocks messages and calls.</label></div>
  <div class="card"><h3>Details</h3><div class="grid2">${field('name', 'Name')}${field('headline', 'Headline / role')}${field('company', 'Company')}${field('location', 'Location')}${field('email', 'Email', 'email')}${field('phone', 'Phone / WhatsApp (with country code)')}${field('linkedin', 'LinkedIn URL')}${field('instagram', 'Instagram')}${field('telegram', 'Telegram')}${field('website', 'Website')}${field('profile', 'Profile / listing link (where you found them)')}</div>
  <label>Tags / audiences (comma separated)</label><input type="text" id="dTags" value="${esc((p.tags || []).join(', '))}"><label>Notes</label><textarea id="dNotes" style="min-height:70px">${esc(p.notes || '')}</textarea>
  <div class="row" style="margin-top:10px;justify-content:flex-start;gap:6px"><button class="btn sm fit" id="dSave">💾 Save</button><button class="btn sm ghost fit" id="dSwipe">🗂️ Swipe file</button>${Object.keys(CH).map((k) => `<a class="btn sm ghost fit" target="_blank" data-open="${k}">${CH[k].icon} ${CH[k].name}</a>`).join('')}</div></div>
  <div class="card"><h3>🔎 Research brief</h3>${p.research ? `<p>${esc(p.research.summary)}</p><ul class="small">${(p.research.icebreakers || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>${p.research.watchOut ? `<p class="small lock-note">Watch out: ${esc(p.research.watchOut)}</p>` : ''}` : '<p class="small muted">Paste their LinkedIn “About”, recent posts or website text — the AI pulls out pain points and icebreakers.</p>'}
  <textarea id="dPaste" placeholder="Paste profile / website / posts text…" style="min-height:70px"></textarea><button class="btn sm ghost" id="dResearch">✨ Build brief</button></div>
  <div class="card"><h3>⬅️ Log a reply they sent</h3><div class="row"><select id="rCh">${Object.keys(CH).filter((k) => k !== 'call').map((k) => `<option value="${k}">${CH[k].name}</option>`).join('')}</select></div><textarea id="rText" placeholder="Paste what they wrote…" style="min-height:70px"></textarea><button class="btn sm" id="rLog">Add to inbox</button></div>
  <div class="card"><h3>Timeline</h3><div class="tl">${tl.map((t) => `<div><small>${new Date(t.at).toLocaleString()} · ${ago(t.at)}</small>${t.html}</div>`).join('') || '<p class="small muted">Nothing yet.</p>'}</div></div>
  <button class="btn ghost sm danger-t" id="dDel">Delete contact</button>`;
  d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Contact details');
  document.body.appendChild(d); enhance(d); $('.x', d).focus();
  const close = () => { d.remove(); go(); };
  $('.x', d).onclick = close;
  const read = () => { const o = {}; $$('[data-f]', d).forEach((i) => (o[i.dataset.f] = i.value.trim())); return o; };
  $$('[data-open]', d).forEach((a) => { const k = a.dataset.open; const cur = { ...p, ...read() }; const ok = { email: cur.email, linkedin: cur.linkedin, whatsapp: cur.phone, instagram: cur.instagram, telegram: cur.telegram, call: cur.phone }[k]; if (!ok || p.dnc) a.classList.add('hide'); else a.href = sendUrl(k, cur); });
  wireDm(d, id, close);
  $('#dDnc', d).onchange = (e) => { const on = e.target.checked; updateProspect(id, (x) => ({ ...x, dnc: on, ...(on ? { status: x.status === 'in_sequence' ? 'paused' : x.status, nextAt: 0, callDue: false, callbackAt: 0, draft: null, dncAt: Date.now() } : {}) })); toast(on ? 'Marked Do not contact — removed from campaigns' : 'Do not contact removed'); d.remove(); openContact(id); };
  $('#dSwipe', d).onclick = () => { d.remove(); sendFromSwipe([p.id]); };
  $('#dSave', d).onclick = () => { updateProspect(id, (x) => ({ ...x, ...read(), tags: uniq($('#dTags', d).value.split(',')), notes: $('#dNotes', d).value })); toast('Saved'); };
  $('#dStatus', d).onchange = (e) => { updateProspect(id, (x) => { x.status = e.target.value; if (e.target.value !== 'in_sequence') x.nextAt = 0; return x; }); toast('Status updated'); };
  $('#dEnroll', d).onclick = () => { const cid = $('#dCamp', d).value; if (!cid) return toast('Pick a campaign', true); updateProspect(id, (x) => ({ ...x, ...read() })); enroll([id], cid, { force: true }); d.remove(); openContact(id); };
  $('#dResearch', d).onclick = (e) => busy(e.currentTarget, async () => {
    const pasted = $('#dPaste', d).value.trim(); if (!pasted) throw new Error('Paste some profile or website text first.');
    const j = await ai(P.researchPrompt({ campaign: campCtx(c), prospect: p, pasted }));
    updateProspect(id, (x) => { x.research = j; if (+j.fit) x.score = Math.max(1, Math.min(10, Math.round(+j.fit))); if (!x.company && j.company) x.company = j.company; if (!x.headline && j.role) x.headline = j.role; return x; });
    d.remove(); openContact(id); toast('Brief ready');
  });
  $('#rLog', d).onclick = () => { const t = $('#rText', d).value.trim(); if (!t) return; logReply(id, { channel: $('#rCh', d).value, text: t }); toast('Reply logged — the sequence stopped for them. Answer it in the Inbox.'); d.remove(); location.hash = 'inbox'; };
  $('#dDel', d).onclick = () => { if (!confirm('Delete this contact?')) return; saveProspects(prospects().filter((x) => x.id !== id)); close(); };
}

// ── ✉️ Message: the AI writes it, you edit it, you copy it and press Send yourself ──
function dmCard(p) {
  const chans = dmChannels(p);
  if (p.dnc) return '<div class="card" id="dmCard" style="margin-top:12px"><h3>✉️ Message</h3><p class="small muted">Marked Do not contact, so messages are switched off.</p></div>';
  if (!isPerson(p) || !chans.length) return `<div class="card" id="dmCard" style="margin-top:12px"><h3>✉️ Message</h3><p class="small muted">${isPerson(p) ? 'No way to message them yet. Save them from their profile page, or add an email, phone or handle under Details.' : 'This is a group or community page, not a person.'}</p></div>`;
  const dm = p.dm || {}; const ch = chans.includes(dm.channel) ? dm.channel : chans[0];
  const goals = Object.entries(DM_GOALS).filter(([k]) => k !== 'reply' || p.postText);
  return `<div class="card" id="dmCard" style="margin-top:12px"><h3>✉️ Message</h3>
  <div class="row"><select id="dmCh">${chans.map((k) => `<option value="${k}" ${k === ch ? 'selected' : ''}>${CH[k].icon} ${CH[k].name}</option>`).join('')}</select>
  <select id="dmGoal">${goals.map(([k, v]) => `<option value="${k}" ${(dm.goal || (p.postText ? 'reply' : 'intro')) === k ? 'selected' : ''}>${K.esc(v)}</option>`).join('')}</select>
  <button class="btn sm fit" id="dmWrite">✨ Write it</button></div>
  <input type="text" id="dmSu" placeholder="Subject" value="${K.esc(dm.subject || '')}" ${ch === 'email' ? '' : 'hidden'}>
  <textarea id="dmTx" style="min-height:120px" placeholder="Click ✨ Write it and the message appears here. Edit it any way you like.">${K.esc(dm.text || '')}</textarea>
  <div class="small muted" id="dmN"></div>
  <div class="row" style="justify-content:flex-start;gap:6px;margin-top:6px"><button class="btn sm fit" id="dmGo">Copy &amp; open</button><button class="btn sm ghost fit" id="dmDone">✓ Mark sent</button><button class="btn sm ghost fit" id="dmSched">📅 Schedule…</button></div>
  <p class="small muted">Nothing is sent for you. Copy &amp; open copies the message and opens where you send it. You press Send.</p></div>`;
}
function wireDm(d, id, close) {
  const box = K.$('#dmCard', d); if (!box || !K.$('#dmWrite', box)) return;
  const cur = () => ({ channel: K.$('#dmCh', box).value, goal: K.$('#dmGoal', box).value, text: K.$('#dmTx', box).value.trim(), subject: K.$('#dmSu', box).value.trim() });
  const count = () => { const { channel, text } = cur(); const n = text.length; K.$('#dmN', box).textContent = `${n} characters${channel === 'linkedin' && n > 280 ? ' (too long for a LinkedIn connection note; fine as a message to a connection)' : ''}`; K.$('#dmSu', box).hidden = channel !== 'email'; };
  count();
  K.$('#dmCh', box).onchange = count;
  K.$('#dmTx', box).oninput = count;
  K.$('#dmTx', box).onchange = () => saveDmText(id, cur().text, cur().subject);
  K.$('#dmSu', box).onchange = () => saveDmText(id, cur().text, cur().subject);
  K.$('#dmWrite', box).onclick = (e) => K.busy(e.currentTarget, async () => {
    const p = K.prospects().find((x) => x.id === id); const { channel, goal } = cur();
    const dm = await generateDm(p, { channel, goal });
    K.$('#dmTx', box).value = dm.text; K.$('#dmSu', box).value = dm.subject; count(); K.toast('Message written. Edit it, then Copy & open.');
  });
  K.$('#dmGo', box).onclick = async () => {
    const p = K.prospects().find((x) => x.id === id); const { channel, text, subject } = cur();
    if (!text) return K.toast('Write or type the message first', true);
    const miss = K.gaps(subject, text); if (miss.length) return K.toast(`Fill in ${miss.join(', ')} first`, true);
    if (!K.needChannel(channel)) return;
    if (K.sentToday(channel) >= K.settings().caps[channel] && !confirm(`You are over today’s ${CH[channel].name} limit (${K.settings().caps[channel]}). Open it anyway?`)) return;
    saveDmText(id, text, subject);
    try {
      const body = channel === 'email' ? K.withFooter(text) : text;
      const url = K.sendUrl(channel, { ...p, ...Object.fromEntries(K.$$('[data-f]', d).map((i) => [i.dataset.f, i.value.trim()])) }, { subject, text: body });
      if (!K.prefills(channel)) await K.copy(subject ? `${subject}\n\n${body}` : body, 'Message copied. Paste it and press Send.');
      window.open(url, '_blank'); K.toast(K.prefills(channel) ? 'Opened with your message. Press Send.' : 'Message copied and opened. Paste it and press Send, then click Mark sent.');
    } catch (e) { K.toast(e.message, true); }
  };
  K.$('#dmDone', box).onclick = () => { const { text, subject } = cur(); if (!text) return; saveDmText(id, text, subject); if (markDmSent(id)) { K.toast('Logged as sent'); d.remove(); openContact(id); } };
  K.$('#dmSched', box).onclick = async () => { const { channel, text, subject } = cur(); if (!text) return K.toast('Write the message first', true); saveDmText(id, text, subject); const { openSchedule } = await import('./planner.js'); d.remove(); openSchedule([id], '', { text, kind: 'custom' }); };
}
