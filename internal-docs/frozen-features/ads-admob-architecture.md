# Google AdMob 広告機能 設計・再実装ノウハウアーカイブ

- **ステータス**: 凍結・アプリ本体から削除済み（2026-12-13）
- **アーカイブコード**:
  - [components/AdBanner.tsx](./archived-code/components/AdBanner.tsx) — 下部バナー広告コンポーネント（自己プロモーションへのフォールバック＆ErrorBoundary付き）
  - [src/config/adConfig.ts](./archived-code/src/config/adConfig.ts) — AdMob ユニットID設定＆テストID自動フォールバック
  - [src/config/adConfig.web.ts](./archived-code/src/config/adConfig.web.ts) — Web バンドル用スタブ
- **関連パッケージ**: `react-native-google-mobile-ads` (`16.3.3` 時点)

---

## 1. 全体構成と実装方式

```text
[アプリ起動] app/_layout.tsx
  └─ ベーシックプランのみ mobileAds().initialize() を実行
     ※ プレミアム / アーリーアダプターは初期化自体を実行しない

[常時バナー] app/(tabs)/_layout.tsx -> components/AdBanner.tsx
  ├─ ベーシックプランのみ表示 ({!isPremiumOrEarly && <AdBanner />})
  ├─ BannerAdSize.ANCHORED_ADAPTIVE_BANNER
  ├─ 読み込み失敗時（オフライン等）は 6秒ローテーションの Premium 自己プロモバナーへフォールバックし、30秒後に再試行
  └─ AdBannerErrorBoundary でネイティブ未搭載バイナリや描画エラー時のクラッシュを防止

[完了時リワードインタースティシャル] src/hooks/useWorkoutCompletion.ts -> components/workout-completion/WorkoutCompletionModals.tsx
  ├─ ベーシックプランのみ ad_skip_count (SQLite settings) をチェック
  ├─ skipCount > 0 なら 1 減算して広告をスキップ
  ├─ skipCount === 0 ならロード -> 1秒タイマー完了 -> 1.5秒プレビュー表示 -> show()
  ├─ requestNonPersonalizedAdsOnly: true を指定
  └─ 視聴完了時 (isEarnedReward): 30% で次回2回スキップ (lucky)、70% で次回1回スキップ
     スキップ/早期閉鎖時: 70% で 0回、20% で 1回、10% で 2回サイレント付与
```

---

## 2. 再実装時に必ず注意すべきノウハウ・ハマりどころ

### ① タブバーと Android ナビゲーションバーの重なり防止（SafeArea 調整）
- `AdBanner` は画面最下部に `52px + bannerPaddingBottom` で居座るため、バナー表示時と非表示時で `app/(tabs)/_layout.tsx` の `tabBarStyle` 高さ・下パディングを切り替えなければならない。
- **バナーあり（ベーシック）**: タブバー自体は `AdBanner` の上に乗るため `insets.bottom` をタブバーに加算しない（`baseHeight: Android 60 / iOS 64`, `paddingBottom: Android 8 / iOS 12`）。代わりに `AdBanner` 側で `bannerPaddingBottom = Platform.OS === 'android' ? Math.max(insets.bottom + 12, 32) : insets.bottom` を確保する。
- **バナーなし（プレミアム / 広告廃止時）**: タブバーが画面最下部に来るため、タブバー側に `Math.max(insets.bottom + 12, 32)`（Android）を加算する。

### ② EAS Update / Web バンドルの罠
- `react-native-google-mobile-ads` はネイティブ専用ライブラリのため、Web バンドル（`platform=all` のデフォルト `eas update`）を実行するとバンドルエラーになる。
- 再導入時は以下 2 点を徹底すること：
  1. `src/config/adConfig.web.ts` のような `.web.ts` スタブを用意する（あるいは `Platform.OS` でネイティブ専用にする）。
  2. `eas update` は必ず **`-p android` または `-p ios` を明示指定**して個別配信する。

### ③ 本番リリース前の ID 置換とデバッグアラート除去（最重要）
過去の凍結前に残っていた本番化チェック漏れポイント：
1. **`app.json` のプラグイン App ID 置換**:
   - `react-native-google-mobile-ads` プラグインの `androidAppId` / `iosAppId` に Google 公式テスト用 ID（`ca-app-pub-3940256099942544~3347511713` 等）が入っているとテスト広告専用になる。必ず AdMob 管理画面の実アプリ ID に置き換えること。
   - 変更後は **`npx expo prebuild --clean --platform android`** を行わないと `AndroidManifest.xml` の `com.google.android.gms.ads.APPLICATION_ID` が更新されない。
2. **`adConfig.ts` の本番ユニット ID 置換**:
   - `AD_CONFIG.production` の `androidBanner` / `iosBanner` / `androidRewardedInterstitial` / `iosRewardedInterstitial` を実ユニット ID に置換する（`xxxxxxxxxxxxxxxx` のままだと自動的に `TestIds` へフォールバックする）。
3. **エラー時のデバッグアラート禁止**:
   - `useWorkoutCompletion.ts` で `error` 発生時に `Alert.alert('AdMob Error (Debug)', ...)` を出していたが、本番ではユーザーに見せないよう `__DEV__` 限定またはログ出力のみにすること。

### ④ 課金・プライバシーポリシーとの整合
- **ベーシック限定原則**: プレミアムプラン（買い切り／プロモーション期限内）およびアーリーアダプターには広告の初期化（`mobileAds().initialize()`）・ロード・表示を一切行わない。
- **モーダル競合防止**: ワークアウト完了画面でリワードインタースティシャル広告を表示する間、`ClassUpModal` 等は `pathname === '/workout-completion'` で保留し、遷移後に表示していた。
- **ストア申告・ポリシー**: AdMob 再導入時は Google Play Console の「広告の有無」および「データセーフティ（広告ID等）」を更新し、`app/privacy-policy.tsx` と `docs/privacy-policy.html` へ AdMob 記載を戻すこと。

---

## 3. 再実装時の手順チェックリスト
1. `npm install react-native-google-mobile-ads` でパッケージを再導入し、`app.json` の `plugins` に実 App ID を追加する。
2. `archived-code/` から `AdBanner.tsx`、`adConfig.ts`、`adConfig.web.ts` を戻し、`adConfig.ts` に本番ユニット ID を設定する。
3. `app/_layout.tsx` でベーシックプランのみ `mobileAds().initialize()` を呼ぶようにし、`app/(tabs)/_layout.tsx` のタブバー余白・`<AdBanner />` 表示を戻す。
4. 必要に応じて `useWorkoutCompletion.ts` / `workout-completion.tsx` / `WorkoutCompletionModals.tsx` / `developer-menu.tsx` にリワード広告フローと `ad_skip_count` 管理を復帰させる（本番ではデバッグアラートを出さない）。
5. `ja.json` / `en.json`（Paywall 等）、`app/privacy-policy.tsx`、`docs/privacy-policy.html` を更新する。
6. `npx expo prebuild --clean --platform android` を実行し、ネイティブビルド（AAB/APK）を再生成する（新 SDK 導入のため OTA のみでは不可）。
