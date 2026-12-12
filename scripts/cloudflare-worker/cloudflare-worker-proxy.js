/**
 * Cloudflare Worker Proxy for Gemini & Gemma 4 & Multi-Model Fallback
 * (gym-tracker AI Coach & Nutrition Vision Analysis - Plan B / v1.9.0)
 *
 * ENDPOINTS SUPPORTED:
 * - /api/chat : Fitness AI Coach text chat (Gemini / Gemma 4 / DeepSeek)
 * - /api/nutrition-image : Image-based nutrition analysis (returns structured JSON)
 * - /api/nutrition : Text-based nutrition analysis (returns structured JSON)
 * - /api/account/sync : Common Google account auth & entitlement sync
 * - /api/music/playlists : Music player playlist catalog upsert, list & delete_all
 * - GET /privacy/music-player : Music player privacy policy HTML
 * - GET /account-deletion/music-player : Music player data deletion guide HTML
 */

function renderMusicPlayerLegalHtml(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} - 音楽プレイヤー</title>
  <style>
    :root {
      --bg: #121212;
      --surface: #1e1e1e;
      --text: #f2f2f2;
      --muted: #b3b3b3;
      --accent: #1db954;
      --border: #333333;
    }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans JP", sans-serif;
      line-height: 1.7;
    }
    main {
      max-width: 760px;
      margin: 0 auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 28px 24px;
    }
    h1 {
      margin-top: 0;
      font-size: 1.55rem;
      border-bottom: 1px solid var(--border);
      padding-bottom: 12px;
    }
    h2 {
      margin-top: 26px;
      font-size: 1.15rem;
      color: var(--accent);
    }
    h3 {
      margin-top: 18px;
      font-size: 1rem;
    }
    p, li { color: var(--text); }
    .meta { color: var(--muted); font-size: 0.9rem; }
    .note {
      background: #252525;
      border-left: 4px solid var(--accent);
      padding: 12px 16px;
      border-radius: 6px;
      margin: 16px 0;
      color: var(--muted);
    }
    a { color: var(--accent); }
    code {
      background: #282828;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 0.9em;
    }
  </style>
</head>
<body>
  <main>${bodyHtml}</main>
