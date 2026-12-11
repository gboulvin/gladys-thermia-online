// -----------------------------------------------------------------------------
// Device type: THERMIA HEAT PUMP (one device per installation of the account).
//
// Sensors are refreshed by polling the cloud; the hot water boost is a switch
// written to the pump's register. The platform id is the installation id given
// by Thermia Online: stable, unlike the installation name.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { REG_GROUP_HOT_WATER, REG_HOT_WATER_BOOST } from '../thermia.js';

export const DEVICE_TYPE = 'heat-pump';

const logger = createLogger({ name: DEVICE_TYPE });

// Scene trigger keys, as declared in the manifest `scene_triggers`.
export const ALARM_RAISED_TRIGGER = 'alarm_raised';
export const HEAT_PUMP_OFFLINE_TRIGGER = 'heat_pump_offline';

// Feature keys, kept in one place so discovery and polling always agree.
export const FEATURE = {
  OUTDOOR: 'outdoor-temperature',
  INDOOR: 'indoor-temperature',
  HOT_WATER: 'hot-water-temperature',
  HEATING_EFFECT: 'heating-effect',
  HOT_WATER_BOOST: 'hot-water-boost',
  ONLINE: 'online',
  ALARM: 'alarm',
};

const temperature = (name, category, key, ids, min, max) => ({
  name,
  external_id: ids.feature(key),
  category,
  type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
  unit: DEVICE_FEATURE_UNITS.CELSIUS,
  min,
  max,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

const binarySensor = (name, category, key, ids) => ({
  name,
  external_id: ids.feature(key),
  category,
  type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
  min: 0,
  max: 1,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

// Last observed online / alarm state per installation: scene events fire on
// the TRANSITION only, never at the first read nor on every poll.
const lastSeen = new Map();

export const heatPump = {
  key: DEVICE_TYPE,
  sceneTriggers: [ALARM_RAISED_TRIGGER, HEAT_PUMP_OFFLINE_TRIGGER],

  deviceExternalId(gladys, installation) {
    return gladys.externalIds(DEVICE_TYPE, String(installation.id)).device;
  },

  buildDevice(gladys, installation) {
    const ids = gladys.externalIds(DEVICE_TYPE, String(installation.id));
    return {
      name: installation.name ? `Thermia ${installation.name}` : 'Thermia heat pump',
      external_id: ids.device,
      // Gladys polls at most once a minute; the user's interval is applied by
      // the poll dispatcher (createPoller in ./index.js).
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        temperature(
          'Outdoor temperature',
          DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
          FEATURE.OUTDOOR,
          ids,
          -60,
          60,
        ),
        temperature(
          'Indoor temperature',
          DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
          FEATURE.INDOOR,
          ids,
          -10,
          50,
        ),
        temperature(
          'Hot water temperature',
          DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
          FEATURE.HOT_WATER,
          ids,
          0,
          100,
        ),
        temperature(
          'Heating target temperature',
          DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
          FEATURE.HEATING_EFFECT,
          ids,
          0,
          100,
        ),
        {
          name: 'Hot water boost',
          external_id: ids.feature(FEATURE.HOT_WATER_BOOST),
          category: DEVICE_FEATURE_CATEGORIES.SWITCH,
          type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
          min: 0,
          max: 1,
          read_only: false,
          has_feedback: true,
          keep_history: true,
        },
        binarySensor('Online', DEVICE_FEATURE_CATEGORIES.SIGNAL, FEATURE.ONLINE, ids),
        binarySensor('Active alarm', DEVICE_FEATURE_CATEGORIES.RISK, FEATURE.ALARM, ids),
      ],
    };
  },

  /**
   * Read the cloud and publish the states; fires the scene events on change.
   * A reading the pump does not provide (no indoor sensor...) is skipped.
   */
  async onPoll(gladys, { api, installation }) {
    const id = String(installation.id);
    const ids = gladys.externalIds(DEVICE_TYPE, id);
    logger.info(`Polling installation ${id}`);

    const [status, info, alarms] = await Promise.all([
      api.getStatus(id),
      api.getInfo(id),
      api.getAlarms(id).catch((err) => {
        logger.warn('Alarms unavailable', err.message);
        return null;
      }),
    ]);

    const states = [];
    const add = (key, value) => {
      const number = value === null || value === undefined ? NaN : Number(value);
      if (Number.isFinite(number)) {
        states.push({ device_feature_external_id: ids.feature(key), state: number });
      }
    };
    add(FEATURE.OUTDOOR, status?.outdoorTemperature);
    if (status?.hasIndoorTempSensor !== false) {
      add(FEATURE.INDOOR, status?.indoorTemperature);
    }
    add(FEATURE.HOT_WATER, status?.hotWaterTemperature);
    add(FEATURE.HEATING_EFFECT, status?.heatingEffect);

    const online = info?.isOnline === true;
    add(FEATURE.ONLINE, online ? 1 : 0);

    const activeAlarms = (alarms ?? []).filter((event) => event.isActiveAlarm);
    if (alarms) {
      add(FEATURE.ALARM, activeAlarms.length > 0 ? 1 : 0);
    }
    if (states.length > 0) {
      await gladys.publishStates(states);
    }

    const before = lastSeen.get(id);
    lastSeen.set(id, { online, alarm: alarms ? activeAlarms.length > 0 : before?.alarm });
    if (before) {
      if (before.online && !online) {
        await gladys.publishSceneEvent(HEAT_PUMP_OFFLINE_TRIGGER, {
          device: ids.device,
          name: installation.name ?? id,
        });
      }
      if (alarms && !before.alarm && activeAlarms.length > 0) {
        await gladys.publishSceneEvent(ALARM_RAISED_TRIGGER, {
          device: ids.device,
          title: String(activeAlarms[0].eventTitle ?? 'alarm').slice(0, 200),
        });
      }
    }
  },

  async onSetValue(gladys, { api, installation, feature, value }) {
    if (!feature.external_id.endsWith(FEATURE.HOT_WATER_BOOST)) {
      throw new Error(`Feature ${feature.external_id} is read-only`);
    }
    await heatPump.setHotWaterBoost(api, installation, value === 1);
    // The pump confirms nothing: publish what the cloud accepted.
    await gladys.publishState(feature.external_id, value === 1 ? 1 : 0);
  },

  /** Switch the hot water boost; the register id is looked up by name. */
  async setHotWaterBoost(api, installation, enabled) {
    const id = String(installation.id);
    const registers = await api.getRegisterGroup(id, REG_GROUP_HOT_WATER);
    const boost = registers.find((register) => register.registerName === REG_HOT_WATER_BOOST);
    if (!boost || boost.isReadOnly) {
      throw new Error('This heat pump has no writable hot water boost');
    }
    await api.setRegister(id, boost.registerId, enabled ? 1 : 0);
  },
};

/** Forget the transition memory (tests). */
export function resetHeatPumpMemory() {
  lastSeen.clear();
}
