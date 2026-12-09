// ClientSniper licensing: Guest / Free / Pro / Agency.
// Pro and Agency come only from the license server: the key is checked on every app load, and the server's
// Ed25519-signed token (bound to the key, valid 14 days) covers offline use. A plan written into localStorage
// by hand, without a key and a valid token, is ignored.
export const TIERS = {
  guest: { label: 'Guest', draftsPerDay: 0, campaigns: 1, contacts: 50, channels: ['email', 'linkedin'], voice: 0, ai: false, csv: false, studio: false, workspaces: 1 },
  free: { label: 'Free', draftsPerDay: 15, campaigns: 1, contacts: 250, channels: ['email', 'linkedin'], voice: 1, ai: true, csv: false, studio: false, workspaces: 1 },
  pro: { label: 'Pro', draftsPerDay: Infinity, campaigns: 10, contacts: Infinity, channels: ['email', 'linkedin', 'whatsapp', 'instagram', 'telegram', 'call', 'facebook', 'x', 'tiktok', 'bluesky', 'threads', 'pinterest'], voice: 3, ai: true, csv: true, studio: true, workspaces: 1 },
  agency: { label: 'Agency', draftsPerDay: Infinity, campaigns: Infinity, contacts: Infinity, channels: ['email', 'linkedin', 'whatsapp', 'instagram', 'telegram', 'call', 'facebook', 'x', 'tiktok', 'bluesky', 'threads', 'pinterest'], voice: Infinity, ai: true, csv: true, studio: true, workspaces: Infinity },
};
// Public half of CSN_LICENSE_SIGNING_KEY (set in Netlify). Rotating the key means updating both.
const PUBLIC_KEY = 'E1s3g8QQBjdClLntNygZ+/ObQP06utO8E9SXlgQzO0s=';
const LS = 'csn.license';
const PAID = ['pro', 'agency'];

export function getLicense() { try { return JSON.parse(localStorage.getItem(LS)) || { tier: 'guest' }; } catch { return { tier: 'guest' }; } }
export function setLicense(l) { localStorage.setItem(LS, JSON.stringify(l)); }

// The tier the app actually uses. Starts at the unpaid level and is raised only by verifyLicense().
const baseTier = (l = getLicense()) => (l.email ? 'free' : 'guest');
let verified = { tier: baseTier(), owner: false };
export const tierId = () => verified.tier;
export const isOwner = () => verified.owner;
export const tier = () => TIERS[tierId()] || TIERS.guest;

const normKey = (raw) => String(raw || '').trim().toUpperCase();
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function keyHash(key) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
/** Returns the token's payload if it is signed by our server, unexpired and issued for this key; otherwise null. */
async function checkToken(token, key) {
  try {
    const [body, sig] = String(token || '').split('.'); if (!body || !sig) return null;
    const pub = await crypto.subtle.importKey('raw', unb64(PUBLIC_KEY), { name: 'Ed25519' }, false, ['verify']);
    if (!(await crypto.subtle.verify({ name: 'Ed25519' }, pub, unb64(sig), new TextEncoder().encode(body)))) return null;
    const p = JSON.parse(new TextDecoder().decode(unb64(body)));
    if (!PAID.includes(p.t) || !(p.exp * 1000 > Date.now()) || p.k !== (await keyHash(key))) return null;
    return p;
  } catch { return null; } // tampered token, or a browser without Ed25519 support
}

async function askServer(key) {
  const r = await fetch('/api/license', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok && !!j.valid, j };
}
function accept(key, j) {
  const lic = { ...getLicense(), tier: j.tier, key, isOwner: !!j.owner, token: j.token || '', checkedAt: Date.now() };
  if (j.email && !lic.email) lic.email = j.email;
  setLicense(lic); verified = { tier: j.tier, owner: !!j.owner }; return lic;
}

export async function activateKey(raw) {
  const key = normKey(raw);
  if (!key) throw new Error('Enter a license key.');
  let res;
  try { res = await askServer(key); } catch { throw new Error('Couldn’t reach the license server — try again.'); }
  if (res.status === 429) throw new Error('Too many attempts — wait a minute and try again.');
  if (!res.ok) throw new Error(res.j.error || 'That key was not recognised.');
  return accept(key, res.j);
}

/** Runs on every app load: sets the tier the app uses. */
export async function verifyLicense() {
  const l = getLicense(); const key = normKey(l.key);
  if (!key) { verified = { tier: baseTier(l), owner: false }; if (l.tier !== verified.tier) setLicense({ ...l, tier: verified.tier, isOwner: false }); return l; }
  try {
    const res = await askServer(key);
    if (res.ok) return accept(key, res.j);
    if (res.status === 404) { // refunded, revoked or invented key
      const n = { ...l, tier: baseTier(l), key: '', token: '', isOwner: false, checkedAt: Date.now() };
      setLicense(n); verified = { tier: n.tier, owner: false }; return n;
    }
  } catch {} // offline or server trouble: fall back to the signed token
  const p = await checkToken(l.token, key);
  verified = p ? { tier: p.t, owner: !!p.o } : { tier: baseTier(l), owner: false };
  return l;
}

export function unlockFree(email, name = '') {
  const l = getLicense(); const n = { ...l, tier: PAID.includes(verified.tier) ? verified.tier : 'free', email, name: name || l.name || '' };
  setLicense(n); if (!PAID.includes(verified.tier)) verified = { tier: 'free', owner: false }; return n;
}
const day = () => new Date().toISOString().slice(0, 10);
export function draftsToday() { try { const u = JSON.parse(localStorage.getItem('csn.usage')) || {}; return u.day === day() ? u.n : 0; } catch { return 0; } }
export function bumpDrafts() { localStorage.setItem('csn.usage', JSON.stringify({ day: day(), n: draftsToday() + 1 })); }
export const canDraft = () => draftsToday() < tier().draftsPerDay;