</body>
</html>`;
}

function getMusicPlayerPrivacyHtml() {
  return renderMusicPlayerLegalHtml(
    "プライバシーポリシー",
    `
    <h1>音楽プレイヤー プライバシーポリシー</h1>
    <p class="meta">最終更新日: 2026年12月11日 / パッケージ名: <code>com.antigravity.musicplayer</code></p>
    <p>本プライバシーポリシーは、gekirennomad（以下「開発者」）が提供する Android アプリ「音楽プレイヤー」（以下「本アプリ」）における利用者情報の取り扱いを定めるものです。</p>

    <h2>1. 取得・送信する情報と利用目的</h2>
    <p>本アプリは端末内のローカル音声ファイルをオフラインで再生する音楽プレイヤーであり、基本機能はアカウント連携なしでご利用いただけます。</p>

    <h3>(1) 端末内にのみ保存される情報（外部送信なし）</h3>
    <ul>
      <li>端末内の音声ファイル情報（ファイル名、タイトル、アーティスト名、再生時間、フォルダ情報等）</li>
      <li>プレイリストの曲構成、お気に入り、再生履歴、再生回数、タグ上書き設定</li>
      <li>イコライザー設定、スリープタイマー設定、起動時設定、一時キャッシュ</li>
    </ul>

    <h3>(2) Google アカウント連携（TreNote 連携機能・任意）時に送信される情報</h3>
    <p>利用者が任意で Google アカウントでログインした場合に限り、連携アプリ（TreNote）とプレイリスト一覧を同期するため、HTTPS 暗号化通信により開発者サーバー（<code>https://gym-tracker-ai-proxy.toshi-diyil.workers.dev</code>）へ以下を送信・保存します。</p>
    <ul>
      <li>Google ID トークンから検証されるユーザー識別子、メールアドレス、表示名、プロフィール画像 URL</li>
      <li>プレイリストメタデータ（プレイリスト ID、プレイリスト名、種別、曲数、更新日時）<br />※音声ファイル本体や各楽曲のファイルパス・ファイル名等は送信しません。</li>
    </ul>

    <h3>(3) アプリ更新配信・第三者 SDK</h3>
    <p>本アプリは OTA 更新確認のため Expo Updates（<code>https://u.expo.dev</code>）を使用します。広告 SDK、行動追跡 SDK、クラッシュ解析 SDK は組み込んでいません。</p>

    <h2>2. 端末権限の利用目的</h2>
    <ul>
      <li><strong>音声ファイルの読み取り</strong>: 端末内の MP3 等の音声ファイルを検出・再生するため。</li>
      <li><strong>通知表示・フォアグラウンド再生</strong>: バックグラウンド継続再生と通知メディアコントロールのため。</li>
      <li><strong>オーディオ設定変更</strong>: イコライザーおよびバスブースト機能を提供するため。</li>
    </ul>

    <h2>3. 第三者提供について</h2>
    <p>法令に基づく場合を除き、取得した個人情報を第三者へ販売・提供・共有しません。連携データは開発者の連携アプリ「TreNote」との同期機能にのみ利用します。</p>

    <h2>4. データの保管期間と削除方法</h2>
    <ul>
      <li><strong>アプリ内からの削除</strong>: 設定 ＞「TreNote連携（プレイリスト同期）」＞「クラウド同期データを削除」</li>
      <li><strong>Web からの削除案内</strong>: <a href="https://gym-tracker-ai-proxy.toshi-diyil.workers.dev/account-deletion/music-player">アカウント連携データの削除案内ページ</a></li>
    </ul>

    <h2>5. お問い合わせ窓口</h2>
    <p>開発者名: gekirennomad<br />連絡先メールアドレス: <a href="mailto:trenotesupport@gmail.com">trenotesupport@gmail.com</a></p>
    `
  );
}

function getMusicPlayerDeletionHtml() {
  return renderMusicPlayerLegalHtml(
    "アカウント連携データの削除案内",
    `
    <h1>アカウント連携データの削除案内</h1>
    <p>対象アプリ: <strong>音楽プレイヤー</strong>（<code>com.antigravity.musicplayer</code>） / 開発者: gekirennomad</p>

    <h2>1. 削除されるデータと保持されるデータ</h2>
    <ul>
      <li><strong>削除されるデータ</strong>: サーバー上に保存された音楽プレイヤーのプレイリストメタデータ一覧（ID・プレイリスト名・種別・曲数・更新日時）および <code>music_player</code> 連携情報。</li>
      <li><strong>削除されないデータ</strong>: 端末内の音声ファイル・ローカルプレイリスト、および連携アプリ「TreNote」のトレーニング記録。</li>
    </ul>

    <h2>2. アプリ内でのデータ削除手順</h2>
    <ol>
      <li>音楽プレイヤーアプリ内の <strong>「設定」</strong> タブを開きます。</li>
      <li><strong>「TreNote連携（プレイリスト同期）」</strong> にある <strong>「クラウド同期データを削除」</strong> をタップします。</li>
      <li>確認ダイアログで <strong>「削除する」</strong> を選択すると、サーバー上の同期データが削除されます。</li>
    </ol>
    <div class="note">※「解除」ボタンは端末からのサインアウトのみを行います。サーバー上のデータ削除を行う場合は「クラウド同期データを削除」を選択してください。</div>

    <h2>3. アプリをアンインストール後の削除リクエスト</h2>
    <p>アプリを削除済みの場合やアプリ内から操作できない場合は、下記メールアドレスまでご連絡ください。本人確認のうえ、原則 7 営業日以内に対象データを削除いたします。</p>
    <ul>
      <li><strong>宛先</strong>: <a href="mailto:trenotesupport@gmail.com?subject=%E3%80%90%E9%9F%B3%E6%A5%BD%E3%83%97%E3%83%AC%E3%82%A4%E3%83%A4%E3%83%BC%E3%80%91%E9%80%A3%E6%90%BA%E3%83%87%E3%83%BC%E3%82%BF%E5%89%8A%E9%99%A4%E3%83%AA%E3%82%AF%E3%82%A8%E3%82%B9%E3%83%88">trenotesupport@gmail.com</a></li>
      <li><strong>件名</strong>: 【音楽プレイヤー】連携データ削除リクエスト</li>
      <li><strong>記載事項</strong>: 連携していた Google アカウントのメールアドレス、および削除範囲（音楽プレイヤー同期データのみ 等）</li>
    </ul>
    `
  );
}

/**
 * タイムアウト付き fetch ヘルパー
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return response;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError' || err.message?.includes('aborted')) {
      const timeoutErr = new Error(`Request timed out after ${timeoutMs}ms`);
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  }
}

export default {
  async fetch(request, env, ctx) {
    // 1. Handle CORS Preflight Options
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    const url = new URL(request.url);
    const normalizedPath = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "GET" && normalizedPath === "/privacy/music-player") {
      return new Response(getMusicPlayerPrivacyHtml(), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if (request.method === "GET" && normalizedPath === "/account-deletion/music-player") {
      return new Response(getMusicPlayerDeletionHtml(), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    // 1.5. List available models endpoint (GET /api/models)
    if (request.method === "GET" && url.pathname.endsWith("/models")) {
      if (!env.GEMINI_API_KEY) {
        return new Response(JSON.stringify({ error: "GEMINI_API_KEY is not configured" }), {
          status: 500,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }
      try {
        const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${env.GEMINI_API_KEY}`;
        const listRes = await fetch(listUrl);
        const listData = await listRes.json();
        return new Response(JSON.stringify(listData, null, 2), {
          status: listRes.status,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), {
          status: 500,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), {
        status: 405,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    try {
      const isNutritionImageEndpoint = url.pathname.endsWith("/nutrition-image");
      const isNutritionTextEndpoint = url.pathname.endsWith("/nutrition");
      const isAccountSyncEndpoint = url.pathname.endsWith("/account/sync");
      const isMusicPlaylistsEndpoint = url.pathname.endsWith("/music/playlists");

      // 2. Parse Incoming Payload
      const payload = await request.json();

      // ─── 0. 共通Googleアカウント認証・ステータス同期 (/api/account/sync) ───
      if (isAccountSyncEndpoint) {
        const { idToken, appId = "trenote", localStatus = {} } = payload;
        if (!idToken) {
          return new Response(JSON.stringify({ success: false, error: "Missing idToken" }), {
            status: 400,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        const expectedClientId = env.GOOGLE_WEB_CLIENT_ID || "964579885772-vj0lkavaarut3ulbli9g2m50igc8kr5c.apps.googleusercontent.com";
        const verifyUrl = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
        const verifyRes = await fetchWithTimeout(verifyUrl, { method: "GET" }, 6000);

        if (!verifyRes.ok) {
          return new Response(JSON.stringify({ success: false, error: "Invalid Google ID Token" }), {
            status: 401,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        const tokenInfo = await verifyRes.json();
        if (!tokenInfo.sub || (expectedClientId && tokenInfo.aud !== expectedClientId)) {
          return new Response(JSON.stringify({ success: false, error: "Token audience mismatch" }), {
            status: 401,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        const userProfile = {
          id: tokenInfo.sub,
          email: tokenInfo.email || "",
          name: tokenInfo.name || tokenInfo.given_name || null,
          photoUrl: tokenInfo.picture || null,
        };

        const nowIso = new Date().toISOString();
        const kvStore = env.USER_ACCOUNT_KV || env.AI_LIMIT_KV;
        const kvKey = `user_account:${tokenInfo.sub}`;

        let accountRecord = {
          userId: tokenInfo.sub,
          email: userProfile.email,
          displayName: userProfile.name,
          photoUrl: userProfile.photoUrl,
          createdAt: nowIso,
          updatedAt: nowIso,
          isGlobalVip: false,
          apps: {}
        };

        if (kvStore) {
          try {
            const rawExisting = await kvStore.get(kvKey);
            if (rawExisting) {
              const parsed = JSON.parse(rawExisting);
              accountRecord = {
                ...accountRecord,
                ...parsed,
                email: userProfile.email || parsed.email,
                displayName: userProfile.name || parsed.displayName,
                photoUrl: userProfile.photoUrl || parsed.photoUrl,
                updatedAt: nowIso,
                apps: parsed.apps || {}
              };
            }
          } catch (kvErr) {
            console.error("Failed to read account KV:", kvErr);
          }
        }

        const remoteAppStatus = accountRecord.apps[appId] || {};
        const isEarlyAdopter = Boolean(localStatus.isEarlyAdopter || remoteAppStatus.isEarlyAdopter);

        let premiumUntil = "";
        const localUntil = localStatus.premiumUntil || "";
        const remoteUntil = remoteAppStatus.premiumUntil || "";

        if (accountRecord.isGlobalVip || localUntil === "perpetual" || remoteUntil === "perpetual") {
          premiumUntil = "perpetual";
        } else {
          const localTime = localUntil ? Date.parse(localUntil) : NaN;
          const remoteTime = remoteUntil ? Date.parse(remoteUntil) : NaN;
          const validLocal = !isNaN(localTime) ? localTime : 0;
          const validRemote = !isNaN(remoteTime) ? remoteTime : 0;
          if (validLocal > 0 && validLocal >= validRemote) {
            premiumUntil = localUntil;
          } else if (validRemote > 0) {
            premiumUntil = remoteUntil;
          }
        }

        const isEntitled = isEarlyAdopter || premiumUntil === "perpetual" || (premiumUntil !== "" && Date.parse(premiumUntil) > Date.now());
        const aiTokensBalance = Math.max(
          Number(localStatus.aiTokensBalance) || 0,
          Number(remoteAppStatus.aiTokensBalance) || 0,
          isEntitled ? 20 : 0
        );

        const mergedAppStatus = {
          isEarlyAdopter,
          premiumUntil,
          aiTokensBalance,
          updatedAt: nowIso
        };

        accountRecord.apps[appId] = mergedAppStatus;

        if (kvStore) {
          try {
            await kvStore.put(kvKey, JSON.stringify(accountRecord));
          } catch (kvPutErr) {
            console.error("Failed to write account KV:", kvPutErr);
          }
        }

        return new Response(JSON.stringify({
          success: true,
          user: userProfile,
          appStatus: mergedAppStatus,
          isGlobalVip: Boolean(accountRecord.isGlobalVip)
        }), {
          status: 200,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }

      // ─── 0.5. 音楽プレイヤー プレイリスト同期 (/api/music/playlists) ───
      if (isMusicPlaylistsEndpoint) {
        const { idToken, action = "list", appId = "music_player", playlists = [] } = payload;
        if (!idToken) {
          return new Response(JSON.stringify({ success: false, error: "Missing idToken" }), {
            status: 400,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        if (action !== "upsert" && action !== "list" && action !== "delete_all") {
          return new Response(JSON.stringify({ success: false, error: "Invalid action" }), {
            status: 400,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        const expectedClientId =
          env.GOOGLE_WEB_CLIENT_ID ||
          "964579885772-vj0lkavaarut3ulbli9g2m50igc8kr5c.apps.googleusercontent.com";
        const verifyUrl = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
        const verifyRes = await fetchWithTimeout(verifyUrl, { method: "GET" }, 6000);

        if (!verifyRes.ok) {
          return new Response(JSON.stringify({ success: false, error: "Invalid Google ID Token" }), {
            status: 401,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        const tokenInfo = await verifyRes.json();
        if (!tokenInfo.sub || (expectedClientId && tokenInfo.aud !== expectedClientId)) {
          return new Response(JSON.stringify({ success: false, error: "Token audience mismatch" }), {
            status: 401,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        const kvStore = env.USER_ACCOUNT_KV || env.AI_LIMIT_KV;
        if (!kvStore) {
          return new Response(JSON.stringify({ success: false, error: "KV store not bound" }), {
            status: 500,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }

        const kvKey = `music_playlists:${tokenInfo.sub}`;

        if (action === "delete_all") {
          if (appId !== "music_player") {
            return new Response(JSON.stringify({ success: false, error: "Unsupported appId" }), {
              status: 400,
              headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
            });
          }

          await kvStore.delete(kvKey);

          const accountKey = `user_account:${tokenInfo.sub}`;
          try {
            const rawAccount = await kvStore.get(accountKey);
            if (rawAccount) {
              const parsedAccount = JSON.parse(rawAccount);
              if (
                parsedAccount &&
                typeof parsedAccount === "object" &&
                parsedAccount.apps &&
                typeof parsedAccount.apps === "object" &&
                Object.prototype.hasOwnProperty.call(parsedAccount.apps, "music_player")
              ) {
                delete parsedAccount.apps.music_player;
                parsedAccount.updatedAt = new Date().toISOString();
                await kvStore.put(accountKey, JSON.stringify(parsedAccount));
              }
            }
          } catch (accountErr) {
            console.error("Failed to remove music_player link from account KV:", accountErr);
          }

          return new Response(
            JSON.stringify({ success: true, deletedAppId: "music_player" }),
            {
              status: 200,
              headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
            }
          );
        }

        if (action === "upsert") {
          const sanitized = Array.isArray(playlists)
            ? playlists
                .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
                .slice(0, 100)
                .map((p) => ({
                  id: String(p.id).slice(0, 128),
                  name: String(p.name).slice(0, 120),
                  type: p.type === "builtin" || p.type === "folder" ? p.type : "custom",
                  trackCount: Math.max(0, Number(p.trackCount) || 0),
                  updatedAt: Number(p.updatedAt) || Date.now(),
                }))
            : [];

          const record = {
            userId: tokenInfo.sub,
            updatedAt: new Date().toISOString(),
            playlists: sanitized,
          };

          await kvStore.put(kvKey, JSON.stringify(record));
          return new Response(
            JSON.stringify({ success: true, count: sanitized.length, updatedAt: record.updatedAt }),
            {
              status: 200,
              headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
            }
          );
        }

        // action === "list"
        const raw = await kvStore.get(kvKey);
        let parsed = { playlists: [], updatedAt: null };
        if (raw) {
          try {
            parsed = JSON.parse(raw);
          } catch (parseErr) {
            console.error("Failed to parse music playlists KV:", parseErr);
          }
        }

        return new Response(
          JSON.stringify({
            success: true,
            playlists: Array.isArray(parsed?.playlists) ? parsed.playlists : [],
            updatedAt: parsed?.updatedAt || null,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          }
        );
      }
      const { message, image, imageBase64, textInput, workout_history, user_weight, weight_unit, language, ocrHintText, userMemo } = payload;
      const rawImageData = image || imageBase64;
      const reqPreferredModel = payload.preferredModel || payload.preferred_model || '';

      // 3. Security check: Protect from empty or invalid requests
      if (!message && !textInput && !rawImageData) {
        return new Response(JSON.stringify({ success: false, error: "Missing required fields" }), {
          status: 400,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }

      // 4. Rate Limiting Enforcer (1,400 global requests/day)
      const today = new Date().toISOString().slice(0, 10);
      let dailyCount = 0;
      if (env.AI_LIMIT_KV) {
        const countStr = await env.AI_LIMIT_KV.get(today);
        dailyCount = countStr ? parseInt(countStr, 10) : 0;
        
        if (dailyCount >= 1400) {
          return new Response(JSON.stringify({
            success: false,
            reply: "サーバーの1日あたりの利用制限（1,400回）に達しました。明日またお試しください。"
          }), {
            status: 429,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }
      }

      // 5. Native Blocking Guardrail (Out of scope keyword check)
      const isEnglish = (language && language.toLowerCase().startsWith("en")) || 
                        (request.headers.get("Accept-Language") || "").toLowerCase().startsWith("en");

      const outOfScopeKeywords = [
        "不動産", "マンション", "アパート", "投資", "株式", "投資信託", "暗号資産", "仮想通貨",
        "FX", "競馬", "競輪", "ギャンブル", "風俗", "アダルト", "恋愛", "出会い", "転職", "求人",
        "real estate", "crypto", "stock investment", "dating", "casino", "gambling"
      ];

      const checkText = `${message || ''} ${textInput || ''} ${userMemo || ''}`.toLowerCase();
      const isOutOfScope = outOfScopeKeywords.some(keyword => checkText.includes(keyword));

      if (isOutOfScope) {
        const blockMessage = isEnglish
          ? "I apologize, but I am a dedicated fitness and nutrition coach. I cannot help with topics unrelated to health."
          : "申し訳ありませんが、私は筋トレとフィットネスの専門コーチです。不動産、投資、金融など、トレーニングや身体づくりに関係のないトピックについてはお答えできません。";

        return new Response(JSON.stringify({ success: true, reply: blockMessage }), {
          status: 200,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }

      // 6. Verify API Keys
      if (!env.GEMINI_API_KEY && !env.DEEPSEEK_API_KEY) {
        return new Response(JSON.stringify({ success: false, error: "AI Service misconfigured" }), {
          status: 500,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }

      // ─── A. 画像栄養解析処理 (/api/nutrition-image または 画像添付時) ───
      if (isNutritionImageEndpoint || (rawImageData && !url.pathname.endsWith("/chat"))) {
        // 改行コード (\r, \n) や空白文字を自動削除してクレンジング
        const cleanImageData = rawImageData.replace(/[\r\n\s]/g, "");
        let mimeType = "image/jpeg";
        let base64Content = cleanImageData;

        if (cleanImageData.includes(";base64,")) {
          const parts = cleanImageData.split(";base64,");
          if (parts[0].startsWith("data:")) {
            mimeType = parts[0].replace("data:", "") || "image/jpeg";
          }
          base64Content = parts[1] || parts[0];
        } else if (cleanImageData.startsWith("data:")) {
          const parts = cleanImageData.split(",");
          base64Content = parts[1] || parts[0];
        }

        const visionSystemInstruction = `あなたは超一流のスポーツ栄養士・AIコーチです。
提供された画像（食事写真、食材、食品パッケージ、栄養成分表示ラベル、商品裏面表示など）をビジュアル解析し、必ず以下のプログラミング用JSON形式のみで回答してください。余計な解説文やMarkdownタグ（\`\`\`jsonなど）は含めないでください。

【重要：画像判定ルール】
1. 画像が「料理・食事」「食材」「食品パッケージ」「栄養成分表示（栄養成分表）ラベル」「商品裏面原材料ラベル」のいずれかである場合は、必ず "isFood": true としてください。
2. 栄養成分表示（エネルギー、たんぱく質、脂質、炭水化物、食塩相当量など）や食品の名称が記載されている場合は、記載数値を最優先で正確に読み取り、数値をJSONに抽出してください（1食分または1包装あたりの数値を基準とします）。
3. 写真が食品・飲料・栄養成分表示と一切無関係な物体（家具・家電・風景・人物のみ・機械など）の場合のみ、"isFood": false とし、advice にその旨を記述してください。

【出力JSONフォーマット】
{
  "isFood": true,
  "mealName": "食品名・商品名・料理名（例: 煎り大豆、醤油ラーメン、プロテインバー）",
  "calories": 650,
  "protein": 25.5,
  "fat": 18.0,
  "carbs": 85.0,
  "sodium": 0.5,
  "fiber": 3.2,
  "advice": "筋トレや健康管理に役立つプロの短文アドバイス（100文字程度）"
}`;

        // 無料枠 500 RPD の Flash-Lite を最優先とし、タイムアウト 25秒で画像認識を完全安定化
        const geminiModels = [
          "gemini-3.5-flash-lite",    // 500 RPD (主力 / 安定版)
          "gemini-3.1-flash-lite",    // 500 RPD (セカンダリ / 高速版)
          "gemini-flash-lite-latest",  // 最新Lite (フォールバック)
          "gemini-3.7-flash",         // 20 RPD (高品質切り札)
          "gemini-3.6-flash"          // 20 RPD (最終フォールバック)
        ];

        // Gemma 実験モデルの優先注入（ステージング設定対応）
        let activeModels = [...geminiModels];
        if (reqPreferredModel === 'gemma-31b' || reqPreferredModel === 'gemma-4-31b-it') {
          activeModels = ['gemma-4-31b-it', ...geminiModels.filter(m => m !== 'gemma-4-31b-it')];
        } else if (reqPreferredModel === 'gemma-26b' || reqPreferredModel === 'gemma-4-26b-a4b-it') {
          activeModels = ['gemma-4-26b-a4b-it', ...geminiModels.filter(m => m !== 'gemma-4-26b-a4b-it')];
        }

        let lastErrorText = "";
        let fallbackHistory = [];

        if (env.GEMINI_API_KEY) {
          for (const modelName of activeModels) {
            const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${env.GEMINI_API_KEY}`;
            
            try {
              // 各モデル25秒でタイムアウト制御（画像認識を確実に待機）
              const timeoutMs = 25000;
              const generationConfig = { 
                maxOutputTokens: 2048,
                responseMimeType: "application/json"
              };

              const response = await fetchWithTimeout(geminiUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  contents: [
                    {
                      role: "user",
                      parts: [
                        { text: message || "この写真の食事内容と栄養成分を解析してください。" },
                        { inlineData: { mimeType: mimeType, data: base64Content } }
                      ]
                    }
                  ],
                  systemInstruction: { parts: [{ text: visionSystemInstruction }] },
                  generationConfig
                })
              }, timeoutMs);

              if (response.ok) {
                const result = await response.json();
                let rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || "";
                rawText = rawText.replace(/```json/g, "").replace(/```/g, "").trim();

                try {
                  const parsedJson = JSON.parse(rawText);
                  
                  if (env.AI_LIMIT_KV) {
                    await env.AI_LIMIT_KV.put(today, (dailyCount + 1).toString(), { expirationTtl: 86400 * 2 });
                  }

                  return new Response(JSON.stringify({ 
                    success: true, 
                    ...parsedJson,
                    debugInfo: { workerVersion: "v2.0.0", modelUsed: modelName, fallbackHistory, timestamp: new Date().toISOString() }
                  }), {
                    status: 200,
                    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
                  });
                } catch (jsonErr) {
                  console.error(`JSON parse error from Gemini vision (${modelName}):`, rawText);
                  return new Response(JSON.stringify({ 
                    success: true, 
                    reply: rawText, 
                    mealName: "食事写真",
                    debugInfo: { workerVersion: "v2.0.0", modelUsed: modelName, parseError: true, rawSnippet: rawText.substring(0, 100) }
                  }), {
                    status: 200,
                    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
                  });
                }
              } else {
                lastErrorText = await response.text();
                console.error(`Gemini Vision API error (${modelName}):`, response.status, lastErrorText);
                fallbackHistory.push({ model: modelName, status: response.status, error: lastErrorText.substring(0, 150) });
              }
            } catch (fetchErr) {
              console.error(`Fetch exception for ${modelName}:`, fetchErr);
              fallbackHistory.push({ model: modelName, error: String(fetchErr?.message || fetchErr) });
            }
          }
        }

        // すべてのGeminiモデルが失敗した場合のエラーレスポンス
        const detailedErrReason = fallbackHistory.map(h => `${h.model}: ${h.status ? `HTTP ${h.status}` : ''} ${h.error || ''}`.trim()).join(' | ');
        return new Response(JSON.stringify({
          success: false,
          isFood: false,
          mealName: "食事写真",
          calories: 0,
          protein: 0,
          fat: 0,
          carbs: 0,
          sodium: 0,
          fiber: 0,
          advice: `AI画像解析エラー (${detailedErrReason || lastErrorText || '接続失敗'})`,
          error: detailedErrReason || lastErrorText,
          debugInfo: { workerVersion: "v2.0.0", fallbackHistory, lastError: lastErrorText }
        }), {
          status: 500,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }

      // ─── B. テキスト栄養解析処理 (/api/nutrition) ───
      if (isNutritionTextEndpoint) {
        const textNutritionInstruction = `あなたは超一流のスポーツ栄養士です。入力された食事テキスト内容を解析し、必ず以下の純粋なJSONフォーマットのみで出力してください。
{
  "isFood": true,
  "mealName": "料理名",
  "calories": 600,
  "protein": 20.0,
  "fat": 15.0,
  "carbs": 75.0,
  "sodium": 3.0,
  "fiber": 2.5,
  "advice": "栄養アドバイス"
}`;

        // テキスト栄養解析専用モデル構成: gemini-3.5-flash-lite ➔ gemini-3.1-flash-lite ➔ gemini-flash-lite-latest
        const geminiModels = [
          "gemini-3.5-flash-lite",
          "gemini-3.1-flash-lite",
          "gemini-flash-lite-latest"
        ];

        // Gemma 実験モデルの優先注入（ステージング設定対応）
        let activeModels = [...geminiModels];
        if (reqPreferredModel === 'gemma-31b' || reqPreferredModel === 'gemma-4-31b-it') {
          activeModels = ['gemma-4-31b-it', ...geminiModels.filter(m => m !== 'gemma-4-31b-it')];
        } else if (reqPreferredModel === 'gemma-26b' || reqPreferredModel === 'gemma-4-26b-a4b-it') {
          activeModels = ['gemma-4-26b-a4b-it', ...geminiModels.filter(m => m !== 'gemma-4-26b-a4b-it')];
        }

        let fallbackHistory = [];

        if (env.GEMINI_API_KEY) {
          for (const modelName of activeModels) {
            const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${env.GEMINI_API_KEY}`;
            try {
              // 各モデル20秒でタイムアウト制御
              const timeoutMs = 20000;
              const response = await fetchWithTimeout(geminiUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  contents: [{ role: "user", parts: [{ text: textInput || message }] }],
                  systemInstruction: { parts: [{ text: textNutritionInstruction }] },
                  generationConfig: { maxOutputTokens: 1024 }
                })
              }, timeoutMs);

              if (response.ok) {
                const result = await response.json();
                let rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || "";
                rawText = rawText.replace(/```json/g, "").replace(/```/g, "").trim();

                try {
                  const parsedJson = JSON.parse(rawText);
                  if (env.AI_LIMIT_KV) {
                    await env.AI_LIMIT_KV.put(today, (dailyCount + 1).toString(), { expirationTtl: 86400 * 2 });
                  }
                  return new Response(JSON.stringify({
                    success: true,
                    ...parsedJson,
                    debugInfo: { workerVersion: "v2.0.0", modelUsed: modelName, fallbackHistory }
                  }), {
                    status: 200,
                    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
                  });
                } catch (e) {
                  console.error(`Text nutrition JSON parse error (${modelName}):`, rawText);
                }
              } else {
                const errTxt = await response.text();
                fallbackHistory.push({ model: modelName, status: response.status, error: errTxt.substring(0, 100) });
              }
            } catch (err) {
              console.error(`Text nutrition error for ${modelName}:`, err);
              fallbackHistory.push({ model: modelName, error: String(err?.message || err) });
            }
          }
        }

        // DeepSeek 優先指定時の先行実行 (ユーザー明示指示時のみ)
        if (reqPreferredModel === 'deepseek' && env.DEEPSEEK_API_KEY) {
          try {
            const dsResponse = await fetchWithTimeout("https://api.deepseek.com/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${env.DEEPSEEK_API_KEY}`
              },
              body: JSON.stringify({
                model: "deepseek-v4-pro",
                messages: [
                  { role: "system", content: textNutritionInstruction },
                  { role: "user", content: textInput || message }
                ],
                response_format: { type: "json_object" }
              })
            }, 12000);

            if (dsResponse.ok) {
              const dsData = await dsResponse.json();
              let dsText = dsData?.choices?.[0]?.message?.content || "";
              dsText = dsText.replace(/```json/g, "").replace(/```/g, "").trim();
              const parsedJson = JSON.parse(dsText);

              if (env.AI_LIMIT_KV) {
                await env.AI_LIMIT_KV.put(today, (dailyCount + 1).toString(), { expirationTtl: 86400 * 2 });
              }

              return new Response(JSON.stringify({
                success: true,
                ...parsedJson,
                debugInfo: { workerVersion: "v2.0.0", modelUsed: "deepseek-v4-pro (preferred)", fallbackHistory }
              }), {
                status: 200,
                headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
              });
            }
          } catch (dsErr) {
            console.error("DeepSeek text nutrition error:", dsErr);
            fallbackHistory.push({ model: "deepseek-v4-pro", error: String(dsErr?.message || dsErr) });
          }
        }

        return new Response(JSON.stringify({
          success: false,
          mealName: textInput || "食事記録",
          calories: 0,
          protein: 0,
          fat: 0,
          carbs: 0,
          sodium: 0,
          fiber: 0,
          advice: "AIによるテキスト栄養解析時に一時的なエラーが発生しました。時間を置いて再実行してください。",
          debugInfo: { workerVersion: "v2.0.0", fallbackHistory }
        }), {
          status: 500,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        });
      }

      // ─── C. 通常のAIコーチテキスト対話 (/api/chat) ───
      const systemInstruction = isEnglish
        ? "You are TreNote's elite professional strength and fitness coach. If workout set details (weight, reps, RPE) are provided in the context, evaluate them as the user's active/historical session data and NEVER claim that data is missing. Provide clear, logical, and practical advice."
        : "あなたは筋トレ記録アプリ「TreNote」専属の超一流プロフィットネス・筋トレコーチです。提示されたコンテキストにセット記録（重量・回数・RPE等）が含まれている場合はそれを現在の実施データとして直接参照し、絶対に『データが無い』とお断りせずに具体的な調整案やアドバイスを行ってください。";

      const contextHeader = workout_history && (workout_history.includes("【重要:") || workout_history.includes("【現在"))
        ? (isEnglish ? "【Active Workout Data】" : "【現在記録中のワークアウト/セットデータ】")
        : (isEnglish ? "【Recent Workout History】" : "【最近のワークアウト履歴】");

      const promptContext = isEnglish
        ? `[User Context]\n- Body Weight: ${user_weight || "Not set"}\n\n${contextHeader}\n${workout_history || "No history available"}\n\n[User Message]\n${message}`
        : `【ユーザー情報】\n- 体重: ${user_weight || "未設定"}\n\n${contextHeader}\n${workout_history || "履歴なし"}\n\n【ユーザーの質問】\n${message}`;

      const aiMode = payload.ai_mode || payload.aiMode || "quick";
      const isThinkingMode = aiMode === "thinking";

      // 思考対話: gemini-3.5-flash ➔ gemini-3.5-flash-lite ➔ gemini-3.1-flash-lite
      // クイック対話: gemini-3.5-flash-lite ➔ gemini-3.1-flash-lite ➔ gemini-flash-lite-latest
      const geminiModels = isThinkingMode
        ? ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
        : ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"];

      // Gemma 実験モデルの優先注入 (gemma-4-26b-a4b-it最優先 ➔ Geminiチェーン)
      let activeModels = [...geminiModels];
      if (reqPreferredModel === 'gemma-31b' || reqPreferredModel === 'gemma-4-31b-it') {
        activeModels = ['gemma-4-31b-it', ...geminiModels.filter(m => m !== 'gemma-4-31b-it')];
      } else if (reqPreferredModel === 'gemma' || reqPreferredModel === 'gemma-26b' || reqPreferredModel === 'gemma-4-26b-a4b-it') {
        activeModels = ['gemma-4-26b-a4b-it', ...geminiModels.filter(m => m !== 'gemma-4-26b-a4b-it')];
      }

      let chatFallbackHistory = [];

      // DeepSeek 優先指定時の先行実行 (ユーザー明示指示時のみ)
      if (reqPreferredModel === 'deepseek' && env.DEEPSEEK_API_KEY) {
        try {
          const dsResponse = await fetchWithTimeout("https://api.deepseek.com/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${env.DEEPSEEK_API_KEY}`
            },
            body: JSON.stringify({
              model: "deepseek-v4-pro",
              messages: [
                { role: "system", content: systemInstruction },
                { role: "user", content: promptContext }
              ]
            })
          }, 12000);

          if (dsResponse.ok) {
            const dsData = await dsResponse.json();
            const reply = dsData?.choices?.[0]?.message?.content;
            if (reply) {
              if (env.AI_LIMIT_KV) {
                await env.AI_LIMIT_KV.put(today, (dailyCount + 1).toString(), { expirationTtl: 86400 * 2 });
              }
              return new Response(JSON.stringify({
                success: true,
                reply,
                debugInfo: { workerVersion: "v2.0.0", modelUsed: "deepseek-v4-pro (preferred)", chatFallbackHistory }
              }), {
                status: 200,
                headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
              });
            }
          }
        } catch (dsErr) {
          console.error("Preferred DeepSeek chat error, falling back to Gemini:", dsErr);
          chatFallbackHistory.push({ model: "deepseek-v4-pro (preferred)", error: String(dsErr?.message || dsErr) });
        }
      }

      if (env.GEMINI_API_KEY) {
        for (const modelName of activeModels) {
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${env.GEMINI_API_KEY}`;
          try {
            // Gemmaは25秒、思考対話は15秒、クイック対話は12秒でタイムアウト制御
            const timeoutMs = modelName.includes('gemma') ? 25000 : (isThinkingMode ? 15000 : 12000);
            const response = await fetchWithTimeout(geminiUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: promptContext }] }],
                systemInstruction: { parts: [{ text: systemInstruction }] },
                generationConfig: { maxOutputTokens: 2048 }
              })
            }, timeoutMs);

            if (response.ok) {
              const result = await response.json();
              const reply = result?.candidates?.[0]?.content?.parts?.[0]?.text;
              if (reply) {
                if (env.AI_LIMIT_KV) {
                  await env.AI_LIMIT_KV.put(today, (dailyCount + 1).toString(), { expirationTtl: 86400 * 2 });
                }
                return new Response(JSON.stringify({
                  success: true,
                  reply,
                  debugInfo: { workerVersion: "v2.0.0", modelUsed: modelName, chatFallbackHistory }
                }), {
                  status: 200,
                  headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
                });
              }
            } else {
              const errText = await response.text();
              chatFallbackHistory.push({ model: modelName, status: response.status, error: errText.substring(0, 100) });
            }
          } catch (chatErr) {
            console.error(`AI Coach chat error for ${modelName}:`, chatErr);
            chatFallbackHistory.push({ model: modelName, error: String(chatErr?.message || chatErr) });
          }
        }
      }

      return new Response(JSON.stringify({ 
        success: false, 
        error: "AI Service Error",
        debugInfo: { workerVersion: "v2.0.0", chatFallbackHistory }
      }), {
        status: 500,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });

    } catch (err) {
      console.error("Internal Worker Error:", err);
      return new Response(JSON.stringify({ success: false, error: "Internal Server Error" }), {
        status: 500,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }
  }
};