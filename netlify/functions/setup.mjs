// Self-hosted edition: the /setup/ page asks this function whether your site is configured correctly. See netlify/lib/setup-core.mjs.
import { readFileSync } from 'node:fs';
import { makeSetupHandler } from '../lib/setup-core.mjs';

let manifest = {};
try { manifest = JSON.parse(readFileSync(new URL('../../byo-manifest.json', import.meta.url), 'utf8')); } catch {}
export default makeSetupHandler({ manifest });
export const config = { path: '/api/setup', rateLimit: { windowLimit: 15, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
