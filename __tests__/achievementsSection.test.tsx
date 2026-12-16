import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { AchievementsSection } from '../components/workout-completion/AchievementsSection';
import { useGamificationStore } from '../src/store/gamificationStore';
import {
  getFeatureClassForXp,
  getOverallClassForXp,
} from '../src/constants/gamificationConstants';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

let mockLanguage = 'ja';
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: mockLanguage },
  }),
}));

jest.mock('../src/theme', () => ({
  useAppTheme: () => ({
    colors: {
      background: '#121212',
      card: '#1e1e1e',
      primary: '#4facfe',
      text: '#ffffff',
      textMuted: '#888888',
      border: '#333333',
      success: '#4cd964',
      danger: '#ff3b30',
    },
  }),
}));

jest.mock('../src/i18n', () => ({
  translateExercise: (name: string) => name,
}));

jest.mock('../src/db/database', () => ({
  saveSetting: jest.fn().mockResolvedValue(undefined),
}));

const baseProps = {
  workoutId: 42,
  achievements: {
    streakDays: 3,
    streakWeeks: 14,
    weeklyWorkoutCount: 6,
    is1RMUpdated: false,
    updated1RMs: [],
    isVolumeUpdated: false,
    updatedVolumes: [],
  },
  settings: {
    weightUnit: 'kg',
  },
  t: (key: string, options?: Record<string, unknown>) => {
    if (key === 'ui.gamification.max_rank_short') {
      return mockLanguage.startsWith('en') ? 'MAX Rank' : '最高ランク';
    }
    return options?.count !== undefined ? `${key}:${options.count}` : key;
  },
};

describe('AchievementsSection', () => {
  beforeEach(() => {
    mockLanguage = 'ja';
    useGamificationStore.getState().resetAll();
  });

  it('PR未更新時でも「素晴らしいトレーニング〜」の応援欄が表示されない', async () => {
    const totalXp = 11300; // プラチナ I (9,800..12,800) -> 50%
    const workoutXp = 10750; // ダイヤ (7,500..14,000) -> 50%
    useGamificationStore.setState({
      totalXp,
      featureXp: {
        ...useGamificationStore.getState().featureXp,
        workout: workoutXp,
      },
      lastWorkoutGamification: {
        workoutId: 42,
        xpEarned: 50,
        prBonusXp: 0,
        newlyUnlockedMedals: [],
        overallClassAfter: getOverallClassForXp(totalXp),
        workoutClassAfter: getFeatureClassForXp(workoutXp, 'workout'),
      },
    });

    await render(<AchievementsSection {...baseProps} />);

    expect(screen.queryByText('ui.workout_completion.no_achievements')).toBeNull();
    expect(screen.getByText('獲得経験値 ＆ クラス進捗')).toBeTruthy();
    expect(screen.getByText('+50 XP')).toBeTruthy();
  });

  it('総合・筋トレクラスの進捗バーと次クラス情報を表示する', async () => {
    const totalXp = 11300; // 9800..12800 -> 1500/3000 = 50%
    const workoutXp = 10750; // 7500..14000 -> 3250/6500 = 50%
    useGamificationStore.setState({
      totalXp,
      featureXp: {
        ...useGamificationStore.getState().featureXp,
        workout: workoutXp,
      },
      lastWorkoutGamification: {
        workoutId: 42,
        xpEarned: 50,
        prBonusXp: 0,
        newlyUnlockedMedals: [],
        overallClassAfter: getOverallClassForXp(totalXp),
        workoutClassAfter: getFeatureClassForXp(workoutXp, 'workout'),
      },
    });

    await render(<AchievementsSection {...baseProps} />);

    expect(screen.getByText('総合: プラチナ I')).toBeTruthy();
    expect(screen.getByText('11,300 / 12,800 XP')).toBeTruthy();
    expect(screen.getByText('次: プラチナ II（あと 1,500 XP）')).toBeTruthy();

    expect(screen.getByText('筋トレ: ダイヤ')).toBeTruthy();
    expect(screen.getByText('10,750 / 14,000 XP')).toBeTruthy();
    expect(screen.getByText('次: マスター（あと 3,250 XP）')).toBeTruthy();

    const overallFill = screen.getByTestId('class-progress-fill-overall');
    const workoutFill = screen.getByTestId('class-progress-fill-workout');
    expect(overallFill.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: '50%' })])
    );
    expect(workoutFill.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: '50%' })])
    );
  });

  it('最高ランク到達時は MAX 表示かつバー100%になる', async () => {
    const totalXp = 70000;
    const workoutXp = 30000;
    useGamificationStore.setState({
      totalXp,
      featureXp: {
        ...useGamificationStore.getState().featureXp,
        workout: workoutXp,
      },
      lastWorkoutGamification: {
        workoutId: 42,
        xpEarned: 50,
        prBonusXp: 0,
        newlyUnlockedMedals: [],
        overallClassAfter: getOverallClassForXp(totalXp),
        workoutClassAfter: getFeatureClassForXp(workoutXp, 'workout'),
      },
    });

    await render(<AchievementsSection {...baseProps} />);

    expect(screen.getByText('総合: レジェンド')).toBeTruthy();
    expect(screen.getByText('70,000 XP (MAX)')).toBeTruthy();
    expect(screen.getByText('筋トレ: レジェンド')).toBeTruthy();
    expect(screen.getByText('30,000 XP (MAX)')).toBeTruthy();
    expect(screen.getAllByText('最高ランク')).toHaveLength(2);

    expect(screen.getByTestId('class-progress-fill-overall').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: '100%' })])
    );
    expect(screen.getByTestId('class-progress-fill-workout').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: '100%' })])
    );
  });

  it('英語ロケール時に英語のクラス進捗ラベルを表示する', async () => {
    mockLanguage = 'en';
    const totalXp = 11300;
    const workoutXp = 10750;
    useGamificationStore.setState({
      totalXp,
      featureXp: {
        ...useGamificationStore.getState().featureXp,
        workout: workoutXp,
      },
      lastWorkoutGamification: {
        workoutId: 42,
        xpEarned: 80,
        prBonusXp: 30,
        newlyUnlockedMedals: [],
        overallClassAfter: getOverallClassForXp(totalXp),
        workoutClassAfter: getFeatureClassForXp(workoutXp, 'workout'),
      },
    });

    await render(<AchievementsSection {...baseProps} />);

    expect(screen.getByText('Experience & Class')).toBeTruthy();
    expect(screen.getByText('Overall: Platinum I')).toBeTruthy();
    expect(screen.getByText('Next: Platinum II (1,500 XP left)')).toBeTruthy();
    expect(screen.getByText('Workout: Diamond')).toBeTruthy();
    expect(screen.getByText('Next: Master (3,250 XP left)')).toBeTruthy();
  });
});
