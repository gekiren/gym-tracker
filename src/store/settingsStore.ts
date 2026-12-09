import { create } from 'zustand';
import { saveSetting } from '../db/database';
import { computeIsPremium } from '../utils/subscriptionUtils';
import { triggerDebouncedDriveUpload } from '../services/googleDrive/driveSyncTrigger';
import {
  ExerciseChartMetric,
  ExerciseChartScale,
  ExerciseChartPreference,
  ExerciseChartPreferencesMap,
  ExercisePrCollapsedStancesMap,
} from '../utils/exerciseDetailPrefs';

export type FeatureId = 'workout' | 'water' | 'nutrition' | 'zikan' | 'routine' | 'habit' | 'body';
export type {
  ExerciseChartMetric,
  ExerciseChartScale,
  ExerciseChartPreference,
  ExerciseChartPreferencesMap,
  ExercisePrCollapsedStancesMap,
};
export type WorkoutHistoryChartMetric = 'volume' | 'calories' | 'sets' | 'avg_volume_per_set' | 'density';
export type AddSetStanceMode = 'default' | 'previous';

export interface ApplicationSettings {
  defaultRest: number;
  autoRest: boolean;
  individualRestEnabled: boolean;
  timerNotification: boolean;
  timerVibrate: boolean;
  weightUnit: 'kg' | 'lbs';
  needsUnitSelection: boolean;
  needsStyleSelection: boolean;
  customStances: string[];
  bodyWeight: number | null;
  aiTokensBalance: number;
  premiumUntil: string;
  isEarlyAdopter: boolean;
  isPremium: boolean;
  displayFields: {
    showRpe: boolean;
    show1RM: boolean;
    show1RMPercent: boolean;
    showVolume: boolean;
    showStance: boolean;
  };
  crashConsent: 'agreed' | 'declined' | 'unset';
  keepAwake: boolean;
  alwaysOneSet: boolean;
  addSetStanceMode: AddSetStanceMode;
  preferredAiModel: 'gemini' | 'gemma-31b' | 'gemma-26b' | 'deepseek';
  aiChatMode: 'quick' | 'thinking';
  enableAiDebugContext: boolean;
  backgroundTheme: 'dark' | 'pureBlack';
  featureOrder: FeatureId[];
  featureVisibility: Record<FeatureId, boolean>;
  aiCompanionMemory: string;
  lastExerciseChartMetric: ExerciseChartMetric;
  lastExerciseChartScale: ExerciseChartScale;
  exerciseChartPreferences: ExerciseChartPreferencesMap;
  exercisePrCollapsedStances: ExercisePrCollapsedStancesMap;
  lastHistoryChartMetric: WorkoutHistoryChartMetric;
  warmupEnabled: boolean;
  warmupThresholdPercent: number;
  effective1RmEnabled: boolean;
}

export interface LoadSettingsPayload {
  defaultRest: number;
  autoRest: boolean;
  individualRestEnabled?: boolean;
  timerNotification?: boolean;
  timerVibrate: boolean;
  weightUnit: 'kg' | 'lbs';
  needsUnitSelection?: boolean;
  bodyWeight?: number | null;
  needsStyleSelection?: boolean;
  aiTokensBalance?: number;
  crashConsent?: 'agreed' | 'declined' | 'unset';
  premiumUntil?: string;
  isEarlyAdopter?: boolean;
  keepAwake?: boolean;
  alwaysOneSet?: boolean;
  addSetStanceMode?: AddSetStanceMode;
  preferredAiModel?: 'gemini' | 'gemma-31b' | 'gemma-26b' | 'deepseek';
  aiChatMode?: 'quick' | 'thinking';
  enableAiDebugContext?: boolean;
  backgroundTheme?: 'dark' | 'pureBlack';
  featureOrder?: FeatureId[];
  featureVisibility?: Record<FeatureId, boolean>;
  aiCompanionMemory?: string;
  lastExerciseChartMetric?: ExerciseChartMetric;
  lastExerciseChartScale?: ExerciseChartScale;
  exerciseChartPreferences?: ExerciseChartPreferencesMap;
  exercisePrCollapsedStances?: ExercisePrCollapsedStancesMap;
  lastHistoryChartMetric?: WorkoutHistoryChartMetric;
  warmupEnabled?: boolean;
  warmupThresholdPercent?: number;
  effective1RmEnabled?: boolean;
}

