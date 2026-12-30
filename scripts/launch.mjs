#!/usr/bin/env node
/**
 * Cross-platform offline launcher for Frostfall.
 *
 *   npm run play             # builds if needed, serves dist/, opens the default browser
 *   npm run play -- --no-open
 *   node scripts/launch.mjs --port=4175 --no-open
 *
 * Uses only Node built-ins: no dev server, no network access, no extra dependencies.
 * The same static server is used by `npm run test:production` to prove the production
 * bundle works independently of Vite.
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { platform } from 'node:os';

const root = process.cwd();
const dist = resolve(root, 'dist');
const args = process.argv.slice(2);
const argValue = (name) => args.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const noOpen = args.includes('--no-open');
const requestedPort = Number(argValue('port') ?? process.env.PORT ?? 4173);
const host = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

if (!existsSync(join(dist, 'index.html'))) {
  console.log('No production build found — running `npm run build` first…');
  const build = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  if (build.status !== 0) {
    console.error('Build failed; cannot launch Frostfall.');
    process.exit(build.status ?? 1);
  }
}

function safeFilePath(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(urlPath, `http://${host}`).pathname);
  } catch {
    return null;
  }
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const candidate = normalize(join(dist, pathname));
  const rootWithSep = dist.endsWith(sep) ? dist : dist + sep;
  if (candidate !== dist && !candidate.startsWith(rootWithSep)) return null;
  return candidate;
}

const server = createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Method Not Allowed');
    return;
  }
  let filePath = safeFilePath(request.url ?? '/');
  if (!filePath) {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Bad Request');
    return;
  }
  let stats = null;
  try {
    stats = statSync(filePath);
  } catch {
    stats = null;
  }
  if (!stats || stats.isDirectory()) {
    // SPA fallback for extension-less routes; missing assets stay 404.
    const looksLikeAsset = /\.[a-zA-Z0-9]+$/.test(filePath);
    if (looksLikeAsset) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not Found');
      return;
    }
    filePath = join(dist, 'index.html');
    try {
      stats = statSync(filePath);
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not Found');
      return;
    }
  }
  const ext = extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Content-Length': stats.size,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };
  response.writeHead(200, headers);
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(filePath).pipe(response);
});

function openBrowser(url) {
  try {
    if (platform() === 'win32') {
      spawnSync('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true });
    } else if (platform() === 'darwin') {
      spawnSync('open', [url], { stdio: 'ignore' });
    } else {
      spawnSync('xdg-open', [url], { stdio: 'ignore' });
    }
  } catch {
    // Opening a browser is best-effort; the URL is always printed.
  }
}

function listen(port, attempts = 20) {
  return new Promise((resolveListen, rejectListen) => {
    const onError = (error) => {
      server.off('listening', onListening);
      if (error.code === 'EADDRINUSE' && attempts > 0) {
        listen(port + 1, attempts - 1).then(resolveListen, rejectListen);
      } else {
        rejectListen(error);
      }
    };
    const onListening = () => {
      server.off('error', onError);
      resolveListen(port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

if (!Number.isInteger(requestedPort) || requestedPort < 1 || requestedPort > 65535) {
  console.error('Invalid --port value. Use a port between 1 and 65535.');
  process.exit(1);
}

try {
  const port = await listen(requestedPort);
  const url = `http://${host}:${port}/`;
  console.log(`\n  ❄  Frostfall — The Last Bastion\n     ${url}\n     Serving ${dist}\n     Press Ctrl+C to stop.\n`);
  if (!noOpen) openBrowser(url);
} catch (error) {
  console.error('Could not start the local server:', error.message);
  process.exit(1);
}

const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
