// ClientSniper AI — Engage / Call & book / Office views.
import * as P from './prompts.js';
import {
  $, $$, esc, safeUrl, toast, busy, copy, ago, when, download, uniq, modal, DAY, CH, STATUS, statusPill, chanPill,
  settings, campaigns, saveCampaigns, prospects, saveProspects, active, activeId, campById, campCtx, updateProspect, sentToday, dueAt, okStatus, gaps, guardWs,
  get, set, uid, go, ai, needPro, needChannel, upgradeModal, tier, tierId, merge, sendUrl, withFooter, prefills, channelReady, missingFor,
  logSent, calendarUrl, ics, firstName,
} from './core.js';
import { openContact, enroll } from './contact.js';
import { editSwipe, sendFromSwipe } from './swipe.js';

const allowedCh = () => Object.keys(CH).filter((k) => tier().channels.includes(k));
export const newCampaign = (o = {}) => ({ id: uid(), name: 'New campaign', offerName: '', offerWhat: '', audience: '', link: '', booking: '', senderName: '', voice: 'friendly, direct, practical', steps: [], createdAt: Date.now(), ...o });
const stepOf = (p) => campById(p.campaignId)?.steps?.[p.stepIndex || 0];
export function dueQueue() { const now = Date.now(); return prospects().filter((p) => !p.dnc && p.status === 'in_sequence' && p.nextAt <= now && stepOf(p) && stepOf(p).channel !== 'call'); }
export const callsDue = () => { const now = Date.now(); return prospects().filter((p) => !p.dnc).filter((p) => (p.callDue && (!p.callbackAt || p.callbackAt <= now)) || (p.status === 'in_sequence' && stepOf(p)?.channel === 'call' && p.nextAt <= now)); };
function advance(p) {
  const c = campById(p.campaignId); p.stepIndex = (p.stepIndex || 0) + 1; const next = c?.steps?.[p.stepIndex];
  if (next) p.nextAt = dueAt(next.waitDays); else { p.nextAt = 0; p.status = 'paused'; }
  return p;
}

// ───────── Campaign Builder ─────────
export function viewCampaigns(el) {
  const cs = campaigns(); const editId = get('editCamp', activeId());
  const c = cs.find((x) => x.id === editId) || cs[0];
  el.innerHTML = `<h1>🧩 Campaign Builder</h1><p class="sub">A campaign = your offer + a multistep, multichannel sequence. Each follow-up only goes out if they haven’t replied. ${tier().campaigns === Infinity ? '' : `Your plan: ${tier().campaigns} campaign${tier().campaigns > 1 ? 's' : ''}.`}</p>
  <div class="card"><div class="row" style="justify-content:flex-start;gap:8px">${cs.map((x) => `<span class="chip ${x.id === c?.id ? 'on' : ''}" data-pick="${x.id}">${esc(x.name)} · ${prospects().filter((p) => p.campaignId === x.id && p.status === 'in_sequence').length} active</span>`).join('')}<button class="btn sm ghost fit" id="newC">➕ New campaign</button></div></div>
  ${c ? `<div class="studio"><div>
  <div class="card"><h2>Sequence</h2><div class="row" style="justify-content:flex-start;gap:6px;margin-bottom:8px"><span class="small muted fit">AI channels:</span>${allowedCh().map((k) => `<label class="chip on fit" style="margin:0;text-transform:none;letter-spacing:0"><input type="checkbox" data-wch="${k}" checked hidden>${CH[k].icon} ${CH[k].name}</label>`).join('')}<input type="number" id="nSteps" value="5" min="2" max="8" style="width:70px" class="fit" title="Steps"><button class="btn sm fit" id="aiSeq">✨ Write the sequence</button></div>
  <div class="steps" id="steps">${(c.steps || []).map((s, i) => `${i ? `<div class="connector">Wait <input type="number" min="0" data-wait="${i}" value="${+s.waitDays || 0}" style="width:60px;padding:3px 6px"> days · only if no reply</div>` : ''}
  <div class="step"><div class="stephead"><span class="num">${i + 1}</span><select data-ch="${i}">${Object.keys(CH).map((k) => `<option value="${k}" ${s.channel === k ? 'selected' : ''} ${tier().channels.includes(k) ? '' : 'disabled'}>${CH[k].icon} ${CH[k].name}${tier().channels.includes(k) ? '' : ' (Pro)'}</option>`).join('')}</select>${i === 0 ? `<span class="small muted">Day <input type="number" min="0" data-wait="0" value="${+s.waitDays || 0}" style="width:56px;padding:3px 6px"></span>` : ''}<span style="flex:1"></span><button class="btn sm ghost fit" data-up="${i}" title="Move up">↑</button><button class="btn sm ghost fit" data-down="${i}" title="Move down">↓</button><button class="btn sm ghost fit danger-t" data-rm="${i}">✕</button></div>
  ${s.channel === 'email' ? `<input type="text" data-subj="${i}" value="${esc(s.subject)}" placeholder="Subject" style="margin-top:8px">` : ''}
  ${s.channel === 'call' ? `<p class="small muted" style="margin:8px 0 0">📞 Goes to the Call Manager with your voice-rep script. Notes for the caller:</p>` : ''}
  <textarea data-text="${i}" placeholder="Message — use {{first}}, {{company}}, {{sender}}, {{link}}, {{booking}}">${esc(s.text)}</textarea>${s.channel === 'linkedin' ? `<p class="small muted" data-len="${i}">${(s.text || '').length}/280 for a connection note</p>` : ''}</div>`).join('') || '<div class="empty">No steps yet — let the AI write them, or add one.</div>'}</div>
  <div class="row" style="margin-top:10px;justify-content:flex-start;gap:8px"><button class="btn ghost sm fit" id="addS">➕ Add step</button><button class="btn sm fit" id="saveS">💾 Save campaign</button></div></div></div>
  <div><div class="card"><h2>Offer</h2><label>Campaign name</label><input type="text" id="cName" value="${esc(c.name)}">
  <label>What you offer (name)</label><input type="text" id="cOffer" value="${esc(c.offerName)}" placeholder="e.g. Done-for-you short-form video"><label>How it helps (1-2 sentences)</label><textarea id="cWhat" style="min-height:70px">${esc(c.offerWhat)}</textarea>
  <label>Who it’s for</label><input type="text" id="cAud" value="${esc(c.audience)}" placeholder="e.g. coaches with a podcast"><label>Link ({{link}}) — lead magnet / sales page</label><input type="url" id="cLink" value="${esc(c.link)}">
  <label>Booking link ({{booking}}) — blank uses Settings</label><input type="url" id="cBook" value="${esc(c.booking)}"><label>Voice</label><input type="text" id="cVoice" value="${esc(c.voice)}"></div>
  <div class="card"><h2>Enroll contacts</h2><p class="small muted">Pick an audience — everyone not already won/lost/booked starts at step 1.</p><select id="eTag"><option value="__new">All “New” contacts (${prospects().filter((p) => p.status === 'new').length})</option>${uniq(prospects().flatMap((p) => p.tags || [])).map((t) => `<option value="${esc(t)}">${esc(t)} (${prospects().filter((p) => (p.tags || []).includes(t)).length})</option>`).join('')}</select><button class="btn" id="eGo" style="margin-top:8px">Enroll</button><p class="small muted">Or tick people in the <a href="#crm">CRM</a>.</p></div>
  <div class="card"><h3>Stats</h3>${(() => { const l = prospects().filter((p) => p.campaignId === c.id); const sent = l.filter((p) => (p.messages || []).some((m) => m.dir === 'out')).length; const rep = l.filter((p) => (p.messages || []).some((m) => m.dir === 'in')).length; return `<div class="kpi" style="grid-template-columns:1fr 1fr"><div><b>${l.length}</b>enrolled</div><div><b>${sent}</b>contacted</div><div><b>${rep}</b>replied</div><div><b>${sent ? Math.round((rep / sent) * 100) : 0}%</b>reply rate</div></div>`; })()}
  <button class="btn ghost sm danger-t" id="delC" style="margin-top:10px">Delete campaign</button></div></div></div>` : `<div class="empty card">No campaigns yet.<br><button class="btn" id="first">➕ Create your first campaign</button><p class="small">Or let the <a href="#employee">AI Sales Employee</a> build one for you.</p></div>`}`;
  $$('[data-pick]').forEach((x) => x.onclick = () => { set('editCamp', x.dataset.pick); set('active', x.dataset.pick); go(); });
  const mk = () => { if (cs.length >= tier().campaigns) return upgradeModal('More campaigns'); const n = newCampaign(); saveCampaigns([...cs, n]); set('editCamp', n.id); set('active', n.id); go(); };
  $('#newC').onclick = mk; $('#first')?.addEventListener('click', mk);
  if (!c) return;
  $$('label.chip').forEach((l) => l.onclick = (e) => { e.preventDefault(); const i = l.querySelector('input'); i.checked = !i.checked; l.classList.toggle('on', i.checked); });
  const read = () => {
    const steps = (c.steps || []).map((s, i) => ({ ...s, channel: $(`[data-ch="${i}"]`)?.value || s.channel, waitDays: +($(`[data-wait="${i}"]`)?.value || 0), subject: $(`[data-subj="${i}"]`)?.value ?? s.subject, text: $(`[data-text="${i}"]`)?.value ?? s.text }));
    return { ...c, name: $('#cName').value.trim() || 'Campaign', offerName: $('#cOffer').value.trim(), offerWhat: $('#cWhat').value.trim(), audience: $('#cAud').value.trim(), link: $('#cLink').value.trim(), booking: $('#cBook').value.trim(), voice: $('#cVoice').value.trim(), steps };
  };
  const save = (d = read(), quiet) => {
    saveCampaigns(campaigns().map((x) => (x.id === d.id ? d : x)));
    // Steps removed while people were on them: pause those people instead of leaving them stuck forever.
    let stuck = 0; const l = prospects().map((p) => (p.campaignId === d.id && p.status === 'in_sequence' && (p.stepIndex || 0) >= d.steps.length ? (stuck++, { ...p, status: 'paused', nextAt: 0 }) : p));
    if (stuck) { saveProspects(l); toast(`${stuck} contacts were past the last step, so they’re paused`); }
    if (!quiet) toast('Campaign saved');
  };
  const mutate = (fn) => { const d = read(); fn(d.steps); save(d, true); go(); };
  $$('[data-ch]').forEach((s) => s.onchange = () => mutate(() => {}));
  $$('[data-text]').forEach((t) => t.oninput = () => { const l = $(`[data-len="${t.dataset.text}"]`); if (l) l.textContent = `${t.value.length}/280 for a connection note`; });
  $$('[data-up]').forEach((b) => b.onclick = () => mutate((s) => { const i = +b.dataset.up; if (i > 0) [s[i - 1], s[i]] = [s[i], s[i - 1]]; }));
  $$('[data-down]').forEach((b) => b.onclick = () => mutate((s) => { const i = +b.dataset.down; if (i < s.length - 1) [s[i + 1], s[i]] = [s[i], s[i + 1]]; }));
  $$('[data-rm]').forEach((b) => b.onclick = () => mutate((s) => s.splice(+b.dataset.rm, 1)));
  $('#addS').onclick = () => mutate((s) => s.push({ id: uid(), channel: s.length ? 'email' : 'linkedin', waitDays: s.length ? 3 : 0, subject: '', text: '' }));
  $('#saveS').onclick = () => save();
  $('#aiSeq').onclick = (e) => busy(e.currentTarget, async () => {
    const d = read(); if (!d.offerWhat && !d.offerName) throw new Error('Fill in what you offer first (right side).');
    const chans = $$('[data-wch]').filter((i) => i.checked).map((i) => i.dataset.wch); if (!chans.length) throw new Error('Pick at least one channel.');
    const j = await ai(P.sequencePrompt({ campaign: { ...campCtx(d), wantSteps: +$('#nSteps').value || 5 }, channels: chans }));
    d.steps = (j.steps || []).filter((s) => tier().channels.includes(s.channel)).map((s, i) => ({ id: uid(), channel: s.channel, waitDays: i ? Math.max(1, +s.waitDays || 2) : 0, subject: s.subject || '', text: s.text || '' }));
    save(d, true); toast('Sequence written — edit anything, then Save'); go();
  });
  $('#eGo').onclick = () => { const d = read(); save(d, true); const t = $('#eTag').value; const ids = prospects().filter((p) => (t === '__new' ? p.status === 'new' : (p.tags || []).includes(t))).map((p) => p.id); if (!ids.length) return toast('Nobody in that audience', true); enroll(ids, d.id); go(); };
  $('#delC').onclick = () => { if (!confirm('Delete this campaign? Contacts stay in your CRM.')) return; saveCampaigns(campaigns().filter((x) => x.id !== c.id)); saveProspects(prospects().map((p) => (p.campaignId === c.id ? { ...p, campaignId: '', status: p.status === 'in_sequence' ? 'paused' : p.status } : p))); set('editCamp', null); set('active', campaigns()[0]?.id || ''); go(); };
}

