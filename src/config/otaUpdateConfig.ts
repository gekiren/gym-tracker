export interface OTAUpdateConfig {
  version: string;
  title: {
    ja: string;
    en: string;
  };
  notes: {
    ja: string[];
    en: string[];
  };
}

export const CURRENT_OTA_CONFIG: OTAUpdateConfig = {
  version: '2.3.99',
  title: {
    ja: '🍳 自炊レシピの取り分け分量（1/2・1/4・N等分）記録を改善',
    en: '🍳 Improved Home-Cooking Portion Splitting (1/2, 1/4 & Custom Fractions)',
  },
  notes: {
    ja: [
      '自炊メニューの記録画面最上部にリアルタイムのカロリー・PFCサマリーを追加し、1/4・1/3・1/2・2/3・3/4 の割合をすぐ確認して記録できるようにしました。',
      '「何等分したか（2〜8等分）× 食べた食数」や分数・％の直接入力（例: 1/5, 30%）、複数食分レシピの「1食分」ワンタップ選択に対応しました。',
      '食事ログ名への取り分け表記（(1/4) 等）の付与と、食事ログ編集画面での 1/4・1/3・分数入力に対応しました。',
    ],
    en: [
      'Added a pinned live calorie/PFC summary bar and expanded quick portion chips (1/4, 1/3, 1/2, 2/3, 3/4) in the home-cooking recipe logger.',
      'Added an interactive portion splitter (2-8 servings x eaten count), custom fraction/percent input (e.g., 1/5, 30%), and 1-tap single-serving shortcuts for multi-serving recipes.',
      'Added fraction labels to logged meal names and 1/4 / 1/3 / fraction multiplier support in the meal log editor.',
    ],
  },
};
