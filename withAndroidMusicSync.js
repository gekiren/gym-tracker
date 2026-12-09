const { withAndroidManifest } = require('@expo/config-plugins');

const MUSIC_PLAYER_PACKAGE = 'com.antigravity.musicplayer';
const MUSIC_PLAYER_REMOTE_ACTION = 'com.antigravity.musicplayer.ACTION_REMOTE_COMMAND';
const MUSIC_PLAYER_SCHEME = 'antigravitymusic';
const ANDROID_ACTION_VIEW = 'android.intent.action.VIEW';

/**
 * Expo Config Plugin to inject <queries> entries into AndroidManifest.xml
 * for Android 11+ (API 30+) package visibility of com.antigravity.musicplayer,
 * its ACTION_REMOTE_COMMAND broadcast receiver, and antigravitymusic:// Deep Links.
 */
const withAndroidMusicSync = (config) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;

    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [];
    }

    if (manifest.queries.length === 0) {
      manifest.queries.push({});
    }

    const hasPackageQuery = manifest.queries.some(
      (q) =>
        Array.isArray(q.package) &&
        q.package.some((p) => p?.$ && p.$['android:name'] === MUSIC_PLAYER_PACKAGE)
    );

    if (!hasPackageQuery) {
      const targetQueries = manifest.queries[0];
      if (!Array.isArray(targetQueries.package)) {
        targetQueries.package = [];
      }
      targetQueries.package.push({
        $: { 'android:name': MUSIC_PLAYER_PACKAGE },
      });
    }

    const hasIntentQuery = manifest.queries.some(
      (q) =>
        Array.isArray(q.intent) &&
        q.intent.some(
          (intentObj) =>
            Array.isArray(intentObj.action) &&
            intentObj.action.some((a) => a?.$ && a.$['android:name'] === MUSIC_PLAYER_REMOTE_ACTION)
        )
    );

    if (!hasIntentQuery) {
      const targetQueries = manifest.queries[0];
      if (!Array.isArray(targetQueries.intent)) {
        targetQueries.intent = [];
      }
      targetQueries.intent.push({
        action: [
          {
            $: { 'android:name': MUSIC_PLAYER_REMOTE_ACTION },
          },
        ],
      });
    }

    const hasDeepLinkQuery = manifest.queries.some(
      (q) =>
        Array.isArray(q.intent) &&
        q.intent.some(
          (intentObj) =>
            Array.isArray(intentObj.action) &&
            intentObj.action.some((a) => a?.$ && a.$['android:name'] === ANDROID_ACTION_VIEW) &&
            Array.isArray(intentObj.data) &&
            intentObj.data.some((d) => d?.$ && d.$['android:scheme'] === MUSIC_PLAYER_SCHEME)
        )
    );

    if (!hasDeepLinkQuery) {
      const targetQueries = manifest.queries[0];
      if (!Array.isArray(targetQueries.intent)) {
        targetQueries.intent = [];
      }
      targetQueries.intent.push({
        action: [
          {
            $: { 'android:name': ANDROID_ACTION_VIEW },
          },
        ],
        data: [
          {
            $: { 'android:scheme': MUSIC_PLAYER_SCHEME },
          },
        ],
      });
    }

    return config;
  });
};

module.exports = withAndroidMusicSync;
