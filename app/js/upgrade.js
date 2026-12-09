// ClientSniper AI — tier locks + in-app upgrade funnel (Plans → Pro offer → Agency offer → Welcome), paid through Stripe.
import { $, $$, esc, toast, busy, copy, go, tierId, getLicense, get, set, gget, gset, uid, modal } from './core.js';
import { activateKey, TIERS } from './license.js';
import { workspace, setWorkspace } from './store.js';

export const RANK = { guest: 0, free: 1, pro: 2, agency: 3 };
export const MOD_TIER = {
  hunter: 'pro', calls: 'pro', studio: 'pro', analytics: 'pro',
  workspaces: 'agency',
};
const LABEL = { pro: 'PRO', agency: 'AGENCY' };
const myRank = () => RANK[tierId()] ?? 0;
export const allowed = (view) => (RANK[MOD_TIER[view] || 'free'] <= Math.max(1, myRank()));
export const tierBadge = (t) => `<span class="tb tb-${t}">${LABEL[t]}</span>`;
const NAMES = { hunter: '🎯 Competitor Audience Hunter', calls: '📞 AI Calling Campaign Manager', studio: '✍️ AI Content Studio', analytics: '📊 Analytics', workspaces: '🏢 Client Workspaces' };

// ───────── checkout (Stripe Payment Links) ─────────
async function showCheckout(button, plan) {
  const which = plan === 'agency' && tierId() === 'pro' ? 'upgrade' : plan;
  let url;
  try {
    const response = await fetch('/api/checkout', { cache: 'no-store' });
    if (response.ok) {
      const destinations = await response.json();
      if (destinations[which]) url = new URL(destinations[which]);
    }
  } catch { /* Offer access support if checkout is unavailable. */ }
  if (!button.isConnected) return;
  if (url?.protocol !== 'https:') {
    const link = document.createElement('a');
    link.className = button.className; link.textContent = 'Request access through AgentForge';
    link.href = 'https://agentforge-license-studio.netlify.app/support';
    link.target = '_blank'; link.rel = 'noopener';
    button.replaceWith(link);
    link.nextElementSibling.textContent = 'Online checkout is unavailable. Contact AgentForge about Client Sniper access, or enter an existing license in Settings.';
    return;
  }
  button.disabled = false;
  button.onclick = () => {
    const lic = getLicense();
    if (url.hostname === 'buy.stripe.com') {
      url.searchParams.set('client_reference_id', lic.key || 'NEW-' + uid());
      if (lic.email) url.searchParams.set('prefilled_email', lic.email);
    }
    set('pendingPlan', which);
    location.assign(url.href);
  };
}

// ───────── lock screen ─────────
export function lockView(el, view) {
  const need = MOD_TIER[view];
  el.innerHTML = `<div class="lockhero"><div class="lockicon">🔒</div>${tierBadge(need)}<h1>${NAMES[view] || 'This module'} is part of ${need === 'agency' ? 'Agency' : 'Pro'}</h1>
  <p class="sub">Upgrade once and it unlocks right here — no new login, your data stays put.</p>
  <div class="row" style="justify-content:center;gap:10px"><a class="btn" href="#oto-${need}">See the ${need === 'agency' ? 'Agency' : 'Pro'} upgrade →</a><a class="btn ghost" href="#plans">Compare plans</a></div>
  <p class="small muted" style="margin-top:14px">Already bought? <a href="#settings">Enter your license key</a>.</p></div>`;
}

// ───────── Plans ─────────
const FEAT = {
  pro: ['All 6 channels — WhatsApp, Instagram, Telegram & calls', 'Unlimited AI · unlimited contacts', '🎯 Competitor Audience Hunter', '📞 AI Calling Campaign Manager', '✍️ AI Content Studio + Inspiration Library', '📊 Analytics', '3 voice reps · 10 campaigns · CSV export', 'Chrome extension drafting'],
  agency: ['Everything in Pro, plus:', '🏢 Client Workspaces — one per client', 'Unlimited campaigns & voice reps', 'Commercial license: sell outreach & appointment setting', 'Agency onboarding checklist & client pricing guide'],
};
export function viewPlans(el) {
  const t = tierId(); const r = myRank();
  const card = (k, price, cta) => `<div class="card price-card ${k === 'pro' ? 'hot' : ''}">${tierBadge(k)}<h2 style="margin:8px 0 2px">${k === 'pro' ? 'Pro' : 'Agency'}</h2><div class="amt">${price}</div><ul class="small">${FEAT[k].map((f) => `<li>${esc(f)}</li>`).join('')}</ul>${cta}</div>`;
  const state = (k) => (RANK[k] <= Math.max(1, r) ? `<button class="btn ghost" disabled>${RANK[k] === r ? 'Your plan' : 'Included'}</button>` : `<a class="btn" href="#oto-${k}">Upgrade to ${k === 'pro' ? 'Pro' : 'Agency'}</a>`);
  el.innerHTML = `<h1>⭐ Plans</h1><p class="sub">One-time price — no monthly fees. Upgrades unlock instantly inside this app.</p>
  <div class="grid2">${card('pro', '$47', state('pro'))}${card('agency', t === 'pro' ? '$50 <small class="muted" style="font-size:14px">upgrade from Pro</small>' : '$97', state('agency'))}</div>
  <p class="small muted">Secure checkout by Stripe. 30-day money-back guarantee. Already bought? <a href="#settings">Enter your license key</a>.</p>`;
}

