/**
 * Config plugin: RadioPrint permissions and features for the Android manifest.
 * Spec: .kiro/specs/radioprint/design.md §2.7
 */
const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSIONS = [
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.NEARBY_WIFI_DEVICES',
  'android.permission.BLUETOOTH_SCAN',
  'android.permission.BLUETOOTH_ADVERTISE',
  'android.permission.BLUETOOTH_CONNECT',
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.CHANGE_WIFI_STATE',
];

module.exports = function withRadioPrint(config) {
  return withAndroidManifest(config, (cfg) => {
    const m = cfg.modResults.manifest;
    m['uses-permission'] = m['uses-permission'] || [];
    for (const name of PERMISSIONS) {
      if (!m['uses-permission'].some((p) => p.$['android:name'] === name)) {
        m['uses-permission'].push({ $: { 'android:name': name } });
      }
    }
    m['uses-feature'] = m['uses-feature'] || [];
    for (const f of ['android.hardware.bluetooth_le', 'android.hardware.wifi', 'android.hardware.telephony']) {
      if (!m['uses-feature'].some((x) => x.$['android:name'] === f)) {
        m['uses-feature'].push({ $: { 'android:name': f, 'android:required': 'false' } });
      }
    }
    return cfg;
  });
};
module.exports.PERMISSIONS = PERMISSIONS;
