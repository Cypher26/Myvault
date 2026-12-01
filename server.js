const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const AUTH_FILE = path.join(DATA_DIR, 'accounts.json');
const PORT = Number(process.env.PORT || 8000);
const sessions = new Map();
const authAttempts = new Map();
const DEFAULT_SETTINGS = { currency: 'INR', theme: 'light', warrantyReminders: [30, 15, 7, 0], emailNotifications: false };
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon'
};

function readState(userId) {
  const dataFile = path.join(DATA_DIR, 'users', userId, 'myvault.json');
  try { return JSON.parse(fs.readFileSync(dataFile, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read data file:', error.message);
    return { initialized: false, products: [], documents: [], emi: [], insurance: [], reminders: [30, 15, 7, 0] };
  }
}

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function readAccounts() {
  try { return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') console.error('Could not read account file:', error.message); return []; }
}
let accounts = readAccounts();
function saveAccounts() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = `${AUTH_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(accounts, null, 2), 'utf8');
  fs.renameSync(temp, AUTH_FILE);
}
function publicUser(user) { return { id: user.id, name: user.name, email: user.email, settings: user.settings || { ...DEFAULT_SETTINGS } }; }
function makeSession(userId, res) {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, { userId, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  res.setHeader('Set-Cookie', `myvault_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800`);
}
function currentUser(req) {
  const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('myvault_session='))?.slice('myvault_session='.length);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) { sessions.delete(token); return null; }
  return accounts.find(user => user.id === session.userId) || null;
}
function tooManyAuthAttempts(req) {
  const ip = req.socket.remoteAddress || 'local';
  const now = Date.now();
  const values = (authAttempts.get(ip) || []).filter(time => now - time < 60000);
  if (values.length >= 10) return true;
  values.push(now); authAttempts.set(ip, values); return false;
}
async function handleAuth(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = currentUser(req);
    return send(res, 200, user ? { authenticated: true, user: publicUser(user) } : { authenticated: false });
  }
  if (req.method === 'POST' && ['/api/auth/register', '/api/auth/login'].includes(pathname)) {
    if (tooManyAuthAttempts(req)) return send(res, 429, { error: 'Too many attempts. Wait a minute and try again.' });
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return send(res, 400, { error: 'Enter a valid email address.' });
    if (pathname.endsWith('/register')) {
      const name = String(body.name || '').trim();
      if (name.length < 2 || name.length > 80) return send(res, 400, { error: 'Name must be 2 to 80 characters.' });
      if (password.length < 10 || password.length > 200) return send(res, 400, { error: 'Password must be at least 10 characters.' });
      if (accounts.some(user => user.email === email)) return send(res, 409, { error: 'An account with this email already exists. Try signing in.' });
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = (await scrypt(password, salt, 64)).toString('hex');
      const user = { id: crypto.randomUUID(), name, email, salt, hash, settings: { ...DEFAULT_SETTINGS }, createdAt: new Date().toISOString() };
      accounts.push(user); saveAccounts(); makeSession(user.id, res);
      return send(res, 201, { authenticated: true, user: publicUser(user) });
    }
    const user = accounts.find(item => item.email === email);
    const hash = user ? await scrypt(password, user.salt, 64) : Buffer.alloc(64);
    if (!user || !crypto.timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) return send(res, 401, { error: 'Email or password is incorrect.' });
    makeSession(user.id, res);
    return send(res, 200, { authenticated: true, user: publicUser(user) });
  }
  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('myvault_session='))?.slice('myvault_session='.length);
    if (token) sessions.delete(token);
    res.setHeader('Set-Cookie', 'myvault_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
    return send(res, 200, { ok: true });
  }
  if (req.method === 'PUT' && pathname === '/api/auth/profile') {
    const user = currentUser(req);
    if (!user) return send(res, 401, { error: 'Sign in to update your settings.' });
    const body = await readBody(req);
    const name = String(body.name ?? user.name).trim();
    if (name.length < 2 || name.length > 80) return send(res, 400, { error: 'Name must be 2 to 80 characters.' });
    const settings = body.settings || user.settings || {};
    user.name = name;
    user.settings = {
      currency: 'INR',
      theme: settings.theme === 'dark' ? 'dark' : 'light',
      warrantyReminders: Array.isArray(settings.warrantyReminders) ? settings.warrantyReminders.map(Number).filter(n => [30, 15, 7, 0].includes(n)) : [30, 15, 7, 0],
      emailNotifications: Boolean(settings.emailNotifications)
    };
    saveAccounts();
    return send(res, 200, { user: publicUser(user) });
  }
  if (req.method === 'PUT' && pathname === '/api/auth/password') {
    const user = currentUser(req);
    if (!user) return send(res, 401, { error: 'Sign in to change your password.' });
    const body = await readBody(req);
    const current = await scrypt(String(body.currentPassword || ''), user.salt, 64);
    if (!crypto.timingSafeEqual(current, Buffer.from(user.hash, 'hex'))) return send(res, 401, { error: 'Current password is incorrect.' });
    const nextPassword = String(body.newPassword || '');
    if (nextPassword.length < 10 || nextPassword.length > 200) return send(res, 400, { error: 'New password must be at least 10 characters.' });
    user.salt = crypto.randomBytes(16).toString('hex');
    user.hash = (await scrypt(nextPassword, user.salt, 64)).toString('hex');
    saveAccounts();
    return send(res, 200, { ok: true });
  }
  return null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) { reject(new Error('Request is too large (5 MB limit).')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); }
      catch { reject(new Error('Request body must be valid JSON.')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, { ok: true, service: 'MyVault local API' });
    try {
      if (url.pathname.startsWith('/api/auth/')) {
        const result = await handleAuth(req, res, url.pathname);
        if (result !== null) return result;
      }
    } catch (error) { return send(res, 400, { error: error.message || 'Authentication request failed.' }); }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      const user = currentUser(req);
      if (!user) return send(res, 401, { error: 'Sign in to access your vault.' });
      return send(res, 200, readState(user.id));
    }
    if (req.method === 'PUT' && url.pathname === '/api/state') {
      try {
        const user = currentUser(req);
        if (!user) return send(res, 401, { error: 'Sign in to save your vault.' });
        const incoming = await readBody(req);
        const state = {
          initialized: true,
          products: Array.isArray(incoming.products) ? incoming.products : [],
          documents: Array.isArray(incoming.documents) ? incoming.documents : [],
          emi: Array.isArray(incoming.emi) ? incoming.emi : [],
          insurance: Array.isArray(incoming.insurance) ? incoming.insurance : [],
          reminders: Array.isArray(incoming.reminders) ? incoming.reminders.filter(n => [30, 15, 7, 0].includes(Number(n))) : [30, 15, 7, 0],
          updatedAt: new Date().toISOString()
        };
        const userDir = path.join(DATA_DIR, 'users', user.id);
        fs.mkdirSync(userDir, { recursive: true });
        const dataFile = path.join(userDir, 'myvault.json');
        const temp = `${dataFile}.tmp`;
        fs.writeFileSync(temp, JSON.stringify(state, null, 2), 'utf8');
        fs.renameSync(temp, dataFile);
        return send(res, 200, { ok: true, updatedAt: state.updatedAt });
      } catch (error) {
        return send(res, 400, { error: error.message || 'Unable to save vault state.' });
      }
    }
    return send(res, 404, { error: 'API route not found.' });
  }

  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end('Method not allowed'); }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end('Bad request'); }
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(ROOT, `.${pathname}`);
  if (!file.startsWith(`${ROOT}${path.sep}`)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(error.code === 'ENOENT' ? 404 : 500); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`MyVault is running at http://localhost:${PORT}`);
  console.log(`Account file: ${AUTH_FILE}`);
});
