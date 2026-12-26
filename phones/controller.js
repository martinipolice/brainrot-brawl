import { PCOL } from '../js/game/roster.js';
import { game, paused, ui } from '../js/core/state.js';
import { MAPS, held, pressed } from '../js/input/keyboard.js';
import { $ } from '../js/ui/dom.js';
import { selMode, togglePause, startMatch } from '../js/ui/flow.js';
import { titleView, pressStart, setTitleView } from '../js/ui/title.js';
import { menuNav } from '../js/ui/menu.js';
import { sel, selectKey } from '../js/ui/select.js';
import { vsFrames } from '../js/ui/vs.js';
import { endEnding } from '../js/ui/ending.js';
import { buttons, controls } from './input.js';

const panel = $('phones'), status = $('pairStatus'), connect = $('connect'), invite = $('invite');
const qr = invite.querySelector('img'), link = invite.querySelector('a');
const devices = new Map(), seats = [null, null];
let socket, timeout, frame, keyHint;
const playing = () => ui === 'fight' && game.phase !== 'matchEnd' && !paused;
const human = i => i === 0 || (i === 1 && (ui === 'title' || selMode === 2));
const label = d => d.seat < 0 ? d.name : 'P' + (d.seat + 1) + ' ' + d.name;
const send = data => { if (socket?.readyState === 1) socket.send(JSON.stringify(data)); };

function screen(d) {
  if (!human(d.seat)) return 'waiting';
  if (ui === 'title') return titleView;
  if (ui !== 'fight') return ui;
  return paused ? 'pause' : !$('pResult').hidden ? 'results' : 'fight';
}
function view(d, mode) {
  const playerLabel = label(d), playerColor = PCOL[d.seat] || '#ffd23f';
  if (mode === 'waiting') return { kind: 'waiting', title: playerLabel, playerColor,
    text: d.seat < 0 ? 'Choose P1 or P2 on the computer' : 'Waiting for 2 Players' };
  const fight = mode === 'fight', pause = mode === 'pause';
  const labels = fight ? ['Light', 'Heavy', 'Special', 'Ultimate'] : mode === 'select' ? ['Pick', 'Back'] :
    ['options', 'moves'].includes(mode) ? ['Choose', 'Back'] : [({ press: 'Start', vs: 'Fight', ending: 'Next', exit: 'Play again' })[mode] || 'Choose'];
  const tip = ({ fight: 'Start: pause', pause: 'Start: resume', results: 'Match over', select: 'Pick a fighter', press: 'Press Start', vs: 'Get ready' })[mode] || 'D-pad: move';
  return { kind: 'gamepad', title: "Martini's Brainrot Brawl", playerLabel, playerColor, modes: ['gamepad'],
    layout: 'compact', move: 'dpad', start: fight || pause, instruments: { lcd: ['Brainrot Brawl', playerLabel, tip] },
    buttons: labels.map((label, i) => ({ id: 'face.' + ['south', 'east', 'west', 'north'][i], label })) };
}
function sync(d) {
  const mode = screen(d);
  if (d.mode !== mode) {
    d.mode = mode;
    d.input.clear();
    if (!d.pad && d.online) send({ playerId: d.id, view: view(d, mode) });
  }
  // Intro, cut-in and round tally consume the same human attack edges as the keyboard.
  const phase = mode === 'fight' && (game.cut || game.phase);
  if (d.phase !== phase) { d.phase = phase; d.input.flush(); }
  return mode;
}
function input(d, next, recovered) {
  if (!d.online) return;
  const mode = sync(d), p = d.input.update(next, recovered);
  if (d.returning) { d.returning = false; d.input.clear(); return; }
  if (panel.open || mode === 'waiting') return;
  if (mode === 'fight') {
    if (p.start && playing()) togglePause();
    return;
  }
  if (mode === 'pause' && p.start) return togglePause();
  if (mode === 'press') { if (p.light || p.start) pressStart(); return; }
  if (mode === 'vs') { if (p.light && vsFrames() > 30) startMatch(); return; }
  if (mode === 'ending') { if (p.light) endEnding(); return; }
  const m = MAPS[d.seat];
  const code = p.light ? m.light[0] : p.heavy ? m.heavy[0] : p.up ? m.up : p.block ? m.block : p.left ? m.left : p.right ? m.right : null;
  if (!code) return;
  // Call the existing menu handlers directly. Never send a fake key to the other seat or the fight.
  const e = new KeyboardEvent('keydown', { code });
  if (mode === 'select') {
    if (p.heavy && !sel.lock.some(Boolean)) $('bBack').click();
    else selectKey(e);
  } else if (p.heavy && ['options', 'moves'].includes(mode)) setTitleView('main');
  else menuNav(e);
}

