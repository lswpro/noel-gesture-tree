'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

// Only serve the app. Bind to the loopback interface on this computer.
const files = new Map([
  ['/index.html', 'text/html'],
  ['/interactive_christmas_tree.html', 'text/html'],
  ['/src/app.js', 'text/javascript'],
  ['/src/style.css', 'text/css']
]);

function createServer() {
  return http.createServer((request, response) => {
    const name = request.url.split('?')[0];
    const key = name === '/' ? '/index.html' : name;
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    if (!files.has(key)) {
      response.writeHead(404).end();
      return;
    }
    fs.readFile(path.join(root, key.slice(1)), (error, data) => {
      if (error) {
        response.writeHead(500).end();
        return;
      }
      response.writeHead(200, {
        'Content-Type': files.get(key) + '; charset=utf-8',
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      response.end(request.method === 'HEAD' ? undefined : data);
    });
  });
}

if (require.main === module) {
  const server = createServer();
  const port = Number(process.argv[2] || 8080);
  server.on('error', err => {
    console.error(err.code === 'EADDRINUSE'
      ? '端口正被占用。请尝试 npm start -- 8081'
      : err.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log('NOËL  ·  http://127.0.0.1:' + server.address().port + '/  ·  Ctrl+C 退出');
  });
}
module.exports = { createServer };
