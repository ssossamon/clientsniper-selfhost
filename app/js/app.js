// ClientSniper AI — main controller. Find → Engage → Call → Book, with an AI Sales Employee that plans and you approve.
import * as P from './prompts.js';
import { PROVIDERS, listModels } from './ai.js';
import { activateKey, verifyLicense, draftsToday, TIERS, isOwner } from './license.js';
import { workspace, setWorkspace, backupData, readBackup, restoreBackup, storageUsed, STORAGE_LIMIT } from './store.js';
import {
  $, $$, esc, safeUrl, toast, busy, copy, ago, download, lines, uniq, modal, DAY, CH, STATUS, statusPill, chanPill, PLATFORMS, platformOf, platformPill,
  settings, saveSettings, campaigns, saveCampaigns, prospects, saveProspects, active, activeId, campCtx, addProspects, sentToday, guardWs,
  gget, gset, get, set, uid, setGo, go, enhance, ai, needPro, unlockModal, upgradeModal, tier, tierId, getLicense, csvToPeople, peopleToCSV,
} from './core.js';
import { openContact, enroll } from './contact.js';
import { viewPlanner, openSchedule, segmentOptions, segments, segmentMembers, saveSegmentFrom, dueNow, publishDue } from './planner.js';
import { viewSwipe, viewConversations, sendFromSwipe } from './swipe.js';
import { MOD_TIER, allowed, tierBadge, lockView, viewPlans, viewOtoPro, viewOtoAgency, viewWelcome, viewWorkspaces, setChromeRefresher } from './upgrade.js';
import { viewCampaigns, viewQueue, viewInbox, viewVoice, viewCalls, viewMeetings, viewStudio, viewAnalytics, dueQueue, callsDue, newCampaign } from './views.js';

import { viewCommunity } from './community.js';
import { importBatch } from './outbox.js';
import { autoDraftBatch } from './dm.js';
import { mountCloudCard } from './cloud.js';

const VIEWS = { community: viewCommunity, today, employee: viewEmployee, finder: viewFinder, hunter: viewHunter, campaigns: viewCampaigns, queue: viewQueue, planner: viewPlanner, inbox: viewInbox, voice: viewVoice, calls: viewCalls, meetings: viewMeetings, crm: viewCRM, swipe: viewSwipe, conversations: viewConversations, studio: viewStudio, analytics: viewAnalytics, extension: viewExtension, settings: viewSettings, plans: viewPlans, 'oto-pro': viewOtoPro, 'oto-agency': viewOtoAgency, welcome: viewWelcome, workspaces: viewWorkspaces };

// ───────── shell ─────────
function counts() {
  const l = prospects(); const now = Date.now();
  return {
    total: l.length,
    due: dueQueue().length,
    replied: l.filter((p) => p.status === 'replied' || p.unread).length,
    calls: callsDue().length,
    meetings: get('meetings', []).filter((m) => m.at > now && m.status !== 'cancelled').length,
    interested: l.filter((p) => p.status === 'interested').length,
    won: l.filter((p) => p.status === 'won').length,
    inSeq: l.filter((p) => p.status === 'in_sequence').length,
  };
}
function chrome_() {
  const c = counts();
  const b = { queue: c.due, inbox: c.replied, calls: c.calls, meetings: c.meetings };
  $$('#nav button').forEach((x) => { const v = x.dataset.view; x.querySelector('.badge')?.remove(); x.querySelector('.tb')?.remove(); const t = ['plans', 'settings'].includes(v) ? '' : MOD_TIER[v]; const ok = allowed(v); x.classList.toggle('locked', !ok); if (t) x.insertAdjacentHTML('beforeend', `<span class="tb tb-${t}">${ok ? '' : '🔒 '}${t.toUpperCase()}</span>`); const n = b[v]; if (n && ok) x.insertAdjacentHTML('beforeend', `<span class="badge">${n}</span>`); });
  const lic = getLicense(); const t = TIERS[tierId()] || TIERS.guest;
  $('#tierbox').innerHTML = `${['pro', 'agency'].includes(tierId()) ? `Plan: <b>${t.label}${isOwner() ? ' · Owner' : ''}</b><br>` : ''}${t.draftsPerDay === Infinity ? 'Unlimited AI actions' : `${Math.max(0, t.draftsPerDay - draftsToday())} AI actions left today`}<br>${tierId() === 'guest' ? '<a href="#" id="unlockLink">Enable AI →</a><br>' : (['pro', 'agency'].includes(tierId()) ? '' : '<a href="#oto-pro">⭐ Upgrade to Pro →</a><br>')}${tierId() === 'pro' ? '<a href="#oto-agency">⭐ Upgrade to Agency →</a><br>' : ''}${['pro', 'agency'].includes(tierId()) ? '' : '<a href="#settings" id="keyLink">🔑 Enter license key</a>'}`;
  $('#keyLink')?.addEventListener('click', () => setTimeout(() => { const k = $('#lk'); if (k) { k.scrollIntoView({ block: 'center' }); k.focus(); } }, 80));
  $('#unlockLink')?.addEventListener('click', (e) => { e.preventDefault(); unlockModal(); });
  const sel = $('#campSel'); const cs = campaigns();
  sel.innerHTML = cs.length ? cs.map((x) => `<option value="${x.id}" ${x.id === active()?.id ? 'selected' : ''}>🎯 ${esc(x.name)}</option>`).join('') : '<option>No campaign yet</option>';
  const wss = gget('workspaces', []);
  $('#wsbox').innerHTML = tierId() === 'agency' ? `<select id="wsSel" title="Client workspace"><option value="main">🏢 My business</option>${wss.map((w) => `<option value="${w.id}" ${workspace() === w.id ? 'selected' : ''}>👤 ${esc(w.name)}</option>`).join('')}<option value="__new">➕ Manage client workspaces…</option></select>` : '';
  $('#wsSel')?.addEventListener('change', (e) => {
    let v = e.target.value;
    if (v === '__new') { location.hash = 'workspaces'; return chrome_(); }
    setWorkspace(v); toast('Switched workspace'); go();
  });
}
function render() {
  const v = (location.hash.slice(1) || 'today').split('?')[0];
  let fn = VIEWS[v] || today;
  if (VIEWS[v] && !allowed(v)) fn = (el) => lockView(el, v);
  if (tierId() !== 'agency' && workspace() !== 'main') setWorkspace('main');
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  document.querySelector('.drawer')?.remove();
  $('#view').innerHTML = ''; fn($('#view')); chrome_(); enhance($('#view')); window.scrollTo(0, 0);
  $('aside').classList.remove('open'); $('#menuBtn').setAttribute('aria-expanded', 'false');
}
setGo(render);
setChromeRefresher(() => chrome_());

