import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
};
const port = 4173;
const address = 'http://localhost:' + port;
const policy = [
  "default-src 'none'", "style-src 'self'", "script-src 'self'", "worker-src 'self'",
  "img-src 'self'", "font-src 'self'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
].join('; ');

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (!['HEAD', 'GET'].includes(req.method) ||
      !['localhost:' + port, '127.0.0.1:' + port].includes(req.headers.host)) {
    res.writeHead(404).end();
    return;
  }
  if (path === '/ru' || path === '/ru/index.html' || path === '/index.html') {
    const target = path === '/index.html' ? '/' : '/ru/';
    res.writeHead(308, { Location: target + req.url.slice(path.length) }).end();
    return;
  }
  const file = path.endsWith('/') ? path + 'index.html' : path;
  const valid = /^\/(?:(?:ru\/)?(?:guides\/[a-z-]+\/)?index\.html|robots\.txt|sitemap\.xml|assets\/(?:css|js|img)\/[a-z-]+\.(?:css|js|svg|png)|assets\/fonts\/inter-(?:300|500|600)\.woff2|vendor\/pdf-lib\.min\.js)$/.test(file);
  if (!valid) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL('.' + file, import.meta.url));
    res.writeHead(200, {
      'Content-Type': types[extname(file)],
      'Content-Security-Policy': policy,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});

server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? 'Порт 4173 уже используется.' : error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log('MetkaID  ' + address + '\nЧтобы остановить сервер, нажмите Ctrl+C.');
});
