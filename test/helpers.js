// Shared fixtures: a fake Thermia cloud client, no network.
export const INSTALLATION = { id: 4242, name: 'House' };

export function fakeApi(overrides = {}) {
  const calls = { setRegister: [] };
  const api = {
    calls,
    async getInstallations() {
      return [INSTALLATION];
    },
    async getStatus() {
      return {
        outdoorTemperature: -2.5,
        indoorTemperature: 21.5,
        hasIndoorTempSensor: true,
        hotWaterTemperature: 48,
        heatingEffect: 35,
      };
    },
    async getInfo() {
      return { isOnline: true };
    },
    async getAlarms() {
      return [{ isActiveAlarm: false, eventTitle: 'old' }];
    },
    async getRegisterGroup() {
      return [{ registerId: 77, registerName: 'REG_HOT_WATER_BOOST', isReadOnly: false }];
    },
    async setRegister(id, registerId, value) {
      calls.setRegister.push({ id, registerId, value });
    },
    ...overrides,
  };
  return api;
}