// ───────── Send Queue ─────────
export function viewQueue(el) {
  const q = dueQueue(); const s = settings(); const later = prospects().filter((p) => p.status === 'in_sequence' && p.nextAt > Date.now()).length;
  const sent = Object.fromEntries(Object.keys(CH).map((k) => [k, sentToday(k)]));
  const fixHint = { '{{sender}}': 'add your name in Settings', '{{booking}}': 'add a booking link in Settings or the campaign', '{{link}}': 'add a link in the campaign', '{{name}}': 'add their name' };
  el.innerHTML = `<h1>📤 Send Queue</h1><p class="sub">Every message due today, personalized. Click the channel button — it opens the right place with your message ready (or copied) — then press Send yourself and mark it sent. ${later} more scheduled for later.</p>
  ${q.length ? `<div class="row" style="justify-content:flex-start;gap:8px;margin-bottom:12px"><button class="btn sm fit" id="pAll">✨ Personalize the next 10</button><span class="small muted fit">Sent today: ${Object.keys(CH).filter((k) => k !== 'call').map((k) => `${CH[k].icon} ${sent[k]}/${s.caps[k]}`).join(' · ')}</span></div>` : ''}
  ${q.slice(0, 60).map((p) => { const st = stepOf(p); const c = campById(p.campaignId); const dr = p.draft?.stepIndex === p.stepIndex ? p.draft : { subject: merge(st.subject, p, c), text: merge(st.text, p, c) }; const ready = channelReady(st.channel, p); const over = sent[st.channel] >= s.caps[st.channel]; const locked = !tier().channels.includes(st.channel); const miss = gaps(dr.subject, dr.text); const tooLong = st.channel === 'linkedin' && !p.stepIndex && dr.text.length > 280;
    return `<div class="qitem" data-q="${p.id}"><div class="who"><b><a href="#" data-open="${p.id}">${esc(p.name || p.email)}</a></b>${p.score ? ` <span class="score s${p.score}" style="display:inline-grid;width:26px;height:26px">${p.score}</span>` : ''}<div class="small muted">${esc(p.headline || '')}${p.company ? ' · ' + esc(p.company) : ''}</div>
    <div class="small" style="margin-top:6px">${chanPill(st.channel)} step ${(p.stepIndex || 0) + 1}/${c.steps.length} · ${esc(c.name)}</div>${p.angle ? `<div class="small why">💡 ${esc(p.angle)}</div>` : ''}${miss.length ? `<div class="small lock-note">⚠️ Fill in ${esc(miss.join(', '))} before sending: ${esc(miss.map((t) => fixHint[t.replace(/\s/g, '')] || 'edit the message').join('; '))}.</div>` : ''}${tooLong ? `<div class="small lock-note">⚠️ ${dr.text.length}/280 characters, too long for a LinkedIn connection note.</div>` : ''}
    ${(p.messages || []).length ? `<div class="small muted" style="margin-top:6px">Last: ${esc(p.messages.at(-1).text.slice(0, 120))}…</div>` : ''}
    ${!ready ? `<div class="lock-note small" style="margin-top:6px">⚠ No ${missingFor(st.channel)} — add it or skip this step.</div>` : ''}${over ? `<div class="lock-note small">⚠ You’ve hit today’s ${CH[st.channel].name} limit.</div>` : ''}${locked ? `<div class="lock-note small">🔒 ${CH[st.channel].name} is a Pro channel.</div>` : ''}</div>
    <div>${st.channel === 'email' ? `<input type="text" data-su="${p.id}" value="${esc(dr.subject)}" placeholder="Subject">` : ''}<textarea data-tx="${p.id}">${esc(dr.text)}</textarea>${st.channel === 'email' ? (s.emailFooter?.trim() ? `<div class="small muted">Your email footer (address and opt-out line) is added when it opens.</div>` : `<div class="small lock-note">⚠️ Add your postal address and an opt-out line under <a href="#settings">Settings → Email footer</a>. Anti-spam laws such as CAN-SPAM require them in cold emails.</div>`) : ''}${st.channel === 'linkedin' ? `<div class="small muted">${dr.text.length} characters${dr.text.length > 280 ? ' — too long for a connection note (fine as a message)' : ''}</div>` : ''}
    <div class="row" style="margin-top:8px;justify-content:flex-start;gap:6px"><button class="btn sm ghost fit" data-pers="${p.id}">✨ Personalize</button>${ready && !locked ? `<button class="btn sm fit" data-send="${p.id}" ${over ? 'disabled' : ''}>${CH[st.channel].icon} ${prefills(st.channel) ? 'Open' : 'Copy & open'} ${CH[st.channel].name}</button>` : `<button class="btn sm ghost fit" data-open="${p.id}">Add ${missingFor(st.channel) || 'details'}</button>`}<button class="btn sm ghost fit" data-done="${p.id}">✓ Mark sent</button><button class="btn sm ghost fit" data-skip="${p.id}">Skip step</button><button class="btn sm ghost fit" data-pause="${p.id}">Pause</button></div></div></div>`; }).join('') || `<div class="card empty">🎉 Nothing due right now.<br>${later ? `${later} messages are scheduled for the coming days.` : 'Enroll contacts in a campaign to fill your queue.'}<br><a class="btn" href="#campaigns">Campaign Builder</a></div>`}`;
  $$('[data-open]').forEach((a) => a.onclick = (e) => { e.preventDefault(); openContact(a.dataset.open); });
  const cur = (id) => { const p = prospects().find((x) => x.id === id); return { p, st: stepOf(p), subject: $(`[data-su="${id}"]`)?.value || '', text: $(`[data-tx="${id}"]`).value }; };
  $$('[data-tx],[data-su]').forEach((t) => t.onchange = () => { const id = t.dataset.tx || t.dataset.su; const { p, subject, text } = cur(id); updateProspect(id, (x) => { x.draft = { stepIndex: p.stepIndex, subject, text }; return x; }); });
  const personalize = async (id) => { const p = prospects().find((x) => x.id === id); const st = stepOf(p); const c = campById(p.campaignId); const j = await ai(P.personalizePrompt({ campaign: campCtx(c), prospect: p, step: { ...st, text: merge(st.text, p, c), subject: merge(st.subject, p, c) }, stepNo: (p.stepIndex || 0) + 1, history: p.messages })); updateProspect(id, (x) => { x.draft = { stepIndex: p.stepIndex, subject: j.subject || '', text: j.text || '' }; return x; }); };
  $$('[data-pers]').forEach((b) => b.onclick = (e) => busy(e.currentTarget, async () => { await personalize(b.dataset.pers); go(); }));
  $('#pAll')?.addEventListener('click', (e) => busy(e.currentTarget, async () => { const caps = settings().caps; const ids = q.filter((p) => p.draft?.stepIndex !== p.stepIndex && sent[stepOf(p).channel] < caps[stepOf(p).channel]).slice(0, 10).map((p) => p.id); for (const id of ids) await personalize(id); toast(`${ids.length} messages personalized`); go(); }));
  $$('[data-send]').forEach((b) => b.onclick = async () => { const { p, st, subject, text } = cur(b.dataset.send); if (!needChannel(st.channel)) return; const miss = gaps(subject, text); if (miss.length) return toast(`Fill in ${miss.join(', ')} first: edit the message, or add it in Settings`, true); if (sentToday(st.channel) >= settings().caps[st.channel]) return toast('Daily send limit reached', true); const body = st.channel === 'email' ? withFooter(text) : text; if (!prefills(st.channel)) await copy(subject ? `${subject}\n\n${body}` : body, 'Message copied — paste it and press Send'); window.open(sendUrl(st.channel, p, { subject, text: body }), '_blank'); b.textContent = '✓ Opened — now Mark sent'; });
  $$('[data-done]').forEach((b) => b.onclick = () => { const { st, subject, text } = cur(b.dataset.done); if (sentToday(st.channel) >= settings().caps[st.channel] && !confirm(`You’ve reached today’s ${CH[st.channel].name} limit (${settings().caps[st.channel]}). Log this as sent anyway?`)) return; logSent(b.dataset.done, { channel: st.channel, subject, text }); toast('Logged — next step scheduled'); go(); });
  $$('[data-skip]').forEach((b) => b.onclick = () => { updateProspect(b.dataset.skip, (p) => advance(p)); go(); });
  $$('[data-pause]').forEach((b) => b.onclick = () => { updateProspect(b.dataset.pause, (p) => { p.status = 'paused'; p.nextAt = 0; return p; }); go(); });
}

