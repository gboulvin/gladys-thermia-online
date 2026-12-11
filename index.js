// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. Handlers are
// registered BEFORE connect(); the cloud work lives in src/.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { createThermiaClient } from './src/thermia.js';
import { createPoller, createRegistry } from './src/devices/index.js';
import { heatPump } from './src/devices/heatPump.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// Current configuration (hot-reloaded via onConfigUpdated) and cloud client.
let config = normalizeConfig();
let api = createThermiaClient(config);
const getApi = () => api;

const registry = createRegistry(getApi);
const pollDevice = createPoller(registry, getApi);

function applyConfig(raw) {
  config = normalizeConfig(raw);
  api = createThermiaClient(config);
  registry.forget();
}

const failedMessage = {
  en: 'Could not reach Thermia Online, check the account and the logs.',
  fr: 'Thermia Online est injoignable, vérifiez le compte et les logs.',
  de: 'Thermia Online nicht erreichbar, Konto und Logs prüfen.',
  es: 'No se pudo conectar con Thermia Online, revise la cuenta y los logs.',
};

// --- Discovery ---------------------------------------------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing discovered devices');
  await gladys.publishDiscoveredDevices(await registry.buildDiscoveredDevices(gladys));
});

// --- Command: the hot water boost switch -------------------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  const installation = await registry.findInstallation(gladys, device.external_id);
  if (!installation) {
    throw new Error(`Unknown heat pump ${device.external_id}`);
  }
  await heatPump.onSetValue(gladys, { api, installation, feature, value });
});

// --- Polling -----------------------------------------------------------------
gladys.onPoll(async (device) => {
  if (!(await pollDevice(gladys, device, config))) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest action: test the account ---------------------------------------
gladys.onAction('test_connection', async () => {
  const installations = await registry.installations({ force: true });
  return {
    en: `Connected: ${installations.length} heat pump(s) found.`,
    fr: `Connecté : ${installations.length} pompe(s) à chaleur trouvée(s).`,
    de: `Verbunden: ${installations.length} Wärmepumpe(n) gefunden.`,
    es: `Conectado: ${installations.length} bomba(s) de calor encontrada(s).`,
  };
});

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, registry, getApi }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, registry, getApi }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, registry, getApi }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  applyConfig(newConfig);
  await initialize();
});

async function initialize() {
  if (!config.email || !config.password) {
    await gladys.setConnectionStatus(false, {
      en: 'Enter your Thermia Online e-mail and password.',
      fr: 'Renseignez l’e-mail et le mot de passe Thermia Online.',
      de: 'E-Mail und Passwort von Thermia Online eingeben.',
      es: 'Introduzca el correo y la contraseña de Thermia Online.',
    });
    return;
  }
  try {
    await gladys.publishDiscoveredDevices(await registry.buildDiscoveredDevices(gladys));
    refreshWidgets(gladys);
    await gladys.setConnectionStatus(true);
  } catch (err) {
    // Never log the credentials: the message of our errors does not carry them.
    logger.error('Thermia Online initialization failed', err.message);
    await gladys.setConnectionStatus(false, failedMessage).catch(() => {});
  }
}

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    applyConfig(await gladys.getConfig());
    await initialize();
  } catch (err) {
    logger.error('Post-connection initialization failed', err.message);
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the Thermia Online integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
