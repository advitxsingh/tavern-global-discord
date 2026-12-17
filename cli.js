#!/usr/bin/env node
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { Client } = require('discord.js-selfbot-v13');

const CONFIG_PATH = path.join(os.homedir(), '.dc-react-config.json');
const PORT = 3000;

let client = null;
let isRunning = false;
let botUsername = null;
let lastError = null;

function loadConfig() {
  if (fs.existsSync(CONFIG_PATH)) {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  }
  return { token: '', targetChannelId: '', targetUserId: '', emoji: '👍' };
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

async function startBot() {
  if (isRunning) return;
  const cfg = loadConfig();
  if (!cfg.token || !cfg.targetChannelId) {
    lastError = 'Token and Target Channel ID are required.';
    return;
  }

  lastError = null;
  client = new Client({ checkUpdate: false });

  client.on('ready', () => {
    botUsername = client.user.username;
    console.log(`Logged in as ${botUsername}`);
  });

  client.on('messageCreate', async (message) => {
    const currentCfg = loadConfig();
    const isTargetChannel = message.channel.id === currentCfg.targetChannelId;
    const isTargetUser = !currentCfg.targetUserId || message.author.id === currentCfg.targetUserId;

    if (isTargetChannel && isTargetUser) {
      try {
        await message.react(currentCfg.emoji || '👍');
        console.log(`Reacted to ${message.author.username}`);
      } catch (err) {
        lastError = err.message;
        console.error('Failed to react:', err.message);
      }
    }

    if (message.author.id === client.user.id && message.content === '!ping') {
      await message.edit(`Pong! Latency: ${client.ws.ping}ms`);
    }
  });

  try {
    isRunning = true;
    await client.login(cfg.token);
  } catch (err) {
    isRunning = false;
    botUsername = null;
    lastError = err.message;
    client = null;
  }
}

function stopBot() {
  if (client) {
    client.destroy();
    client = null;
  }
  isRunning = false;
  botUsername = null;
  console.log('Bot stopped.');
}

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DC Auto-React</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { background: #1e1f22; color: #f2f3f5; margin: 0; padding: 20px; display: flex; justify-content: center; }
    .card { background: #2b2d31; padding: 24px; border-radius: 16px; width: 100%; max-width: 420px; box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
    h1 { margin: 0 0 8px; font-size: 22px; }
    .status { font-size: 14px; margin-bottom: 20px; color: #b5bac1; }
    .status span { font-weight: bold; }
    .on { color: #23a559; }
    .off { color: #f23f42; }
    .error { color: #f23f42; font-size: 13px; margin-bottom: 12px; min-height: 18px; }
    .toggle-btn {
      width: 100%; padding: 16px; font-size: 18px; font-weight: bold; border: none;
      border-radius: 12px; cursor: pointer; color: white; margin-bottom: 24px; transition: 0.2s;
    }
    .btn-start { background: #23a559; }
    .btn-stop { background: #f23f42; }
    label { display: block; font-size: 13px; color: #b5bac1; margin-bottom: 6px; margin-top: 12px; }
    input {
      width: 100%; padding: 12px; border-radius: 8px; border: 1px solid #1e1f22;
      background: #1e1f22; color: #f2f3f5; font-size: 14px;
    }
    .save-btn {
      width: 100%; padding: 12px; margin-top: 16px; background: #5865f2; color: white;
      border: none; border-radius: 8px; font-size: 15px; font-weight: bold; cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>DC Auto-React</h1>
    <div class="status">Status: <span id="statusText" class="off">OFF</span></div>
    <div id="errorText" class="error"></div>

    <button id="toggleBtn" class="toggle-btn btn-start" onclick="toggleBot()">Turn ON</button>

    <label>Discord Token (leave blank to keep saved)</label>
    <input id="token" type="password" placeholder="Paste token..." />

    <label>Target Channel ID</label>
    <input id="channelId" type="text" placeholder="123456789012345678" />

    <label>Target User ID (optional - blank for everyone)</label>
    <input id="userId" type="text" placeholder="Leave blank for everyone" />

    <label>Emoji</label>
    <input id="emoji" type="text" placeholder="👍 or <a:Z23:1298856059817168996>" />

    <button class="save-btn" onclick="saveSettings()">Save Settings</button>
  </div>

  <script>
    async function refresh() {
      const res = await fetch('/api/status');
      const data = await res.json();
      const statusEl = document.getElementById('statusText');
      const btn = document.getElementById('toggleBtn');

      if (data.running) {
        statusEl.textContent = data.username ? 'ON (' + data.username + ')' : 'STARTING...';
        statusEl.className = 'on';
        btn.textContent = 'Turn OFF';
        btn.className = 'toggle-btn btn-stop';
      } else {
        statusEl.textContent = 'OFF';
        statusEl.className = 'off';
        btn.textContent = 'Turn ON';
        btn.className = 'toggle-btn btn-start';
      }

      document.getElementById('errorText').textContent = data.error || '';
    }

    async function loadForm() {
      const res = await fetch('/api/status');
      const data = await res.json();
      document.getElementById('channelId').value = data.config.targetChannelId || '';
      document.getElementById('userId').value = data.config.targetUserId || '';
      document.getElementById('emoji').value = data.config.emoji || '👍';
      refresh();
    }

    async function toggleBot() {
      await fetch('/api/toggle', { method: 'POST' });
      setTimeout(refresh, 500);
    }

    async function saveSettings() {
      const payload = {
        token: document.getElementById('token').value.trim(),
        targetChannelId: document.getElementById('channelId').value.trim(),
        targetUserId: document.getElementById('userId').value.trim(),
        emoji: document.getElementById('emoji').value.trim() || '👍',
      };
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      document.getElementById('token').value = '';
      alert('Settings saved!');
      refresh();
    }

    loadForm();
    setInterval(refresh, 3000);
  </script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(HTML_PAGE);
  }

  if (req.method === 'GET' && req.url === '/api/status') {
    const cfg = loadConfig();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      running: isRunning,
      username: botUsername,
      error: lastError,
      config: {
        targetChannelId: cfg.targetChannelId,
        targetUserId: cfg.targetUserId,
        emoji: cfg.emoji,
      },
    }));
  }

  if (req.method === 'POST' && req.url === '/api/toggle') {
    if (isRunning) {
      stopBot();
    } else {
      startBot();
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }

  if (req.method === 'POST' && req.url === '/api/config') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const incoming = JSON.parse(body || '{}');
      const existing = loadConfig();
      const updated = {
        token: incoming.token || existing.token,
        targetChannelId: incoming.targetChannelId,
        targetUserId: incoming.targetUserId,
        emoji: incoming.emoji || '👍',
      };
      saveConfig(updated);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\nDashboard running at: http://localhost:${PORT}`);
  console.log('Open that link in your browser to turn it ON/OFF or edit settings.\n');
});