// ───────── Unified Inbox ─────────
export function viewInbox(el) {
  const conv = prospects().filter((p) => (p.messages || []).some((m) => m.dir === 'in')).sort((a, b) => (b.messages.filter((m) => m.dir === 'in').at(-1)?.at || 0) - (a.messages.filter((m) => m.dir === 'in').at(-1)?.at || 0));
  const selId = get('inboxSel', conv[0]?.id); const p = conv.find((x) => x.id === selId) || conv[0];
  el.innerHTML = `<h1>📥 Unified Sales Inbox</h1><p class="sub">Replies from LinkedIn, email, WhatsApp, Instagram and Telegram in one place. Log a reply on any contact (or with the extension), and the AI reads the intent and drafts your answer. A reply stops their sequence automatically.</p>
  <div class="row" style="justify-content:flex-start;gap:8px;margin-bottom:12px"><button class="btn sm fit" id="logNew">⬅️ Log a new reply</button></div>
  ${conv.length ? `<div class="grid2 inbox-layout"><div class="card" style="padding:8px">${conv.map((x) => { const last = x.messages.filter((m) => m.dir === 'in').at(-1); return `<div class="pitem ${x.id === p.id ? '' : 'dim'}" data-sel="${x.id}" style="cursor:pointer;margin:6px 0;${x.id === p.id ? 'border-color:var(--accent)' : ''}"><div class="pbody"><div class="ptitle">${esc(x.name)} ${x.unread ? '<span class="pill warn">new</span>' : ''}</div><div class="pmeta">${chanPill(last.channel)} ${ago(last.at)} · ${statusPill(x.status)}</div><div class="small">${esc(last.text.slice(0, 90))}</div></div></div>`; }).join('')}</div>
  <div><div class="card"><div class="row"><h2 style="margin:0">${esc(p.name)}</h2><span class="fit">${statusPill(p.status)}</span><button class="btn sm ghost fit" id="prof">Profile</button></div><p class="small muted">${esc(p.headline || '')}${p.company ? ' · ' + esc(p.company) : ''}</p>
  <div class="thread">${(p.messages || []).map((m) => `<div class="bubble ${m.dir === 'out' ? 'out' : ''}">${esc(m.text)}<span>${m.dir === 'out' ? 'You' : esc(firstName(p.name))} · ${CH[m.channel]?.name || m.channel} · ${ago(m.at)}</span></div>`).join('')}</div>
  <div class="row"><button class="btn fit" id="draft">✨ Draft my reply</button><button class="btn ghost fit" id="swPick">🗂️ Swipe file</button><select id="st" class="fit" style="width:auto">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn ghost sm fit" id="book">📅 Book meeting</button></div>
  ${p.replyAI ? `<p class="small" style="margin-top:10px"><b>Intent:</b> ${esc(p.replyAI.intent)} — ${esc(p.replyAI.summary)}</p>${(p.replyAI.versions || []).map((v, i) => `<div class="caption"><header>${esc(v.angle || 'Option ' + (i + 1))}<button class="btn sm ghost" data-use="${i}">Use</button> <button class="btn sm ghost" data-swsave="${i}">🗂️ Save</button></header>${esc(v.text)}</div>`).join('')}` : ''}
  <label>Your reply</label><div class="row"><select id="rch" class="fit" style="width:auto">${Object.keys(CH).filter((k) => k !== 'call').map((k) => `<option value="${k}" ${p.messages.filter((m) => m.dir === 'in').at(-1)?.channel === k ? 'selected' : ''}>${CH[k].name}</option>`).join('')}</select></div><textarea id="rtx"></textarea>
  <div class="row" style="justify-content:flex-start;gap:6px;margin-top:6px"><button class="btn sm fit" id="rOpen">Copy &amp; open</button><button class="btn sm ghost fit" id="rDone">✓ Mark sent</button></div>
  <label style="margin-top:14px">They replied again?</label><textarea id="inTx" style="min-height:60px" placeholder="Paste their new message"></textarea><button class="btn sm ghost" id="inGo">Add</button></div></div></div>` : `<div class="card empty">No replies yet. When someone answers, open their contact (or click “Log a new reply”) and paste it in.</div>`}`;
  $('#logNew').onclick = () => {
    const m = modal(`<h3>Log a reply</h3><label>Who?</label><select id="who">${prospects().filter((x) => x.status !== 'new').concat(prospects().filter((x) => x.status === 'new')).slice(0, 400).map((x) => `<option value="${x.id}">${esc(x.name || x.email)}${x.company ? ' — ' + esc(x.company) : ''}</option>`).join('')}</select><label>Channel</label><select id="ch">${Object.keys(CH).filter((k) => k !== 'call').map((k) => `<option value="${k}">${CH[k].name}</option>`).join('')}</select><label>What they wrote</label><textarea id="tx"></textarea><button class="btn" id="ok" style="margin-top:10px">Add to inbox</button>`);
    $('#ok', m).onclick = () => { const id = $('#who', m).value; const t = $('#tx', m).value.trim(); if (!id || !t) return; updateProspect(id, (x) => { x.messages = [...(x.messages || []), { dir: 'in', channel: $('#ch', m).value, text: t, at: Date.now() }]; if (['new', 'in_sequence', 'paused'].includes(x.status)) x.status = 'replied'; x.nextAt = 0; x.unread = true; return x; }); set('inboxSel', id); m.remove(); go(); };
  };
  if (!p) return;
  if (p.unread) updateProspect(p.id, (x) => { x.unread = false; return x; });
  $$('[data-sel]').forEach((d) => d.onclick = () => { set('inboxSel', d.dataset.sel); go(); });
  $('#prof').onclick = () => openContact(p.id);
  $('#st').onchange = (e) => { updateProspect(p.id, (x) => { x.status = e.target.value; return x; }); go(); };
  $('#book').onclick = () => meetingModal(p.id);
  $('#draft').onclick = (e) => busy(e.currentTarget, async () => { const j = await ai(P.replyPrompt({ campaign: campCtx(campById(p.campaignId)), prospect: p, thread: p.messages })); updateProspect(p.id, (x) => { x.replyAI = j; if (okStatus(j.suggestedStatus) && ['replied', 'new', 'paused', 'in_sequence'].includes(x.status)) x.status = okStatus(j.suggestedStatus); return x; }); go(); });
  $$('[data-use]').forEach((b) => b.onclick = () => { $('#rtx').value = p.replyAI.versions[+b.dataset.use].text; });
  $$('[data-swsave]').forEach((b) => b.onclick = () => { const v = p.replyAI.versions[+b.dataset.swsave]; editSwipe({ text: v.text, title: v.angle || 'Reply', cat: /not|lost/.test(p.replyAI.intent || '') ? 'objection' : /interest|meeting/.test(p.replyAI.intent || '') ? 'booking' : 'other' }); });
  $('#swPick').onclick = () => sendFromSwipe([p.id]);
  $('#rOpen').onclick = async () => { const ch = $('#rch').value; const t = $('#rtx').value.trim(); if (!t) return toast('Write or pick a reply first', true); if (gaps(t).length) return toast(`Fill in ${gaps(t).join(', ')} first`, true); if (!channelReady(ch, p)) return toast(`No ${missingFor(ch)} on this contact — open Profile to add it`, true); if (!needChannel(ch)) return; if (sentToday(ch) >= settings().caps[ch]) return toast('Daily send limit reached', true); if (!prefills(ch)) await copy(t, 'Reply copied — paste it and press Send'); window.open(sendUrl(ch, p, { subject: 'Re: our chat', text: t }), '_blank'); };
  $('#rDone').onclick = () => { const t = $('#rtx').value.trim(); if (!t) return; const ch = $('#rch').value; if (sentToday(ch) >= settings().caps[ch] && !confirm(`You’ve reached today’s ${CH[ch]?.name || ch} limit. Log this as sent anyway?`)) return; logSent(p.id, { channel: $('#rch').value, text: t, stepAdvance: false }); updateProspect(p.id, (x) => { x.replyAI = null; return x; }); toast('Logged'); go(); };
  $('#inGo').onclick = () => { const t = $('#inTx').value.trim(); if (!t) return; updateProspect(p.id, (x) => { x.messages = [...x.messages, { dir: 'in', channel: $('#rch').value, text: t, at: Date.now() }]; x.replyAI = null; return x; }); go(); };
}

