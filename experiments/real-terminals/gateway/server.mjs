/** Local, single-user gateway. NOT safe as a public multi-tenant terminal service. */
import http from 'node:http';
import net from 'node:net';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { resolveSessionBroker } from './broker-client.mjs';

const mode = process.env.GATEWAY_MODE || 'local';
const origin = process.env.GATEWAY_ORIGIN || 'http://127.0.0.1:8787';
const parsedOrigin = new URL(origin);
const port = Number(process.env.PORT || 8787);
const ttlMs = 30 * 60_000;
const wsTtlMs = 15 * 60_000;
const localPassword = process.env.LOCAL_GATEWAY_PASSWORD || '';
const secret = process.env.SESSION_SECRET || '';
const sessionProvider = process.env.SESSION_PROVIDER || 'static';
const brokerUrl = process.env.BROKER_URL || '';
const brokerToken = process.env.BROKER_TOKEN || '';
const accessTeam = process.env.ACCESS_TEAM_DOMAIN || '';
const accessAud = process.env.ACCESS_AUD || '';
const allowedEmails = new Set((process.env.ALLOWED_EMAILS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean));
const backends = {
  linux: { host: process.env.LINUX_HOST || 'linux', port: Number(process.env.LINUX_PORT || 7681) },
  terraform: { host: process.env.TERRAFORM_HOST || 'terraform', port: Number(process.env.TERRAFORM_PORT || 7681) }
};
const active = new Set();
const attempts = new Map();
let jwtVerify, jwks;
if (!['static','broker'].includes(sessionProvider)) throw Error('Invalid SESSION_PROVIDER');
if (sessionProvider === 'broker' && (brokerToken.length < 48 || secret.length < 48 || !brokerUrl)) throw Error('Broker configuration incomplete');

if (parsedOrigin.pathname !== '/' || !['http:', 'https:'].includes(parsedOrigin.protocol)) throw Error('Invalid GATEWAY_ORIGIN');
if (!['local', 'cloudflare'].includes(mode)) throw Error('Unknown GATEWAY_MODE');
if (mode === 'local') {
  if (parsedOrigin.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(parsedOrigin.hostname)) throw Error('Local mode must be loopback only');
  if (localPassword.length < 24 || secret.length < 48) throw Error('Set strong LOCAL_GATEWAY_PASSWORD (24+) and SESSION_SECRET (48+)');
} else {
  if (parsedOrigin.protocol !== 'https:' || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(accessTeam) || !accessAud || !allowedEmails.size) {
    throw Error('Cloudflare mode requires HTTPS, ACCESS_TEAM_DOMAIN, ACCESS_AUD and ALLOWED_EMAILS');
  }
  const jose = await import('jose');
  jwtVerify = jose.jwtVerify;
  jwks = jose.createRemoteJWKSet(new URL(accessTeam + '/cdn-cgi/access/certs'));
}