// ───────── OTO pages ─────────
function otoShell(el, { tier, kicker, title, sub, price, was, bullets, who, nextNo }) {
  el.innerHTML = `<div class="oto"><div class="kicker">${kicker}</div>${tierBadge(tier)}<h1>${title}</h1><p class="lead">${sub}</p>
  <div class="otogrid"><div class="card"><h3>What unlocks</h3><ul class="otolist">${bullets.map((b) => `<li>${b}</li>`).join('')}</ul></div>
  <div class="card buybox"><div class="muted small">One-time payment</div><div class="bigprice">${price}${was ? ` <s class="muted">${was}</s>` : ''}</div><button class="btn big" id="buy" disabled>${tier === 'pro' ? 'Yes — upgrade me to Pro' : 'Yes — upgrade me to Agency'} →</button><p class="small muted">Secure Stripe checkout · 30-day money-back guarantee · unlocks instantly, same login</p></div></div>
  <div class="card"><h3>Who it’s for</h3><p>${who}</p></div>
  <p style="text-align:center"><a href="${nextNo}" class="nothanks">No thanks — ${tier === 'pro' ? 'I’ll skip Pro for now' : 'I’ll skip Agency for now'}</a></p></div>`;
  showCheckout($('#buy'), tier);
}
export function viewOtoPro(el) {
  if (myRank() >= 2) { location.hash = myRank() >= 3 ? 'today' : 'oto-agency'; return; }
  otoShell(el, { tier: 'pro', kicker: 'Upgrade 1 of 2', title: 'Turn on every channel — and the AI that works them', sub: 'Pro opens WhatsApp, Instagram, Telegram and calls, removes every daily limit, and unlocks the four modules that close deals.', price: '$47', was: '', nextNo: '#oto-agency',
    bullets: ['<b>All 6 channels</b> in your sequences and Send Queue — WhatsApp, Instagram, Telegram and 📞 calls join LinkedIn &amp; email', '<b>Unlimited AI</b> actions and unlimited contacts', '🎯 <b>Competitor Audience Hunter</b> — watch competitors and the conversations around them', '📞 <b>AI Calling Campaign Manager</b> — tap-to-dial, scripts, AI call summaries', '✍️ <b>AI Content Studio</b> — LinkedIn posts, rewrites, calendar, Inspiration Library', '📊 <b>Analytics</b> — funnel, reply rates by channel and campaign', '3 AI Voice Reps, 10 campaigns, CSV import/export, extension drafting'],
    who: 'Freelancers, coaches, consultants and B2B sellers who want more than one inbox working for them — and want to see which channel actually books calls.' });
}
export function viewOtoAgency(el) {
  if (myRank() >= 3) { location.hash = 'today'; return; }
  const up = tierId() === 'pro';
  otoShell(el, { tier: 'agency', kicker: up ? 'Upgrade 2 of 2 — for Pro members' : 'Upgrade 2 of 2', title: 'Sell outreach and appointment setting to clients', sub: 'Run ClientSniper for other businesses: a separate workspace per client, unlimited campaigns and voice reps, and a commercial license to charge for it.', price: up ? '$50' : '$97', was: up ? '$97' : '', nextNo: '#today',
    bullets: [up ? '<b>Everything you have in Pro</b> stays' : '<b>Everything in Pro</b> included', '🏢 <b>Client Workspaces</b> — each client’s contacts, campaigns, reps and meetings kept apart; switch in one click', '<b>Unlimited</b> campaigns and AI Voice Reps', '💼 <b>Commercial license</b> — sell outreach, lead-gen and appointment setting as a service', 'Agency onboarding checklist and a client pricing guide inside the app'],
    who: 'Agencies, appointment setters, VAs and consultants who want to bill clients a monthly retainer for the work ClientSniper does. What you charge and what you deliver are up to you; results depend on each client’s offer.' });
}

