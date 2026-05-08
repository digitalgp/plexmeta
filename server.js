const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number.parseInt(process.env.PORT || '4173', 10);
const SAB_BASE_URL = process.env.SAB_BASE_URL || 'http://192.168.10.20:8188';
const SAB_API_KEY = process.env.SAB_API_KEY || '25b10a690c674af0bbb8175552e1ba33';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function parseSizeToMb(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return 0;
  const clean = value.trim().replace(/,/g, '');
  const match = clean.match(/^([0-9]*\.?[0-9]+)\s*([KMGT]?B)?$/i);
  if (!match) return 0;
  const amount = Number.parseFloat(match[1]);
  const unit = (match[2] || 'MB').toUpperCase();
  const multipliers = { KB: 1 / 1024, MB: 1, GB: 1024, TB: 1024 * 1024 };
  return amount * (multipliers[unit] || 1);
}

function parseNumeric(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return 0;
  const parsed = Number.parseFloat(value.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

async function sabRequest(mode) {
  const endpoint = new URL('/api', SAB_BASE_URL);
  endpoint.search = new URLSearchParams({ mode, apikey: SAB_API_KEY, output: 'json' }).toString();
  const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`SABnzbd ${mode} failed with HTTP ${response.status}`);
  return response.json();
}

function historyToMb(historyPayload) {
  const slots = historyPayload?.history?.slots;
  if (!Array.isArray(slots)) return 0;
  return slots.reduce((acc, slot) => {
    const sizeMb = parseSizeToMb(slot.bytes || slot.size || slot.storage);
    return acc + sizeMb;
  }, 0);
}

async function petStats() {
  const [queuePayload, historyPayload] = await Promise.all([sabRequest('queue'), sabRequest('history')]);
  const queue = queuePayload?.queue || {};
  const speedMbps = parseNumeric(queue.kbpersec) / 1024;
  return {
    source: 'sabnzbd',
    generatedAt: new Date().toISOString(),
    usageHistoricalMb: historyToMb(historyPayload),
    queueLeftMb: parseNumeric(queue.mbleft),
    speedMbps,
  };
}

function sendJson(res, code, payload) {
  res.writeHead(code, { 'Content-Type': MIME_TYPES['.json'] });
  res.end(JSON.stringify(payload));
}

function serveFile(reqPath, res) {
  const resolved = reqPath === '/' ? '/index.html' : reqPath;
  const filePath = path.join(__dirname, resolved);
  if (!filePath.startsWith(__dirname)) {
    sendJson(res, 403, { error: 'Forbidden path' });
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        sendJson(res, 404, { error: 'Not found' });
        return;
      }
      sendJson(res, 500, { error: 'Failed to read file' });
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  if (!req.url) {
    sendJson(res, 400, { error: 'Bad request' });
    return;
  }

  const { pathname } = new URL(req.url, `http://localhost:${PORT}`);

  if (pathname === '/api/pet-stats') {
    try {
      const stats = await petStats();
      sendJson(res, 200, stats);
    } catch (error) {
      sendJson(res, 502, { error: error.message });
    }
    return;
  }

  serveFile(pathname, res);
});

server.listen(PORT, () => {
  console.log(`Bandwidth Buddy listening at http://0.0.0.0:${PORT}`);
});
