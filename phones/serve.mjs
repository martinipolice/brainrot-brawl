// Optional launcher. The game stays on loopback. Only the controller listens on the LAN, and only while pairing or playing.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { isIPv4 } from 'node:net';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [, , sdk, ip] = process.argv;
if (!sdk || !isIPv4(ip) || !/^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) {
  console.error('Usage: node phones/serve.mjs /path/to/sdk <private LAN IPv4 or 127.0.0.1>');
  process.exit(1);
}
const root = fileURLToPath(new URL('../', import.meta.url)), local = '127.0.0.1:8420', origin = 'http://' + ip + ':8421';
const types = { js: 'text/javascript', css: 'text/css', png: 'image/png' };
const page = createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; connect-src 'self' ws://" + local);
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.headers.host !== local || req.method !== 'GET') return res.writeHead(403).end();
    const path = req.url.split('?')[0];
    if (path === '/' || path === '/index.html') {
      const html = await readFile(root + 'index.html', 'utf8'), panel = await readFile(root + 'phones/panel.html', 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html.replace(/^<link .*https:\/\/fonts\..*$/gm, '') // use the game's offline font fallbacks
        .replace('</head>', '<link rel="stylesheet" href="/phones/panel.css"><script type="module" src="/phones/controller.js"></script></head>')
        .replace('<div class="crt"', panel + '<div class="crt"'));
    }
    const match = /^\/(?:js|css|img|phones)\/[\w/-]+\.(js|css|png)$/.exec(path);
    if (match) {
      const file = await realpath(root + path);
      if (file === resolve(root, '.' + path)) {
        const data = await readFile(file);
        return res.writeHead(200, { 'Content-Type': types[match[1]] }).end(data);
      }
    }
  } catch { /* unavailable file */ }
  res.writeHead(404).end();
});

// One local game tab owns the invitation. No host credential, phone name or game state crosses this socket.
let busy = false;
page.on('upgrade', async (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  if (req.headers.host !== local || req.headers.origin !== 'http://' + local || req.url !== '/pair' || busy) return socket.destroy();
  busy = true;
  socket.once('close', () => { busy = false; });
  try {
    const entry = pathToFileURL(resolve(sdk, 'adapters/node-host.mjs'));
    const { SDK_VERSION } = await import(new URL('../src/protocol.mjs', entry));
    if (SDK_VERSION !== '0.40.5') throw new Error('Expected SDK 0.40.5');
    const { ControllerHost, serveControllerAssets } = await import(entry);
    const { WebSocketServer } = createRequire(entry)('ws'); // the pinned SDK's own WebSocket transport
    if (socket.destroyed) return;
    const bridge = new WebSocketServer({ noServer: true, maxPayload: 4096 });
    bridge.handleUpgrade(req, socket, head, game => {
      startRoom(game, bridge, ControllerHost, serveControllerAssets);
    });
  } catch {
    console.error('Check the Controller+ 0.40.5 SDK path and its installed dependencies.');
    socket.destroy();
  }
});
page.on('error', () => { console.error('Cannot open the game on ' + local + '. Is it already running?'); process.exitCode = 1; });
page.listen(8420, '127.0.0.1', () => console.log('Open http://' + local));

function startRoom(game, bridge, ControllerHost, serveControllerAssets) {
  async function controller(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy', "frame-ancestors 'none'; connect-src 'self' " + origin.replace('http:', 'ws:'));
    if ('http://' + request.headers.host !== origin || !['GET', 'HEAD'].includes(request.method)) return response.writeHead(403).end();
    const path = request.url.split('?')[0];
    try {
      if (path === '/sdk/LICENSE.md') return response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(await readFile(resolve(sdk, 'LICENSE.md')));
      // Don't create an install ID or queue analytics on the self-hosted controller.
      if (path === '/sdk/web/telemetry.mjs') return response.writeHead(200, { 'Content-Type': types.js }).end('export function track() {}');
      if ((path === '/join' || /^\/sdk\/(web|src|vendor|assets)\/[\w/-]+\.\w+$/.test(path)) &&
        await serveControllerAssets(request, response)) return;
    } catch { /* unavailable controller */ }
    response.writeHead(404).end();
  }
  const lan = createServer(controller);
  const host = new ControllerHost({ server: lan, origin, maxPlayers: 2,
    game: { id: 'brainrot-brawl', name: "Martini's Brainrot Brawl", controls: {} } });
  host.setDefaultView({ kind: 'waiting', title: 'Brainrot Brawl', text: 'Pairing' });

  const send = data => {
    if (game.bufferedAmount > 65536) game.terminate();
    else if (game.readyState === 1) game.send(JSON.stringify(data));
  };
  const invite = async () => {
    const { joinURL } = host.credentials();
    try {
      const qr = await host.qrSVG();
      if (joinURL === host.credentials().joinURL) send({ qr, joinURL });
    } catch { game.close(); }
  };
  host.on('invitation', invite);
  for (const type of ['join', 'leave', 'removed']) host.on(type, ({ playerId }) => send({ type, playerId }));
  host.on('input', ({ playerId, input, recovered }) => send({ playerId, buttons: input.buttons, axes: input.axes, recovered }));
  host.on('event', ({ playerId, event }) => { if (event === 'controller-leave') host.remove(playerId); });
  game.on('message', message => {
    try {
      const { playerId, view } = JSON.parse(message);
      if (view) host.setView(playerId, view);
      else host.remove(playerId);
    } catch { game.close(); }
  });

  const expiry = setTimeout(() => game.close(), 6 * 3600000);
  game.on('error', () => game.terminate());
  game.on('close', () => {
    clearTimeout(expiry);
    host.close();
    lan.close();
    lan.closeAllConnections();
    bridge.close();
  });
  lan.on('error', () => game.close());
  lan.listen(8421, ip, invite);
}