export interface SettingsState {
  settings: ApplicationSettings;
  loadSettings: (payload: LoadSettingsPayload) => void;
  setIndividualRestEnabled: (enabled: boolean) => void;
  setTimerNotification: (timerNotification: boolean) => void;
  setKeepAwake: (keepAwake: boolean) => void;
  setAlwaysOneSet: (alwaysOneSet: boolean) => void;
  setAddSetStanceMode: (mode: AddSetStanceMode) => void;
  setWarmupEnabled: (enabled: boolean) => void;
  setWarmupThresholdPercent: (percent: number) => void;
  setEffective1RmEnabled: (enabled: boolean) => void;
  setBackgroundTheme: (theme: 'dark' | 'pureBlack') => void;
  setPreferredAiModel: (model: 'gemini' | 'gemma-31b' | 'gemma-26b' | 'deepseek') => void;
  setAiChatMode: (mode: 'quick' | 'thinking') => void;
  setEnableAiDebugContext: (enabled: boolean) => void;
  setFeatureConfig: (order: FeatureId[], visibility: Record<FeatureId, boolean>) => void;
  setPremiumUntil: (premiumUntil: string) => void;
  updatePremiumStatus: (premiumUntil: string) => void;
  setIsEarlyAdopter: (isEarly: boolean) => void;
  setBodyWeight: (weight: number | null) => void;
  setAITokensBalance: (balance: number) => void;
  loadCustomStances: (stances: string[]) => void;
  addCustomStance: (stance: string) => void;
  removeCustomStance: (stance: string) => void;
  setDisplayFields: (fields: Partial<{ showRpe: boolean; show1RM: boolean; show1RMPercent: boolean; showVolume: boolean; showStance: boolean }>) => void;
  setCrashConsent: (consent: 'agreed' | 'declined' | 'unset') => void;
  setAiCompanionMemory: (memory: string) => Promise<void>;
  setLastExerciseChartMetric: (metric: ExerciseChartMetric) => void;
  setLastExerciseChartScale: (scale: ExerciseChartScale) => void;
  setExerciseChartPreference: (exerciseId: number, patch: Partial<ExerciseChartPreference>) => void;
  setExercisePrStanceCollapsed: (exerciseId: number, variation: string, isCollapsed: boolean) => void;
  setLastHistoryChartMetric: (metric: WorkoutHistoryChartMetric) => void;
  resetSettings: () => void;
}

