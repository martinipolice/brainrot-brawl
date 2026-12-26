// With the loopback launcher running: node phones/test.mjs ../sdk
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buttons, controls } from './input.js';

// Press, release and press again between ticks. A slide must not keep the opposite direction down.
const input = controls();
function set(...indices) {
  input.update(buttons(Array.from({ length: 16 }, (_, i) => Number(indices.includes(i))), [0, 0]));
}
set(15); set(); set(15); set(14, 12, 1, 2);
assert.deepEqual([input.read().right, input.read().right, input.read().right], [true, false, true]);
const jump = input.read();
assert.ok(jump.left && !jump.right && jump.up && jump.heavy && jump.special);
assert.ok(!input.read().heavy);
input.clear();
set(14, 12, 1, 2);
assert.ok(!Object.values(input.read()).some(Boolean));
set(); set(13, 3);
input.flush();
assert.ok(!input.read().ult && input.read().block);
set(); set(3);
assert.ok(!input.read().block && input.read().ult);

const { withControllerTest, waitFor } = await import(pathToFileURL(resolve(process.argv[2], 'testing/index.mjs')));
await withControllerTest({}, async driver => {
  const page = await driver.openPage('http://127.0.0.1:8420/#selftest');
  assert.ok(await page.evaluate('selfTest()'));
  await page.evaluate("import('./js/core/state.js').then(s => { window.state = s; })");
  await page.evaluate('devices.click(), connect.click()');
  await page.waitFor('!invite.hidden');
  const url = await page.evaluate("invite.querySelector('a').href");
  const a = await driver.openPhone(url), first = await a.ready();
  const b = await driver.openPhone(url), second = await b.ready();
  assert.notEqual(first.playerId, second.playerId);
  await page.waitFor('rosterPads.children.length === 2');
  // Join order does not decide who plays on the left.
  await page.evaluate("rosterPads.querySelectorAll('button')[1].click(), rosterPads.lastChild.querySelector('button').click(), done.click()");
  await waitFor(async () => (await b.snapshot()).view.playerLabel === 'P1 Phone 2');
  assert.equal((await a.snapshot()).view.playerLabel, 'P2 Phone 1');
  await b.tap('face.south');
  await page.waitFor('document.activeElement === bArcade');
  await b.tap('dpad.down'); await b.tap('dpad.down'); await b.tap('face.south');
  await page.waitFor("state.ui === 'select'");
  await Promise.all([a.tap('face.south'), b.tap('face.south')]);
  await page.waitFor("state.game?.phase === 'fight'");
  await Promise.all([a.press('dpad.down'), b.press('dpad.right')]);
  await page.waitFor("state.game.p[1].state === 'block' && state.game.p[0].x > 320");
  await b.disconnect();
  await page.waitFor("state.paused && port0.textContent.includes('Reconnecting')");
  const score = await page.evaluate('state.game.score'), x = await page.evaluate('state.game.p[0].x');
  await a.release(); await b.release();
  assert.equal((await b.reconnect()).playerId, second.playerId);
  await waitFor(async () => (await b.snapshot()).view.instruments?.lcd?.includes('Start: resume'));
  await b.tap('menu.start');
  await page.waitFor("!state.paused && state.game.p.every(f => f.state === 'idle')");
  assert.equal(await page.evaluate('state.game.p[0].x'), x);
  assert.deepEqual(await page.evaluate('state.game.score'), score);
  await page.evaluate('devices.click(), connect.click(), done.click()');
  await page.waitFor("port0.textContent.includes('Keyboard') && port1.textContent.includes('Keyboard')");
  for (const client of [page, a, b]) assert.deepEqual(client.errors(), []);
  console.log('Phone checks passed');
});