function assign(d, i) {
  if (i >= 0 && (d.seat >= 0 || seats[i] || !d.online)) return;
  if (d.seat >= 0) {
    const m = MAPS[d.seat];
    delete m.device;
    for (const c of Object.values(m).flat()) { held.delete(c); pressed.delete(c); }
    seats[d.seat] = null;
  }
  d.seat = i; d.mode = null;
  if (i >= 0) {
    seats[i] = d;
    MAPS[i].device = () => {
      if (!d.online || panel.open || sync(d) !== 'fight') return {};
      return d.input.read();
    };
  }
  sync(d); render();
}
function join(id, pad = false) {
  let d = devices.get(id);
  if (d) d.returning = true; // a resumed phone can resend the contact it held during the drop
  else {
    const name = pad ? 'Pad ' + (+id.slice(3) + 1) : [...devices.values()].some(p => p.name === 'Phone 1') ? 'Phone 2' : 'Phone 1';
    d = { id, pad, name, seat: -1, input: controls() };
    devices.set(id, d);
  }
  d.online = true; d.mode = null;
  sync(d); render();
  return d;
}
function drop(d, remove) {
  if (human(d.seat) && playing()) togglePause();
  d.online = false;
  d.input.clear();
  if (remove) { devices.delete(d.id); assign(d, -1); }
  else render();
}
function render() {
  if (ui === 'select') {
    const help = ['P1: WASD + J', 'P2: Arrows + ,'].slice(0, selMode === 2 ? 2 : 1);
    const active = seats.slice(0, help.length);
    active.forEach((d, i) => { if (d) help[i] = 'P' + (i + 1) + ': D-pad + ' + (d.pad ? 'A' : 'Pick'); });
    $('selHint').textContent = active.some(Boolean) ? help.join(' · ') + ' · Esc back' : keyHint;
  }
  for (const [i, d] of seats.entries()) {
    const text = d ? label(d) + (d.online ? '' : ' · Reconnecting') : 'P' + (i + 1) + ' Keyboard';
    $('port' + i).textContent = human(i) ? text : 'CPU' + (d ? ' · ' + text + ' waiting' : '');
  }
  const full = [...devices.values()].filter(d => !d.pad).length === 2;
  if (link.hasAttribute('href')) {
    invite.hidden = full;
    status.textContent = full ? 'Both phone slots taken' : 'Ready to pair · Keep this code private';
  }
  const rows = $('rosterPads');
  rows.replaceChildren();
  for (const d of devices.values()) {
    const row = document.createElement('div'), name = document.createElement('b');
    name.textContent = label(d) + (d.online ? ' · Paired' : ' · Reconnecting');
    name.style.color = PCOL[d.seat] || 'var(--accent)';
    row.append(name);
    const button = (text, action) => {
      const b = document.createElement('button');
      b.textContent = text; b.onclick = action; row.append(b);
    };
    if (d.seat >= 0) button('Use keys', () => assign(d, -1));
    else if (d.online) seats.forEach((s, i) => { if (!s) button('Use P' + (i + 1), () => assign(d, i)); });
    if (!d.pad) button('Remove', () => send({ playerId: d.id }));
    rows.append(row);
  }
}

