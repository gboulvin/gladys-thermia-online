// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`). The content is declarative: the core
// renders it with its own theme and translations. Device-bound tiles follow the
// published states live; the computed rows are served from the core cache until
// the TTL or a nudge (see refreshWidgets).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE } from './devices/heatPump.js';
import { refreshAll } from './devices/index.js';

const logger = createLogger({ name: 'widgets' });

export const HEAT_PUMP_WIDGET = 'heat_pump_status';

const ACTIONS = { REFRESH: 'refresh' };

// The widget stays short: the first installations only.
const MAX_INSTALLATIONS = 2;

const ONE_LINE = {
  en: 'No heat pump found',
  fr: 'Aucune pompe trouvée',
  de: 'Keine Wärmepumpe',
  es: 'Ninguna bomba',
};

export const WIDGETS = {
  [HEAT_PUMP_WIDGET]: {
    async get(gladys, { registry }) {
      logger.debug(`onWidgetGet <- ${HEAT_PUMP_WIDGET}`);
      let installations = [];
      try {
        installations = (await registry.installations()).slice(0, MAX_INSTALLATIONS);
      } catch (err) {
        logger.warn('Installations unavailable', err.message);
      }
      if (installations.length === 0) {
        return {
          ttl_seconds: 60,
          components: [
            {
              type: 'status',
              items: [
                {
                  label: {
                    en: 'Thermia Online',
                    fr: 'Thermia Online',
                    de: 'Thermia Online',
                    es: 'Thermia Online',
                  },
                  icon: 'alert-triangle',
                  value: ONE_LINE,
                  color: WIDGET_COLORS.WARNING,
                },
              ],
            },
          ],
        };
      }
      const components = [];
      for (const installation of installations) {
        const ids = gladys.externalIds('heat-pump', String(installation.id));
        const name = installation.name ?? String(installation.id);
        const tile = (key, label, icon) => ({
          type: 'value',
          label,
          icon,
          device_feature: ids.feature(key),
        });
        components.push(
          {
            type: 'status',
            items: [
              {
                label: name,
                icon: 'thermometer',
                value: {
                  en: 'Heat pump',
                  fr: 'Pompe à chaleur',
                  de: 'Wärmepumpe',
                  es: 'Bomba de calor',
                },
                color: WIDGET_COLORS.NEUTRAL,
              },
            ],
          },
          tile(
            FEATURE.OUTDOOR,
            { en: 'Outdoor', fr: 'Extérieur', de: 'Außen', es: 'Exterior' },
            'cloud',
          ),
          tile(
            FEATURE.INDOOR,
            { en: 'Indoor', fr: 'Intérieur', de: 'Innen', es: 'Interior' },
            'home',
          ),
          tile(
            FEATURE.HOT_WATER,
            { en: 'Hot water', fr: 'Eau chaude', de: 'Warmwasser', es: 'Agua caliente' },
            'droplet',
          ),
          {
            type: 'button',
            label: {
              en: 'Hot water boost',
              fr: 'Boost eau chaude',
              de: 'Warmwasser-Boost',
              es: 'Refuerzo agua caliente',
            },
            icon: 'zap',
            style: 'secondary',
            device_feature: ids.feature(FEATURE.HOT_WATER_BOOST),
            value: 1,
          },
        );
      }
      components.push({
        type: 'button',
        label: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: ACTIONS.REFRESH },
      });
      return { ttl_seconds: 300, components };
    },

    async action(gladys, { actionKey, registry, getApi }) {
      logger.info(`onWidgetAction <- ${HEAT_PUMP_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        await refreshAll(gladys, registry, () => getApi());
        return {
          en: 'Data refreshed.',
          fr: 'Données rafraîchies.',
          de: 'Daten aktualisiert.',
          es: 'Datos actualizados.',
        };
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