// ───────── Welcome (after Stripe) ─────────
export function viewWelcome(el) {
  const sid = new URLSearchParams(location.search).get('session_id') || get('lastSession', '');
  el.innerHTML = `<div class="oto"><h1>🎉 Thanks — unlocking your upgrade…</h1><p class="lead" id="wmsg">Confirming your payment with Stripe.</p><div id="wbox"></div></div>`;
  if (!sid) { $('#wmsg').innerHTML = 'No payment found in this link. If you paid, your license key is in your email — enter it in <a href="#settings">Settings</a>.'; return; }
  set('lastSession', sid);
  (async () => {
    let j = {}; for (let i = 0; i < 6; i++) { try { j = await fetch('/api/stripe/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: sid }) }).then((r) => r.json()); } catch { j = { error: 'Network error' }; } if (j.key || !j.retry) break; await new Promise((r) => setTimeout(r, 2500)); }
    if (!j.key) { $('#wmsg').innerHTML = `${esc(j.error || 'We couldn’t confirm that payment yet.')} Your key is also emailed to you — or contact support with your receipt.`; return; }
    const activated = await activateKey(j.key).then(() => true).catch(() => false);
    history.replaceState(null, '', '/app/#welcome'); set('lastSession', '');
    $('#wmsg').innerHTML = `You’re on <b>${TIERS[j.tier]?.label || j.tier}</b>. ${activated ? 'Your license is active in this browser.' : 'Save your license key and activate it in Settings.'}`;
    $('#wbox').innerHTML = `<div class="card buybox"><div class="small muted">Your license key — save it (also emailed${j.email ? ' to ' + esc(j.email) : ''})</div><div class="keybox">${esc(j.key)}</div><button class="btn ghost" id="cpk">Copy key</button><p class="small muted">Use it in Settings on any other browser, and in the Chrome extension.</p></div>
    <div class="row" style="justify-content:center;gap:10px;margin-top:10px">${j.tier === 'pro' ? '<a class="btn" href="#oto-agency">One more thing: see the Agency upgrade →</a><a class="btn ghost" href="#today">Go to my dashboard</a>' : '<a class="btn" href="#workspaces">Set up client workspaces →</a><a class="btn ghost" href="#today">Go to my dashboard</a>'}</div>`;
    $('#cpk').onclick = () => copy(j.key, 'Key copied');
    go_chrome();
  })();
}
let go_chrome = () => {}; export const setChromeRefresher = (fn) => { go_chrome = fn; };

// ───────── Agency: Client Workspaces ─────────
export function viewWorkspaces(el) {
  const wss = gget('workspaces', []); const cur = workspace();
  const count = (id) => { try { const k = id === 'main' ? 'csn.prospects' : `csn.ws.${id}.prospects`; return (JSON.parse(localStorage.getItem(k)) || []).length; } catch { return 0; } };
  el.innerHTML = `<h1>🏢 Client Workspaces ${tierBadge('agency')}</h1><p class="sub">Each client gets their own contacts, campaigns, voice reps, meetings and inbox. Your AI key and license are shared. Switch any time from the top of the sidebar.</p>
  <div class="studio"><div><div class="card"><h2>Workspaces</h2><table><tr><th>Workspace</th><th>Contacts</th><th></th></tr>
  <tr><td><b>🏢 My business</b></td><td>${count('main')}</td><td>${cur === 'main' ? '<span class="pill ok">Open</span>' : '<button class="btn sm" data-sw="main">Open</button>'}</td></tr>
  ${wss.map((w) => `<tr><td><b>👤 ${esc(w.name)}</b>${w.note ? `<div class="small muted">${esc(w.note)}</div>` : ''}</td><td>${count(w.id)}</td><td>${cur === w.id ? '<span class="pill ok">Open</span>' : `<button class="btn sm" data-sw="${w.id}">Open</button>`} <button class="btn sm ghost danger-t" data-del="${w.id}">✕</button></td></tr>`).join('')}</table>
  <h3 style="margin-top:16px">Add a client</h3><div class="row"><input type="text" id="wN" placeholder="Client name"><input type="text" id="wNote" placeholder="Retainer / notes (optional)"><button class="btn fit" id="wAdd">➕ Add</button></div></div></div>
  <div><div class="card"><h3>✅ Agency onboarding checklist</h3><ol class="small"><li>Add the client here and open their workspace.</li><li>Brief the AI Sales Employee with the client’s offer and ideal customer.</li><li>Import their list (CSV) or build searches in Prospect Finder.</li><li>Approve the campaign, set their booking link in Settings → You.</li><li>Report monthly from Analytics: contacted, replies, meetings booked.</li></ol></div>
  <div class="card"><h3>💵 Client pricing guide</h3><p class="small">Common ways agencies package this work: a monthly retainer for done-for-you outreach, a setup fee plus retainer, or pay-per-booked-meeting. Pick what fits your market and be clear with clients that replies and meetings aren’t guaranteed.</p><p class="small muted">Your commercial license covers selling these services. Follow each platform’s rules and anti-spam and calling-consent laws for every client.</p></div></div></div>`;
  $$('[data-sw]').forEach((b) => b.onclick = () => { setWorkspace(b.dataset.sw); toast('Switched workspace'); location.hash = 'today'; go(); });
  $$('[data-del]').forEach((b) => b.onclick = () => { if (!confirm('Remove this workspace from the list? (Its data stays in this browser until you clear it.)')) return; gset('workspaces', wss.filter((w) => w.id !== b.dataset.del)); if (cur === b.dataset.del) setWorkspace('main'); go(); });
  $('#wAdd').onclick = () => { const n = $('#wN').value.trim(); if (!n) return toast('Add a client name', true); gset('workspaces', [...wss, { id: uid(), name: n, note: $('#wNote').value.trim() }]); toast('Workspace added'); go(); };
}