// ───────── Today ─────────
function today(el) {
  const c = counts(); const s = settings();
  const capTotal = Object.values(s.caps).reduce((x, y) => x + y, 0); const sent = sentToday();
  const fresh = !c.total && !campaigns().length;
  el.innerHTML = `<h1>Today${active() ? ' · ' + esc(active().name) : ''}</h1><p class="sub">Your AI team finds prospects, writes every message and books the calls. You approve and press Send.</p>
  ${tierId() === 'guest' ? `<div class="banner">👋 Enter your email to enable AI. <button class="btn sm" id="unl">Enable AI</button> &nbsp;Already bought? <a href="#settings">🔑 Enter your license key</a></div>` : ''}
  ${!s.key && tierId() !== 'guest' ? `<div class="banner">🔑 Add your AI key (OpenAI, Claude or Gemini) in <a href="#settings">Settings</a> so your AI team can work.</div>` : ''}
  ${fresh ? `<div class="card hl"><h2>Start here — 3 minutes</h2><ol><li>Tell the <a href="#employee">🤖 AI Sales Employee</a> who you want as clients. It drafts the campaign, the audience and a call script.</li><li>Approve its plan, then add prospects in <a href="#finder">🔭 Prospect Finder</a> (CSV, LinkedIn, or the Chrome extension).</li><li>Work your <a href="#queue">📤 Send Queue</a> each day. Replies land in the <a href="#inbox">📥 Inbox</a>.</li></ol><a class="btn" href="#employee">🤖 Brief your AI Sales Employee</a></div>` : ''}
  <div class="kpi"><div><b>${c.due}</b>messages due now</div><div><b>${c.replied}</b>replies to answer</div><div><b>${c.calls}</b>calls to make</div><div><b>${c.meetings}</b>upcoming meetings</div></div>
  <div class="kpi" style="margin-top:12px"><div><b>${c.total}</b>contacts</div><div><b>${c.inSeq}</b>in a sequence</div><div><b>${c.interested}</b>interested</div><div><b>${c.won}</b>won</div></div>
  <h2 style="margin-top:26px">Your AI team</h2>
  <div class="grid3 agents">
    <div class="card agent"><div class="ag">🤖 Manager</div><p>The AI Sales Employee turns your goal into a plan you approve.</p><a class="btn" href="#employee">Give it a goal</a></div>
    <div class="card agent"><div class="ag">🔭 Researcher</div><p>Builds searches, pulls people from LinkedIn, CSVs and competitors’ posts, scores fit.</p><a class="btn" href="#finder">Find prospects</a></div>
    <div class="card agent"><div class="ag">✉️ Messengers</div><p>Personal messages on LinkedIn, email, WhatsApp, Instagram and Telegram.</p><a class="btn" href="#queue">${c.due} to send</a></div>
    <div class="card agent"><div class="ag">🎙️ Callers</div><p>Voice reps that qualify, set appointments and follow up — script, practice and export.</p><a class="btn" href="#voice">Voice reps</a></div>
    <div class="card agent"><div class="ag">🤝 Closer’s assistant</div><p>Drafts every reply and moves interested people to a booked call.</p><a class="btn" href="#inbox">${c.replied} replies</a></div>
    <div class="card agent"><div class="ag">🏢 Office</div><p>CRM, appointments and analytics — one login.</p><a class="btn" href="#crm">Open CRM</a></div>
  </div>
  <div class="card"><h3>Safe sending today</h3><div class="meter"><span style="width:${Math.min(100, (sent / capTotal) * 100)}%"></span></div><p class="small muted">${sent} of ${capTotal} messages sent today · ${Object.keys(CH).map((k) => `${CH[k].name} ${sentToday(k)}/${s.caps[k]}`).join(' · ')}. Daily limits protect your accounts — change them in Settings.</p></div>${storageUsed() > STORAGE_LIMIT * 0.8 ? `<div class="card hl"><h3>⚠️ Browser storage is about ${Math.min(100, Math.round((storageUsed() / STORAGE_LIMIT) * 100))}% full</h3><p class="small">Download a backup in Settings, then delete contacts you no longer need. When it’s full, new changes can’t be saved.</p><a class="btn sm fit" href="#settings">Open Settings</a></div>` : ''}`;
  $('#unl')?.addEventListener('click', unlockModal);
}