export const initialSettings: ApplicationSettings = {
  defaultRest: 90,
  autoRest: true,
  individualRestEnabled: false,
  timerNotification: true,
  timerVibrate: true,
  weightUnit: 'kg',
  needsUnitSelection: false,
  needsStyleSelection: false,
  customStances: [],
  bodyWeight: null,
  aiTokensBalance: 20,
  premiumUntil: '',
  isEarlyAdopter: false,
  isPremium: false,
  displayFields: {
    showRpe: true,
    show1RM: true,
    show1RMPercent: true,
    showVolume: true,
    showStance: true,
  },
  crashConsent: 'unset',
  keepAwake: true,
  alwaysOneSet: false,
  addSetStanceMode: 'default',
  preferredAiModel: 'gemini',
  aiChatMode: 'quick',
  enableAiDebugContext: true,
  backgroundTheme: 'dark',
  featureOrder: ['workout', 'body', 'water', 'nutrition', 'zikan', 'routine', 'habit'],
  featureVisibility: {
    workout: true,
    body: true,
    water: true,
    nutrition: true,
    zikan: true,
    routine: true,
    habit: true,
  },
  aiCompanionMemory: '',
  lastExerciseChartMetric: 'volume',
  lastExerciseChartScale: 'day',
  exerciseChartPreferences: {},
  exercisePrCollapsedStances: {},
  lastHistoryChartMetric: 'volume',
  warmupEnabled: false,
  warmupThresholdPercent: 60,
  effective1RmEnabled: false,
};

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: initialSettings,

  loadSettings: (payload: LoadSettingsPayload) => set((state) => {
    const {
      defaultRest,
      autoRest,
      individualRestEnabled,
      timerNotification,
      timerVibrate,
      weightUnit,
      needsUnitSelection,
      bodyWeight,
      needsStyleSelection,
      aiTokensBalance,
      crashConsent,
      premiumUntil,
      isEarlyAdopter,
      keepAwake,
      alwaysOneSet,
      addSetStanceMode,
      preferredAiModel,
      aiChatMode,
      enableAiDebugContext,
      backgroundTheme,
      featureOrder,
      featureVisibility,
      aiCompanionMemory,
      lastExerciseChartMetric,
      lastExerciseChartScale,
      exerciseChartPreferences,
      exercisePrCollapsedStances,
      lastHistoryChartMetric,
      warmupEnabled,
      warmupThresholdPercent,
      effective1RmEnabled,
    } = payload;
    const finalIndividualRestEnabled = individualRestEnabled !== undefined ? individualRestEnabled : state.settings.individualRestEnabled;
    const finalTimerNotification = timerNotification !== undefined ? timerNotification : state.settings.timerNotification;
    const finalNeedsUnitSelection = needsUnitSelection !== undefined ? needsUnitSelection : state.settings.needsUnitSelection;
    const finalBodyWeight = bodyWeight !== undefined ? bodyWeight : state.settings.bodyWeight;
    const finalNeedsStyleSelection = needsStyleSelection !== undefined ? needsStyleSelection : state.settings.needsStyleSelection;
    const finalAiTokensBalance = aiTokensBalance !== undefined ? aiTokensBalance : state.settings.aiTokensBalance;
    const finalCrashConsent = crashConsent !== undefined ? crashConsent : state.settings.crashConsent;
    const finalPremiumUntil = premiumUntil !== undefined ? premiumUntil : state.settings.premiumUntil;
    const finalIsEarlyAdopter = isEarlyAdopter !== undefined ? isEarlyAdopter : state.settings.isEarlyAdopter;
    const finalKeepAwake = keepAwake !== undefined ? keepAwake : state.settings.keepAwake;
    const finalAlwaysOneSet = alwaysOneSet !== undefined ? alwaysOneSet : state.settings.alwaysOneSet;
    const finalAddSetStanceMode = addSetStanceMode !== undefined ? addSetStanceMode : state.settings.addSetStanceMode;
    const finalPreferredAiModel = preferredAiModel !== undefined ? preferredAiModel : state.settings.preferredAiModel;
    const finalAiChatMode = aiChatMode !== undefined ? aiChatMode : state.settings.aiChatMode;
    const finalEnableAiDebugContext = enableAiDebugContext !== undefined ? enableAiDebugContext : state.settings.enableAiDebugContext;
    const finalBackgroundTheme = backgroundTheme !== undefined ? backgroundTheme : state.settings.backgroundTheme;
    const finalFeatureOrder = featureOrder !== undefined ? featureOrder : state.settings.featureOrder;
    const finalFeatureVisibility = featureVisibility !== undefined ? featureVisibility : state.settings.featureVisibility;
    const finalAiCompanionMemory = aiCompanionMemory !== undefined ? aiCompanionMemory : state.settings.aiCompanionMemory;
    const finalLastExerciseChartMetric = lastExerciseChartMetric !== undefined ? lastExerciseChartMetric : state.settings.lastExerciseChartMetric;
    const finalLastExerciseChartScale = lastExerciseChartScale !== undefined ? lastExerciseChartScale : state.settings.lastExerciseChartScale;
    const finalExerciseChartPreferences = exerciseChartPreferences !== undefined ? exerciseChartPreferences : state.settings.exerciseChartPreferences;
    const finalExercisePrCollapsedStances = exercisePrCollapsedStances !== undefined ? exercisePrCollapsedStances : state.settings.exercisePrCollapsedStances;
    const finalLastHistoryChartMetric = lastHistoryChartMetric !== undefined ? lastHistoryChartMetric : state.settings.lastHistoryChartMetric;
    const finalWarmupEnabled = warmupEnabled !== undefined ? warmupEnabled : state.settings.warmupEnabled;
    const finalWarmupThresholdPercent = warmupThresholdPercent !== undefined ? warmupThresholdPercent : state.settings.warmupThresholdPercent;
    const finalEffective1RmEnabled = effective1RmEnabled !== undefined ? effective1RmEnabled : state.settings.effective1RmEnabled;

    const isPremium = computeIsPremium(finalPremiumUntil, finalIsEarlyAdopter);
    return {
      settings: {
        ...state.settings,
        defaultRest,
        autoRest,
        individualRestEnabled: finalIndividualRestEnabled,
        timerNotification: finalTimerNotification,
        timerVibrate,
        weightUnit,
        needsUnitSelection: finalNeedsUnitSelection,
        bodyWeight: finalBodyWeight,
        needsStyleSelection: finalNeedsStyleSelection,
        aiTokensBalance: finalAiTokensBalance,
        crashConsent: finalCrashConsent,
        premiumUntil: finalPremiumUntil,
        isEarlyAdopter: finalIsEarlyAdopter,
        isPremium,
        keepAwake: finalKeepAwake,
        alwaysOneSet: finalAlwaysOneSet,
        addSetStanceMode: finalAddSetStanceMode,
        preferredAiModel: finalPreferredAiModel,
        aiChatMode: finalAiChatMode,
        backgroundTheme: finalBackgroundTheme,
        featureOrder: finalFeatureOrder,
        featureVisibility: finalFeatureVisibility,
        aiCompanionMemory: finalAiCompanionMemory,
        lastExerciseChartMetric: finalLastExerciseChartMetric,
        lastExerciseChartScale: finalLastExerciseChartScale,
        exerciseChartPreferences: finalExerciseChartPreferences,
        exercisePrCollapsedStances: finalExercisePrCollapsedStances,
        lastHistoryChartMetric: finalLastHistoryChartMetric,
        warmupEnabled: finalWarmupEnabled,
        warmupThresholdPercent: finalWarmupThresholdPercent,
        effective1RmEnabled: finalEffective1RmEnabled,
      }
    };
  }),

  setIndividualRestEnabled: (individualRestEnabled: boolean) => set((state) => ({
    settings: { ...state.settings, individualRestEnabled }
  })),

  setWarmupEnabled: (warmupEnabled: boolean) => {
    saveSetting('warmup_enabled', warmupEnabled ? '1' : '0').catch(e => console.warn('Failed to save warmup_enabled', e));
    set((state) => ({
      settings: { ...state.settings, warmupEnabled }
    }));
  },

  setWarmupThresholdPercent: (warmupThresholdPercent: number) => {
    saveSetting('warmup_threshold_percent', String(warmupThresholdPercent)).catch(e => console.warn('Failed to save warmup_threshold_percent', e));
    set((state) => ({
      settings: { ...state.settings, warmupThresholdPercent }
    }));
  },

  setEffective1RmEnabled: (effective1RmEnabled: boolean) => {
    saveSetting('effective_1rm_enabled', effective1RmEnabled ? '1' : '0').catch(e => console.warn('Failed to save effective_1rm_enabled', e));
    set((state) => ({
      settings: { ...state.settings, effective1RmEnabled }
    }));
  },

  setTimerNotification: (timerNotification: boolean) => set((state) => ({
    settings: { ...state.settings, timerNotification }
  })),

  setBackgroundTheme: (theme: 'dark' | 'pureBlack') => {
    saveSetting('background_theme', theme).catch(e => console.warn('Failed to save background_theme setting', e));
    set((state) => ({
      settings: { ...state.settings, backgroundTheme: theme }
    }));
  },

  setPreferredAiModel: (model: 'gemini' | 'gemma-31b' | 'gemma-26b' | 'deepseek') => {
    saveSetting('preferred_ai_model', model).catch(e => console.warn('Failed to save preferred_ai_model setting', e));
    set((state) => ({
      settings: { ...state.settings, preferredAiModel: model }
    }));
  },

  setAiChatMode: (mode: 'quick' | 'thinking') => {
    saveSetting('ai_chat_mode', mode).catch(e => console.warn('Failed to save ai_chat_mode setting', e));
    set((state) => ({
      settings: { ...state.settings, aiChatMode: mode }
    }));
  },

  setEnableAiDebugContext: (enabled: boolean) => {
    saveSetting('enable_ai_debug_context', enabled ? 'true' : 'false').catch(e => console.warn('Failed to save enable_ai_debug_context setting', e));
    set((state) => ({
      settings: { ...state.settings, enableAiDebugContext: enabled }
    }));
  },

  setFeatureConfig: (order: FeatureId[], visibility: Record<FeatureId, boolean>) => {
    saveSetting('feature_order', JSON.stringify(order)).catch(e => console.warn('Failed to save feature_order setting', e));
    saveSetting('feature_visibility', JSON.stringify(visibility)).catch(e => console.warn('Failed to save feature_visibility setting', e));
    set((state) => ({
      settings: { ...state.settings, featureOrder: order, featureVisibility: visibility }
    }));
  },

  setPremiumUntil: (premiumUntil) => set((state) => {
    const isPremium = computeIsPremium(premiumUntil, state.settings.isEarlyAdopter);
    return {
      settings: { ...state.settings, premiumUntil, isPremium }
    };
  }),

  updatePremiumStatus: (premiumUntil) => set((state) => {
    const isPremium = computeIsPremium(premiumUntil, state.settings.isEarlyAdopter);
    return {
      settings: { ...state.settings, premiumUntil, aiTokensBalance: 20, isPremium }
    };
  }),

  setIsEarlyAdopter: (isEarlyAdopter) => set((state) => {
    const isPremium = computeIsPremium(state.settings.premiumUntil, isEarlyAdopter);
    return {
      settings: { ...state.settings, isEarlyAdopter, isPremium }
    };
  }),

  setBodyWeight: (weight: number | null) => set((state) => ({
    settings: { ...state.settings, bodyWeight: weight }
  })),

  setAITokensBalance: (balance: number) => set((state) => ({
    settings: { ...state.settings, aiTokensBalance: balance }
  })),

  loadCustomStances: (stances: string[]) => set((state) => ({
    settings: { ...state.settings, customStances: stances }
  })),

  addCustomStance: (stance: string) => set((state) => ({
    settings: { ...state.settings, customStances: Array.from(new Set([...state.settings.customStances, stance])) }
  })),

  removeCustomStance: (stance: string) => set((state) => ({
    settings: { ...state.settings, customStances: state.settings.customStances.filter(s => s !== stance) }
  })),

  setDisplayFields: (fields) => set((state) => ({
    settings: {
      ...state.settings,
      displayFields: { ...state.settings.displayFields, ...fields }
    }
  })),

  setCrashConsent: (crashConsent) => set((state) => ({
    settings: { ...state.settings, crashConsent }
  })),

  setKeepAwake: (keepAwake) => set((state) => ({
    settings: { ...state.settings, keepAwake }
  })),

  setAlwaysOneSet: (alwaysOneSet) => set((state) => ({
    settings: { ...state.settings, alwaysOneSet }
  })),

  setAddSetStanceMode: (addSetStanceMode) => set((state) => ({
    settings: { ...state.settings, addSetStanceMode }
  })),

  setAiCompanionMemory: async (memory: string) => {
    await saveSetting('ai_companion_memory', memory);
    set((state) => ({
      settings: { ...state.settings, aiCompanionMemory: memory }
    }));
    triggerDebouncedDriveUpload('ai_memory_update', 10000);
  },

  setLastExerciseChartMetric: (metric: ExerciseChartMetric) => {
    saveSetting('last_exercise_chart_metric', metric).catch(e => console.warn('Failed to save last_exercise_chart_metric', e));
    set((state) => ({
      settings: { ...state.settings, lastExerciseChartMetric: metric }
    }));
  },

  setLastExerciseChartScale: (scale: ExerciseChartScale) => {
    saveSetting('last_exercise_chart_scale', scale).catch(e => console.warn('Failed to save last_exercise_chart_scale', e));
    set((state) => ({
      settings: { ...state.settings, lastExerciseChartScale: scale }
    }));
  },

  setExerciseChartPreference: (exerciseId: number, patch: Partial<ExerciseChartPreference>) => {
    set((state) => {
      const exKey = String(exerciseId);
      const currentForEx = state.settings.exerciseChartPreferences[exKey] || {};
      const nextForEx: ExerciseChartPreference = { ...currentForEx, ...patch };
      const nextPrefs: ExerciseChartPreferencesMap = {
        ...state.settings.exerciseChartPreferences,
        [exKey]: nextForEx,
      };
      saveSetting('exercise_chart_preferences', JSON.stringify(nextPrefs)).catch(e =>
        console.warn('Failed to save exercise_chart_preferences', e)
      );

      let nextMetric = state.settings.lastExerciseChartMetric;
      if (patch.metric !== undefined) {
        nextMetric = patch.metric;
        saveSetting('last_exercise_chart_metric', patch.metric).catch(e =>
          console.warn('Failed to save last_exercise_chart_metric', e)
        );
      }

      let nextScale = state.settings.lastExerciseChartScale;
      if (patch.scale !== undefined) {
        nextScale = patch.scale;
        saveSetting('last_exercise_chart_scale', patch.scale).catch(e =>
          console.warn('Failed to save last_exercise_chart_scale', e)
        );
      }

      return {
        settings: {
          ...state.settings,
          exerciseChartPreferences: nextPrefs,
          lastExerciseChartMetric: nextMetric,
          lastExerciseChartScale: nextScale,
        }
      };
    });
  },

  setExercisePrStanceCollapsed: (exerciseId: number, variation: string, isCollapsed: boolean) => {
    set((state) => {
      const exKey = String(exerciseId);
      const currentForEx = state.settings.exercisePrCollapsedStances[exKey] || {};
      if (currentForEx[variation] === isCollapsed) {
        return state;
      }
      const nextMap: ExercisePrCollapsedStancesMap = {
        ...state.settings.exercisePrCollapsedStances,
        [exKey]: {
          ...currentForEx,
          [variation]: isCollapsed,
        },
      };
      saveSetting('exercise_pr_collapsed_stances', JSON.stringify(nextMap)).catch(e =>
        console.warn('Failed to save exercise_pr_collapsed_stances', e)
      );
      return {
        settings: {
          ...state.settings,
          exercisePrCollapsedStances: nextMap,
        }
      };
    });
  },

  setLastHistoryChartMetric: (metric: WorkoutHistoryChartMetric) => {
    saveSetting('last_history_chart_metric', metric).catch(e => console.warn('Failed to save last_history_chart_metric', e));
    set((state) => ({
      settings: { ...state.settings, lastHistoryChartMetric: metric }
    }));
  },


  resetSettings: () => set({
    settings: {
      ...initialSettings,
      needsUnitSelection: true,
      needsStyleSelection: true,
    }
  }),
}));
