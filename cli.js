#!/usr/bin/env node
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { Client } = require('discord.js-selfbot-v13');

const CONFIG_PATH = path.join(os.homedir(), '.dc-react-config.json');
const PORT = 3000;
const DEFAULTS = { token: '', targetChannelId: '', targetUserId: '', emoji: '👍' };

let client = null;
let isRunning = false;
let botUsername = null;
let lastError = null;

const loadConfig = () => (fs.existsSync(CONFIG_PATH) ? { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) } : { ...DEFAULTS });
const saveConfig = (cfg) => fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });

async function startBot() {
  if (isRunning) return;
  const cfg = loadConfig();
  if (!cfg.token || !cfg.targetChannelId) return (lastError = 'Token and Target Channel ID are required.');

  lastError = null;
  isRunning = true;
  client = new Client({ checkUpdate: false });

  client.on('ready', () => {
    botUsername = client.user.username;
    console.log(`Logged in as ${botUsername}`);
  });

  client.on('messageCreate', async (msg) => {
    const { targetChannelId, targetUserId, emoji } = loadConfig();
    if (msg.channel.id === targetChannelId && (!targetUserId || msg.author.id === targetUserId)) {
      msg.react(emoji || '👍').then(() => console.log(`Reacted to ${msg.author.username}`)).catch((err) => {
        lastError = err.message;
        console.error('Failed to react:', err.message);
      });
    }
    if (msg.author.id === client.user.id && msg.content === '!ping') {
      await msg.edit(`Pong! Latency: ${client.ws.ping}ms`);
    }
  });

  try {
    await client.login(cfg.token);
  } catch (err) {
    lastError = err.message;
    stopBot(false);
  }
}

