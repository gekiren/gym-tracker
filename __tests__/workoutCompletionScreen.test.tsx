import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import WorkoutCompletionScreen from '../app/workout-completion';
import { useWorkoutCompletion } from '../src/hooks/useWorkoutCompletion';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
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

jest.mock('../components/active-workout/ShareCardView', () => ({
  ShareCardView: () => null,
}));

jest.mock('../components/workout-completion/CompletionHeader', () => ({
  CompletionHeader: () => null,
}));

jest.mock('../components/workout-completion/AchievementsSection', () => ({
  AchievementsSection: () => null,
}));

jest.mock('../components/workout-completion/WorkoutDetailsList', () => ({
  WorkoutDetailsList: () => null,
}));

jest.mock('../components/workout-completion/WorkoutCompletionModals', () => ({
  WorkoutCompletionModals: () => null,
}));

jest.mock('../src/hooks/useWorkoutCompletion', () => ({
  useWorkoutCompletion: jest.fn(),
}));

const mockedUseWorkoutCompletion = useWorkoutCompletion as jest.Mock;

const createHookResult = (overrides: Record<string, unknown> = {}) => ({
  t: (key: string) => key,
  completionData: {
    workout: {
      id: 1,
      title: 'Push Day',
      start_time: '2026-12-10T10:00:00.000Z',
      end_time: '2026-12-10T10:45:00.000Z',
      calories: 320,
      avg_heart_rate: 128,
      max_heart_rate: 162,
      exercises: [],
    },
    achievements: {
      streakDays: 1,
      streakWeeks: 2,
      weeklyWorkoutCount: 3,
      is1RMUpdated: false,
      updated1RMs: [],
      isVolumeUpdated: false,
      updatedVolumes: [],
    },
  },
  settings: {
    weightUnit: 'kg',
    bodyWeight: 70,
    displayFields: { showRpe: true, show1RM: true },
  },
  rewardModalVisible: false,
  setRewardModalVisible: jest.fn(),
  rewardResult: null,
  showAdPreview: false,
  sharePattern: 'A' as const,
  isSharing: false,
  patternModalVisible: false,
  setPatternModalVisible: jest.fn(),
  viewShotAvailable: false,
  viewShotRef: { current: null },
  handleDone: jest.fn(),
  handleShareButtonPress: jest.fn(),
  handleShare: jest.fn(),
  ...overrides,
});

describe('WorkoutCompletionScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('画面上部の戻るボタンと末尾の終了するボタンの両方から handleDone を呼び出せる', async () => {
    const handleDone = jest.fn();
    mockedUseWorkoutCompletion.mockReturnValue(createHookResult({ handleDone }));

    await render(<WorkoutCompletionScreen />);

    const topBackButton = screen.getByRole('button', { name: 'ui.common.back' });
    const bottomDoneButton = screen.getByText('ui.workout_completion.done_btn');

    await fireEvent.press(topBackButton);
    expect(handleDone).toHaveBeenCalledTimes(1);

    await fireEvent.press(bottomDoneButton);
    expect(handleDone).toHaveBeenCalledTimes(2);
  });

  it('共有処理中または広告プレビュー中は上部戻るボタンが無効化される', async () => {
    const handleDone = jest.fn();
    mockedUseWorkoutCompletion.mockReturnValue(
      createHookResult({ handleDone, isSharing: true })
    );

    await render(<WorkoutCompletionScreen />);

    const topBackButton = screen.getByLabelText('ui.common.back');
    expect(topBackButton).toBeDisabled();
    await fireEvent.press(topBackButton);
    expect(handleDone).not.toHaveBeenCalled();
  });

  it('広告プレビュー中も上部戻るボタンが無効化される', async () => {
    const handleDone = jest.fn();
    mockedUseWorkoutCompletion.mockReturnValue(
      createHookResult({ handleDone, showAdPreview: true })
    );

    await render(<WorkoutCompletionScreen />);

    const topBackButton = screen.getByLabelText('ui.common.back');
    expect(topBackButton).toBeDisabled();
    await fireEvent.press(topBackButton);
    expect(handleDone).not.toHaveBeenCalled();
  });
});
