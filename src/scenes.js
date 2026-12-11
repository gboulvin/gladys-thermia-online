// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed like the manifest and
// registered by index.js with `gladys.onSceneAction`. The fields arrive
// resolved; a thrown error fails THIS action only. Scene TRIGGERS are fired by
// the polled device, see src/devices/heatPump.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { heatPump } from './devices/heatPump.js';
import { refreshAll } from './devices/index.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the cloud now instead of waiting for the next poll.
  async refresh_data(gladys, { registry, getApi }) {
    logger.info('Scene action refresh_data');
    return { installations: await refreshAll(gladys, registry, getApi) };
  },

  // Switch the hot water boost of one heat pump.
  async set_hot_water_boost(gladys, { fields, registry, getApi }) {
    logger.info(`Scene action set_hot_water_boost <- ${fields.device}`);
    const installation = await registry.findInstallation(gladys, fields.device);
    if (!installation) {
      throw new Error('Unknown heat pump');
    }
    const enabled = fields.enabled === true;
    await heatPump.setHotWaterBoost(getApi(), installation, enabled);
    const ids = gladys.externalIds('heat-pump', String(installation.id));
    await gladys.publishState(ids.feature('hot-water-boost'), enabled ? 1 : 0);
    return { enabled };
  },
};
