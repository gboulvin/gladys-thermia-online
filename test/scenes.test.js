import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createRegistry } from '../src/devices/index.js';
import {
  ALARM_RAISED_TRIGGER,
  HEAT_PUMP_OFFLINE_TRIGGER,
  heatPump,
  resetHeatPumpMemory,
} from '../src/devices/heatPump.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { INSTALLATION, fakeApi } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaration = (list, key) => manifest[list].find((e) => e.key === key);
const keysOf = (list) => (list ?? []).map((e) => e.key);

function context() {
  const api = fakeApi();
  return { api, ctx: { registry: createRegistry(() => api), getApi: () => api } };
}

test('refresh_data reads the cloud and returns the declared outputs', async () => {
  resetHeatPumpMemory();
  const gladys = createFakeGladys();
  const { ctx } = context();
  const outputs = await SCENE_ACTIONS.refresh_data(gladys, { fields: {}, ...ctx });
  assert.deepEqual(outputs, { installations: 1 });
  for (const key of Object.keys(outputs)) {
    assert.ok(keysOf(declaration('scene_actions', 'refresh_data').outputs).includes(key));
  }
});

test('set_hot_water_boost writes the register and returns its output', async () => {
  const gladys = createFakeGladys();
  const { api, ctx } = context();
  const device = heatPump.deviceExternalId(gladys, INSTALLATION);
  const outputs = await SCENE_ACTIONS.set_hot_water_boost(gladys, {
    fields: { device, enabled: true },
    ...ctx,
  });
  assert.deepEqual(outputs, { enabled: true });
  assert.equal(api.calls.setRegister[0].value, 1);
  assert.equal(gladys.fake.states.at(-1).state, 1);
});

test('set_hot_water_boost fails on an unknown heat pump', async () => {
  const gladys = createFakeGladys();
  const { ctx } = context();
  await assert.rejects(
    SCENE_ACTIONS.set_hot_water_boost(gladys, {
      fields: { device: 'nope', enabled: true },
      ...ctx,
    }),
    /Unknown heat pump/,
  );
});

test('scene event data only carries keys the triggers declare', async () => {
  resetHeatPumpMemory();
  const gladys = createFakeGladys();
  await heatPump.onPoll(gladys, { api: fakeApi(), installation: INSTALLATION });
  const bad = fakeApi({
    getInfo: async () => ({ isOnline: false }),
    getAlarms: async () => [{ isActiveAlarm: true, eventTitle: 'Alarm' }],
  });
  await heatPump.onPoll(gladys, { api: bad, installation: INSTALLATION });
  assert.equal(gladys.fake.sceneEvents.length, 2);
  for (const { key, data } of gladys.fake.sceneEvents) {
    assert.ok([ALARM_RAISED_TRIGGER, HEAT_PUMP_OFFLINE_TRIGGER].includes(key));
    const trigger = declaration('scene_triggers', key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [k, v] of Object.entries(data)) {
      assert.ok(declared.includes(k), `data.${k} is not declared`);
      assert.ok(typeof v !== 'object');
    }
    assert.equal(data.device, heatPump.deviceExternalId(gladys, INSTALLATION));
  }
});
