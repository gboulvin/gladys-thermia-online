# Thermia Online

Thermia-Wärmepumpe: Temperaturen, Warmwasser-Boost, Alarme.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Thermia Online** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und geben Sie E-Mail und Passwort Ihres Thermia-Online-Kontos (online.thermia.se) sowie das Aktualisierungsintervall ein (standardmäßig 300 s, mindestens eine Minute). Mit **Konto testen** prüfen Sie die Anmeldung. Die Integration liest die Cloud: Es ist kein lokaler Zugriff nötig.

## Verwendung

Öffnen Sie **Erkennung**: Jede Wärmepumpe des Kontos erscheint als Gerät mit Außen-, Innen-, Warmwasser- und Solltemperatur, einem Schalter **Warmwasser-Boost**, einem Status **Online** und einem Status **Aktiver Alarm**. Fügen Sie es Ihren Dashboards hinzu.

## Szenen und Dashboards

- Auslöser: **Alarm ausgelöst** (Variable `title`) und **Wärmepumpe offline**, bei Zustandsänderung gesendet.
- Aktionen: **Thermia-Daten aktualisieren** und **Warmwasser-Boost einstellen** (Wärmepumpe, ein oder aus).
- Widget **Wärmepumpe**: Live-Temperaturen, Boost-Button und Aktualisieren-Button.

## Hilfe

Fragen oder Probleme? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-thermia-online/issues).