// ───────── AI Voice Sales Reps ─────────
const TEMPLATES = {
  qualifier: { name: 'Lead Qualifier', role: 'qualifier', goal: 'Find out if the lead is a good fit and capture their answers', questions: ['What made you interested?', 'What are you using today?', 'What would solving this be worth to you?', 'Who else is involved in the decision?', 'How soon do you want this fixed?'] },
  setter: { name: 'Appointment Setter', role: 'setter', goal: 'Book a 20-minute discovery call on the calendar', questions: ['Is this something you want to fix in the next 30 days?', 'Which works better — mornings or afternoons?', 'What’s the best email for the invite?'] },
  followup: { name: 'Follow-Up Rep', role: 'followup', goal: 'Re-engage a lead who went quiet and move them to a next step', questions: ['Did you get a chance to look at what I sent?', 'Has anything changed on your side?', 'Would a quick call this week help?'] },
};
export function viewVoice(el) {
  const ags = get('agents', []); const selId = get('agentSel', ags[0]?.id); const a = ags.find((x) => x.id === selId) || ags[0];
  const voices = (window.speechSynthesis?.getVoices() || []).filter((v) => /^en/i.test(v.lang));
  el.innerHTML = `<h1>🎙️ AI Voice Sales Reps</h1><p class="sub">Design voice reps that qualify leads, set appointments and follow up. Generate the full call script, rehearse it out loud in your browser, then use the script yourself in the Call Manager — or export the rep to a voice-AI phone platform.</p>
  <div class="card"><div class="row" style="justify-content:flex-start;gap:8px">${ags.map((x) => `<span class="chip ${x.id === a?.id ? 'on' : ''}" data-pick="${x.id}">${esc(x.name)}</span>`).join('')}${Object.entries(TEMPLATES).map(([k, t]) => `<button class="btn sm ghost fit" data-tpl="${k}">➕ ${t.name}</button>`).join('')}<span class="small muted fit">${tier().voice === Infinity ? '' : `Plan: ${tier().voice} rep${tier().voice === 1 ? '' : 's'}`}</span></div></div>
  ${a ? `<div class="studio"><div><div class="card"><h2>Identity &amp; knowledge</h2><div class="grid2"><div><label>Rep name</label><input type="text" id="aName" value="${esc(a.name)}"></div><div><label>Role</label><select id="aRole">${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}" ${a.role === k ? 'selected' : ''}>${t.name}</option>`).join('')}</select></div></div>
  <div class="grid2"><div><label>Tone</label><input type="text" id="aTone" value="${esc(a.tone || 'warm, calm, professional')}"></div><div><label>Practice voice</label><select id="aVoice"><option value="">Browser default</option>${voices.map((v) => `<option ${a.voice === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div></div>
  <label>Goal of the call</label><input type="text" id="aGoal" value="${esc(a.goal)}"><label>Campaign / offer</label><select id="aCamp">${campaigns().map((c) => `<option value="${c.id}" ${a.campaignId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('') || '<option value="">(no campaign)</option>'}</select>
  <label>Knowledge it can use (prices, FAQs, proof — facts only)</label><textarea id="aKnow">${esc(a.knowledge || '')}</textarea><label>Questions to ask (one per line)</label><textarea id="aQs">${esc((a.questions || []).join('\n'))}</textarea>
  <div class="row" style="margin-top:10px;justify-content:flex-start;gap:6px"><button class="btn sm fit" id="aSave">💾 Save</button><button class="btn sm fit" id="aGen">✨ Generate call script</button><button class="btn sm ghost fit danger-t" id="aDel">Delete</button></div></div></div>
  <div>${a.script ? `<div class="card hl"><h2>Call script</h2><p><b>Open:</b> ${esc(a.script.opening)}</p><p><b>Permission:</b> ${esc(a.script.permission)}</p><h3>Questions</h3><ol class="small">${(a.script.questions || []).map((q) => `<li>${esc(q.q)} <span class="muted">— ${esc(q.why)}</span></li>`).join('')}</ol><p class="small"><b>Qualified when:</b> ${esc(a.script.qualifyRule)}</p><p class="small"><b>Booking:</b> ${esc(a.script.booking)}</p><h3>Objections</h3>${(a.script.objections || []).map((o) => `<p class="small"><b>“${esc(o.objection)}”</b><br>${esc(o.response)}</p>`).join('')}<p class="small"><b>Voicemail:</b> ${esc(a.script.voicemail)}</p>
  <div class="row" style="justify-content:flex-start;gap:6px"><button class="btn sm fit" id="practice">🎧 Practice a call</button><button class="btn sm ghost fit" id="cpSys">Copy system prompt</button><button class="btn sm ghost fit" id="expJ">⬇ Export rep (JSON)</button></div></div>
  <div class="card"><h3>Put it on the phone</h3><ol class="small"><li><b>Call it yourself:</b> the Call Manager shows this script beside each lead with a one-tap dial button.</li><li><b>Let an AI voice platform dial:</b> paste the system prompt into Vapi, Retell, Bland or ElevenLabs Agents, connect your phone number there and your calendar. Upload the CSV of “call” leads from the CRM.</li></ol><p class="small lock-note">Calling rules: only call people who gave you their number or are business lines you may contact; honor do-not-call requests; many places require consent before recording or AI calls.</p></div>` : '<div class="card empty">Save the rep, then click <b>Generate call script</b>.</div>'}</div></div>` : `<div class="card empty">Pick a template above to create your first voice rep.</div>`}`;
  $$('[data-pick]').forEach((x) => x.onclick = () => { set('agentSel', x.dataset.pick); go(); });
  $$('[data-tpl]').forEach((b) => b.onclick = () => { if (ags.length >= tier().voice) return tier().voice ? upgradeModal('More voice reps') : upgradeModal('AI Voice Reps'); const t = TEMPLATES[b.dataset.tpl]; const n = { id: uid(), ...t, tone: 'warm, calm, professional', knowledge: [active()?.offerName, active()?.offerWhat].filter(Boolean).join('\n'), campaignId: activeId() }; set('agents', [...ags, n]); set('agentSel', n.id); go(); });
  if (!a) return;
  const read = () => ({ ...a, name: $('#aName').value.trim() || 'Rep', role: $('#aRole').value, tone: $('#aTone').value.trim(), voice: $('#aVoice').value, goal: $('#aGoal').value.trim(), campaignId: $('#aCamp').value, knowledge: $('#aKnow').value, questions: $('#aQs').value.split('\n').map((s) => s.trim()).filter(Boolean) });
  const save = (d = read()) => set('agents', get('agents', []).map((x) => (x.id === d.id ? d : x)));
  $('#aSave').onclick = () => { save(); toast('Saved'); go(); };
  $('#aDel').onclick = () => { if (!confirm('Delete this rep?')) return; set('agents', ags.filter((x) => x.id !== a.id)); go(); };
  $('#aGen').onclick = (e) => busy(e.currentTarget, async () => { const d = read(); d.script = await ai(P.voiceScriptPrompt({ agent: d, campaign: campCtx(campById(d.campaignId)) })); save(d); toast('Script ready'); go(); });
  $('#cpSys')?.addEventListener('click', () => copy(a.script.systemPrompt, 'System prompt copied'));
  $('#expJ')?.addEventListener('click', () => download(JSON.stringify({ name: a.name, firstMessage: `${a.script.opening} ${a.script.permission}`, systemPrompt: a.script.systemPrompt, voicemailMessage: a.script.voicemail, endCallPhrases: ['goodbye', 'not interested', 'stop calling'], questions: a.script.questions, objections: a.script.objections, generatedBy: 'ClientSniper AI' }, null, 2), `${a.name.replace(/\W+/g, '-').toLowerCase()}-voice-rep.json`, 'application/json'));
  $('#practice')?.addEventListener('click', () => practice(a));
}
function speak(text, voiceName) { return new Promise((res) => { if (!window.speechSynthesis) return res(); const u = new SpeechSynthesisUtterance(text); const v = speechSynthesis.getVoices().find((x) => x.name === voiceName); if (v) u.voice = v; u.rate = 1.03; u.onend = res; u.onerror = res; speechSynthesis.speak(u); }); }
function practice(a) {
  const m = modal(`<div class="callbox"><h3>🎧 Practice call — ${esc(a.name)}</h3><div class="row"><select id="mode"><option value="agent">AI is the rep · I’m the prospect</option><option value="prospect">AI is the prospect · I’m the rep</option></select></div><input type="text" id="persona" placeholder="Prospect persona (optional) — e.g. skeptical gym owner, busy" style="margin-top:6px"><div id="lines" style="max-height:320px;overflow:auto;margin:10px 0"></div>
  <div class="row"><input type="text" id="say" placeholder="Type what you say… (or use the mic)"><button class="btn fit mic" id="mic" title="Speak">🎤</button><button class="btn fit" id="send">Say</button></div><div class="row" style="margin-top:8px"><button class="btn ghost fit" id="start">▶ Start call</button><button class="btn ghost fit" id="end">■ End</button></div><p class="small" style="opacity:.7">Uses your browser’s voice. Mic works in Chrome/Edge.</p></div>`);
  m.querySelector('.card').style.cssText = 'max-width:620px;padding:0;background:transparent;border:0';
  const hist = []; let live = false;
  const add = (who, text) => { hist.push({ who, text }); $('#lines', m).insertAdjacentHTML('beforeend', `<div class="line ${who === 'Prospect' ? 'p' : ''}"><small>${who}</small>${esc(text)}</div>`); $('#lines', m).scrollTop = 1e6; };
  const aiTurn = async () => { const mode = $('#mode', m).value; const j = await ai(P.roleplayPrompt({ agent: a, script: a.script, history: hist, play: mode === 'agent' ? 'agent' : 'prospect', persona: $('#persona', m).value })); add(mode === 'agent' ? a.name : 'Prospect', j.line || '…'); await speak(j.line || '', a.voice); if (j.done) { live = false; toast(`Call ended${j.outcome ? ' — ' + j.outcome : ''}`); } };
  const userSays = async (t) => { if (!t) return; add($('#mode', m).value === 'agent' ? 'Prospect' : `${a.name} (you)`, t); $('#say', m).value = ''; if (live) await aiTurn().catch((e) => toast(e.message, true)); };
  $('#start', m).onclick = (e) => busy(e.currentTarget, async () => { hist.length = 0; $('#lines', m).innerHTML = ''; live = true; if ($('#mode', m).value === 'agent') await aiTurn(); else add('Tip', 'You’re the rep — open the call with your script line.'); });
  $('#end', m).onclick = () => { live = false; speechSynthesis?.cancel(); m.remove(); };
  $('#send', m).onclick = (e) => busy(e.currentTarget, () => userSays($('#say', m).value.trim()));
  $('#say', m).onkeydown = (e) => { if (e.key === 'Enter') $('#send', m).click(); };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  $('#mic', m).onclick = () => { if (!SR) return toast('Your browser has no speech recognition — type instead', true); const r = new SR(); r.lang = 'en-US'; r.interimResults = false; $('#mic', m).classList.add('on'); r.onresult = (ev) => { $('#say', m).value = ev.results[0][0].transcript; $('#send', m).click(); }; r.onend = () => $('#mic', m).classList.remove('on'); r.start(); };
}

// ───────── Call Manager ─────────
export function viewCalls(el) {
  const due = callsDue(); const ags = get('agents', []); const logs = prospects().flatMap((p) => (p.calls || []).map((c) => ({ ...c, p }))).sort((a, b) => b.at - a.at);
  const agentId = get('callAgent', ags[0]?.id); const ag = ags.find((x) => x.id === agentId) || ags[0];
  el.innerHTML = `<h1>📞 AI Calling Campaign Manager</h1><p class="sub">Leads whose next step is a call, plus anyone you flag. Dial with one tap, follow your rep’s script, then paste your notes — the AI writes the summary, the outcome and the follow-up message.</p>
  ${!tier().channels.includes('call') ? `<div class="card lockcard">🔒 Calling campaigns are on Pro. <button class="btn sm" id="up">See plans</button></div>` : ''}
  <div class="studio"><div>${due.map((p) => `<div class="card" data-c="${p.id}"><div class="row"><div><b><a href="#" data-open="${p.id}">${esc(p.name)}</a></b><div class="small muted">${esc(p.headline || '')}${p.company ? ' · ' + esc(p.company) : ''} · ${esc(p.phone || 'no phone')}</div>${stepOf(p)?.text ? `<div class="small why">📝 ${esc(merge(stepOf(p).text, p, campById(p.campaignId)))}</div>` : ''}</div>${channelReady('call', p) ? `<a class="btn fit" href="${sendUrl('call', p)}">📞 Dial</a>` : `<button class="btn ghost fit" data-open="${p.id}">Add phone</button>`}</div>
  <textarea data-notes="${p.id}" placeholder="Call notes or paste the transcript…" style="min-height:80px;margin-top:8px"></textarea><div class="row" style="justify-content:flex-start;gap:6px;margin-top:6px">${['booked', 'qualified', 'callback', 'voicemail', 'no_answer', 'not_interested'].map((o) => `<button class="btn sm ghost fit" data-out="${p.id}:${o}">${o.replace('_', ' ')}</button>`).join('')}<button class="btn sm fit" data-sum="${p.id}">✨ Summarize &amp; log</button></div></div>`).join('') || `<div class="card empty">No calls due.<br>Add a 📞 Call step to a campaign, or flag a contact below.</div>`}
  <div class="card"><h3>Flag someone to call</h3><div class="row"><select id="flag">${prospects().filter((p) => p.phone && !p.callDue).slice(0, 400).map((p) => `<option value="${p.id}">${esc(p.name)} — ${esc(p.phone)}</option>`).join('') || '<option value="">No contacts with a phone number</option>'}</select><button class="btn fit" id="flagGo">Add to call list</button></div></div>
  <div class="card"><h2>Call log</h2><table><tr><th>When</th><th>Contact</th><th>Outcome</th><th>Summary</th></tr>${logs.slice(0, 100).map((c) => `<tr><td class="small">${new Date(c.at).toLocaleString()}</td><td><a href="#" data-open="${c.p.id}">${esc(c.p.name)}</a></td><td><span class="pill">${esc(c.outcome)}</span></td><td class="small">${esc(c.summary || c.notes || '')}${c.callbackAt ? ' · Callback ' + esc(new Date(c.callbackAt).toLocaleString()) : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No calls logged yet.</td></tr>'}</table></div></div>
  <div><div class="card"><h3>Script</h3><select id="ag">${ags.map((x) => `<option value="${x.id}" ${x.id === ag?.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option>No voice reps yet</option>'}</select>
  ${ag?.script ? `<p><b>Open:</b> ${esc(ag.script.opening)} ${esc(ag.script.permission)}</p><ol class="small">${(ag.script.questions || []).map((q) => `<li>${esc(q?.q ?? q)}</li>`).join('')}</ol><p class="small"><b>Book:</b> ${esc(ag.script.booking)}</p>${(ag.script.objections || []).slice(0, 4).map((o) => `<p class="small"><b>“${esc(o.objection)}”</b> ${esc(o.response)}</p>`).join('')}<p class="small"><b>Voicemail:</b> ${esc(ag.script.voicemail)}</p>` : `<p class="small muted">Create a rep and generate its script in <a href="#voice">AI Voice Reps</a>.</p>`}</div></div></div>`;
  $('#up')?.addEventListener('click', () => upgradeModal('Calling campaigns'));
  $$('[data-open]').forEach((a) => a.onclick = (e) => { e.preventDefault(); openContact(a.dataset.open); });
  $('#ag').onchange = (e) => { set('callAgent', e.target.value); go(); };
  $('#flagGo').onclick = () => { const id = $('#flag').value; if (!id) return; updateProspect(id, (p) => { p.callDue = true; p.callbackAt = 0; return p; }); go(); };
  const log = (id, outcome, notes, extra = {}) => {
    if (outcome === 'callback' && !extra.callbackAt) {
      const dialog = modal('<h3>Schedule callback</h3><label>Call back at</label><input type="datetime-local" id="callbackWhen"><button class="btn" id="scheduleCallback">Schedule</button>');
      $('#scheduleCallback', dialog).onclick = () => {
        const callbackAt = new Date($('#callbackWhen', dialog).value).getTime();
        if (!Number.isFinite(callbackAt) || callbackAt <= Date.now()) return toast('Choose a future callback time.', true);
        dialog.remove(); log(id, outcome, notes, { ...extra, callbackAt });
      };
      return;
    }
    const STATUS_FOR = { booked: 'meeting', qualified: 'interested', not_interested: 'lost' };
    updateProspect(id, (p) => { p.calls = [...(p.calls || []), { at: Date.now(), outcome, notes, ...extra }]; p.callDue = outcome === 'callback'; p.callbackAt = extra.callbackAt || 0; p.lastContact = Date.now(); if (outcome === 'callback' && p.status === 'in_sequence') { p.status = 'paused'; p.nextAt = 0; }
      else if (p.status === 'in_sequence' && stepOf(p)?.channel === 'call') advance(p); if (STATUS_FOR[outcome]) { p.status = STATUS_FOR[outcome]; p.nextAt = 0; } else if (okStatus(extra.suggestedStatus) && !['voicemail', 'no_answer', 'callback'].includes(outcome)) p.status = okStatus(extra.suggestedStatus); return p; });
    go(); if (outcome === 'booked') meetingModal(id);
  };
  $$('[data-out]').forEach((b) => b.onclick = () => { const [id, o] = b.dataset.out.split(':'); log(id, o, $(`[data-notes="${id}"]`).value.trim()); if (o !== 'callback') toast('Call logged'); });
  $$('[data-sum]').forEach((b) => b.onclick = (e) => busy(e.currentTarget, async () => {
    const id = b.dataset.sum; const notes = $(`[data-notes="${id}"]`).value.trim(); if (!notes) throw new Error('Add some notes or a transcript first.'); const p = prospects().find((x) => x.id === id);
    const j = await ai(P.callSummaryPrompt({ campaign: campCtx(campById(p.campaignId)), prospect: p, notes }));
    if (j.followUpText) updateProspect(id, (x) => { x.notes = [x.notes, `Follow-up to send: ${j.followUpText}`].filter(Boolean).join('\n'); return x; });
    log(id, j.outcome || 'callback', notes, { summary: [j.summary, j.nextStep ? 'Next: ' + j.nextStep : ''].filter(Boolean).join(' '), answers: j.answers, suggestedStatus: j.suggestedStatus });
    toast('Summary saved to the contact');
  }));
}

// ───────── Appointments ─────────
export function meetingModal(pid) {
  const p = prospects().find((x) => x.id === pid); const s = settings();
  const t = new Date(Date.now() + DAY); t.setHours(10, 0, 0, 0);
  const local = new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const m = modal(`<h3>📅 Book a meeting${p ? ' with ' + esc(p.name) : ''}</h3>${p ? '' : `<label>Contact</label><select id="mP">${prospects().slice(0, 400).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>`}
  <label>Title</label><input type="text" id="mT" value="${esc(`${s.company || s.senderName || 'Intro'} × ${p?.name || ''}`.trim())}"><div class="grid2"><div><label>When</label><input type="datetime-local" id="mW" value="${local}"></div><div><label>Minutes</label><input type="number" id="mM" value="30"></div></div>
  <label>Notes / meeting link</label><textarea id="mN" style="min-height:60px">${esc(s.booking ? '' : '')}</textarea>${s.booking ? `<p class="small muted">Prefer they pick a time? Send your booking link: <a href="#" id="cpB">copy ${esc(s.booking)}</a></p>` : ''}<button class="btn" id="mGo" style="margin-top:10px">Save meeting</button>`);
  $('#cpB', m)?.addEventListener('click', (e) => { e.preventDefault(); copy(s.booking, 'Booking link copied'); });
  $('#mGo', m).onclick = () => {
    const at = new Date($('#mW', m).value).getTime();
    const mins = Number($('#mM', m).value);
    if (!Number.isFinite(at) || !Number.isInteger(mins) || mins <= 0) return toast('Enter a date, time and positive duration.', true);
    const id = p?.id || $('#mP', m).value;
    if (!id) return toast('Select a contact first.', true); const who = prospects().find((x) => x.id === id);
    const mt = { id: uid(), pid: id, title: $('#mT', m).value.trim() || 'Meeting', at, mins, notes: $('#mN', m).value, email: who?.email || '', status: 'scheduled', createdAt: Date.now() };
    set('meetings', [...get('meetings', []), mt]); updateProspect(id, (x) => { x.status = 'meeting'; x.nextAt = 0; return x; });
    m.remove(); window.open(calendarUrl(mt), '_blank'); toast('Meeting saved — add it to your calendar in the tab that opened'); location.hash = 'meetings'; go();
  };
}
export function viewMeetings(el) {
  const ms = get('meetings', []).sort((a, b) => a.at - b.at); const now = Date.now(); const s = settings();
  const up = ms.filter((x) => x.at >= now - 3600000 && x.status === 'scheduled'); const past = ms.filter((x) => !up.includes(x)).reverse();
  const row = (x) => {
    if (!Number.isFinite(x.at) || x.at <= 0) return `<tr><td>Missing date</td><td>${esc(x.title)}</td><td><input type="datetime-local" data-repair-time="${esc(x.id)}"></td><td><button class="btn sm" data-repair="${esc(x.id)}">Save date</button></td></tr>`;
    const p = prospects().find((y) => y.id === x.pid); return `<tr><td><b>${new Date(x.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</b><div class="small muted">${x.mins} min</div></td><td>${esc(x.title)}<div class="small"><a href="#" data-open="${x.pid}">${esc(p?.name || '')}</a></div></td><td><span class="pill">${esc(x.status)}</span></td><td><a class="btn sm ghost" target="_blank" href="${calendarUrl(x, 'google')}">Google</a> <a class="btn sm ghost" target="_blank" href="${calendarUrl(x, 'outlook')}">Outlook</a> <button class="btn sm ghost" data-ics="${x.id}">.ics</button> ${p?.email ? `<button class="btn sm ghost" data-conf="${x.id}">✉️ Confirm</button>` : ''} <select data-ms="${x.id}" style="width:auto;padding:4px"><option value="">Mark…</option><option value="held">Held</option><option value="no_show">No-show</option><option value="won">Won 🎉</option><option value="cancelled">Cancelled</option></select></td></tr>`; };
  el.innerHTML = `<h1>📅 AI Appointment Setter</h1><p class="sub">Every booked call in one list, synced to Google Calendar or Outlook in one click. ${s.booking ? `Your booking link: <a target="_blank" href="${safeUrl(s.booking)}">${esc(s.booking)}</a>` : 'Add your booking link (Calendly, Google appointment page…) in <a href="#settings">Settings</a> so the AI can offer it in replies.'}</p>
  <div class="row" style="justify-content:flex-start;margin-bottom:12px"><button class="btn fit" id="add">➕ Book a meeting</button></div>
  <div class="card"><h2>Upcoming (${up.length})</h2><table>${up.map(row).join('') || '<tr><td class="muted">Nothing booked yet.</td></tr>'}</table></div>
  <div class="card"><h2>Past</h2><table>${past.slice(0, 50).map(row).join('') || '<tr><td class="muted">—</td></tr>'}</table></div>`;
  $('#add').onclick = () => meetingModal(null);
  $$('[data-repair]').forEach(button => button.onclick = () => {
    const id = button.dataset.repair;
    const at = new Date(button.closest('tr').querySelector('[data-repair-time]').value).getTime();
    if (!Number.isFinite(at)) return toast('Enter a valid date and time.', true);
    set('meetings', get('meetings', []).map(meeting => meeting.id === id ? { ...meeting, at } : meeting)); go();
  });
  $$('[data-open]').forEach((a) => a.onclick = (e) => { e.preventDefault(); openContact(a.dataset.open); });
  $$('[data-ics]').forEach((b) => b.onclick = () => { const x = ms.find((y) => y.id === b.dataset.ics); download(ics(x), 'meeting.ics', 'text/calendar'); });
  $$('[data-conf]').forEach((b) => b.onclick = () => { const x = ms.find((y) => y.id === b.dataset.conf); const p = prospects().find((y) => y.id === x.pid); const txt = `Hi ${firstName(p.name)},\n\nLooking forward to our chat on ${new Date(x.at).toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (${x.mins} min).${x.notes ? '\n\n' + x.notes : ''}\n\n${s.senderName}`; window.open(sendUrl('email', p, { subject: `Confirmed: ${x.title}`, text: txt }), '_blank'); });
  $$('[data-ms]').forEach((sel) => sel.onchange = () => { const v = sel.value; if (!v) return; const l = get('meetings', []).map((x) => (x.id === sel.dataset.ms ? { ...x, status: v } : x)); set('meetings', l); const x = l.find((y) => y.id === sel.dataset.ms); if (v === 'won') updateProspect(x.pid, (p) => { p.status = 'won'; return p; }); if (v === 'no_show') updateProspect(x.pid, (p) => { p.status = 'interested'; p.callDue = true; p.callbackAt = 0; return p; }); go(); });
}

// ───────── Content Studio ─────────
export function viewStudio(el) {
  const posts = get('posts', []); const lib = get('library', []); const tab = get('studioTab', 'write');
  const days = [...Array(14)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); return new Date(d.getTime() + i * DAY); });
  el.innerHTML = `<h1>✍️ AI Content Studio</h1><p class="sub">LinkedIn posts that warm up the people you’re messaging. Generate, rewrite, schedule — and save winning posts from others to your Inspiration Library.</p>
  ${!tier().studio ? `<div class="card lockcard">🔒 The Content Studio is on Pro — you can look around, AI generation needs Pro. <button class="btn sm" id="up">See plans</button></div>` : ''}
  <div class="chips" style="margin-bottom:14px">${[['write', '✨ Write'], ['plan', `🗓 Calendar (${posts.filter((p) => p.status === 'scheduled').length})`], ['drafts', `📝 Drafts & ideas (${posts.filter((p) => p.status !== 'posted').length})`], ['lib', `💡 Inspiration (${lib.length})`]].map(([k, v]) => `<span class="chip ${tab === k ? 'on' : ''}" data-tab="${k}">${v}</span>`).join('')}</div>
  <div id="sv"></div>`;
  $('#up')?.addEventListener('click', () => upgradeModal('Content Studio'));
  $$('[data-tab]').forEach((c) => c.onclick = () => { set('studioTab', c.dataset.tab); go(); });
  const sv = $('#sv'); const savePosts = (l) => set('posts', l);
  const postCard = (x) => `<div class="caption"><header><span>${x.status === 'idea' ? '💡 Idea' : x.status === 'scheduled' ? '🗓 ' + new Date(x.at).toLocaleDateString() : x.status === 'posted' ? '✅ Posted' : '📝 Draft'}</span><span><button class="btn sm ghost" data-ed="${x.id}">Edit</button></span></header>${esc(x.text || x.idea)}</div>`;
  if (tab === 'write') {
    sv.innerHTML = `<div class="studio"><div class="card"><label>Topic</label><input type="text" id="tp" placeholder="e.g. why most coaches’ videos get no leads" value="${esc(get('lastTopic', ''))}"><div class="grid2"><div><label>Style</label><select id="sty">${['Story from experience', 'Contrarian take', 'How-to list', 'Mistakes to avoid', 'Question to spark comments', 'Behind the scenes'].map((x) => `<option>${x}</option>`).join('')}</select></div><div><label>How many</label><input type="number" id="cnt" value="3" min="1" max="6"></div></div><label>Audience</label><input type="text" id="aud" value="${esc(active()?.audience || '')}"><button class="btn" id="gen" style="margin-top:10px">✨ Write posts</button>
    <h3 style="margin-top:18px">Rewrite a post</h3><textarea id="rw" placeholder="Paste your draft"></textarea><button class="btn ghost" id="rwGo">✨ 3 rewrites</button></div><div id="out">${(get('lastGen', [])).map((p, i) => `<div class="caption"><header>${esc(p.format || p.angle || 'Post')} <span><button class="btn sm ghost" data-cp="${i}">Copy</button> <button class="btn sm" data-keep="${i}">Save draft</button></span></header>${esc(p.text)}${p.hashtags?.length ? '\n\n' + esc(p.hashtags.map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ')) : ''}</div>`).join('') || '<div class="card empty">Your posts appear here.</div>'}</div></div>`;
    const gen = get('lastGen', []); const full = (p) => p.text + (p.hashtags?.length ? '\n\n' + p.hashtags.map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ') : '');
    $('#gen').onclick = (e) => busy(e.currentTarget, async () => { if (!needPro('Content Studio', tier().studio)) return; const topic = $('#tp').value.trim(); if (!topic) throw new Error('Add a topic'); set('lastTopic', topic); const ok = guardWs(); const j = await ai(P.postPrompt({ topic, style: $('#sty').value, audience: $('#aud').value, count: +$('#cnt').value || 3 })); ok(); set('lastGen', j.posts || []); go(); });
    $('#rwGo').onclick = (e) => busy(e.currentTarget, async () => { if (!needPro('Content Studio', tier().studio)) return; const t = $('#rw').value.trim(); if (!t) throw new Error('Paste a post'); const ok = guardWs(); const j = await ai(P.rewritePrompt({ text: t })); ok(); set('lastGen', (j.versions || []).map((v) => ({ text: v.text, angle: v.angle }))); go(); });
    $$('[data-cp]').forEach((b) => b.onclick = () => copy(full(gen[+b.dataset.cp])));
    $$('[data-keep]').forEach((b) => b.onclick = () => { savePosts([...posts, { id: uid(), text: full(gen[+b.dataset.keep]), status: 'draft', at: 0, createdAt: Date.now() }]); toast('Saved to drafts'); });
  }
  if (tab === 'plan') {
    sv.innerHTML = `<div class="card"><p class="small muted">Next 14 days. Click a post to edit, post or reschedule. Schedule drafts from the Drafts tab.</p><div class="cal">${days.map((d) => `<div class="d ${d.toDateString() === new Date().toDateString() ? 'today' : ''}"><b>${d.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</b>${posts.filter((p) => p.at && new Date(p.at).toDateString() === d.toDateString()).map((p) => `<div class="pp ${p.status === 'posted' ? 'done' : ''}" data-ed="${p.id}">${esc((p.text || p.idea).slice(0, 40))}</div>`).join('')}</div>`).join('')}</div></div>`;
  }
  if (tab === 'drafts') {
    const open = posts.filter((p) => p.status !== 'posted'); const done = posts.filter((p) => p.status === 'posted');
    sv.innerHTML = `<div class="grid2"><div>${open.map(postCard).join('') || '<div class="card empty">No drafts yet.</div>'}</div><div><div class="card"><h3>Posted</h3>${done.slice(-20).reverse().map(postCard).join('') || '<p class="small muted">Nothing yet.</p>'}</div></div></div>`;
  }
  if (tab === 'lib') {
    sv.innerHTML = `<div class="studio"><div class="card"><h3>Save a high-performing post</h3><input type="text" id="lA" placeholder="Author (optional)"><input type="url" id="lU" placeholder="Post URL (optional)" style="margin-top:6px"><textarea id="lT" placeholder="Paste the post text"></textarea><button class="btn" id="lSave">Save to library</button><p class="small muted">Tip: the extension can scan a LinkedIn feed — or copy posts you like here.</p></div>
    <div>${lib.map((x) => `<div class="caption"><header><span>${esc(x.author || 'Saved post')} ${x.url ? `<a target="_blank" href="${safeUrl(x.url)}">↗</a>` : ''}</span><span><button class="btn sm" data-remix="${x.id}">✨ Remix for me</button> <button class="btn sm ghost danger-t" data-ldel="${x.id}">✕</button></span></header>${esc(x.text.slice(0, 600))}${x.remix ? `<div class="note"><b>Why it works:</b> ${esc((x.remix.why || []).join(' · '))}<br><b>Structure:</b> ${esc(x.remix.structure)}<hr>${esc(x.remix.post)}<br><button class="btn sm" data-lkeep="${x.id}" style="margin-top:6px">Save as draft</button></div>` : ''}</div>`).join('') || '<div class="card empty">Your swipe file of great posts lives here.</div>'}</div></div>`;
    $('#lSave').onclick = () => { const t = $('#lT').value.trim(); if (!t) return; set('library', [{ id: uid(), author: $('#lA').value.trim(), url: $('#lU').value.trim(), text: t, at: Date.now() }, ...lib]); go(); };
    $$('[data-ldel]').forEach((b) => b.onclick = () => { set('library', lib.filter((x) => x.id !== b.dataset.ldel)); go(); });
    $$('[data-remix]').forEach((b) => b.onclick = (e) => busy(e.currentTarget, async () => { if (!needPro('Content Studio', tier().studio)) return; const topic = prompt('What topic should your version be about?', get('lastTopic', active()?.offerWhat || '')); if (!topic) return; const j = await ai(P.remixPrompt({ post: lib.find((x) => x.id === b.dataset.remix).text, topic })); set('library', get('library', []).map((x) => (x.id === b.dataset.remix ? { ...x, remix: j } : x))); go(); }));
    $$('[data-lkeep]').forEach((b) => b.onclick = () => { const x = lib.find((y) => y.id === b.dataset.lkeep); savePosts([...posts, { id: uid(), text: x.remix.post, status: 'draft', at: 0, createdAt: Date.now() }]); toast('Saved to drafts'); });
  }
  $$('[data-ed]').forEach((b) => b.onclick = () => {
    const x = get('posts', []).find((y) => y.id === b.dataset.ed); const d = x.at ? new Date(x.at) : new Date(Date.now() + DAY);
    const m = modal(`<h3>Post</h3><textarea id="pt" style="min-height:220px">${esc(x.text || x.idea)}</textarea><div class="grid2"><div><label>Schedule for</label><input type="date" id="pd" value="${new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)}"></div><div><label>Status</label><select id="ps">${['idea', 'draft', 'scheduled', 'posted'].map((s) => `<option ${x.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="pSave">Save</button><button class="btn ghost" id="pLi">💼 Post on LinkedIn</button><button class="btn ghost danger-t fit" id="pDel">✕</button></div><p class="small muted">Publish in LinkedIn, then select Posted and save here.</p>`);
    const save = (extra = {}) => { const st = $('#ps', m).value; const at = st === 'scheduled' ? new Date($('#pd', m).value + 'T09:00').getTime() : st === 'posted' && x.status !== 'posted' ? Date.now() : x.at; set('posts', get('posts', []).map((y) => (y.id === x.id ? { ...y, text: $('#pt', m).value, status: st, at, ...extra } : y))); };
    $('#pSave', m).onclick = () => { save(); m.remove(); go(); };
    $('#pLi', m).onclick = async () => { await copy($('#pt', m).value, 'Post copied — paste it in LinkedIn'); window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent($('#pt', m).value.slice(0, 2900))}`, '_blank'); save(); };
    $('#pDel', m).onclick = () => { set('posts', get('posts', []).filter((y) => y.id !== x.id)); m.remove(); go(); };
  });
}

// ───────── Analytics ─────────
export function viewAnalytics(el) {
  const l = prospects(); const out = l.flatMap((p) => (p.messages || []).filter((m) => m.dir === 'out').map((m) => ({ ...m, p })));
  const contacted = l.filter((p) => (p.messages || []).some((m) => m.dir === 'out') || (p.calls || []).length).length;
  const replied = l.filter((p) => (p.messages || []).some((m) => m.dir === 'in')).length;
  const meet = get('meetings', []); const won = l.filter((p) => p.status === 'won').length;
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * DAY).toDateString(); return { d, n: out.filter((m) => new Date(m.at).toDateString() === d).length }; }); const max = Math.max(1, ...days.map((x) => x.n));
  const fun = [['Contacts', l.length], ['Contacted', contacted], ['Replied', replied], ['Interested', l.filter((p) => ['interested', 'meeting', 'won'].includes(p.status)).length], ['Meetings', meet.length], ['Won', won]]; const fmax = Math.max(1, fun[0][1]);
  const calls = l.flatMap((p) => p.calls || []);
  el.innerHTML = `<h1>📊 Analytics</h1><p class="sub">What’s working — by channel and by campaign.</p>
  <div class="kpi"><div><b>${out.length}</b>messages sent</div><div><b>${contacted ? Math.round((replied / contacted) * 100) : 0}%</b>reply rate</div><div><b>${calls.length}</b>calls logged</div><div><b>${meet.length}</b>meetings booked</div></div>
  <div class="grid2" style="margin-top:16px"><div class="card"><h2>Pipeline funnel</h2><div class="funnel">${fun.map(([k, v]) => `<div><b>${k}</b><span class="bar" style="width:${Math.max(1, (v / fmax) * 70)}%"></span><em>${v}</em></div>`).join('')}</div></div>
  <div class="card"><h2>Messages sent · last 14 days</h2><div class="bars">${days.map((x) => `<div style="height:${(x.n / max) * 100}%" title="${x.d}: ${x.n}"><span>${new Date(x.d).getDate()}</span></div>`).join('')}</div></div></div>
  <div class="grid2"><div class="card"><h2>By channel</h2><table><tr><th>Channel</th><th>Sent</th><th>Replies</th><th>Rate</th></tr>${Object.keys(CH).filter((k) => k !== 'call').map((k) => { const s = out.filter((m) => m.channel === k).length; const r = l.reduce((n, p) => n + (p.messages || []).filter((m) => m.dir === 'in' && m.channel === k).length, 0); return `<tr><td>${chanPill(k)}</td><td>${s}</td><td>${r}</td><td>${s ? Math.round((r / s) * 100) : 0}%</td></tr>`; }).join('')}</table></div>
  <div class="card"><h2>By campaign</h2><table><tr><th>Campaign</th><th>Enrolled</th><th>Replied</th><th>Meetings</th><th>Won</th></tr>${campaigns().map((c) => { const cl = l.filter((p) => p.campaignId === c.id); return `<tr><td>${esc(c.name)}</td><td>${cl.length}</td><td>${cl.filter((p) => (p.messages || []).some((m) => m.dir === 'in')).length}</td><td>${cl.filter((p) => p.status === 'meeting').length}</td><td>${cl.filter((p) => p.status === 'won').length}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">No campaigns yet.</td></tr>'}</table></div></div>
  <div class="card"><h2>Call outcomes</h2><div class="chips">${['booked', 'qualified', 'callback', 'voicemail', 'no_answer', 'not_interested'].map((o) => `<span class="chip">${o.replace('_', ' ')}: <b>${calls.filter((c) => c.outcome === o).length}</b></span>`).join('')}</div></div>`;
}