const secureEq = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
function sign(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${signature}`;
}
function readCookie(req) {
  const match = /(?:^|;\s*)lab_session=([^;]+)/.exec(req.headers.cookie || '');
  if (!match) return null;
  const [data, signature, extra] = match[1].split('.');
  if (!data || !signature || extra) return null;
  if (!secureEq(signature, createHmac('sha256', secret).update(data).digest('base64url'))) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString());
    return payload?.user === 'local' && Number.isSafeInteger(payload.exp) && payload.exp > Date.now() ? payload : null;
  } catch { return null; }
}
async function authorize(req) {
  if (mode === 'local') return readCookie(req);
  const assertion = req.headers['cf-access-jwt-assertion'];
  if (typeof assertion !== 'string') return null;
  try {
    const { payload } = await jwtVerify(assertion, jwks, { issuer: accessTeam, audience: accessAud, algorithms: ['RS256'] });
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
    return allowedEmails.has(email) ? { user: email, exp: Number(payload.exp) * 1000 } : null;
  } catch { return null; }
}
async function selectBackend(user, targetMode) {
  if (sessionProvider === 'static') return { ...backends[targetMode], expiresAt: user.exp, key: targetMode };
  // Broker allocates a distinct sandbox based on a verified login cookie nonce, NOT request parameters.
  // Cloudflare identity is a reference-only mode: subject is bound to the signed assertion lifetime.
  const loginId = user.user === 'local' ? user.nonce : `${user.user}\0${user.exp}`;
  if (typeof loginId !== 'string' || loginId.length < 16) throw Error('Invalid authenticated session');
  const worker = await resolveSessionBroker({url:brokerUrl,token:brokerToken,secret,loginId,mode:targetMode});
  return { ...worker, key:worker.id };
}
function send(res, status, body, contentType = 'text/plain; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'content-type': contentType, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...headers });
  res.end(body);
}
function failSocket(socket, status = 403, label = 'Forbidden') {
  if (!socket.destroyed) socket.end(`HTTP/1.1 ${status} ${label}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`);
}
function pathMode(url) {
  let path;
  try { path = new URL(url, origin).pathname; } catch { return null; }
  const match = /^\/term\/(linux|terraform)(?:\/.*)?$/.exec(path);
  return match ? match[1] : null;
}
function goodHost(req) { return req.headers.host === parsedOrigin.host; }
function goodOrigin(req) { return req.headers.origin === origin; }
function html(value) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>DMLabs Local Terminals</title><style>body{font:16px system-ui;background:#111b1c;color:#f2f9fa;margin:0;min-height:100vh;display:grid;place-items:center}main{max-width:530px;padding:35px;border:1px solid #395457;border-radius:12px}h1{margin-top:0}a{color:#86f0d2;margin-right:16px}input,button{padding:12px;font:inherit}p{line-height:1.6;color:#bacdca}</style></head><body><main><h1>DMLabs · local terminal gateway</h1>${value}<p>Local proof of concept only. Never expose this port to the Internet.</p></main></body></html>`;
}
async function proxyHttp(req, res, backend) {
  const allowedHeaders = { host: req.headers.host, accept: req.headers.accept || '*/*', 'user-agent': 'DMLabs-Terminal-Gateway' };
  const upstream = http.request({ hostname: backend.host, port: backend.port, path: req.url, method: req.method, headers: allowedHeaders, timeout: 15_000 }, response => {
    const headers = { ...response.headers };
    delete headers['set-cookie'];
    delete headers['access-control-allow-origin'];
    headers['cache-control'] = 'no-store';
    headers['x-content-type-options'] = 'nosniff';
    headers['referrer-policy'] = 'no-referrer';
    res.writeHead(response.statusCode || 502, headers);
    response.pipe(res);
  });
  upstream.on('timeout', () => upstream.destroy(new Error('backend timeout')));
  upstream.on('error', () => { if (!res.headersSent) send(res, 502, 'Backend unavailable'); else res.destroy(); });
  req.on('aborted', () => upstream.destroy());
  upstream.end();
}
function rateLimited(ip) {
  const now = Date.now();
  if (attempts.size > 1000) attempts.clear();
  const item = attempts.get(ip) || { start: now, count: 0 };
  if (now - item.start > 60_000) { item.start = now; item.count = 0; }
  item.count += 1;
  attempts.set(ip, item);
  return item.count > 6;
}
function readPost(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 2048) { reject(new Error('too large')); req.destroy(); }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}
const server = http.createServer(async (req, res) => {
  if (!goodHost(req)) return send(res, 400, 'Invalid host');
  const path = new URL(req.url, origin).pathname;
  if (path === '/healthz') return send(res, 200, 'ok');
  if (req.method === 'POST' && path === '/login' && mode === 'local') {
    if (!goodOrigin(req)) return send(res, 403, 'Invalid origin');
    if (!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return send(res, 415, 'Unsupported type');
    if (rateLimited(req.socket.remoteAddress)) return send(res, 429, 'Too many attempts');
    try {
      const value = new URLSearchParams(await readPost(req)).get('password') || '';
      if (!secureEq(value, localPassword)) return send(res, 401, 'Invalid password');
      const cookie = sign({ user: 'local', exp: Date.now() + ttlMs, nonce: randomBytes(12).toString('base64url') });
      return send(res, 303, '', 'text/plain', { location: '/', 'set-cookie': `lab_session=${cookie}; Path=/; HttpOnly; SameSite=Strict; Max-Age=1800` });
    } catch { return send(res, 400, 'Invalid body'); }
  }
  if (req.method === 'POST' && path === '/logout') {
    if (!goodOrigin(req)) return send(res, 403, 'Invalid origin');
    return send(res, 303, '', 'text/plain', { location: '/', 'set-cookie': 'lab_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  const user = await authorize(req);
  if (!user) {
    if (mode === 'local' && path === '/') return send(res, 200, html('<form action="/login" method="post"><label>Password <input name="password" type="password" required minlength="24" autocomplete="current-password"></label><button type="submit">Sign in</button></form>'), 'text/html; charset=utf-8', { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" });
    return send(res, 401, 'Authentication required');
  }
  if (path === '/') return send(res, 200, html('<p>Choose a terminal:</p><p><a href="/term/linux/">Linux shell</a><a href="/term/terraform/">Terraform CLI</a></p><form action="/logout" method="post"><button type="submit">Sign out</button></form>'), 'text/html; charset=utf-8', { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" });
  const targetMode = pathMode(req.url);
  if (!targetMode) return send(res, 404, 'Not found');
  try {
    const backend = await selectBackend(user, targetMode);
    return proxyHttp(req, res, backend);
  } catch (error) {
    console.error('terminal unavailable:', error.message);
    return send(res, 503, 'Terminal temporarily unavailable');
  }
});

server.on('upgrade', async (req, socket, head) => {
  socket.pause();
  if (!goodHost(req) || !goodOrigin(req)) return failSocket(socket);
  const targetMode = pathMode(req.url);
  if (!targetMode || !/^websocket$/i.test(req.headers.upgrade || '') || !req.headers['sec-websocket-key']) return failSocket(socket);
  const user = await authorize(req);
  if (!user) return failSocket(socket, 401, 'Unauthorized');
  let backend;
  try { backend = await selectBackend(user, targetMode); }
  catch (error) { console.error('websocket sandbox unavailable:',error.message); return failSocket(socket,503,'Unavailable'); }
  if (active.has(backend.key)) return failSocket(socket, 409, 'Conflict');
  active.add(backend.key);
  const upstream = net.connect({ host: backend.host, port: backend.port });
  const ttl = setTimeout(() => { socket.destroy(); upstream.destroy(); }, Math.min(wsTtlMs, Math.max(1000, user.exp - Date.now()), Math.max(1000, backend.expiresAt-Date.now())));
  ttl.unref();
  const cleanup = () => { clearTimeout(ttl); active.delete(backend.key); };
  socket.once('close', cleanup);
  upstream.once('close', () => { cleanup(); socket.destroy(); });
  socket.once('error', () => upstream.destroy());
  upstream.once('error', () => socket.destroy());
  upstream.setTimeout(15_000, () => upstream.destroy());
  upstream.once('connect', () => {
    upstream.setTimeout(0);
    // Explicit allowlist of forwarded headers: never forward cookies or Access JWTs to ttyd.
    const headers = [
      `GET ${req.url} HTTP/1.1`,
      `Host: ${parsedOrigin.host}`,
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Origin: ${origin}`,
      `Sec-WebSocket-Key: ${req.headers['sec-websocket-key']}`,
      `Sec-WebSocket-Version: ${req.headers['sec-websocket-version'] || '13'}`
    ];
    if (req.headers['sec-websocket-protocol']) headers.push(`Sec-WebSocket-Protocol: ${req.headers['sec-websocket-protocol']}`);
    if (req.headers['sec-websocket-extensions']) headers.push(`Sec-WebSocket-Extensions: ${req.headers['sec-websocket-extensions']}`);
    upstream.write(headers.join('\r\n') + '\r\n\r\n');
    if (head?.length) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
    socket.resume();
  });
});
server.requestTimeout = 10_000;
server.headersTimeout = 10_000;
server.listen(port, '0.0.0.0', () => console.log(`DMLabs LOCAL-ONLY terminal gateway listening on ${port} (${mode})`));
