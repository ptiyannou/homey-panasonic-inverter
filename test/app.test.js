'use strict';

const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const P = require('../lib/panasonic');
const manifest = require('../app.json');

const signal = manifest.signals.ir.panasonic;
const HEAT_20 = {
  power: true, mode: 'heat', temperature: 20, fan: 'auto', swing: 'auto',
};

// Relit les durées comme le ferait la clim.
function decode(frame) {
  const times = [...signal.sof, ...frame.flatMap((w) => signal.words[w]), ...signal.eof];
  const bytes = [];
  let i = 0;
  for (const count of [8, frame.length === 129 ? 8 : 19]) {
    assert.deepEqual(times.slice(i, i + 2), [3456, 1728]);
    i += 2;
    for (let b = 0; b < count; b++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        assert.equal(times[i], 432);
        if (times[i + 1] > 800) byte |= 1 << bit;
        i += 2;
      }
      bytes.push(byte);
    }
    assert.equal(times[i], 432);
    i += 1;
    if (i < times.length) assert.equal(times[i++], 10000);
  }
  assert.equal(i, times.length);
  return bytes;
}

test('toutes les combinaisons donnent une trame relisible et valide', () => {
  let n = 0;
  for (const mode of Object.keys(P.MODES)) for (const fan of Object.keys(P.FANS)) for (const swing of Object.keys(P.SWINGS)) {
    for (let temperature = 16; temperature <= 30; temperature++) {
      const b = decode(P.buildFrame({ power: true, mode, fan, swing, temperature }));
      assert.equal(b[13] & 1, 1);
      assert.equal(b[13] >> 4, P.MODES[mode]);
      assert.equal(b[14] >> 1, temperature);
      assert.equal(b[16] >> 4, P.FANS[fan]);
      assert.equal(b[16] & 0xF, P.SWINGS[swing]);
      assert.equal(b[21], 0);
      assert.equal(b[26], P.checksum(b));
      n++;
    }
  }
  assert.equal(n, 2160);
});

test('réglages invalides refusés', () => {
  for (const bad of [{ mode: 'fan' }, { fan: '6' }, { temperature: 31 }, { temperature: NaN }]) {
    assert.throws(() => P.buildFrame({ ...HEAT_20, ...bad }));
  }
});

test('le manifeste et le codeur proposent les mêmes valeurs', () => {
  const ids = (c) => manifest.capabilities[c].values.map((x) => x.id).sort();
  assert.deepEqual(ids('inverter_mode'), Object.keys(P.MODES).sort());
  assert.deepEqual(ids('inverter_fan'), Object.keys(P.FANS).sort());
  assert.deepEqual(ids('inverter_swing'), Object.keys(P.SWINGS).sort());
  assert.deepEqual(ids('inverter_boost'), ['normal', ...Object.keys(P.BOOST_KEYS)].sort());
});

function loadWithFakeHomey(file) {
  const original = Module._load;
  Module._load = function load(request, ...rest) {
    if (request === 'homey') return { App: class {}, Device: class {}, Driver: class {} };
    return original.call(this, request, ...rest);
  };
  try { return require(file); } finally { Module._load = original; }
}

async function makeDevice({ fail } = {}) {
  const Device = loadWithFakeHomey('../drivers/clim/device.js');
  const d = new Device();
  const values = {};
  const sent = [];
  const store = {};
  const timers = [];
  Object.assign(d, {
    log() {},
    getCapabilityValue: (c) => values[c] ?? null,
    setCapabilityValue: async (c, x) => { values[c] = x; },
    registerMultipleCapabilityListener() {},
    getStoreValue: (k) => store[k],
    setStoreValue: async (k, x) => { store[k] = x; },
    homey: {
      setTimeout: (fn, ms) => { if (ms > 5000) { timers.push(fn); return null; } return setImmediate(fn); },
      clearTimeout() {},
      rf: { getSignalInfrared: () => ({ tx: async (f) => { if (fail?.()) throw new Error('timeout'); sent.push(decode(f)); } }) } },
  });
  await d.onInit();
  return { d, values, sent, store, timers };
}

test('éteinte : les réglages sont gardés sans émettre, puis envoyés à l\'allumage', async () => {
  const { d, values, sent } = await makeDevice();
  await d.apply({ inverter_mode: 'cool' });
  assert.equal(sent.length, 0);
  assert.equal(values.inverter_mode, 'cool');
  await d.apply({ onoff: true });
  assert.deepEqual(sent, [P.buildState({ ...HEAT_20, mode: 'cool' })]);
});

