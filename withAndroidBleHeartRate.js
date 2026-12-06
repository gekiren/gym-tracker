const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Expo Config Plugin to inject Android BLE permissions and feature declarations
 * for reading real-time heart rate from BLE heart rate monitors (e.g. Google Fitbit Air).
 */
const withAndroidBleHeartRate = (config) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;

    if (!Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = [];
    }

    const permissions = manifest['uses-permission'];

    const ensurePermission = (name, extraAttrs = {}) => {
      const existing = permissions.find((p) => p.$ && p.$['android:name'] === name);
      if (existing) {
        Object.assign(existing.$, extraAttrs);
      } else {
        permissions.push({
          $: {
            'android:name': name,
            ...extraAttrs,
          },
        });
      }
    };

    // Android 12+ (API 31+) BLE permissions (neverForLocation avoids forcing location prompt)
    ensurePermission('android.permission.BLUETOOTH_SCAN', {
      'android:usesPermissionFlags': 'neverForLocation',
    });
    ensurePermission('android.permission.BLUETOOTH_CONNECT');

    // Legacy BLE / Location permissions capped at Android 11 (API 30)
    ensurePermission('android.permission.BLUETOOTH', {
      'android:maxSdkVersion': '30',
    });
    ensurePermission('android.permission.BLUETOOTH_ADMIN', {
      'android:maxSdkVersion': '30',
    });
    ensurePermission('android.permission.ACCESS_FINE_LOCATION', {
      'android:maxSdkVersion': '30',
    });

    // Declare BLE hardware feature as optional so devices without BLE are not excluded on Play Store
    if (!Array.isArray(manifest['uses-feature'])) {
      manifest['uses-feature'] = [];
    }
    const features = manifest['uses-feature'];
    const bleFeature = features.find(
      (f) => f.$ && f.$['android:name'] === 'android.hardware.bluetooth_le'
    );
    if (bleFeature) {
      bleFeature.$['android:required'] = 'false';
    } else {
      features.push({
        $: {
          'android:name': 'android.hardware.bluetooth_le',
          'android:required': 'false',
        },
      });
    }

    return config;
  });
};

module.exports = withAndroidBleHeartRate;
