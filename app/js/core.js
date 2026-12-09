// ClientSniper AI — shared helpers, state and channel actions.
import { completeJSON } from './ai.js';
import { get, set, gget, gset, uid, workspace } from './store.js';
import { tier, tierId, getLicense, unlockFree, bumpDrafts, canDraft } from './license.js';
export { get, set, gget, gset, uid };

// ───────── DOM helpers ─────────
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** An http(s) link, escaped for an attribute — anything else (javascript:, data:…) becomes '#'. */
export const safeUrl = (u) => { const s = String(u ?? '').trim(); return /^https?:\/\//i.test(s) ? esc(s) : '#'; };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const DAY = 86400000;
export function toast(msg, err = false) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; t.style.bottom = (20 + document.querySelectorAll('.toast').length * 64) + 'px'; document.body.appendChild(t); setTimeout(() => t.remove(), err ? 7000 : 3200); }
// Any error a click handler doesn't catch (storage full, bad data) shows as a toast instead of failing silently.
const reportError = (e) => { const m = e?.message || (typeof e === 'string' ? e : ''); if (m && !/ResizeObserver|^Script error/i.test(m)) toast(m, true); };
window.addEventListener('error', (e) => reportError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
export async function busy(btn, fn) { const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Working…'; try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), true); } finally { btn.disabled = false; btn.innerHTML = old; } }
export async function copy(text, msg = 'Copied') { try { await navigator.clipboard.writeText(text); toast(msg); return true; } catch { toast('Copy failed — select the text and copy it', true); return false; } }
export const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; const h = Math.round(m / 60); if (h < 48) return h + 'h ago'; return Math.round(h / 24) + 'd ago'; };
export const when = (t) => { if (!t) return ''; const d = Math.ceil((t - Date.now()) / DAY); return d <= 0 ? 'due now' : `in ${d}d`; };
export function download(text, name, type = 'text/plain') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
export const lines = (t) => String(t || '').split(/\n/).map((s) => s.trim()).filter(Boolean);
export const uniq = (a) => [...new Set(a.map((s) => String(s).trim()).filter(Boolean))];
export function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.innerHTML = `<div class="card">${html}</div>`; m.addEventListener('click', (e) => { if (e.target === m) m.remove(); }); document.body.appendChild(m); enhance(m); setTimeout(() => m.querySelector('input,select,textarea,button')?.focus(), 0); return m; }
/** Keyboard and screen-reader basics for markup built as strings: clickable chips and rows get focus, labels point at their fields. */
export function enhance(root = document) {
  root.querySelectorAll('.chip:not(a):not(button):not(label), .pitem[data-sel]').forEach((el) => { if (!el.hasAttribute('tabindex')) el.tabIndex = 0; el.setAttribute('role', 'button'); });
  root.querySelectorAll('label:not([for])').forEach((l) => { const f = l.nextElementSibling; if (f && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) && !l.querySelector('input,select,textarea')) { if (!f.id) f.id = 'f-' + Math.random().toString(36).slice(2, 9); l.htmlFor = f.id; } });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { const m = [...document.querySelectorAll('.modal')].at(-1); if (m) { m.remove(); return; } document.querySelector('.drawer .x')?.click(); return; }
  const t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t?.getAttribute?.('role') === 'button' && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) { e.preventDefault(); t.click(); }
});

