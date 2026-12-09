// Encrypted cloud copy of a workspace: see netlify/lib/workspace.mjs for the endpoints and the security model.
import { makeHandler } from '../lib/workspace.mjs';

export default makeHandler();
export const config = { path: '/api/workspace', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
