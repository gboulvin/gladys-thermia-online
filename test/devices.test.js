import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createPoller, createRegistry, refreshAll } from '../src/devices/index.js';
import {
  ALARM_RAISED_TRIGGER,
  HEAT_PUMP_OFFLINE_TRIGGER,
  heatPump,
  resetHeatPumpMemory,
} from '../src/devices/heatPump.js';
import { INSTALLATION, fakeApi } from './helpers.js';

const stateOf = (gladys, key) =>
  gladys.fake.states.findLast((s) => s.device_feature_external_id.endsWith(key))?.state;

test('Gladys accepts the discovery payload, one device per installation', async () => {
  const gladys = createFakeGladys();
  const registry = createRegistry(() => fakeApi());
  await gladys.publishDiscoveredDevices(await registry.buildDiscoveredDevices(gladys));
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(gladys.fake.discoveredDevices[0].features.length, 7);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const feature of heatPump.buildDevice(gladys, INSTALLATION).features) {
    assert.ok(feature.name, 'name');
    assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max));
    assert.ok(feature.min <= feature.max);
    assert.equal(typeof feature.read_only, 'boolean');
    assert.equal(typeof feature.has_feedback, 'boolean');
  }
});

test('onPoll publishes the temperatures and the online / alarm flags', async () => {
  resetHeatPumpMemory();
  const gladys = createFakeGladys();
  await heatPump.onPoll(gladys, { api: fakeApi(), installation: INSTALLATION });
  assert.equal(stateOf(gladys, 'outdoor-temperature'), -2.5);
  assert.equal(stateOf(gladys, 'indoor-temperature'), 21.5);
  assert.equal(stateOf(gladys, 'hot-water-temperature'), 48);
  assert.equal(stateOf(gladys, 'online'), 1);
  assert.equal(stateOf(gladys, 'alarm'), 0);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'no event at the first read');
});

test('onPoll skips a value the pump does not provide', async () => {
  resetHeatPumpMemory();
  const gladys = createFakeGladys();
  const api = fakeApi({
    getStatus: async () => ({ outdoorTemperature: 3, hasIndoorTempSensor: false }),
  });
  await heatPump.onPoll(gladys, { api, installation: INSTALLATION });
  assert.equal(stateOf(gladys, 'indoor-temperature'), undefined);
  assert.equal(stateOf(gladys, 'outdoor-temperature'), 3);
});

test('a new alarm and a lost connection each fire one scene event, on the transition', async () => {
  resetHeatPumpMemory();
  const gladys = createFakeGladys();
  await heatPump.onPoll(gladys, { api: fakeApi(), installation: INSTALLATION });
  const failing = fakeApi({
    getInfo: async () => ({ isOnline: false }),
    getAlarms: async () => [{ isActiveAlarm: true, eventTitle: 'High pressure' }],
  });
  await heatPump.onPoll(gladys, { api: failing, installation: INSTALLATION });
  await heatPump.onPoll(gladys, { api: failing, installation: INSTALLATION });
  const keys = gladys.fake.sceneEvents.map((e) => e.key);
  assert.deepEqual(keys.sort(), [ALARM_RAISED_TRIGGER, HEAT_PUMP_OFFLINE_TRIGGER].sort());
  const alarm = gladys.fake.sceneEvents.find((e) => e.key === ALARM_RAISED_TRIGGER);
  assert.equal(alarm.data.title, 'High pressure');
});

test('the hot water boost writes the register found by name', async () => {
  const gladys = createFakeGladys();
  const api = fakeApi();
  const device = heatPump.buildDevice(gladys, INSTALLATION);
  const feature = device.features.find((f) => f.external_id.endsWith('hot-water-boost'));
  await heatPump.onSetValue(gladys, { api, installation: INSTALLATION, feature, value: 1 });
  assert.deepEqual(api.calls.setRegister, [{ id: '4242', registerId: 77, value: 1 }]);
  assert.equal(stateOf(gladys, 'hot-water-boost'), 1);
});

test('the boost fails when the pump has no writable register, and sensors are read-only', async () => {
  const gladys = createFakeGladys();
  const api = fakeApi({ getRegisterGroup: async () => [] });
  const device = heatPump.buildDevice(gladys, INSTALLATION);
  const boost = device.features.find((f) => f.external_id.endsWith('hot-water-boost'));
  await assert.rejects(
    heatPump.onSetValue(gladys, { api, installation: INSTALLATION, feature: boost, value: 1 }),
    /no writable hot water boost/,
  );
  await assert.rejects(
    heatPump.onSetValue(gladys, {
      api,
      installation: INSTALLATION,
      feature: device.features[0],
      value: 1,
    }),
    /read-only/,
  );
});

test('the poller honours the refresh interval and ignores unknown devices', async (t) => {
  resetHeatPumpMemory();
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const gladys = createFakeGladys();
  const api = fakeApi();
  const registry = createRegistry(() => api);
  const poll = createPoller(registry, () => api);
  const device = { external_id: heatPump.deviceExternalId(gladys, INSTALLATION) };
  const config = { poll_frequency: 300 };
  assert.equal(await poll(gladys, device, config), true);
  t.mock.timers.tick(60_000);
  assert.equal(await poll(gladys, device, config), false);
  t.mock.timers.tick(250_000);
  assert.equal(await poll(gladys, device, config), true);
  assert.equal(await poll(gladys, { external_id: 'other' }, config), false);
});

test('refreshAll polls every installation and counts them', async () => {
  resetHeatPumpMemory();
  const gladys = createFakeGladys();
  const api = fakeApi();
  assert.equal(
    await refreshAll(
      gladys,
      createRegistry(() => api),
      () => api,
    ),
    1,
  );
  assert.equal(stateOf(gladys, 'online'), 1);
});