// ───────── constants ─────────
export const CH = {
  email: { name: 'Email', icon: '✉️' }, linkedin: { name: 'LinkedIn', icon: '💼' }, whatsapp: { name: 'WhatsApp', icon: '💬' },
  instagram: { name: 'Instagram', icon: '📸' }, telegram: { name: 'Telegram', icon: '✈️' }, call: { name: 'Call', icon: '📞' },
  // Direct messages on a platform: ClientSniper copies your message and opens their profile; you press Send yourself.
  facebook: { name: 'Facebook', icon: '📘' }, x: { name: 'X', icon: '✖️' }, tiktok: { name: 'TikTok', icon: '🎵' }, bluesky: { name: 'Bluesky', icon: '🦋' }, threads: { name: 'Threads', icon: '🧵' }, pinterest: { name: 'Pinterest', icon: '📌' },
};
export const DM_PLATS = ['facebook', 'x', 'tiktok', 'bluesky', 'threads', 'pinterest'];
export const chanPill = (c) => `<span class="chan ch-${c}">${CH[c]?.icon || ''} ${CH[c]?.name || c}</span>`;
export const STATUS = { new: 'New', invited: 'Invited', joined: 'Joined', in_sequence: 'In sequence', replied: 'Replied', interested: 'Interested', meeting: 'Meeting booked', won: 'Won', lost: 'Not interested', paused: 'Paused' };
export const statusPill = (s) => `<span class="status st-${esc(s)}">${STATUS[s] || esc(s)}</span>`;
/** A status the app knows, or null — never trust a status string from the AI as-is. */
// Where a contact came from (the extension sets source per site; older contacts are inferred from their links).
export const PLATFORMS = { linkedin: '💼 LinkedIn', instagram: '📸 Instagram', x: '✖️ X', facebook: '📘 Facebook', 'google-maps': '📍 Google Maps', tiktok: '🎵 TikTok', youtube: '▶️ YouTube', threads: '🧵 Threads', github: '🐙 GitHub', bluesky: '🦋 Bluesky', pinterest: '📌 Pinterest', reddit: '🟠 Reddit', quora: '❓ Quora', yelp: '⭐ Yelp', website: '🌐 Website', other: '📄 Other' };
export function platformOf(p) {
  const s = String(p.source || '');
  if (/^(linkedin|sales-navigator)/.test(s)) return 'linkedin';
  if (s === 'youtube-comment') return 'youtube';
  if (s === 'facebook-group' || s === 'facebook-person') return 'facebook';
  if (PLATFORMS[s] && s !== 'other') return s;
  if (p.linkedin) return 'linkedin'; if (p.instagram) return 'instagram';
  return 'other';
}
export const profileUrl = (p) => safeUrl(p.profile || p.linkedin || p.instagram || '');
export function platformPill(p) {
  const k = platformOf(p); if (k === 'other') return '';
  const u = profileUrl(p); const label = esc(PLATFORMS[k]);
  return u && u !== '#' ? `<a class="pill" target="_blank" rel="noopener" href="${u}" title="Open where you found them">${label}</a>` : `<span class="pill">${label}</span>`;
}
export const okStatus = (s) => (Object.hasOwn(STATUS, s) ? s : null);
/** Leftover merge fields like {{booking}} that would go out as blank or literal text. */
export const gaps = (...t) => uniq(t.join(' ').match(/\{\{\s*\w+\s*\}\}/g) || []);
/** Call before an AI request; call the result after it. Throws if the user switched workspace meanwhile. */
export const guardWs = () => { const w = workspace(); return () => { if (workspace() !== w) throw new Error('You switched workspace while the AI was working, so the result was discarded.'); }; };

// ───────── state ─────────
const DEF = { provider: 'openai', key: '', model: '', senderName: '', company: '', booking: '', emailFooter: '', emailClient: 'gmail', caps: { email: 40, linkedin: 20, whatsapp: 30, instagram: 20, telegram: 30, call: 40, facebook: 30, x: 30, tiktok: 30, bluesky: 30, threads: 30, pinterest: 30 }, voiceName: '', calendar: 'google', skipWeekends: false, autoDraft: true };
function migrateSettings() {
  const legacy = gget('settings', {});
  if (!Object.hasOwn(legacy, 'key') && !Object.hasOwn(legacy, 'senderName')) return;
  const { provider = DEF.provider, key, model = '', ...profile } = legacy;
  if (key) gset('credentials', { ...gget('credentials', {}), [provider]: key });
  // Older versions used a single profile for all clients. Keep it in the main workspace.
  if (!localStorage.getItem('csn.settings')) localStorage.setItem('csn.settings', JSON.stringify(profile));
  gset('settings', { provider, model });
}
export function settings() {
  migrateSettings();
  const providerSettings = gget('settings', {});
  const profile = get('settings', {});
  const provider = providerSettings.provider || DEF.provider;
  return { ...DEF, ...profile, ...providerSettings, key: gget('credentials', {})[provider] || '',
    caps: { ...DEF.caps, ...profile.caps } };
}
export function saveSettings(s) {
  const { provider, key, model, ...profile } = s;
  gset('credentials', { ...gget('credentials', {}), [provider]: key });
  gset('settings', { provider, model });
  set('settings', profile);
}
export const aiCfg = () => { const s = settings(); return { provider: s.provider, key: s.key, model: s.model || '' }; };
export const campaigns = () => get('campaigns', []);
export const saveCampaigns = (l) => set('campaigns', l);
export const prospects = () => get('prospects', []);
export const saveProspects = (l) => set('prospects', l);
export const activeId = () => get('active', campaigns()[0]?.id || '');
export const active = () => campaigns().find((c) => c.id === activeId()) || campaigns()[0] || null;
export const campById = (id) => campaigns().find((c) => c.id === id) || active();
export function updateProspect(id, fn) { const l = prospects(); const i = l.findIndex((p) => p.id === id); if (i < 0) return null; l[i] = fn({ ...l[i] }) || l[i]; l[i].updatedAt = Date.now(); saveProspects(l); return l[i]; }
export const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';
export function campCtx(c = active()) { const s = settings(); return { ...(c || {}), senderName: c?.senderName || s.senderName, company: s.company, booking: c?.booking || s.booking }; }