// ───────── AI Sales Employee ─────────
function wsContext() {
  const cs = campaigns(); const l = prospects();
  return `Campaigns: ${cs.map((c) => `${c.name} (${c.steps?.length || 0} steps, offer: ${c.offerName || '-'})`).join('; ') || 'none'}
Contacts: ${l.length} (${Object.entries(STATUS).map(([k, v]) => `${v} ${l.filter((p) => p.status === k).length}`).join(', ')})
Voice reps: ${get('agents', []).map((a) => a.name).join(', ') || 'none'}
Sender: ${settings().senderName || '?'}${settings().company ? ' at ' + settings().company : ''}. ${['pro', 'agency'].includes(tierId()) ? 'Plan: ' + tier().label + '. ' : ''}Channels allowed: ${tier().channels.join(', ')}.`;
}
function viewEmployee(el) {
  const chat = get('chat', []);
  el.innerHTML = `<h1>🤖 AI Sales Employee</h1><p class="sub">Tell it what you want in plain English — “Get me 10 calls a month with roofing companies in Texas”. It plans the audience, the sequence, the call script and posts. Nothing happens until you approve it.</p>
  <div class="studio"><div><div class="card"><div class="chat" id="chat">${chat.map(renderMsg).join('') || '<div class="msg ai">Hi! I’m your AI Sales Employee. What kind of clients do you want more of, and what do you offer them?</div>'}</div>
  <textarea id="goal" style="min-height:80px;margin-top:12px" placeholder="e.g. I sell a $500/mo video editing service. Find me YouTube coaches and course creators and book discovery calls."></textarea>
  <div class="row" style="margin-top:8px"><button class="btn" id="ask">Send to my AI employee</button><button class="btn ghost fit" id="clr">Clear chat</button></div></div></div>
  <div><div class="card"><h3>Try a goal</h3><div class="chips">${['Book 10 discovery calls with local dentists for my Google Ads service', 'Find course creators who need short-form video editing', 'Re-engage everyone who went quiet last month', 'Plan a 2-week LinkedIn content + outreach push for my agency', 'Sell my $47 marketing tool to affiliate marketers'].map((g) => `<span class="chip" data-g="${esc(g)}">${esc(g)}</span>`).join('')}</div></div>
  <div class="card"><h3>Workspace it can see</h3><p class="small muted" style="white-space:pre-wrap">${esc(wsContext())}</p></div>
  <div class="card"><h3>📱 Reach it from your phone</h3><p class="small muted">Add this app to your phone’s home screen (Share → Add to Home Screen) and give your AI employee goals on the go. Your data stays in each browser — use Settings → Backup to move it.</p></div></div></div>`;
  $$('[data-g]').forEach((c) => c.onclick = () => { $('#goal').value = c.dataset.g; $('#goal').focus(); });
  $('#clr').onclick = () => { if (!confirm('Clear the whole chat with your AI employee?')) return; set('chat', []); go(); };
  bindPlans();
  $('#ask').onclick = (e) => busy(e.currentTarget, async () => {
    const goal = $('#goal').value.trim(); if (!goal) throw new Error('Type a goal first.');
    const hist = get('chat', []); const ok = guardWs();
    const j = await ai(P.employeePrompt({ goal, context: wsContext(), history: hist.map((h) => ({ role: h.role, text: h.text })) }));
    ok(); set('chat', [...hist, { role: 'user', text: goal, at: Date.now() }, { role: 'ai', text: j.reply || 'Here’s my plan.', plan: j, id: uid(), done: {}, at: Date.now() }].slice(-30));
    go(); setTimeout(() => { const c = $('#chat'); if (c) c.scrollTop = c.scrollHeight; }, 50);
  });
  setTimeout(() => { const c = $('#chat'); if (c) c.scrollTop = c.scrollHeight; }, 30);
}
function renderMsg(m) {
  if (m.role === 'user') return `<div class="msg me">${esc(m.text)}</div>`;
  const p = m.plan || {}; const d = m.done || {};
  const act = (k, label, detail) => `<div class="act ${d[k] ? 'done' : ''}"><div><b>${label}</b><div class="small muted">${detail}</div></div>${d[k] ? '<span class="pill ok">Done ✓</span>' : `<button class="btn sm fit" data-approve="${m.id}:${k}">Approve</button>`}</div>`;
  return `<div class="msg ai">${esc(m.text)}${p.campaign || p.icp ? `<div class="plan"><b>Proposed plan</b>
  ${p.icp ? act('icp', '🔭 Save this audience to Prospect Finder', esc([p.icp.who, (p.icp.titles || []).slice(0, 4).join(', ')].filter(Boolean).join(' — '))) : ''}
  ${p.campaign?.steps?.length ? act('campaign', `🧩 Create campaign “${esc(p.campaign.name)}”`, p.campaign.steps.map((s, i) => `${i + 1}. ${CH[s.channel]?.name || esc(s.channel)}${+s.waitDays ? ` (+${+s.waitDays}d)` : ''}`).join(' → ')) : ''}
  ${p.voiceAgent ? act('voice', `🎙️ Create voice rep “${esc(p.voiceAgent.name)}”`, esc(p.voiceAgent.goal || '')) : ''}
  ${p.contentIdeas?.length ? act('content', `✍️ ${allowed('studio') ? '' : 'Pro · '}Add ${p.contentIdeas.length} post ideas to Content Studio`, esc(p.contentIdeas.slice(0, 2).join(' · '))) : ''}
  ${p.nextSteps?.length ? `<h3>Your checklist</h3><ul class="small">${p.nextSteps.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</div>` : ''}</div>`;
}
function bindPlans() {
  $$('[data-approve]').forEach((b) => b.onclick = () => {
    const [mid, k] = b.dataset.approve.split(':'); const chat = get('chat', []); const m = chat.find((x) => x.id === mid); if (!m) return; const p = m.plan;
    if (k === 'icp') { set('lastIcp', { describe: [p.icp.who, 'Titles: ' + (p.icp.titles || []).join(', '), 'Industries: ' + (p.icp.industries || []).join(', '), 'Locations: ' + (p.icp.locations || []).join(', '), 'Signals: ' + (p.icp.signals || []).join(', ')].join('\n') }); toast('Audience saved — open Prospect Finder to build the searches'); }
    if (k === 'campaign') {
      const cs = campaigns(); if (cs.length >= tier().campaigns) return upgradeModal('More campaigns');
      const allowed = tier().channels; const steps = (p.campaign.steps || []).filter((s) => allowed.includes(s.channel)).map((s) => ({ id: uid(), channel: s.channel, waitDays: +s.waitDays || 0, subject: s.subject || '', text: s.text || '' }));
      if (steps.length < (p.campaign.steps || []).length) toast('Some steps used channels your plan doesn’t include — they were left out.', true);
      const c = newCampaign({ name: p.campaign.name, offerName: p.campaign.offerName, offerWhat: p.campaign.offerWhat, audience: p.campaign.audience, steps }); saveCampaigns([...cs, c]); set('active', c.id); toast('Campaign created');
    }
    if (k === 'voice') { const ag = get('agents', []); if (ag.length >= tier().voice) return upgradeModal('More voice reps'); set('agents', [...ag, { id: uid(), name: p.voiceAgent.name, role: p.voiceAgent.role || 'qualifier', tone: 'warm, calm, professional', goal: p.voiceAgent.goal || '', knowledge: [active()?.offerName, active()?.offerWhat].filter(Boolean).join('\n'), questions: p.voiceAgent.questions || [], campaignId: activeId() }]); toast('Voice rep created — generate its script in AI Voice Reps'); }
    if (k === 'content' && !allowed('studio')) return upgradeModal('Content Studio');
    if (k === 'content') { const posts = get('posts', []); set('posts', [...posts, ...p.contentIdeas.map((t) => ({ id: uid(), idea: t, text: '', status: 'idea', at: 0, createdAt: Date.now() }))]); toast('Ideas added to Content Studio'); }
    m.done = { ...(m.done || {}), [k]: true }; set('chat', chat); go();
  });
}

// ───────── Prospect Finder ─────────
function viewFinder(el) {
  const last = get('lastIcp', workspace() === 'main' ? gget('lastIcp', { describe: '' }) : { describe: '' }); const sr = get('searches', null);
  el.innerHTML = `<h1>🔭 Prospect Finder</h1><p class="sub">Describe your ideal customer — the AI writes the LinkedIn, Sales Navigator, Google and Instagram searches. Then bring the people in by CSV, paste, profile URL or the Chrome extension.</p>
  <div class="studio"><div>
  <div class="card"><h2>1 · Describe who you want</h2><textarea id="icp" placeholder="e.g. Owners of med spas in Florida with 5-50 staff who post on Instagram but have no video content">${esc(last.describe)}</textarea><button class="btn" id="build" style="margin-top:8px">✨ Build my searches</button></div>
  ${sr ? `<div class="card hl"><h2>Your searches</h2><p><b>${esc(sr.summary || '')}</b></p>
  <label>LinkedIn people search</label><div class="row"><input type="text" readonly value="${esc(sr.linkedinBoolean || '')}"><a class="btn sm fit" target="_blank" href="https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(sr.linkedinBoolean || '')}">Open ↗</a></div>
  <label>Google X-ray (finds public LinkedIn profiles)</label>${(sr.googleXray || []).map((q) => `<div class="row" style="margin:4px 0"><input type="text" readonly value="${esc(q)}"><a class="btn sm ghost fit" target="_blank" href="https://www.google.com/search?q=${encodeURIComponent(q)}">Google ↗</a></div>`).join('')}
  <label>Sales Navigator filters</label><p class="small">Titles: ${esc((sr.salesNav?.titles || []).join(', '))}<br>Industries: ${esc((sr.salesNav?.industries || []).join(', '))}<br>Company size: ${esc(sr.salesNav?.companySize || '')} · Geography: ${esc((sr.salesNav?.geography || []).join(', '))}</p>
  <label>Instagram hashtags</label><div class="chips">${(sr.instagramHashtags || []).map((h) => `<a class="chip" target="_blank" href="https://www.instagram.com/explore/tags/${encodeURIComponent(h.replace(/^#/, ''))}/">${esc(h)} ↗</a>`).join('')}</div>
  <label>Where they hang out</label><p class="small">${esc((sr.communities || []).join(' · '))}</p><label>Buying signals</label><ul class="small">${(sr.signals || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
  <p class="small muted">Tip: open the profile of someone who fits, then click the ClientSniper extension → <b>Save this profile</b>. For a whole list, export it (for example from Sales Navigator) and import the CSV.</p></div>` : ''}
  </div><div>
  <div class="card"><h2>2 · Bring people in</h2>
  <label>Import a CSV / Excel export (save as CSV)</label><div class="drop" id="drop">📄 Drop a .csv here or click — Sales Navigator, Apollo, LinkedIn Recruiter, Google Sheets exports all work<input type="file" id="file" accept=".csv,.tsv,.txt" hidden></div>
  <label>…or paste anything (search page text, a list, profile URLs)</label><textarea id="paste" placeholder="Paste a copied LinkedIn search page, attendee list, or one profile URL per line"></textarea>
  <div class="row"><input type="text" id="tagIn" placeholder="Tag / audience (optional), e.g. med-spas-fl"><button class="btn fit" id="ext">✨ Extract people</button></div>
  <h3 style="margin-top:14px">Add one person</h3><div class="grid2"><input type="text" id="mName" placeholder="Name"><input type="text" id="mCo" placeholder="Company"><input type="text" id="mLi" placeholder="LinkedIn / Instagram URL"><input type="text" id="mEm" placeholder="Email or phone"></div><button class="btn ghost sm" id="mAdd" style="margin-top:8px">➕ Add</button></div>
  <div class="card"><h3>🧩 Chrome extension</h3><p class="small muted">Save the profile or Google Maps business you’re viewing to your CRM in one click, and draft a note for it.</p><a class="btn sm" href="#extension">Get the extension</a></div>
  </div></div>`;
  $('#build').onclick = (e) => busy(e.currentTarget, async () => { const d = $('#icp').value.trim(); if (!d) throw new Error('Describe your ideal customer first.'); set('lastIcp', { describe: d }); const ok = guardWs(); const j = await ai(P.icpSearchPrompt({ describe: d })); ok(); set('searches', j); go(); });
  const drop = $('#drop'); drop.onclick = () => $('#file').click();
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('hover'); }; drop.ondragleave = () => drop.classList.remove('hover');
  const handle = async (f) => { if (!f) return; try { const t = await f.text(); const ppl = csvToPeople(t); if (!ppl.length) return toast('No rows found — check the file has a header row (name, email, company…)', true); const n = addProspects(ppl, { source: 'csv:' + f.name, tags: uniq([$('#tagIn').value]) }); const dup = ppl.length - n; toast(`${n} new contact${n === 1 ? '' : 's'} imported${dup ? ` · ${dup} already in your CRM (missing details filled in)` : ''}`); location.hash = 'crm'; } catch (e) { toast(e.message || String(e), true); } };
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('hover'); handle(e.dataTransfer.files[0]); }; $('#file').onchange = (e) => handle(e.target.files[0]);
  $('#ext').onclick = (e) => busy(e.currentTarget, async () => {
    const t = $('#paste').value.trim(); if (!t) throw new Error('Paste something first.');
    const urls = t.split(/\s+/).filter((u) => /linkedin\.com\/in\/|instagram\.com\//i.test(u));
    let ppl;
    if (urls.length && urls.join(' ').length > t.length * 0.7) ppl = urls.map((u) => (/instagram/i.test(u) ? { name: u.split('/').filter(Boolean).pop(), instagram: u } : { name: decodeURIComponent(u.split('/in/')[1]?.split(/[/?]/)[0] || '').replace(/-[a-z0-9]{6,}$/i, '').replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()), linkedin: u.split('?')[0] }));
    else ppl = (await ai(P.extractPeoplePrompt({ text: t }))).people || [];
    const n = addProspects(ppl, { source: 'paste', tags: uniq([$('#tagIn').value]) }); toast(`${n} new contacts added`); if (n) location.hash = 'crm';
  });
  $('#mAdd').onclick = () => { const em = $('#mEm').value.trim(); const li = $('#mLi').value.trim(); const n = addProspects([{ name: $('#mName').value.trim(), company: $('#mCo').value.trim(), ...(em.includes('@') ? { email: em } : { phone: em }), ...(/instagram/i.test(li) ? { instagram: li } : { linkedin: li }) }], { source: 'manual', tags: uniq([$('#tagIn').value]) }); toast(n ? 'Added' : 'Already in your CRM (or missing a name)'); if (n) $$('#mName,#mCo,#mLi,#mEm').forEach((i) => (i.value = '')); };
}

// ───────── Competitor Audience Hunter ─────────
function viewHunter(el) {
  const comps = get('competitors', []);
  el.innerHTML = `<h1>🎯 Competitor Audience Hunter</h1><p class="sub">Keep an eye on competitors your buyers already follow. Open their latest posts to see what your market is talking about, and note the people you’d genuinely like to talk to.</p>
  <div class="studio"><div><div class="card"><h2>Competitors you watch</h2>
  <div class="row"><input type="text" id="cName" placeholder="Competitor name"><input type="url" id="cUrl" placeholder="LinkedIn / Instagram / X profile URL"><button class="btn fit" id="cAdd">Add</button></div>
  <table style="margin-top:12px"><tr><th>Competitor</th><th>Engagers saved</th><th></th></tr>${comps.map((c) => `<tr><td><b>${esc(c.name)}</b><br><a class="small" target="_blank" href="${safeUrl(c.url)}">${esc(c.url)}</a></td><td>${prospects().filter((p) => (p.tags || []).includes('comp:' + c.name)).length}</td><td><a class="btn sm ghost" target="_blank" href="${esc(postsUrl(c.url))}">Open posts ↗</a> <button class="btn sm ghost danger-t" data-del="${c.id}">✕</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">No competitors yet.</td></tr>'}</table></div>
  <div class="card"><h2>Add people from a post</h2><p class="small muted">Saw someone worth talking to? Open their profile and click the ClientSniper extension → <b>Save this profile</b>. Or paste a few names here. Follow each platform’s rules: LinkedIn, for example, doesn’t allow bulk copying of member data.</p>
  <select id="hComp"><option value="">— which competitor? —</option>${comps.map((c) => `<option>${esc(c.name)}</option>`).join('')}</select>
  <textarea id="hPaste" placeholder="Paste the names (and anything they said that you want to remember)…"></textarea><button class="btn" id="hGo">✨ Add these people</button></div></div>
  <div><div class="card"><h3>How the pros use it</h3><ol class="small"><li>Pick 3-5 competitors your buyers already follow.</li><li>Every week, read their 2 best posts and note what people are asking about.</li><li>Save the few people you genuinely want to talk to, score them, and open with something specific (“Saw your take on …”).</li></ol></div></div></div>`;
  $('#cAdd').onclick = () => { const n = $('#cName').value.trim(); const u = $('#cUrl').value.trim(); if (!n || !u) return toast('Add a name and URL', true); set('competitors', [...comps, { id: uid(), name: n, url: u }]); go(); };
  $$('[data-del]').forEach((b) => b.onclick = () => { if (!confirm('Remove this competitor? Contacts you saved from them stay in your CRM.')) return; set('competitors', comps.filter((c) => c.id !== b.dataset.del)); go(); });
  $('#hGo').onclick = (e) => busy(e.currentTarget, async () => {
    const t = $('#hPaste').value.trim(); if (!t) throw new Error('Paste some names first.'); const comp = $('#hComp').value;
    const ppl = (await ai(P.extractPeoplePrompt({ text: t }))).people || [];
    const n = addProspects(ppl.map((p) => ({ ...p, notes: [p.notes, comp ? `Engaged with ${comp}’s post` : ''].filter(Boolean).join(' — ') })), { source: 'competitor', tags: comp ? ['comp:' + comp, 'competitor-audience'] : ['competitor-audience'] });
    toast(`${n} people saved to your CRM`); go();
  });
}
function postsUrl(u) { try { const x = new URL(u); if (x.hostname.includes('linkedin.com')) { const parts = x.pathname.split('/').filter(Boolean); return `https://www.linkedin.com/${parts[0]}/${parts[1]}/recent-activity/all/`; } } catch {} return u; }

// ───────── CRM ─────────
function viewCRM(el) {
  const q = get('crmQ', { text: '', status: '', tag: '', camp: '', plat: '' });
  const all = prospects(); const tags = uniq(all.flatMap((p) => p.tags || [])).sort();
  const list = all.filter((p) => (!q.status || p.status === q.status) && (!q.tag || (p.tags || []).includes(q.tag)) && (!q.camp || p.campaignId === q.camp) && (!q.plat || platformOf(p) === q.plat) && (!q.text || JSON.stringify([p.name, p.company, p.headline, p.email, p.location, p.notes]).toLowerCase().includes(q.text.toLowerCase()))).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  el.innerHTML = `<h1>📇 Sales Command Center</h1><p class="sub">Every contact, every status, every conversation. ${all.length} contacts${tier().contacts !== Infinity ? ` (plan limit ${tier().contacts})` : ''}.</p>
  <div class="card"><div class="row"><input type="text" id="qT" placeholder="Search name, company, notes…" value="${esc(q.text)}">
  <select id="qS"><option value="">All statuses</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${q.status === k ? 'selected' : ''}>${v} (${all.filter((p) => p.status === k).length})</option>`).join('')}</select>
  <select id="qG"><option value="">All audiences</option>${tags.map((t) => `<option ${q.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
  <select id="qC"><option value="">All campaigns</option>${campaigns().map((c) => `<option value="${c.id}" ${q.camp === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
  <select id="qSeg">${segmentOptions(q.seg || '')}</select>
  <select id="qP"><option value="">All platforms</option>${Object.entries(PLATFORMS).map(([k, v]) => { const n = all.filter((p) => platformOf(p) === k).length; return n || q.plat === k ? `<option value="${k}" ${q.plat === k ? 'selected' : ''}>${v} (${n})</option>` : ''; }).join('')}</select></div>
  <div class="row" style="margin-top:10px;justify-content:flex-start;gap:6px"><span class="small muted fit"><span id="selN">0</span> selected:</span>
  <select id="bCamp" class="fit" style="width:auto"><option value="">Enroll in campaign…</option>${campaigns().map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
  <button class="btn sm ghost fit" id="bScore">✨ Score fit</button><button class="btn sm ghost fit" id="bTag">🏷 Tag</button><button class="btn sm ghost fit" id="bStat">Set status</button><button class="btn sm fit" id="bSched">📅 Schedule…</button><button class="btn sm ghost fit" id="bSeg">💾 Save as segment</button><button class="btn sm ghost fit" id="bSwipe">🗂️ Send from swipe file</button><button class="btn sm ghost fit" id="bDnc">⛔ Do not contact</button><button class="btn sm ghost fit danger-t" id="bDel">Delete</button>
  <span style="flex:1"></span><a class="btn sm ghost fit" href="#finder">➕ Add / import</a><button class="btn sm ghost fit" id="bExp">⬇ Export CSV</button></div></div>
  <div class="card" style="overflow:auto">${list.length ? `<table><tr><th><input type="checkbox" id="all"></th><th>Contact</th><th>Company</th><th>Status</th><th>Fit</th><th>Channels</th><th>Last touch</th></tr>
  ${list.slice(0, 500).map((p) => `<tr><td><input type="checkbox" data-sel="${p.id}"></td><td><a href="#" data-open="${p.id}"><b>${esc(p.name || p.email)}</b></a>${p.unread ? ' <span class="pill warn">new reply</span>' : ''}${p.dnc ? ' <span class="pill warn">⛔ Do not contact</span>' : ''} ${platformPill(p)}<div class="small muted">${esc((p.headline || '').slice(0, 70))}</div>${(p.tags || []).length ? `<div class="small">${p.tags.slice(0, 3).map((t) => `<span class="pill">${esc(t)}</span>`).join(' ')}</div>` : ''}</td><td>${esc(p.company)}<div class="small muted">${esc(p.location)}</div></td><td>${statusPill(p.status)}</td><td>${p.score ? `<span class="score s${p.score}" title="${esc(p.fit || '')}">${p.score}</span>` : ''}</td><td>${['email', 'linkedin', 'phone', 'instagram', 'telegram'].filter((k) => p[k]).map((k) => ({ email: '✉️', linkedin: '💼', phone: '📞', instagram: '📸', telegram: '✈️' }[k])).join(' ')}</td><td class="small muted">${ago(p.lastContact) || '—'}</td></tr>`).join('')}</table>${list.length > 500 ? '<p class="small muted">Showing 500 — narrow with filters.</p>' : ''}` : `<div class="empty">No contacts match.<br><a class="btn" href="#finder">Find prospects</a></div>`}</div>`;
  const save = () => set('crmQ', { text: $('#qT').value, status: $('#qS').value, tag: $('#qG').value, camp: $('#qC').value, plat: $('#qP').value });
  const searchInput = $('#qT');
  let t; searchInput.oninput = () => { clearTimeout(t); t = setTimeout(() => {
    if (!searchInput.isConnected) return;
    save(); go();
    const input = $('#qT'); input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  }, 350); };
  $$('#qS,#qG,#qC,#qP').forEach((s) => s.onchange = () => { save(); go(); });
  $('#qSeg').onchange = (e) => { const sg = segments().find((x) => x.id === e.target.value); set('crmQ', sg ? { text: '', status: '', tag: '', camp: '', plat: '', ...(sg.q || {}), seg: sg.id } : { text: '', status: '', tag: '', camp: '', plat: '' }); go(); };
  $('#bSeg').onclick = () => saveSegmentFrom(get('crmQ', {}));
  $('#bSched').onclick = () => { const ids = sel().length ? sel() : (confirm(`Nobody is ticked. Schedule for all ${list.length} people shown?`) ? list.map((p) => p.id) : []); if (ids.length) openSchedule(ids); };
  $$('[data-open]').forEach((a) => a.onclick = (e) => { e.preventDefault(); openContact(a.dataset.open); });
  const sel = () => $$('[data-sel]:checked').map((c) => c.dataset.sel);
  const upd = () => ($('#selN').textContent = sel().length);
  $$('[data-sel]').forEach((c) => c.onchange = upd); $('#all')?.addEventListener('change', (e) => { $$('[data-sel]').forEach((c) => (c.checked = e.target.checked)); upd(); });
  $('#bCamp').onchange = (e) => { if (!e.target.value) return; if (!sel().length) { e.target.value = ''; return toast('Tick some contacts first', true); } enroll(sel(), e.target.value); go(); };
  $('#bTag').onclick = () => { if (!sel().length) return toast('Tick some contacts first', true); const tg = prompt('Tag / audience name:'); if (!tg) return; const s = new Set(sel()); saveProspects(prospects().map((p) => (s.has(p.id) ? { ...p, tags: uniq([...(p.tags || []), tg]) } : p))); go(); };
  $('#bStat').onclick = () => { if (!sel().length) return toast('Tick some contacts first', true); const m = modal(`<h3>Set status for ${sel().length}</h3><select id="ns">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button class="btn" id="nsGo" style="margin-top:10px">Apply</button>`); const ids = new Set(sel()); $('#nsGo', m).onclick = () => { const v = $('#ns', m).value; saveProspects(prospects().map((p) => (ids.has(p.id) ? { ...p, status: v, nextAt: v === 'in_sequence' && !p.dnc ? p.nextAt : 0 } : p))); m.remove(); go(); }; };
  $('#bSwipe').onclick = () => { const ids = sel(); if (!ids.length) return toast('Tick some contacts first', true); sendFromSwipe(ids); };
  $('#bDnc').onclick = () => { const ids = new Set(sel()); if (!ids.size) return toast('Tick some contacts first', true); if (!confirm(`Mark ${ids.size} contact${ids.size === 1 ? '' : 's'} Do not contact? They leave every campaign and can’t be messaged or called.`)) return; saveProspects(prospects().map((p) => (ids.has(p.id) ? { ...p, dnc: true, dncAt: Date.now(), status: p.status === 'in_sequence' ? 'paused' : p.status, nextAt: 0, callDue: false, callbackAt: 0, draft: null } : p))); toast(`${ids.size} marked Do not contact`); go(); };
  $('#bDel').onclick = () => { if (!sel().length) return; if (!confirm(`Delete ${sel().length} contacts?`)) return; const s = new Set(sel()); saveProspects(prospects().filter((p) => !s.has(p.id))); go(); };
  $('#bExp').onclick = () => { if (!needPro('CSV export', tier().csv)) return; download(peopleToCSV(list), 'clientsniper-contacts.csv', 'text/csv'); };
  $('#bScore').onclick = (e) => busy(e.currentTarget, async () => {
    const ids = sel().length ? sel() : list.filter((p) => !p.score).map((p) => p.id); if (!ids.length) throw new Error('Nothing to score.');
    const c = campCtx(active()); if (!c.offerWhat && !c.offerName) throw new Error('Set up a campaign with your offer first, so the AI knows what “fit” means.');
    const s = new Set(ids); const ppl = prospects().filter((p) => s.has(p.id)).slice(0, 40);
    const j = await ai(P.scorePrompt({ campaign: c, people: ppl }));
    const m = new Map((j.scores || []).map((x) => [x.id, x]));
    saveProspects(prospects().map((p) => (m.has(p.id) ? { ...p, score: Math.max(1, Math.min(10, +m.get(p.id).score || 0)), fit: m.get(p.id).fit, angle: m.get(p.id).angle } : p)));
    toast(`Scored ${m.size} contacts${ids.length > 40 ? ' (40 at a time — run again for more)' : ''}`); go();
  });
}

// ───────── Extension ─────────
let extReady = false, extVersion = '';
// The newest extension version. Bump this whenever a new extension download is published.
const EXT_LATEST = '2.6.0';
// The version of this app (bump it with each release). Shown in the sidebar next to the Chrome extension's version.
const APP_VERSION = '2.6.0';
function showVersion() {
  const el = $('#verbox'); if (!el) return;
  const ext = !extReady ? 'Chrome extension: not detected' : extOutdated() ? `Chrome extension ${esc(extVersion)}: update to ${EXT_LATEST}` : `Chrome extension ${esc(extVersion)} ✓`;
  el.innerHTML = `ClientSniper AI <b>v${APP_VERSION}</b><br><span>${ext}</span>`;
}
const older = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
const extOutdated = () => extVersion && older(extVersion, EXT_LATEST);
const UPDATE_STEPS = `<ol class="small"><li><a href="/downloads/clientsniper-extension.zip" download>Download the new version</a> and choose <b>Extract All</b>.</li><li>In <code>chrome://extensions</code>, replace the files in the existing unpacked extension folder, then click <b>Reload</b> to retain its saved data.</li><li>Reload any open LinkedIn, Instagram, Facebook and other profile tabs.</li></ol>`;
function viewExtension(el) {
  el.innerHTML = `<h1>🧩 Chrome Extension — Prospect Scanner</h1><p class="sub">Save the profile or business you’re viewing to your CRM in one click: LinkedIn, Instagram, X, Facebook Pages, Google Maps, Yelp, TikTok, YouTube, Threads, GitHub, Bluesky and Pinterest, plus single Reddit, X, YouTube and Quora posts. Draft a personal message for it too. ${extReady ? `✅ Connected in this browser (version ${esc(extVersion)}).` : '⚠ Not detected in this browser yet.'}</p>${extOutdated() ? `<div class="card hl"><h2>⬆ Update available: version ${EXT_LATEST}</h2><p class="small">You have ${esc(extVersion)}.</p>${UPDATE_STEPS}</div>` : ''}
  <div class="grid2"><div class="card"><h2>Install (2 minutes)</h2><ol><li><a class="btn sm" href="/downloads/clientsniper-extension.zip" download>⬇ Download the extension</a> and unzip it.</li><li>Open <code>chrome://extensions</code> and switch on <b>Developer mode</b> (top right).</li><li>Click <b>Load unpacked</b> and pick the unzipped <code>clientsniper-extension</code> folder.</li><li>Pin it, open the side panel, and paste your license key + AI key in its Settings.</li><li>Reload this page — it will say “Connected”.</li></ol></div>
  <div class="card"><h2>What it does</h2><ul><li><b>＋ Save to ClientSniper</b>: a button on every profile and LinkedIn group page on LinkedIn, Instagram, X, TikTok, YouTube, Threads, GitHub, Bluesky and Pinterest, on Facebook business Pages, group pages and single profiles (name and link only), on Google Maps and Yelp business pages, and on a single Reddit post, X post, YouTube comment, or Quora answer (it saves the post and its author for the Conversation Finder). On <b>any business website</b>, right-click the page and choose <b>Save this website to ClientSniper</b>: it finds the email, phone and social links, checking the site’s Contact page too (or <b>Save this profile</b> in the side panel). It saves the one person whose profile is open, straight to your CRM. It reads nothing until you click, and never reads search results, lists or comments.</li><li><b>Email</b>: open LinkedIn’s <b>Contact info</b> first and the email is saved too. LinkedIn shows it only for connections who chose to share it.</li><li><b>Running your own copy?</b> In the extension’s side panel open <b>Settings</b> and set <b>Your ClientSniper address</b> to <code>${esc(location.origin)}</code>, click Save, then Allow. Reload this page.</li><li><b>Full page and reminders</b>: click <b>⤢ Full page</b> in the side panel for a roomy view with the same menu. Messages you schedule in the <a href="#planner">📅 Planner</a> trigger a Chrome reminder when they’re due. You still press Send yourself.</li><li><b>Draft here</b> (Pro) — a personal connection note or message for the profile you’re on. You paste and press Send.</li></ul><p class="small muted">It never clicks Connect or Send for you. Save people you genuinely mean to contact, one at a time: platforms such as LinkedIn don’t allow automated or bulk collection of profiles.</p><p class="small muted">Updating from an older version? In <code>chrome://extensions</code> replace files in the existing unpacked extension folder and click <b>Reload</b>, then reload open social tabs.</p></div></div>`;
}
function importFromExtension(items) {
  if (!items?.length) return;
  const run = () => {
    // Each record is confirmed by its own id. The extension keeps (and retries) any record that is not in the CRM yet.
    const { n, ids, failed, added } = importBatch(items);
    window.postMessage({ type: 'CSN_IMPORTED', n, ids, failed }, '*');
    if (failed.length) toast(`${failed.length} saved contact${failed.length === 1 ? '' : 's'} could not be added yet. The extension keeps ${failed.length === 1 ? 'it' : 'them'} and will try again.`, true);
    if (n) { toast(`${n} contacts arrived from the extension`); go(); }
    // Write a first message for the new people (your AI key, up to 3 at a time). You review and send it yourself.
    if (added?.length) autoDraftBatch(added).then((r) => { if (r.drafted) { toast(`✉️ Message ready for ${r.names.slice(0, 2).join(', ')}${r.drafted > 2 ? ` and ${r.drafted - 2} more` : ''}. Open ${r.drafted === 1 ? 'them' : 'a contact'} to review and send.`); if (location.hash === '#crm') go(); } else if (r.error) toast('Could not write the message: ' + r.error, true); }).catch(() => {});
  };
  // Every open ClientSniper tab receives the same save. The lock makes them import one after another, so the
  // second tab sees the first one's result (no duplicates) and neither overwrites the other's contacts.
  if (navigator.locks) navigator.locks.request('csn-contacts-write', run); else run();
}
// Another ClientSniper tab changed the contacts: refresh the contact list here so it never shows (or edits) an old copy.
window.addEventListener('storage', (e) => { if (e.key && /prospects$/.test(e.key) && location.hash === '#crm' && !document.querySelector('.drawer, .modal') && !document.activeElement?.matches('input, textarea, select')) go(); });
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data) return;
  if (e.data.type === 'CSN_EXT_PRESENT') {
    extReady = true; const v = String(e.data.v || ''); const changed = v !== extVersion; extVersion = v; showVersion();
    if (changed && extOutdated() && !sessionStorage.getItem('csn.extNag.' + v)) { sessionStorage.setItem('csn.extNag.' + v, '1'); toast(`A new ClientSniper extension (${EXT_LATEST}) is available. See the Extension page to update.`); }
    if (changed && location.hash === '#extension') go();
  }
  if (e.data.type === 'CSN_IMPORT') importFromExtension(e.data.items);
});

// ───────── Settings ─────────
function viewSettings(el) {
  const s = settings(); const lic = getLicense();
  el.innerHTML = `<h1>⚙️ Settings</h1><p class="sub">Your keys and data stay in this browser. AI calls go straight from your browser to your provider.</p>
  <div class="grid2"><div>
  <div class="card hl"><h2>🔑 License key</h2><p>${['pro', 'agency'].includes(tierId()) ? `Plan: <b>${TIERS[tierId()].label}${isOwner() ? ' · Owner' : ''}</b>` : ''}${lic.email ? ` · ${esc(lic.email)}` : ''}</p><div class="row"><input type="password" id="lk" autocomplete="off" spellcheck="false" placeholder="CSN-PRO-XXXX-XXXX-XXXX" value="${esc(lic.key || '')}"><button class="btn ghost fit" id="lkShow" type="button" title="Show or hide the key">👁</button><button class="btn fit" id="lkGo">Activate</button></div><p class="small muted">Bought on WarriorPlus or JVZoo? <a href="/get-key.html" target="_blank">Find your key</a>.${tierId() === 'guest' ? ' Or <a href="#" id="unl">enable AI</a>.' : ''}</p></div>
  <div class="card"><h2>AI provider</h2><label>Provider</label><select id="prov">${Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}" ${s.provider === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select>
  <label>API key</label><input type="password" id="key" value="${esc(s.key)}" placeholder="${PROVIDERS[s.provider]?.keyHint || ''}"><label>Model (optional)</label><div class="row"><input type="text" id="model" value="${esc(s.model)}" placeholder="auto" list="models"><button class="btn ghost fit" id="test">Test key</button></div><datalist id="models"></datalist></div>
  <div class="card"><h2>Backup</h2><p class="small muted">Export workspace data. Provider credentials and licenses stay in this browser.</p>${(() => { const pct = Math.min(100, Math.round((storageUsed() / STORAGE_LIMIT) * 100)); return `<div class="meter"><span style="width:${pct}%"></span></div><p class="small ${pct > 80 ? '' : 'muted'}">Browser storage: about ${pct}% used${pct > 80 ? ' — download a backup and delete old contacts soon' : ''}</p>`; })()}<div class="row"><button class="btn ghost" id="bk">⬇ Download backup</button><button class="btn ghost" id="rs">⬆ Restore backup</button><input type="file" id="rsF" accept=".json" hidden></div></div>
  </div><div>
  <div class="card"><h2>You</h2><div class="grid2"><div><label>Your name (sign-off)</label><input type="text" id="sn" value="${esc(s.senderName)}"></div><div><label>Business name</label><input type="text" id="co" value="${esc(s.company)}"></div></div>
  <label>Booking link (Calendly, Google appointment page, Cal.com…)</label><input type="url" id="bkL" value="${esc(s.booking)}" placeholder="https://calendly.com/you/intro">
  <label>Email footer: added to every campaign email</label><textarea id="eFt" style="min-height:64px" placeholder="Your Business · 123 Main St, City, ST 12345\nNot interested? Reply “stop” and I won’t email you again.">${esc(s.emailFooter || '')}</textarea><p class="small muted">Anti-spam laws (such as CAN-SPAM in the US) require your postal address and a clear way to opt out in cold emails. When someone opts out, mark them ⛔ Do not contact.</p>
  <div class="grid2"><div><label>Email opens in</label><select id="ec">${[['gmail', 'Gmail'], ['outlook', 'Outlook.com'], ['mailto', 'My default mail app']].map(([k, v]) => `<option value="${k}" ${s.emailClient === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label>Calendar</label><select id="cal">${[['google', 'Google Calendar'], ['outlook', 'Outlook Calendar']].map(([k, v]) => `<option value="${k}" ${s.calendar === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div></div>
  <div class="card"><h2>Daily safe-send limits</h2><div class="grid3">${Object.keys(CH).map((k) => `<div><label>${CH[k].name}</label><input type="number" min="0" data-cap="${k}" value="${s.caps[k]}"></div>`).join('')}</div><p class="small muted">LinkedIn: stay under ~20 connection requests a day. New email domains: warm up slowly.</p><label class="row" style="justify-content:flex-start;gap:8px;margin-top:8px"><input type="checkbox" id="skw" style="width:auto" ${s.skipWeekends ? 'checked' : ''}> Don’t schedule follow-ups on weekends</label></div>
  <button class="btn" id="save">💾 Save settings</button></div></div>`;
  $('#unl')?.addEventListener('click', (e) => { e.preventDefault(); unlockModal(); });
  $('#lkShow').onclick = () => { const i = $('#lk'); i.type = i.type === 'password' ? 'text' : 'password'; };
  $('#lkGo').onclick = (e) => busy(e.currentTarget, async () => { const l = await activateKey($('#lk').value); toast(`${TIERS[l.tier].label} activated${l.isOwner ? ' — owner access' : ''} 🎉`); go(); });
  const read = () => ({ ...s, provider: $('#prov').value, key: $('#key').value.trim(), model: $('#model').value.trim(), senderName: $('#sn').value.trim(), company: $('#co').value.trim(), booking: $('#bkL').value.trim(), emailFooter: $('#eFt').value.trim(), emailClient: $('#ec').value, calendar: $('#cal').value, skipWeekends: $('#skw').checked, caps: Object.fromEntries($$('[data-cap]').map((i) => [i.dataset.cap, +i.value || 0])) });
  $('#prov').onchange = () => { $('#key').value = ''; $('#model').value = ''; $('#key').placeholder = PROVIDERS[$('#prov').value].keyHint; };
  $('#save').onclick = () => { saveSettings(read()); toast('Settings saved'); };
  $('#test').onclick = (e) => busy(e.currentTarget, async () => { const r = read(); if (!r.key) throw new Error('Paste a key first.'); const m = await listModels(r); $('#models').innerHTML = m.map((x) => `<option value="${esc(x)}">`).join(''); saveSettings(r); toast(`Key works ✓ — ${m.length} models available`); });
  $('#bk').onclick = () => download(JSON.stringify(backupData()), `clientsniper-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
  mountCloudCard($('#bk').closest('.card'));
  { const card = $('#key').closest('.card'); card.insertAdjacentHTML('beforeend', '<label class="row" style="justify-content:flex-start;gap:8px;margin-top:10px"><input type="checkbox" id="autoDraft" style="width:auto"> Write a first message automatically when someone arrives from the Chrome extension (uses your AI key, up to 3 at a time)</label>'); const cb = $('#autoDraft'); cb.checked = s.autoDraft !== false; cb.onchange = () => { s.autoDraft = cb.checked; saveSettings({ ...settings(), autoDraft: cb.checked }); toast(cb.checked ? 'Messages will be written automatically' : 'Automatic messages are off'); }; }
  $('#rs').onclick = () => $('#rsF').click();
  $('#rsF').onchange = async (e) => {
    const input = e.target;
    try {
      const data = readBackup(await input.files[0].text());
      if (!confirm('Replace ALL data in this browser, including every client workspace, with this backup? Anything not in the backup will be deleted. Download a backup first if you’re unsure.')) return;
      restoreBackup(data); go(); toast('Backup restored');
    } catch { toast('Could not restore this backup. Check the file and available storage.', true); }
    finally { input.value = ''; }
  };
}

// ───────── boot ─────────
$('#menuBtn').onclick = () => { const open = $('aside').classList.toggle('open'); $('#menuBtn').setAttribute('aria-expanded', String(open)); };
$('#nav').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-view]');
  if (button) location.hash = button.dataset.view;
});
$('#campSel').onchange = (e) => { set('active', e.target.value); go(); };
window.addEventListener('hashchange', render);
if (new URLSearchParams(location.search).get('session_id')) location.hash = 'welcome';
else if (new URLSearchParams(location.search).get('welcome')) { history.replaceState(null, '', '/app/' + (location.hash || '#today')); if (tierId() === 'guest') setTimeout(unlockModal, 400); else setTimeout(() => toast('Welcome! Add your AI key below, then brief your AI Sales Employee.'), 400); }
verifyLicense().finally(render);
showVersion();
window.postMessage({ type: 'CSN_APP_READY' }, '*');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
