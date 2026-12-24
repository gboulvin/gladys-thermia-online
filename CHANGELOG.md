# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-11

### Added

- Thermia Online cloud integration: one device per heat pump (outdoor, indoor, hot water and target temperatures, hot water boost switch, online and alarm flags).
- Scene triggers `alarm_raised` and `heat_pump_offline`, scene actions `refresh_data` and `set_hot_water_boost`, and the `heat_pump_status` dashboard widget.
- Configuration: account e-mail and password, refresh interval, and a "Test the account" button.
- Descriptions and texts in English, French, German and Spanish; cover image.

### Removed

- The template's demo devices and the Open-Meteo example.

[Unreleased]: https://github.com/gboulvin/gladys-thermia-online/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-thermia-online/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-thermia-online/releases/tag/v1.1.0
