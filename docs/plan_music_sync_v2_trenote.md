# Phase 2 実装計画：TreNote 側（`C:\TreNote`）音楽連携強化 v2

本ドキュメントは、TreNote × 音楽プレイヤー 連携強化（v2）における **TreNote 側（`C:\TreNote`）** の実装計画です。
**前提**: Phase 1（[handover_trenote_music_sync_v2_player.md](file:///C:/music_ws/player/docs/handover_trenote_music_sync_v2_player.md)）で音楽プレイヤー側の対応が完了した後に実装・実機検証を行います。
作業時は必ず [DEVELOPMENT_RULES.md](file:///C:/TreNote/DEVELOPMENT_RULES.md)（作業ブランチ、`npx tsc --noEmit`、Zustand ストア分離と個別セレクター、SQLite デッドロック防止、ビルドルート確認）を遵守してください。

---

## 1. 実装目標（Phase 2）
1. **再生状態のリアルタイム受信 ＆ 起動時照会**: 音楽プレイヤーの `ACTION_PLAYBACK_STATE` ブロードキャストを受信し、`get_state`（Cold 起動なし）で画面復帰時の曲名・再生状態も取得。
2. **ワークアウト上部ボタンの曲名マーキー表示 ＆ 一時停止／再開トグル**:
   - 曲情報あり：曲名（枠を超える場合のみ数秒おきに自動横スクロール）＋ `⏸`/`▶` アイコンを表示し、タップで **`toggle`**。
   - 曲情報なし：選択中プレイリスト名を表示し、タップで **`play_playlist`**。
3. **モーダル内の現在再生中表示 ＆ Deep Link 遷移**:
   - 「再生コントロール」カード上部に現在の曲名・アーティスト・状態を表示。
   - プレイリスト一覧見出し横に「音楽アプリで開く」（`antigravitymusic://playlists`）、各プレイリスト行に個別遷移アイコン（`antigravitymusic://playlists?id=<encodedId>`）を追加。

---

## 2. ファイル別 変更計画

### 2.1 `withAndroidMusicSync.js`
- `<queries>` の `intent` 配列に Deep Link 用クエリを冪等に追加：
  ```xml
  <intent>
    <action android:name="android.intent.action.VIEW" />
    <data android:scheme="antigravitymusic" />
  </intent>
  ```

### 2.2 `modules/music-player-bridge/android/src/main/java/expo/modules/musicplayerbridge/MusicPlayerBridgeModule.kt`
1. **定数追加**:
   - `ACTION_PLAYBACK_STATE = "com.antigravity.musicplayer.ACTION_PLAYBACK_STATE"`
   - `GET_STATE_TIMEOUT_MS = 1500L`
2. **イベント定義 ＆ 動的 BroadcastReceiver 管理**:
   - `Events("onPlaybackStateChanged")` を定義。
   - `OnCreate` で `ContextCompat.registerReceiver(appCtx, playbackStateReceiver, IntentFilter(ACTION_PLAYBACK_STATE), ContextCompat.RECEIVER_EXPORTED)` を登録し、`OnDestroy` で確実に `unregisterReceiver` する。
   - 受信時に `{ hasTrack, title, artist, isPlaying, timestamp }` を `sendEvent("onPlaybackStateChanged", ...)` で JS へ通知する。
3. **Cold 起動なし状態照会 `AsyncFunction("getPlaybackState")`**:
   - パッケージ未インストール時は `{ hasTrack: false, title: "", artist: "", isPlaying: false, timestamp: 0 }` を返却。
   - `command = "get_state"` の Ordered Broadcast を送信（タイムアウト 1500ms）。
   - `resultCode == Activity.RESULT_OK` なら `getResultExtras(false)` から `{ hasTrack, title, artist, isPlaying, timestamp }` を取り出して返却。
   - `resultCode != Activity.RESULT_OK` またはタイムアウト時は **Cold 起動を行わず** `{ hasTrack: false, title: "", artist: "", isPlaying: false, timestamp: 0 }` を返却。

### 2.3 `modules/music-player-bridge/index.ts`
- 型定義 `MusicPlaybackState`（`hasTrack`, `title`, `artist`, `isPlaying`, `timestamp`）を追加。
- `getMusicPlaybackState(): Promise<MusicPlaybackState>`（未対応環境では `hasTrack: false` を安全返却）。
- `addMusicPlaybackStateListener(listener: (state: MusicPlaybackState) => void): { remove: () => void }`（`nativeBridge.addListener` を `try/catch` で保護）。

### 2.4 `src/store/musicSyncStore.ts`
- ステート追加: `nowPlaying: MusicPlaybackState | null`
- アクション追加:
  - `setNowPlaying(state: MusicPlaybackState | null)`
  - `refreshPlaybackState()`: `getMusicPlaybackState()` を呼び出して `nowPlaying` を更新。
  - `handleQuickButtonPress()`:
    - `nowPlaying?.hasTrack` が `true` なら `sendControlCommand('toggle')` を実行し、成功時に楽観的更新で `isPlaying` を反転（直後にブロードキャストでも確定同期）。
    - それ以外は `playSelectedPlaylist()` を実行。

### 2.5 `components/active-workout/MarqueeText.tsx`（新規作成）
- `onLayout` で枠幅（`containerWidth`）とテキスト幅（`textWidth`）を計測。
- `textWidth <= containerWidth` の場合は通常の静止テキストとして描画。
- 枠幅を超える場合のみ `Animated.Value`（`useNativeDriver: true`）で「3秒静止 → ゆっくり左へスクロール（距離に応じた一定速度） → 末尾で 1.5秒静止 → 先頭へ戻る」をループ。
- テキスト文字列やレイアウトが変わった際はアニメーションをリセットして再計算する。

### 2.6 `components/active-workout/MusicQuickControl.tsx`
- 個別セレクターで `nowPlaying`, `handleQuickButtonPress` を購読。
- `hasActiveTrack = Boolean(nowPlaying?.hasTrack && nowPlaying.title)` により表示と動作を分岐：
  - `hasActiveTrack === true`:
    - アイコン：`nowPlaying?.isPlaying ? 'pause' : 'play'`
    - ラベル：`<MarqueeText text={nowPlaying.title} ... />`
    - タップ：`handleQuickButtonPress()`（`toggle`）
  - `hasActiveTrack === false`:
    - アイコン：`'musical-notes'`
    - ラベル：選択中プレイリスト名（`resolvePlaylistDisplayName`）＋シャッフルアイコン
    - タップ：`handleQuickButtonPress()`（`play_playlist`）

### 2.7 `components/active-workout/MusicPlaylistModal.tsx`
- **再生コントロールカード上部**:
  - `nowPlaying?.hasTrack && nowPlaying.title` がある場合は、再生状態バッジ（再生中 / 一時停止中）＋曲名＋アーティスト名を表示。ない場合は「停止中 / 未再生」案内を表示。
- **Deep Link 遷移機能**:
  - プレイリスト一覧ヘッダー横に「音楽アプリで開く」ボタン（`antigravitymusic://playlists`）。
  - 各プレイリスト行の右側に小さな外部遷移ボタン（`open-outline`、`antigravitymusic://playlists?id=${encodeURIComponent(item.id)}`）。
  - `Linking.openURL(...)` で開き、失敗時は案内アラートを表示。

### 2.8 `app/active-workout.tsx`
- マウント時に `useMusicSyncStore.getState().refreshPlaybackState()` を実行。
- `addMusicPlaybackStateListener` でリアルタイム状態変化を購読し、アンマウント時に解除。
- `AppState` が `'active'` に復帰した際にも `refreshPlaybackState()` を再実行。

### 2.9 `src/i18n/locales/ja.json` ＆ `en.json`
- `ui.music_sync` へ以下キーを追加：
  - `now_playing_label`, `paused_label`, `no_track_playing`, `open_music_app`, `open_playlist_in_app_a11y`, `alert_deeplink_error_title`, `alert_deeplink_error_body`, `quick_toggle_a11y`

### 2.10 ユニットテスト追加
- `__tests__/withAndroidMusicSync.test.js`: `VIEW` + `antigravitymusic` スキームの `<queries>` 注入および冪等性をテスト。
- `__tests__/musicSyncService.test.ts`: `nowPlaying` の有無に応じた `handleQuickButtonPress()` の `toggle` / `play_playlist` 分岐テストを追加。

---

## 3. Phase 2 検証・ビルド手順
1. `npx tsc --noEmit`（エラー 0 件）
2. `npx jest`（新規テスト含むパス確認）
3. `npx expo-modules-autolinking search --platform android --json`
4. ネイティブ変更を含むため、ユーザーにビルドルート・対象環境を確認した上でネイティブビルド＋実機検証を実施し、その後 `otaUpdateConfig.ts` 更新・ステージング配信・本番マージへ進む。
