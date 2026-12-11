import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createRegistry } from '../src/devices/index.js';
import { resetHeatPumpMemory } from '../src/devices/heatPump.js';
import { HEAT_PUMP_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { fakeApi } from './helpers.js';

const widget = WIDGETS[HEAT_PUMP_WIDGET];
const setup = (api = fakeApi()) => ({ registry: createRegistry(() => api), getApi: () => api });

test('the widget content is valid and its live tiles point to published features', async () => {
  const gladys = createFakeGladys();
  const content = await widget.get(gladys, { settings: {}, language: 'en', ...setup() });
  assert.deepEqual(validateWidgetContent(content), []);
  const tiles = content.components.filter((c) => c.device_feature);
  assert.ok(tiles.length >= 3);
  for (const tile of tiles) {
    assert.match(tile.device_feature, /^.+:/);
  }
});

test('the widget explains the problem when no heat pump is found', async () => {
  const gladys = createFakeGladys();
  const api = fakeApi({
    getInstallations: async () => {
      throw new Error('offline');
    },
  });
  const content = await widget.get(gladys, { settings: {}, language: 'en', ...setup(api) });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].items[0].color, 'warning');
});

test('the refresh button polls the cloud and answers a short toast', async () => {
  resetHeatPumpMemory();
  const gladys = createFakeGladys();
  const message = await widget.action(gladys, { actionKey: 'refresh', params: {}, ...setup() });
  assert.ok(message.en && message.fr && message.de && message.es);
  assert.ok(gladys.fake.states.length > 0);
});

test('an unknown widget action fails', async () => {
  await assert.rejects(
    widget.action(createFakeGladys(), { actionKey: 'x', params: {}, ...setup() }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