function stopBot(log = true) {
  client?.destroy();
  client = null;
  isRunning = false;
  botUsername = null;
  if (log) console.log('Bot stopped.');
}

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Discord Automated</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; font-family: 'Geist', system-ui, -apple-system, sans-serif; }
    body {
      margin: 0; min-height: 100vh; padding: 24px; display: grid; place-items: center; color: #f2f3f5;
      background: radial-gradient(circle at 50% 0%, rgba(88,101,242,0.16), transparent 55%), #0e0f13;
    }
    .card {
      width: 100%; max-width: 440px; padding: 24px; border-radius: 18px;
      background: #17181d; border: 1px solid rgba(255,255,255,0.08);
      box-shadow: 0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.05);
    }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.02em; }
    .pill {
      display: inline-flex; align-items: center; gap: 7px; padding: 5px 10px; border-radius: 999px;
      font-size: 12px; font-weight: 600; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08);
    }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: #f23f42; }
    .pill.on { color: #4ade80; background: rgba(35,165,89,0.12); border-color: rgba(35,165,89,0.3); }
    .pill.on .dot { background: #23a559; box-shadow: 0 0 8px #23a559; }
    .pill.off { color: #fca5a5; }
    .error {
      display: none; margin-bottom: 14px; padding: 10px 12px; border-radius: 10px; font-size: 13px;
      color: #fecaca; background: rgba(242,63,66,0.12); border: 1px solid rgba(242,63,66,0.3);
    }
    button {
      width: 100%; border: none; color: #fff; font-weight: 600; cursor: pointer;
      transition: transform 0.1s, filter 0.15s, background 0.15s;
    }
    button:active { transform: scale(0.99); }
    button:hover { filter: brightness(1.08); }
    .toggle-btn { padding: 13px; font-size: 15px; border-radius: 11px; }
    .btn-start { background: linear-gradient(180deg, #28b563, #20934f); box-shadow: 0 4px 16px rgba(35,165,89,0.28); }
    .btn-stop { background: linear-gradient(180deg, #f24b4e, #d93235); box-shadow: 0 4px 16px rgba(242,63,66,0.25); }
    .divider { height: 1px; background: rgba(255,255,255,0.07); margin: 20px 0 16px; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    label { display: block; font-size: 12px; font-weight: 500; color: #9ca3af; margin: 12px 0 6px; }
    input {
      width: 100%; padding: 10px 12px; border-radius: 10px; font-size: 13px; color: #f2f3f5;
      background: #101115; border: 1px solid rgba(255,255,255,0.09); outline: none; transition: border-color 0.15s;
    }
    input:focus { border-color: #5865f2; box-shadow: 0 0 0 3px rgba(88,101,242,0.18); }
    input::placeholder { color: #525866; }
    .save-btn {
      padding: 11px; margin-top: 16px; background: #5865f2; border-radius: 10px; font-size: 14px;
      box-shadow: 0 4px 14px rgba(88,101,242,0.28);
    }
    .toast { margin-top: 10px; text-align: center; font-size: 12px; color: #4ade80; min-height: 16px; opacity: 0; transition: opacity 0.2s; }
    .toast.show { opacity: 1; }
    @media (max-width: 440px) { .row { grid-template-columns: 1fr; gap: 0; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <h1>Discord Automated</h1>
      <div id="statusPill" class="pill off"><span class="dot"></span><span id="statusText">OFF</span></div>
    </div>
    <div id="errorText" class="error"></div>
    <button id="toggleBtn" class="toggle-btn btn-start" onclick="toggleBot()">Turn ON</button>
    <div class="divider"></div>
    <label>Discord Token <span style="color:#525866">(blank to keep)</span></label>
    <input id="token" type="password" placeholder="Paste user token..." />
    <div class="row">
      <div><label>Channel ID</label><input id="channelId" type="text" placeholder="123456789012345678" /></div>
      <div><label>User ID <span style="color:#525866">(optional)</span></label><input id="userId" type="text" placeholder="Everyone" /></div>
    </div>
    <label>Reaction Emoji</label>
    <input id="emoji" type="text" placeholder="👍 or <a:Z23:1298856059817168996>" />
    <button class="save-btn" onclick="saveSettings()">Save Settings</button>
    <div id="toast" class="toast">Settings saved</div>
  </div>
  <script>
    const $ = (id) => document.getElementById(id);
    const api = (url, body) => fetch('/api/' + url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { method: body === null ? 'POST' : 'GET' });

    async function refresh(init = false) {
      const data = await (await api('status')).json();
      if (init) {
        $('channelId').value = data.config.targetChannelId || '';
        $('userId').value = data.config.targetUserId || '';
        $('emoji').value = data.config.emoji || '👍';
      }
      $('statusText').textContent = data.running ? (data.username || 'STARTING...') : 'OFF';
      $('statusPill').className = 'pill ' + (data.running ? 'on' : 'off');
      $('toggleBtn').textContent = data.running ? 'Turn OFF' : 'Turn ON';
      $('toggleBtn').className = 'toggle-btn ' + (data.running ? 'btn-stop' : 'btn-start');
      $('errorText').textContent = data.error || '';
      $('errorText').style.display = data.error ? 'block' : 'none';
    }

    async function toggleBot() {
      await api('toggle', null);
      setTimeout(refresh, 500);
    }

    async function saveSettings() {
      await api('config', {
        token: $('token').value.trim(),
        targetChannelId: $('channelId').value.trim(),
        targetUserId: $('userId').value.trim(),
        emoji: $('emoji').value.trim() || '👍',
      });
      $('token').value = '';
      $('toast').classList.add('show');
      setTimeout(() => $('toast').classList.remove('show'), 2000);
      refresh();
    }

    refresh(true);
    setInterval(refresh, 3000);
  </script>
</body>
</html>`;

const sendJson = (res, data, code = 200) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
};

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(HTML_PAGE);
  }
  if (req.method === 'GET' && req.url === '/api/status') {
    const { targetChannelId, targetUserId, emoji } = loadConfig();
    return sendJson(res, { running: isRunning, username: botUsername, error: lastError, config: { targetChannelId, targetUserId, emoji } });
  }
  if (req.method === 'POST' && req.url === '/api/toggle') {
    isRunning ? stopBot() : startBot();
    return sendJson(res, { ok: true });
  }
  if (req.method === 'POST' && req.url === '/api/config') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const incoming = JSON.parse(body || '{}');
        const existing = loadConfig();
        saveConfig({
          token: incoming.token || existing.token,
          targetChannelId: incoming.targetChannelId ?? '',
          targetUserId: incoming.targetUserId ?? '',
          emoji: incoming.emoji || '👍',
        });
        sendJson(res, { ok: true });
      } catch {
        sendJson(res, { ok: false, error: 'Invalid JSON' }, 400);
      }
    });
    return;
  }
  res.writeHead(404).end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\nDashboard running at: http://localhost:${PORT}`);
  console.log('Open that link in your browser to turn it ON/OFF or edit settings.\n');
});
