import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Modal, TextInput, TouchableWithoutFeedback } from 'react-native';
import { Stack, router } from 'expo-router';
import { useAppTheme } from '../src/theme';
import { useTranslation } from 'react-i18next';
import { useState, useMemo } from 'react';
import * as Updates from 'expo-updates';

const CONTACT_EMAIL = 'trenotesupport@gmail.com';
const LAST_UPDATED_JA = '2026年12月9日';
const LAST_UPDATED_EN = 'December 9, 2026';

export default function PrivacyPolicyScreen() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { t, i18n } = useTranslation();
  const isEn = i18n.language === 'en';

  const [tapCount, setTapCount] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleMailTo = () => {
    Linking.openURL(`mailto:${CONTACT_EMAIL}`);
  };

  const handleTap = () => {
    // ストア規約違反防止のため、本番（production）チャンネルでは絶対に機能させない
    const isProduction = Updates.channel === 'production';
    if (isProduction && !__DEV__) {
      return;
    }

    setTapCount(prev => {
      const next = prev + 1;
      if (next >= 5) {
        setModalVisible(true);
        setPasscode('');
        setErrorMsg('');
        return 0; // reset count after trigger
      }
      return next;
    });
  };

  const handleVerify = () => {
    if (passcode === 'gekiren') {
      setModalVisible(false);
      setPasscode('');
      setErrorMsg('');
      router.push('/developer-menu' as any);
    } else {
      setErrorMsg(t('ui.developer_menu.secret_error'));
    }
  };

  const handleCancel = () => {
    setModalVisible(false);
    setPasscode('');
    setErrorMsg('');
    setTapCount(0);
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: isEn ? 'Privacy Policy' : 'プライバシーポリシー', headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{isEn ? 'Privacy Policy' : 'プライバシーポリシー'}</Text>
        <Text style={styles.updated}>{isEn ? `Last updated: ${LAST_UPDATED_EN}` : `最終更新日: ${LAST_UPDATED_JA}`}</Text>

        {isEn ? (
          <>
            <Section title="Overview">
              TreNote (&quot;the App&quot;) is a personal workout tracking application. This Privacy Policy explains what information we collect, how we use it, and your rights.
            </Section>

            <Section title="Information Collected & Transmitted">
              By default, the App stores all workout history, body composition, nutrition, hydration logs, language settings, and rest timer preferences <Text style={styles.bold}>only on your device</Text>.{'\n\n'}
              However, when using the following specific features, certain data is securely transmitted (via HTTPS) or processed:{'\n\n'}
              <Text style={styles.bold}>1. Crash Reporting via Sentry (Optional)</Text>{'\n'}
              Only if you consent (opt-in) to crash reporting, the App collects and transmits crash diagnostics (error messages, stack traces, and device hardware/OS versions) to a third-party service (Sentry) to help debug and improve the App. No personally identifiable information (such as name or email) is included.{'\n\n'}
              <Text style={styles.bold}>2. AI Nutrition Analysis Feature (Gemini API)</Text>{'\n'}
              When using AI text meal parsing, food photo analysis, or autophagy recommendations in the nutrition feature, your meal text, meal photos, and recent meal summaries are securely sent to the Google Gemini API (via a secure proxy) to estimate nutritional values and generate suggestions. This data is used solely in real-time to generate results and is not permanently stored or tracked.{'\n\n'}
              <Text style={styles.bold}>3. Advertisement Delivery (Free Plan Only)</Text>{'\n'}
              For users on the free plan (Basic Plan), the App uses the Google Mobile Ads SDK (AdMob) to serve advertisements. During this process, anonymous device identifiers and ad-related data may be transmitted to Google and its advertising partners for ad optimization and measurement purposes. No ad loading or delivery processing is executed for premium plan or early adopter users.{'\n\n'}
              <Text style={styles.bold}>4. Health Connect (Android) & Apple Health (iOS) Integration (Optional)</Text>{'\n'}
              Only when you explicitly grant permission, the App reads workout sessions, calories burned, steps, distance, heart metrics (heart rate, resting heart rate, HRV, VO2 Max), sleep duration and stages, body composition (weight, body fat, height, lean body mass), nutrition, hydration, and related wellness metrics from Health Connect (Android) or Apple Health (iOS) to display summaries inside the App and import logs without duplication. When enabled in your settings, the App also writes workout, body composition, nutrition, and hydration records logged in TreNote back to Health Connect / Apple Health. All health and fitness data retrieved via Health Connect / Apple Health is stored solely on your device (except for optional local export to your own Obsidian Vault) and is never transmitted to developer servers, sold, shared with third parties, or used for advertising.{'\n\n'}
              <Text style={styles.bold}>5. Google Sign-In & Google Drive Backup (Optional)</Text>{'\n'}
              If you choose to sign in with Google or use the Google Drive backup feature, your Google account profile information is used over HTTPS to synchronize entitlement/account status, and backup archives are stored solely in your own Google Drive storage.
            </Section>

            <TouchableOpacity activeOpacity={1} onPress={handleTap}>
              <Section title="Data Storage">
                All workout records, body composition, nutrition, hydration logs, and data retrieved from Health Connect / Apple Health are stored locally in an SQLite database on your device. Except for the optional features described above (crash reporting, AI nutrition analysis, free-plan advertising, and optional Google account sync / Google Drive backup), no data is transmitted to external servers or third parties. Uninstalling the App will permanently delete all locally stored data.
              </Section>
            </TouchableOpacity>

            <Section title="Notifications">
              The App requests permission to send local notifications solely to alert you when your rest interval timer completes. No notification data is collected or transmitted.
            </Section>

            <Section title="Third-Party Services">
              The App uses the Google Mobile Ads SDK (AdMob) to display advertisements solely for users of the free plan (Basic Plan). Consequently, non-personally identifiable information (such as advertising IDs and device diagnostics) may be shared with Google and its advertising partners for optimizing ad delivery. In addition, we utilize the Sentry SDK solely for crash reporting (subject to your explicit consent). No ad delivery or loading processes are executed for premium plan or early adopter users. Health Connect / Apple Health data is never shared with advertising or analytics third parties.
            </Section>

            <Section title="Children's Privacy">
              The App is not directed at children under 13. We do not knowingly collect any personal information from children.
            </Section>

            <Section title="Changes to This Policy">
              We may update this Privacy Policy from time to time. Changes will be reflected in the &quot;Last updated&quot; date above.
            </Section>

            <Section title="Contact">
              If you have any questions about this Privacy Policy, please contact us:
            </Section>
          </>
        ) : (
          <>
            <Section title="はじめに">
              トレノート（以下「本アプリ」）は、個人のトレーニングを記録するためのアプリです。本プライバシーポリシーは、本アプリが収集する情報の種類、利用目的、およびお客様の権利について説明します。
            </Section>

            <Section title="収集・送信する情報">
              本アプリは、基本的にトレーニング記録・体組成・食事・水分ログ・言語設定・インターバルタイマー設定などのデータを<Text style={styles.bold}>お客様のデバイス内にのみ</Text>保存します。{'\n\n'}
              ただし、以下の特定の機能を利用する場合に限り、一部のデータが外部へ暗号化（HTTPS）送信または処理されます：{'\n\n'}
              <Text style={styles.bold}>1. Sentryによるクラッシュレポート（任意）</Text>{'\n'}
              アプリ起動時にクラッシュレポートの送信に同意（オプトイン）いただいた場合に限り、アプリが異常終了した際のエラー原因特定および品質向上のため、エラーメッセージ、スタックトレース、デバイス情報（OSバージョンやデバイスモデル等）を第三者サービス（Sentry）に送信します。氏名やメールアドレス等の個人特定情報は一切含まれません。{'\n\n'}
              <Text style={styles.bold}>2. AI食事・栄養解析機能（Gemini API）の利用</Text>{'\n'}
              食事管理機能においてAIテキスト解析・写真解析・オートファジー提案を利用する際、カロリーやPFC等の栄養成分を推定・提案するために、入力された食事テキスト、食事写真データ、および直近の食事サマリーがGoogle Gemini API（安全なプロキシ経由）へ一時的に送信されます。送信されたデータは解析結果のリアルタイム生成にのみ使用され、永続的に保存されることはありません。{'\n\n'}
              <Text style={styles.bold}>3. 広告の表示（無料プランのみ）</Text>{'\n'}
              無料プラン（ベーシックプラン）のご利用時には、広告を配信するために Google Mobile Ads SDK（AdMob）を使用しています。この過程で、広告配信の最適化や効果測定等を目的として、匿名のデバイス識別子や広告データが広告配信ネットワーク（Google AdMob）へ送信される場合があります。プレミアムプランまたはアーリーアダプターのユーザー様に対しては、広告のロードや配信処理は一切行われません。{'\n\n'}
              <Text style={styles.bold}>4. Health Connect（Android）および Apple ヘルスケア（iOS）との連携（任意）</Text>{'\n'}
              ユーザーが明示的に権限を許可した場合に限り、Android の Health Connect または iOS のヘルスケアから、ワークアウト履歴、消費カロリー、歩数、移動距離、心拍関連指標（心拍数・安静時心拍数・心拍変動・VO2 Max）、睡眠（時間・ステージ）、体組成（体重・体脂肪率・身長・除脂肪体重）、食事・栄養、水分摂取量、およびその他の体調・生体指標を取得し、アプリ内の画面表示やログの重複排除取り込みに利用します。また、ユーザーが同期設定を有効にした場合に限り、本アプリで記録したワークアウト・体組成・食事・水分データを Health Connect / ヘルスケアへ書き込みます。取得した健康・フィットネスデータは、ユーザー任意のローカル Obsidian Vault 出力を除きお客様のデバイス内にのみ保存され、開発者サーバーへの送信、第三者への販売・共有、および広告目的での利用は一切行いません。{'\n\n'}
              <Text style={styles.bold}>5. Googleアカウント連携・Googleドライブバックアップ（任意）</Text>{'\n'}
              ユーザーが任意で Google サインインまたは Google ドライブバックアップ機能を利用した場合、アプリ内の購入特典・連携状態の同期のために Google アカウント識別情報（メールアドレス・表示名等）が安全な通信（HTTPS）で処理され、バックアップデータはお客様ご自身の Google ドライブ領域にのみ保存されます。
            </Section>

            <TouchableOpacity activeOpacity={1} onPress={handleTap}>
              <Section title="データの保存場所">
                すべてのトレーニング記録、体組成、食事・水分ログ、および Health Connect / ヘルスケアから取得したデータは、お客様のデバイス内のSQLiteデータベースにローカル保存されます。前述の任意機能（クラッシュレポート、AI食事・栄養解析、無料プランの広告配信、Googleアカウント連携・Googleドライブバックアップ）を除き、外部サーバーや第三者にデータが送信されることはありません。アプリをアンインストールすると、ローカルに保存されたすべてのデータが完全に削除されます。
              </Section>
            </TouchableOpacity>

            <Section title="通知機能">
              本アプリは、インターバルタイマーの終了をお知らせするために、ローカル通知の許可を求めます。通知に関するデータの収集・送信は一切行いません。
            </Section>

            <Section title="第三者への提供">
              本アプリでは、無料プラン（ベーシックプラン）のユーザー様向けに広告を表示するため、Google Mobile Ads SDK（AdMob）を使用しています。これに伴い、ユーザーの利便性向上や広告配信の最適化を目的として、匿名化された情報（広告IDやデバイス情報など）がGoogleなどの広告配信事業者に送信される場合があります。また、クラッシュ時のエラー分析・品質向上を目的として、ユーザーの同意のもとでSentry SDKを使用しています。プレミアムプランおよびアーリーアダプターのユーザー様に対しては、広告配信処理は一切行われません。なお、Health Connect / ヘルスケアから取得した健康・フィットネスデータを広告配信事業者や第三者へ提供することは一切ありません。
            </Section>

            <Section title="お子様のプライバシー">
              本アプリは13歳未満のお子様を対象としていません。13歳未満のお子様の個人情報を故意に収集することはありません。
            </Section>

            <Section title="本ポリシーの変更">
              本プライバシーポリシーは将来変更される場合があります。変更があった場合は、上記の「最終更新日」を更新します。
            </Section>

            <Section title="お問い合わせ">
              本プライバシーポリシーに関するご質問は、以下の連絡先までお問い合わせください:
            </Section>
          </>
        )}

        <TouchableOpacity onPress={handleMailTo} style={styles.emailBtn}>
          <Text style={styles.emailText}>{CONTACT_EMAIL}</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Secret Passcode Modal */}
      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={handleCancel}
      >
        <TouchableWithoutFeedback onPress={handleCancel}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalContainer}>
                <Text style={styles.modalTitle}>{t('ui.developer_menu.secret_modal_title')}</Text>
                <Text style={styles.modalDesc}>{t('ui.developer_menu.secret_modal_desc')}</Text>
                
                <TextInput
                  style={styles.modalInput}
                  value={passcode}
                  onChangeText={setPasscode}
                  placeholder={t('ui.developer_menu.secret_placeholder')}
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={true}
                  autoFocus={true}
                  autoCapitalize="none"
                  onSubmitEditing={handleVerify}
                />
                
                {errorMsg ? <Text style={styles.modalError}>{errorMsg}</Text> : null}
                
                <View style={styles.modalButtons}>
                  <TouchableOpacity onPress={handleCancel} style={[styles.modalBtn, styles.modalBtnCancel]}>
                    <Text style={styles.modalBtnTextCancel}>{t('ui.developer_menu.secret_cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleVerify} style={[styles.modalBtn, styles.modalBtnSubmit]}>
                    <Text style={styles.modalBtnTextSubmit}>{t('ui.developer_menu.secret_submit')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors } = useAppTheme();
  const sectionStyles = useMemo(() => createSectionStyles(colors), [colors]);

  return (
    <View style={sectionStyles.container}>
      <Text style={sectionStyles.title}>{title}</Text>
      <Text style={sectionStyles.body}>{children}</Text>
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingBottom: 60 },
    title: { fontSize: 24, fontWeight: 'bold', color: colors.text, marginBottom: 6 },
    updated: { fontSize: 13, color: colors.textMuted, marginBottom: 24 },
    bold: { fontWeight: 'bold', color: colors.text },
    emailBtn: {
      marginTop: 8,
      padding: 14,
      backgroundColor: 'rgba(79, 172, 254, 0.1)',
      borderRadius: 8,
      borderWidth: 1,
      borderColor: 'rgba(79, 172, 254, 0.3)',
      alignItems: 'center',
    },
    emailText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
    // Modal Styles
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.75)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalContainer: {
      width: '100%',
      maxWidth: 320,
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 24,
      alignItems: 'center',
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 8,
    },
    modalDesc: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: 20,
    },
    modalInput: {
      width: '100%',
      backgroundColor: colors.background,
      color: colors.text,
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      fontSize: 16,
      marginBottom: 12,
      textAlign: 'center',
    },
    modalError: {
      color: colors.danger,
      fontSize: 13,
      marginBottom: 12,
      textAlign: 'center',
    },
    modalButtons: {
      flexDirection: 'row',
      gap: 12,
      marginTop: 8,
      width: '100%',
    },
    modalBtn: {
      flex: 1,
      minHeight: 48,
      paddingVertical: 12,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalBtnCancel: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalBtnSubmit: {
      backgroundColor: colors.primary,
    },
    modalBtnTextCancel: {
      color: colors.textMuted,
      fontSize: 15,
      fontWeight: '600',
    },
    modalBtnTextSubmit: {
      color: '#000',
      fontSize: 15,
      fontWeight: '700',
    },
  });

const createSectionStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    container: { marginBottom: 24 },
    title: { fontSize: 16, fontWeight: 'bold', color: colors.primary, marginBottom: 8 },
    body: { fontSize: 14, color: colors.textMuted, lineHeight: 22 },
  });
