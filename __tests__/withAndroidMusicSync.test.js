jest.mock('@expo/config-plugins', () => ({
  withAndroidManifest: jest.fn((config, callback) => callback(config)),
}));

const withAndroidMusicSync = require('../withAndroidMusicSync');

describe('withAndroidMusicSync Config Plugin', () => {
  test('injects <queries> package and intent into an empty manifest', () => {
    const config = {
      modResults: {
        manifest: {},
      },
    };

    const result = withAndroidMusicSync(config);
    const queries = result.modResults.manifest.queries;

    expect(Array.isArray(queries)).toBe(true);
    expect(queries.length).toBe(1);
    expect(queries[0].package).toEqual([
      { $: { 'android:name': 'com.antigravity.musicplayer' } },
    ]);
    expect(queries[0].intent).toEqual([
      {
        action: [
          { $: { 'android:name': 'com.antigravity.musicplayer.ACTION_REMOTE_COMMAND' } },
        ],
      },
      {
        action: [
          { $: { 'android:name': 'android.intent.action.VIEW' } },
        ],
        data: [
          { $: { 'android:scheme': 'antigravitymusic' } },
        ],
      },
    ]);
  });

  test('preserves existing <queries> entries such as Health Connect', () => {
    const config = {
      modResults: {
        manifest: {
          queries: [
            {
              package: [{ $: { 'android:name': 'com.google.android.apps.healthdata' } }],
            },
          ],
        },
      },
    };

    const result = withAndroidMusicSync(config);
    const queries = result.modResults.manifest.queries;

    expect(queries[0].package).toEqual([
      { $: { 'android:name': 'com.google.android.apps.healthdata' } },
      { $: { 'android:name': 'com.antigravity.musicplayer' } },
    ]);
    expect(queries[0].intent).toHaveLength(2);
  });

  test('is strictly idempotent when applied multiple times', () => {
    const config = {
      modResults: {
        manifest: {
          queries: [
            {
              package: [{ $: { 'android:name': 'com.antigravity.musicplayer' } }],
              intent: [
                {
                  action: [
                    { $: { 'android:name': 'com.antigravity.musicplayer.ACTION_REMOTE_COMMAND' } },
                  ],
                },
                {
                  action: [
                    { $: { 'android:name': 'android.intent.action.VIEW' } },
                  ],
                  data: [
                    { $: { 'android:scheme': 'antigravitymusic' } },
                  ],
                },
              ],
            },
          ],
        },
      },
    };

    const result1 = withAndroidMusicSync(config);
    const result2 = withAndroidMusicSync(result1);
    const queries = result2.modResults.manifest.queries;

    expect(queries).toHaveLength(1);
    expect(queries[0].package).toHaveLength(1);
    expect(queries[0].intent).toHaveLength(2);
  });

  test('adds antigravitymusic VIEW query while keeping other VIEW schemes intact', () => {
    const config = {
      modResults: {
        manifest: {
          queries: [
            {
              intent: [
                {
                  action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
                  data: [{ $: { 'android:scheme': 'https' } }],
                },
              ],
            },
          ],
        },
      },
    };

    const result = withAndroidMusicSync(config);
    const queries = result.modResults.manifest.queries;

    expect(queries[0].intent).toHaveLength(3);
    expect(
      queries[0].intent.some(
        (item) =>
          item.action?.[0]?.$?.['android:name'] === 'android.intent.action.VIEW' &&
          item.data?.[0]?.$?.['android:scheme'] === 'antigravitymusic'
      )
    ).toBe(true);
  });
});
