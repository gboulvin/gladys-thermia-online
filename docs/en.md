# Thermia Online

Thermia heat pump: temperatures, hot water boost, alarms.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Thermia Online** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and enter the e-mail and password of your Thermia Online account (online.thermia.se), then the refresh interval (300 s by default, one minute minimum). Use **Test the account** to check the login. The integration reads the cloud: no local access is needed.

## Usage

Open **Discovery**: each heat pump of the account appears as one device with the outdoor, indoor, hot water and target temperatures, a **Hot water boost** switch, an **Online** flag and an **Active alarm** flag. Add it to your dashboards.

## Scenes and dashboards

- Triggers: **Alarm raised** (variable `title`) and **Heat pump offline**, fired when the state changes.
- Actions: **Refresh Thermia data** and **Set hot water boost** (heat pump, on or off).
- Widget **Heat pump**: live temperatures, a boost button and a refresh button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-thermia-online/issues).
