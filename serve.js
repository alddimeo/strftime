/*
 * serve.js — minimal static server for previewing a built site locally.
 * Not used in production (Cloudflare Pages serves the dir directly).
 *   node serve.js                 → serves ./dist (strftime.dev)
 *   node serve.js dist-strptime   → serves ./dist-strptime (strptime.dev)
 *   DIR=dist-strptime PORT=8788 node serve.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const DIR = process.argv[2] || process.env.DIR || 'dist';
const DIST = path.join(__dirname, DIR);
const PORT = process.env.PORT || 8787;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

http.createServer((req, res) => {
  let pathname = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(DIST, pathname);
  if (pathname.endsWith('/')) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');

  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404 Not Found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Preview ${DIR}: http://localhost:${PORT}/`));