/** Every identifier that marks the same person: LinkedIn slug, email, phone, Instagram; name only with a company. */
export function idsOf(p) {
  const out = [];
  const li = String(p.linkedin || '').trim(); const m = li.match(/linkedin\.com\/(?:in|pub|sales\/lead|sales\/people)\/([^/?#,]+)/i);
  const slug = m ? decodeURIComponent(m[1]) : (/^https?:|\//i.test(li) ? '' : li.replace(/^@/, ''));
  if (slug) out.push('li:' + slug.toLowerCase());
  const pf = String(p.profile || '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, ''); if (pf) out.push('pf:' + pf);
  if (p.email) out.push('em:' + String(p.email).trim().toLowerCase());
  const ph = digits(p.phone); if (ph.length >= 7) out.push('ph:' + ph.slice(-10));
  const ig = p.instagram ? handle(p.instagram, 'instagram').toLowerCase() : ''; if (ig) out.push('ig:' + ig);
  if (!out.length && p.name && p.company) out.push('nm:' + String(p.name).trim().toLowerCase() + '|' + String(p.company).trim().toLowerCase());
  return out;
}
const FILL = ['name', 'headline', 'company', 'location', 'linkedin', 'instagram', 'telegram', 'email', 'phone', 'website', 'profile', 'postUrl', 'postText', 'community'];

export function addProspects(items, { campaignId = '', source = 'manual', tags = [] } = {}) {
  const l = prospects(); const idx = new Map();
  const index = (p, i) => idsOf(p).forEach((k) => { if (!idx.has(k)) idx.set(k, i); });
  l.forEach(index);
  const cap = tier().contacts; let n = 0, capped = 0;
  for (const raw of items) {
    const p = { id: uid(), name: '', headline: '', company: '', location: '', linkedin: '', instagram: '', telegram: '', email: '', phone: '', website: '', notes: '', tags: [], status: 'new', campaignId, stepIndex: 0, nextAt: 0, messages: [], calls: [], createdAt: Date.now(), source, ...raw };
    p.tags = uniq([...(raw.tags || []), ...tags]);
    if (!p.name && !p.email && !p.linkedin) continue;
    const hit = idsOf(p).map((k) => idx.get(k)).find((i) => i !== undefined);
    if (hit !== undefined) { // already in the CRM: fill in what was missing, keep everything else
      const o = l[hit]; for (const f of FILL) if (!o[f] && p[f]) o[f] = p[f];
      o.tags = uniq([...(o.tags || []), ...p.tags]); index(o, hit); continue;
    }
    if (l.length >= cap) { capped++; continue; }
    l.push(p); index(p, l.length - 1); n++;
  }
  saveProspects(l);
  if (capped) toast(`${capped} not added — your plan holds ${cap} contacts. Upgrade to Pro for unlimited.`, true);
  return n;
}

/** When a step that waits `days` is due: the start of that calendar day (optionally skipping weekends). */
export function dueAt(days) {
  const n = +days || 0; if (n <= 0) return Date.now();
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n);
  if (settings().skipWeekends) while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d.getTime();
}
export function sentToday(channel) { const d = new Date().toDateString(); return prospects().reduce((n, p) => n + (p.messages || []).filter((m) => m.dir === 'out' && new Date(m.at).toDateString() === d && (!channel || m.channel === channel)).length, 0); }

// ───────── gates ─────────
let goRef = () => {};
export const setGo = (fn) => { goRef = fn; };
export const go = () => goRef();
export function needAI() {
  if (!tier().ai) { unlockModal(); throw new Error('Enter your email to enable AI.'); }
  if (!settings().key) { location.hash = 'settings'; throw new Error('Add your AI key in Settings first (OpenAI, Claude or Gemini).'); }
  if (!canDraft()) throw new Error(`You’ve used today’s ${tier().draftsPerDay} AI actions. Upgrade to Pro for unlimited.`);
}
export async function ai(prompt) { needAI(); const j = await completeJSON(aiCfg(), prompt); bumpDrafts(); return j; }
export function needPro(what, ok = tierId() === 'pro' || tierId() === 'agency') { if (!ok) upgradeModal(what); return ok; }
export function needChannel(c) { if (tier().channels.includes(c)) return true; upgradeModal(`${CH[c]?.name || c} outreach`); return false; }

export function unlockModal() {
  const m = modal(`<h2>Enable ClientSniper AI</h2><p class="muted">Includes the AI Sales Employee, 15 AI actions a day, email + LinkedIn campaigns, 1 voice rep and up to 250 contacts. Bring your own AI key.</p>
  <label>First name</label><input type="text" id="uName"><label>Email</label><input type="email" id="uEmail" placeholder="you@email.com">
  <div class="row" style="margin-top:14px"><button class="btn" id="uGo">Enable AI</button><button class="btn ghost fit" id="uX">Not now</button></div><p class="small muted">By enabling AI you agree to get emails about ClientSniper: tips, product news and offers. Unsubscribe any time. <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a></p>`);
  $('#uX', m).onclick = () => m.remove();
  $('#uGo', m).onclick = (e) => busy(e.currentTarget, async () => {
    const email = $('#uEmail', m).value.trim(); const name = $('#uName', m).value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Enter a valid email.');
    fetch('/api/optin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, name, ref: 'app-unlock' }) }).catch(() => {});
    unlockFree(email, name); const s = settings(); if (!s.senderName) saveSettings({ ...s, senderName: name });
    m.remove(); toast('AI features enabled'); go();
  });
}
export function upgradeModal(what) {
  const agency = /workspace|more campaigns|more voice reps/i.test(what) && tierId() === 'pro';
  const m = modal(`<h2>🔒 ${esc(what)}</h2><p class="muted">${agency ? 'That’s part of <b>Agency</b>: unlimited campaigns and voice reps, client workspaces and a commercial license.' : 'That’s part of <b>Pro</b>: all 6 channels, unlimited AI and contacts, Competitor Hunter, Call Manager, Content Studio and Analytics.'}</p>
  <div class="row" style="margin-top:14px"><a class="btn" href="#oto-${agency ? 'agency' : 'pro'}" id="go1">See the upgrade →</a><a class="btn ghost" href="#settings" id="hk">I have a key</a></div>`);
  $('#go1', m).onclick = () => m.remove(); $('#hk', m).onclick = () => m.remove();
}

// ───────── merge + channels ─────────
export function merge(text, p, c = active()) {
  const s = settings(); const cc = campCtx(c);
  return String(text || '')
    .replace(/\{\{\s*first\s*\}\}/gi, firstName(p.name))
    // A blank value leaves the {{field}} in place so the Send Queue can flag it instead of sending a gap.
    .replace(/\{\{\s*name\s*\}\}/gi, (t) => p.name || t)
    .replace(/\{\{\s*company\s*\}\}/gi, p.company || 'your team')
    .replace(/\{\{\s*sender\s*\}\}/gi, (t) => cc.senderName || s.senderName || t)
    .replace(/\{\{\s*link\s*\}\}/gi, (t) => cc.link || t)
    .replace(/\{\{\s*booking\s*\}\}/gi, (t) => cc.booking || t);
}
const digits = (s) => String(s || '').replace(/[^\d]/g, '');
const handle = (s, host) => { const v = String(s || '').trim(); if (!v) return ''; try { if (/^https?:/i.test(v)) { const u = new URL(v); if (!host || u.hostname.includes(host)) return u.pathname.split('/').filter(Boolean)[0] || ''; } } catch {} return v.replace(/^@/, ''); };
export function channelReady(ch, p) {
  if (DM_PLATS.includes(ch)) return platformOf(p) === ch && /^https?:\/\//i.test(String(p.profile || ''));
  return { email: !!p.email, linkedin: !!p.linkedin, whatsapp: !!digits(p.phone), instagram: !!p.instagram, telegram: !!p.telegram, call: !!digits(p.phone) }[ch];
}
export const missingFor = (ch) => (DM_PLATS.includes(ch) ? `${CH[ch].name} profile link (save them from their ${CH[ch].name} page)` : null) || ({ email: 'email address', linkedin: 'LinkedIn URL', whatsapp: 'phone number', instagram: 'Instagram handle', telegram: 'Telegram username', call: 'phone number' }[ch]);
/** Adds the Settings email footer (postal address + opt-out line) to a cold email, once. */
export function withFooter(text) {
  const f = String(settings().emailFooter || '').trim();
  return f && !String(text).includes(f) ? `${String(text).trimEnd()}\n\n${f}` : text;
}
/** Returns the URL that opens the right place to send this message. The user presses Send themselves. */
export function sendUrl(ch, p, { subject = '', text = '' } = {}) {
  const s = settings();
  if (p?.dnc) throw new Error(`${p.name || p.email || 'This contact'} is marked Do not contact.`);
  if (ch === 'email') {
    const to = encodeURIComponent(p.email || ''); const su = encodeURIComponent(subject); const bo = encodeURIComponent(text);
    if (s.emailClient === 'outlook') return `https://outlook.live.com/mail/0/deeplink/compose?to=${to}&subject=${su}&body=${bo}`;
    if (s.emailClient === 'mailto') return `mailto:${p.email || ''}?subject=${su}&body=${bo}`;
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${bo}`;
  }
  if (ch === 'linkedin') return /^https?:/i.test(p.linkedin) ? p.linkedin : `https://www.linkedin.com/in/${handle(p.linkedin)}`;
  if (ch === 'whatsapp') return `https://wa.me/${digits(p.phone)}?text=${encodeURIComponent(text)}`;
  if (ch === 'instagram') return `https://ig.me/m/${handle(p.instagram, 'instagram')}`;
  if (ch === 'telegram') return `https://t.me/${handle(p.telegram, 't.me')}`;
  if (ch === 'call') return `tel:+${digits(p.phone)}`;
  if (DM_PLATS.includes(ch)) return /^https?:\/\//i.test(String(p.profile || '')) ? p.profile : '#';
  return '#';
}
export const prefills = (ch) => ['email', 'whatsapp'].includes(ch);

/** Log an outgoing message, advance the sequence. */
export function logSent(pid, { channel, text, subject = '', stepAdvance = true }) {
  return updateProspect(pid, (p) => {
    p.messages = [...(p.messages || []), { dir: 'out', channel, text: subject ? `Subject: ${subject}\n${text}` : text, at: Date.now() }];
    if (stepAdvance && p.status === 'in_sequence') {
      const c = campById(p.campaignId); p.stepIndex = (p.stepIndex || 0) + 1;
      const next = c?.steps?.[p.stepIndex];
      if (next) p.nextAt = dueAt(next.waitDays); else { p.nextAt = 0; p.status = 'paused'; p.notes = (p.notes ? p.notes + '\n' : '') + 'Sequence finished with no reply.'; }
    }
    p.lastContact = Date.now(); return p;
  });
}
export function logReply(pid, { channel, text }) {
  return updateProspect(pid, (p) => { p.messages = [...(p.messages || []), { dir: 'in', channel, text, at: Date.now() }]; if (['new', 'in_sequence', 'paused'].includes(p.status)) p.status = 'replied'; p.nextAt = 0; p.unread = true; return p; });
}

// ───────── calendar links ─────────
const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
export function calendarUrl(m, kind = settings().calendar) {
  const start = new Date(m.at); const end = new Date(m.at + (m.mins || 30) * 60000);
  const t = encodeURIComponent(m.title); const d = encodeURIComponent(m.notes || '');
  if (kind === 'outlook') return `https://outlook.live.com/calendar/0/deeplink/compose?subject=${t}&body=${d}&startdt=${start.toISOString()}&enddt=${end.toISOString()}${m.email ? '&to=' + encodeURIComponent(m.email) : ''}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${t}&details=${d}&dates=${fmt(start)}/${fmt(end)}${m.email ? '&add=' + encodeURIComponent(m.email) : ''}`;
}
const icsText = (s) => String(s || '').replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n');
export function ics(m) {
  const start = new Date(m.at); const end = new Date(m.at + (m.mins || 30) * 60000);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClientSniper AI//EN', 'BEGIN:VEVENT', `UID:${m.id}@clientsniper`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`, `SUMMARY:${icsText(m.title)}`, `DESCRIPTION:${icsText(m.notes)}`, m.email ? `ATTENDEE:mailto:${m.email}` : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
}

// ───────── CSV ─────────
/** The file's separator: whichever of , ; or tab appears most often (outside quotes) in its first lines. */
function delimiterOf(text) {
  const sample = text.slice(0, 5000).replace(/"[^"]*"/g, '');
  const n = (c) => sample.split(c).length;
  return [',', ';', '\t'].sort((a, b) => n(b) - n(a))[0];
}
export function parseCSV(text, sep = delimiterOf(text)) {
  text = String(text || '').replace(/^﻿/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"' && !cell.trim()) { q = true; cell = ''; } else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
// [matches, never matches] — e.g. "Company Linkedin Url" is not the person's LinkedIn, "Email Status" is not an email.
const COLS = {
  name: [/^(full ?name|name|contact( name)?)$/i], first: [/^first/i], last: [/^last/i],
  headline: [/headline|title|position|job|role/i, /company|e-?mail/i],
  company: [/company|organi[sz]ation|employer|business|account/i, /linkedin|url|website|domain|phone|e-?mail|size|industry|address|city|country|state|count|revenue|id$/i],
  location: [/location|city|country|region/i, /company|organi/i],
  linkedin: [/linkedin|profile ?url|^url$/i, /company|organi/i],
  instagram: [/instagram|^ig$/i], telegram: [/telegram/i],
  email: [/e-?mail/i, /company|name|status|confidence|source|opt|verified|catch/i],
  phone: [/phone|mobile|whatsapp|cell|^tel/i, /company|corporate|hq/i],
  website: [/website|domain|site/i], notes: [/note|comment|about/i], tags: [/tag|list|audience|segment/i],
};
const norm = (h) => String(h).toLowerCase().replace(/[^a-z]/g, '');
const EXACT = { name: ['name', 'fullname'], first: ['firstname'], last: ['lastname'], headline: ['title', 'headline', 'position'], company: ['company', 'companyname'], location: ['location'], linkedin: ['linkedin', 'linkedinurl', 'personlinkedinurl', 'url'], email: ['email', 'emailaddress'], phone: ['phone', 'phonenumber', 'mobilephone'], website: ['website'] };
const fits = (k, h) => { const [ok, no] = COLS[k]; return ok.test(h) && !(no && no.test(h)); };
function mapHeader(head) {
  const map = {}; const used = new Set();
  for (const [k, names] of Object.entries(EXACT)) { const i = head.findIndex((h, j) => !used.has(j) && names.includes(norm(h))); if (i >= 0) { map[k] = i; used.add(i); } }
  head.forEach((h, i) => { if (used.has(i)) return; for (const k of Object.keys(COLS)) if (map[k] === undefined && fits(k, h)) { map[k] = i; used.add(i); break; } });
  return map;
}
export function csvToPeople(text) {
  const rows = parseCSV(text); if (rows.length < 2) return [];
  // Exports like LinkedIn's start with a few lines of notes: the header is the first row that looks like one.
  const score = (r) => r.filter((h) => Object.keys(COLS).some((k) => fits(k, h.trim()))).length;
  const at = Math.max(0, rows.slice(0, 10).findIndex((r) => score(r) >= 2));
  const head = rows[at].map((h) => h.trim()); const map = mapHeader(head);
  return rows.slice(at + 1).map((r) => {
    const g = (k) => (map[k] !== undefined ? String(r[map[k]] || '').trim() : '');
    const name = g('name') || [g('first'), g('last')].filter(Boolean).join(' ');
    return { name, headline: g('headline'), company: g('company'), location: g('location'), linkedin: g('linkedin'), instagram: g('instagram'), telegram: g('telegram'), email: g('email'), phone: g('phone'), website: g('website'), notes: g('notes'), tags: g('tags') ? g('tags').split(/[|,]/).map((s) => s.trim()) : [] };
  }).filter((p) => p.name || p.email || p.linkedin);
}
export function peopleToCSV(list) {
  const cols = ['name', 'headline', 'company', 'location', 'email', 'phone', 'linkedin', 'instagram', 'telegram', 'website', 'status', 'score', 'tags', 'notes', 'campaign', 'lastContact'];
  // A leading = + - @ would run as a formula in Excel; prefix it so it stays text.
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  return '﻿' + [cols.join(','), ...list.map((p) => cols.map((c) => cell(c === 'tags' ? (p.tags || []).join('|') : c === 'campaign' ? (campaigns().find((x) => x.id === p.campaignId)?.name || '') : c === 'lastContact' ? (p.lastContact ? new Date(p.lastContact).toISOString() : '') : p[c])).join(','))].join('\n');
}
export { tier, tierId, getLicense };
