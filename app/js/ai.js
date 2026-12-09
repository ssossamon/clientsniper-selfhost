// Provider adapters (bring-your-own-key). Calls go straight from the browser to
// the provider; keys stay in this browser's localStorage and never touch our server.

export const PROVIDERS = {
  openai: { name: 'OpenAI', defaultModel: 'gpt-5-mini', imageModel: 'gpt-image-2', keyHint: 'sk-...' },
  anthropic: { name: 'Anthropic (Claude)', defaultModel: 'claude-sonnet-5-5', imageModel: null, keyHint: 'sk-ant-...' },
  gemini: { name: 'Google Gemini', defaultModel: 'gemini-2.5-flash', imageModel: 'gemini-2.5-flash-image', keyHint: 'AIza...' },
};

function stripFences(t) {
  let s = String(t || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const first = s.search(/[\[{]/);
  const last = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (first > 0 || (last > -1 && last < s.length - 1)) s = s.slice(first, last + 1);
  return s;
}

export function parseJSON(text) {
  try { return JSON.parse(stripFences(text)); } catch (e) {
    throw new Error('The AI returned something that was not valid JSON. Try again or switch model.');
  }
}

function splitDataUrl(dataUrl) {
  const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl || '');
  return m ? { mime: m[1], b64: m[2] } : null;
}

async function errText(r) {
  let t = '';
  try { const j = await r.json(); t = j.error?.message || j.error?.type || JSON.stringify(j).slice(0, 300); } catch { t = r.statusText; }
  return `${r.status}: ${t}`;
}


// ── Model auto-detect ──────────────────────────────────────────────
// Providers retire model names. If the chosen model is missing, we list the
// models this key can use, pick the best match and remember it.
const MISSING = /does not exist|not found|not supported|unsupported model|invalid model|no such model|model_not_found|is not available/i;
const PREFER = {
  openai: { text: [/^gpt-5(\.\d+)?-mini$/, /^gpt-5(\.\d+)?$/, /^gpt-4\.1-mini$/, /^gpt-4o-mini$/, /^gpt-/], image: [/^gpt-image-\d+(\.\d+)?$/, /^gpt-image-/, /^dall-e-3$/] },
  anthropic: { text: [/sonnet/, /haiku/, /opus/, /claude/], image: [] },
  gemini: { text: [/flash$/, /flash/, /pro/], image: [/flash.*image|image.*flash/, /image/] },
};
const autoKey = (p, kind) => `csn.auto.${p}.${kind}`;
export function autoModel(provider, kind) { try { return localStorage.getItem(autoKey(provider, kind)) || null; } catch { return null; } }

async function listAllModels(cfg) {
  if (cfg.provider === 'openai') {
    const r = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${cfg.key}` } });
    if (!r.ok) throw new Error('OpenAI ' + await errText(r));
    return (await r.json()).data.map((m) => m.id);
  }
  if (cfg.provider === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } });
    if (!r.ok) throw new Error('Anthropic ' + await errText(r));
    return (await r.json()).data.map((m) => m.id);
  }
  if (cfg.provider === 'gemini') {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(cfg.key)}`);
    if (!r.ok) throw new Error('Gemini ' + await errText(r));
    return (await r.json()).models.map((m) => m.name.replace('models/', ''));
  }
  return [];
}

async function pickModel(cfg, kind) {
  const ids = await listAllModels(cfg);
  const pool = kind === 'image' ? ids : ids.filter((id) => !/image|audio|realtime|transcribe|tts|search|embed|moderation|dall|whisper|codex|instruct/i.test(id));
  for (const re of PREFER[cfg.provider]?.[kind] || []) {
    const hits = pool.filter((id) => re.test(id));
    if (hits.length) {
      // Prefer plain names over dated snapshots, then the highest version.
      hits.sort((a, b) => (/\d{4}-\d{2}-\d{2}/.test(a) - /\d{4}-\d{2}-\d{2}/.test(b)) || b.localeCompare(a, undefined, { numeric: true }));
      const pick = hits[0];
      try { localStorage.setItem(autoKey(cfg.provider, kind), pick); } catch {}
      return pick;
    }
  }
  throw new Error(`No ${kind === 'image' ? 'image' : 'text'} model is available on this ${PROVIDERS[cfg.provider]?.name || ''} key.`);
}

/** POST that waits and retries once when the provider is busy or rate-limited (429, 5xx, 529). */
const BUSY = [429, 500, 502, 503, 504, 529];
async function post(url, init) {
  const r = await fetch(url, init);
  if (!BUSY.includes(r.status)) return r;
  await new Promise((ok) => setTimeout(ok, 2500));
  return fetch(url, init);
}
const CUT = 'The AI’s answer was too long and got cut off. Paste less text at once, or split it into parts.';

/** Run fn(model); if the model is missing, pick one the key has and retry once. A retired model is remembered and skipped. */
async function withModel(cfg, kind, preferred, fn) {
  const badKey = `csn.auto.${cfg.provider}.${kind}.retired`;
  let retired = null; try { retired = localStorage.getItem(badKey); } catch {}
  const pref = preferred && preferred !== retired ? preferred : '';
  const first = pref || autoModel(cfg.provider, kind) || (kind === 'image' ? PROVIDERS[cfg.provider].imageModel : PROVIDERS[cfg.provider].defaultModel);
  try { return await fn(first); } catch (e) {
    if (!MISSING.test(e.message)) throw e;
    if (pref && first === pref) { try { localStorage.setItem(badKey, pref); } catch {} }
    const alt = await pickModel(cfg, kind);
    if (alt === first) throw e;
    return await fn(alt);
  }
}

/**
 * complete({ system, user, image?, json? }) -> string
 * cfg = { provider, key, model }
 */
export async function complete(cfg, args) {
  if (!cfg?.key) throw new Error('Add your AI key in Settings first.');
  const c = { ...cfg, provider: cfg.provider || 'openai' };
  return withModel(c, 'text', cfg.model, (model) => completeWith(c, model, args));
}

async function completeWith(cfg, model, { system, user, image = null, json = true, maxTokens = 8000 }) {
  const provider = cfg.provider;
  const img = image ? splitDataUrl(image) : null;

  if (provider === 'openai') {
    const content = img ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: image } }] : user;
    const body = { model, messages: [{ role: 'system', content: system }, { role: 'user', content }] };
    if (json) body.response_format = { type: 'json_object' };
    const r = await post('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key}` }, body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error('OpenAI ' + await errText(r));
    const j = await r.json();
    if (j.choices?.[0]?.finish_reason === 'length') throw new Error(CUT);
    return j.choices?.[0]?.message?.content || '';
  }

  if (provider === 'anthropic') {
    const content = img ? [{ type: 'image', source: { type: 'base64', media_type: img.mime, data: img.b64 } }, { type: 'text', text: user }] : user;
    const r = await post('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content }] }),
    });
    if (!r.ok) throw new Error('Anthropic ' + await errText(r));
    const j = await r.json();
    if (j.stop_reason === 'max_tokens') throw new Error(CUT);
    return (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  }

  if (provider === 'gemini') {
    const parts = [{ text: user }];
    if (img) parts.unshift({ inlineData: { mimeType: img.mime, data: img.b64 } });
    const body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts }] };
    if (json) body.generationConfig = { responseMimeType: 'application/json' };
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.key)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error('Gemini ' + await errText(r));
    const j = await r.json();
    if (j.candidates?.[0]?.finishReason === 'MAX_TOKENS') throw new Error(CUT);
    return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  }
  throw new Error('Unknown AI provider');
}

export async function completeJSON(cfg, prompt) {
  const text = await complete(cfg, { ...prompt, json: true });
  return parseJSON(text);
}

/** List model ids the key can use (for the Settings dropdown + key test). */
export async function listModels(cfg) {
  const p = cfg.provider;
  if (p === 'openai') {
    const r = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${cfg.key}` } });
    if (!r.ok) throw new Error('OpenAI ' + await errText(r));
    const j = await r.json();
    return j.data.map((m) => m.id).filter((id) => /^(gpt|o\d|chatgpt)/.test(id) && !/audio|realtime|transcribe|tts|search|image/.test(id)).sort();
  }
  if (p === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } });
    if (!r.ok) throw new Error('Anthropic ' + await errText(r));
    const j = await r.json();
    return j.data.map((m) => m.id);
  }
  if (p === 'gemini') {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(cfg.key)}`);
    if (!r.ok) throw new Error('Gemini ' + await errText(r));
    const j = await r.json();
    return j.models.filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace('models/', ''));
  }
  return [];
}