test('Powerful est oublié à l\'arrêt, et l\'arrêt est toujours émis', async () => {
  const { d, values, sent } = await makeDevice();
  await d.apply({ onoff: true, inverter_boost: 'powerful' });
  await d.apply({ onoff: false });
  await d.apply({ onoff: false });
  assert.equal(values.inverter_boost, 'normal');
  assert.equal(sent.length, 4);
  assert.deepEqual(sent[1], P.buildBoostState('powerful'));
  assert.equal(sent[3][13] & 1, 0);
});

test('échec d\'émission : erreur remontée, valeurs inchangées, suite possible', async () => {
  let down = true;
  const { d, values, sent } = await makeDevice({ fail: () => down });
  await assert.rejects(d.apply({ onoff: true }), /timeout/);
  assert.equal(values.onoff, false);
  down = false;
  await d.apply({ onoff: true });
  assert.equal(sent.length, 1);
});

test('demandes simultanées : la dernière trame contient tout', async () => {
  const { d, sent } = await makeDevice();
  await Promise.all([d.apply({ onoff: true }), d.apply({ inverter_fan: '3' }), d.apply({ inverter_swing: '5' })]);
  assert.equal(sent.length, 3);
  assert.equal(sent[2][16], 0x55);
});

test('trame courte : même somme de contrôle qu\'une trame relevée', () => {
  // Exemple réel « Odour Wash » d'IRremoteESP8266 (issue 544).
  const real = [0x02, 0x20, 0xE0, 0x04, 0x00, 0x00, 0x00, 0x06, 0x02, 0x20, 0xE0, 0x04, 0x80, 0x9B, 0x32, 0x53];
  assert.equal(P.checksum(real), 0x53);
  for (const key of ['quiet', 'powerful']) assert.deepEqual(decode(P.buildBoostFrame(key)), P.buildBoostState(key));
  assert.throws(() => P.buildBoostFrame('toString'));
});

test('Quiet et Powerful : un appui par changement, aucun si rien ne change', async () => {
  const { d, sent } = await makeDevice();
  const [Q, W] = ['quiet', 'powerful'].map(P.buildBoostState);
  await d.apply({ onoff: true });
  sent.length = 0;
  for (const b of ['powerful', 'powerful', 'normal', 'quiet', 'powerful', 'normal']) await d.apply({ inverter_boost: b });
  assert.deepEqual(sent, [W, W, Q, W, W]);
});

test('Powerful : Homey revient à normal après 20 minutes, sans émettre', async () => {
  const { d, values, sent, store, timers } = await makeDevice();
  await d.apply({ onoff: true, inverter_boost: 'powerful' });
  assert.ok(store.powerfulEnd - Date.now() > 19 * 60 * 1000);
  sent.length = 0;
  timers.at(-1)();
  await d.queue;
  assert.equal(values.inverter_boost, 'powerful');
  store.powerfulEnd = Date.now() - 1;
  timers.at(-1)();
  await d.queue;
  assert.equal(values.inverter_boost, 'normal');
  assert.equal(sent.length, 0);
});

test('toutes les cartes de flow sont branchées', async () => {
  const App = loadWithFakeHomey('../app.js');
  const app = new App();
  const cards = { action: {}, condition: {} };
  const get = (type) => (id) => ({ registerRunListener: (fn) => { cards[type][id] = fn; } });
  app.log = () => {};
  app.homey = { flow: { getActionCard: get('action'), getConditionCard: get('condition') } };
  await app.onInit();
  assert.deepEqual(Object.keys(cards.action).sort(), manifest.flow.actions.map((c) => c.id).sort());
  assert.deepEqual(Object.keys(cards.condition).sort(), manifest.flow.conditions.map((c) => c.id).sort());

  const { d, sent } = await makeDevice();
  await cards.action.start_with({
    device: d, mode: 'dry', temperature: 24, fan: '2', swing: '1', boost: 'quiet',
  });
  assert.deepEqual(sent, [P.buildState({
    power: true, mode: 'dry', temperature: 24, fan: '2', swing: '1',
  }), P.buildBoostState('quiet')]);
  assert.equal(cards.condition.mode_is({ device: d, value: 'dry' }), true);
  assert.equal(cards.condition.mode_is({ device: d, value: 'heat' }), false);
});
