# TODO - System Settings -> Runtime Alert Thresholds wiring

- [ ] Inspect relevant backend files for where thresholds are hardcoded (backend/src/mqtt.ts) and how/if system_settings are accessed (currently none).
- [ ] Add backend helpers to load system_settings (speed_limit_kmh, breach_threshold_meters, proximity, route deviation, mqtt_broker_url, alert email recipients) into a runtime config object.
- [ ] Add backend API endpoints:
  - [ ] GET current system settings for a park
  - [ ] PUT/PATCH update settings for a park (admin/warden protected)
- [ ] Modify backend/src/mqtt.ts:
  - [ ] Replace hardcoded constants with values read from the runtime config
  - [ ] Ensure updates take effect immediately (either refresh config periodically or update in-memory on settings change)
  - [ ] Fix MQTT broker URL usage to use system_settings value.
- [ ] Modify frontend/src/pages/admin/SystemSettings.tsx:
  - [ ] On page load, fetch current settings via backend API
  - [ ] On Save Settings, persist settings via backend API
- [ ] Add minimal end-to-end validation (run backend + hit settings endpoint / run typecheck).

