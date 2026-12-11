// -----------------------------------------------------------------------------
// Device registry.
//
// The devices are NOT static: one heat pump per installation of the Thermia
// Online account, listed by the cloud. This module keeps the list (cached for
// a short while), builds the discovery payload, routes Gladys' calls to the
// right installation and runs the user's refresh interval.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { heatPump } from './heatPump.js';

export const DEVICE_BLUEPRINTS = [heatPump];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

const INSTALLATIONS_TTL_MS = 60_000;

/**
 * Create the registry bound to a cloud client getter. `getApi` returns the
 * current client (rebuilt when the credentials change).
 */
export function createRegistry(getApi) {
  let cache = { api: null, at: 0, items: [] };

  async function installations({ force = false } = {}) {
    const api = getApi();
    if (!force && cache.api === api && Date.now() - cache.at < INSTALLATIONS_TTL_MS) {
      return cache.items;
    }
    const items = await api.getInstallations();
    cache = { api, at: Date.now(), items };
    return items;
  }

  return {
    installations,
    forget() {
      cache = { api: null, at: 0, items: [] };
    },

    /** The discovery payload: one device per installation. */
    async buildDiscoveredDevices(gladys) {
      return (await installations({ force: true })).map((item) =>
        heatPump.buildDevice(gladys, item),
      );
    },

    /** The installation a Gladys device (or external_id) belongs to. */
    async findInstallation(gladys, externalId) {
      const items = await installations();
      return items.find((item) => heatPump.deviceExternalId(gladys, item) === externalId);
    },
  };
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher, at the refresh interval of the config
 * (`poll_frequency`, seconds). Resolves `true` when the device was read,
 * `false` when skipped. A read that throws is retried at the next poll.
 */
export function createPoller(registry, getApi) {
  const lastReads = new Map();
  return async function pollDevice(gladys, device, config) {
    const installation = await registry.findInstallation(gladys, device.external_id);
    if (!installation) {
      return false;
    }
    const now = Date.now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await heatPump.onPoll(gladys, { api: getApi(), installation });
    lastReads.set(device.external_id, now);
    return true;
  };
}

/** Poll every installation now (scene action and widget button). */
export async function refreshAll(gladys, registry, getApi) {
  const items = await registry.installations({ force: true });
  for (const installation of items) {
    await heatPump.onPoll(gladys, { api: getApi(), installation });
  }
  return items.length;
}