function closeRoom(error = false) {
  clearTimeout(timeout);
  socket?.close(); socket = null;
  for (const d of devices.values()) if (!d.pad) drop(d, true);
  invite.hidden = true; qr.removeAttribute('src'); link.removeAttribute('href');
  status.textContent = error ? 'Connection failed or ended. Check the launcher, Wi-Fi and other tabs.' : 'Phone connection off.';
  connect.textContent = error ? 'Retry' : 'Open on Wi-Fi';
  $('devices').textContent = error ? 'Phones · Retry' : 'Phone controls';
}
function openRoom() {
  $('devices').textContent = 'Phone controls';
  status.textContent = 'Connecting to the local controller…';
  connect.textContent = 'Cancel';
  const ws = socket = new WebSocket('ws://' + location.host + '/pair');
  timeout = setTimeout(() => closeRoom(true), 8000);
  ws.onclose = () => { if (socket === ws) closeRoom(true); };
  ws.onmessage = ({ data }) => {
    if (socket !== ws) return;
    const { qr: svg, joinURL, type, playerId, buttons: keys, axes, recovered } = JSON.parse(data);
    if (svg) {
      clearTimeout(timeout);
      connect.textContent = 'Disconnect phones';
      qr.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      link.href = joinURL; render();
    } else if (type === 'join') join(playerId);
    else {
      const d = devices.get(playerId);
      if (!d || d.pad) return;
      if (keys) input(d, buttons(keys, axes), recovered);
      else {
        if (type === 'removed') { invite.hidden = true; link.removeAttribute('href'); }
        drop(d, type === 'removed');
      }
    }
  };
}
connect.onclick = () => socket ? closeRoom() : openRoom();
$('devices').onclick = () => {
  if (playing()) togglePause();
  if (frame == null) poll();
  panel.showModal();
};
$('done').onclick = () => panel.close();
panel.onclose = () => {
  if (socket && !link.hasAttribute('href')) closeRoom();
  devices.forEach(d => d.input.clear());
  if (paused) $('bResume').focus();
  else if (ui === 'fight' && !$('pResult').hidden) $('bRematch').focus();
  else if (ui === 'title') (titleView === 'press' ? $('bStart') : [...document.querySelectorAll('#scTitle .cur')].find(b => b.offsetParent))?.focus();
};
addEventListener('keydown', e => {
  if (panel.open) { e.stopPropagation(); return; }
  if (ui !== 'select' || !seats.some(Boolean)) return;
  // A keyboard on the free side can still pick independently.
  for (const [i, m] of MAPS.entries()) {
    if (seats[selMode === 2 ? i : 0] && Object.values(m).flat().includes(e.code)) {
      e.stopPropagation(); e.preventDefault();
    }
  }
}, true);
function stop() {
  closeRoom(); cancelAnimationFrame(frame); frame = null;
  for (const d of devices.values()) drop(d, true);
}
addEventListener('pagehide', stop);
$('bExit').addEventListener('click', stop);
addEventListener('gamepaddisconnected', e => {
  const d = devices.get('pad' + e.gamepad.index);
  if (d) drop(d, true);
});
function poll() {
  frame = requestAnimationFrame(poll);
  let pads;
  try { pads = navigator.getGamepads?.(); } catch { /* gamepad access unavailable */ }
  for (const pad of pads || []) {
    if (!pad?.connected || pad.mapping !== 'standard') continue;
    const id = 'pad' + pad.index, d = devices.get(id) || join(id, true);
    input(d, buttons(pad.buttons.map(b => b.value), pad.axes));
  }
  devices.forEach(sync);
}
// Keep the seat labels current even before pairing, without polling pads on the normal title screen.
new MutationObserver(() => {
  if (ui === 'select') keyHint = $('selHint').textContent;
  if (playing() && (panel.open || seats.some((d, i) => d && !d.online && human(i)))) togglePause();
  render();
}).observe(document.body, { attributes: true, attributeFilter: ['data-ui'] });
render();
