import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { handleApi } from './api.js';

const dist = new URL('../dist/', import.meta.url);
const html = await readFile(new URL('index.html', dist));
const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
};
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';

createServer(async (request, response) => {
  const path = (request.url ?? '/').split('?')[0];
  if (path === '/api' || path.startsWith('/api/')) {
    try {
      await handleApi(request, response, path);
    } catch (error) {
      console.error(error);
      if (!response.headersSent) {
        response.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      }
      response.end(JSON.stringify({ error: { code: 'internal_error', message: 'Game request failed.' } }));
    }
    return;
  }

  if (path === '/') {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
    }).end(html);
    return;
  }

  const type = types[extname(path)];
  if (type && /^\/assets\/[a-zA-Z0-9_-]+\.(js|css)$/.test(path)) {
    try {
      const body = await readFile(new URL(path.slice(1), dist));
      response.writeHead(200, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable',
      }).end(body);
      return;
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
        response.writeHead(500).end();
        return;
      }
    }
  }

  response.writeHead(404).end();
}).listen(port, host, () => console.log('Chess Table · http://' + host + ':' + port));
