// ワークアウトセットの型定義
export interface WorkoutSet {
  id?: number | string;
  set_number: number;
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  is_completed?: boolean | number;
  is_warmup?: boolean | number;
  rest_seconds?: number | null;
  work_seconds?: number | null;
  speed?: number | null;
  incline?: number | null;
  side?: string | null;
  variation?: string | null;
  stance?: string | null;
  start_heart_rate?: number | null;
  end_heart_rate?: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  recovery_heart_rate_delta?: number | null;
}

// ワークアウトエクササイズの型定義
export interface WorkoutExercise {
  exercise_id: number;
  notes?: string | null;
  sets: WorkoutSet[];
}

// ルーティンセットの型定義
export interface RoutineSet {
  set_number: number;
  reps: number | null;
  weight: number | null;
  weight_percent?: number | null;
  rpe: number | null;
  is_warmup?: boolean | number;
  speed?: number | null;
  incline?: number | null;
  side?: string | null;
  variation?: string | null;
  stance?: string | null;
  start_heart_rate?: number | null;
  end_heart_rate?: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  recovery_heart_rate_delta?: number | null;
}

// ルーティンエクササイズの型定義
export interface RoutineExercise {
  id: number;
  name: string;
  is_unilateral?: number;
  equipment?: string;
  muscle_group?: string;
  default_variation?: string | null;
  default_stance?: string | null;
  weight_step?: number;
  rest_seconds?: number | null;
  warmup_threshold_percent?: number | null;
  weight_mode?: 'weight' | 'percent';
  sets: RoutineSet[];
}

export interface Exercise {
  id: number;
  name: string;
  muscle_group: string;
  equipment: string;
  is_unilateral?: number;
  default_variation?: string | null;
  default_stance?: string | null;
  weight_step?: number;
  rest_seconds?: number | null;
  warmup_threshold_percent?: number | null;
}

// DB レコード（workoutsテーブル）の型定義
export interface WorkoutRow {
  id: number;
  title: string;
  start_time: string;
  end_time: string;
  notes: string | null;
  calories: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  calories_burned?: number | null;
  routine_id?: number | null;
}

// DB レコード（workout_exercisesテーブル等結合）の型定義
export interface WorkoutExerciseRow {
  workout_exercise_id: number;
  exercise_id: number;
  exercise_name: string;
  equipment?: string;
  muscle_group?: string;
  weight_step?: number;
  notes: string | null;
}

// DB レコード（workout_setsテーブル）の型定義
export interface WorkoutSetRow {
  id: number;
  set_number: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rest_seconds: number | null;
  work_seconds: number | null;
  speed: number | null;
  incline: number | null;
  side: string | null;
  variation: string | null;
  stance: string | null;
  start_heart_rate?: number | null;
  end_heart_rate?: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  recovery_heart_rate_delta?: number | null;
  is_completed: number | boolean;
  is_warmup?: number | boolean;
}

export interface WaterLog {
  id: number;
  amount: number;
  timestamp: number;
  date: string;
  caffeine?: number;
}

export interface TimeLog {
  id: number;
  activity_name: string;
  start_time: string;
  end_time: string;
  date: string;
  duration_minutes: number;
}

export interface HabitItem {
  id: number;
  name: string;
  color: string;
  created_at: number;
  sort_order: number;
  target_count?: number;
  is_hidden?: number;
}

export interface HabitLog {
  id: number;
  habit_item_id: number;
  timestamp: number;
  date: string;
}

export interface PresetRoutine {
  title: string;
  description: string;
  exerciseNames: string[];
}

export interface WorkoutWithStats extends WorkoutRow {
  exercise_count: number;
  total_sets?: number;
  volume: number | null;
}

export interface FullWorkoutExerciseSet {
  id: number;
  set_number: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rest_seconds: number | null;
  work_seconds: number | null;
  speed: number | null;
  incline: number | null;
  side: string | null;
  variation: string | null;
  stance: string | null;
  start_heart_rate?: number | null;
  end_heart_rate?: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  recovery_heart_rate_delta?: number | null;
  is_completed: boolean;
  is_warmup?: boolean;
}

export interface FullWorkoutExercise {
  workout_exercise_id: number;
  exercise_id: number;
  exercise_name: string;
  equipment?: string;
  muscle_group?: string;
  weight_step?: number;
  notes: string | null;
  sets: FullWorkoutExerciseSet[];
}

export interface FullWorkoutData {
  id: number;
  title: string;
  start_time: string;
  end_time: string | null;
  notes: string | null;
  calories: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  exercises: FullWorkoutExercise[];
}

// ===== 栄養管理 (Nutrition) =====

export interface MealLog {
  id: number;
  date: string;
  meal_type?: string;
  meal_time?: string;
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  sodium: number;
  fiber: number;
  photo_url?: string | null;
  memo?: string;
  created_at: number;
  preset_log_group_id?: string | null;
  preset_name?: string | null;
}

export interface MealFavorite {
  id: number;
  name: string;
  meal_type?: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  sodium: number;
  fiber: number;
  memo?: string;
  created_at: number;
  sort_order?: number;
}

export type MealPresetKind = 'set' | 'recipe';
export type MealPresetItemCategory = 'ingredient' | 'seasoning' | 'other';

export interface MealPreset {
  id: number;
  name: string;
  meal_type?: string;
  meal_time?: string;
  scheduled_days?: string; // 例: "1,2,3,4,5" (0=日, 1=月, ..., 6=土)
  memo?: string;
  sort_order?: number;
  created_at: number;
  preset_kind?: MealPresetKind;
  servings?: number;
  cooking_time_minutes?: number | null;
  recipe_steps?: string | null;
}

export interface MealPresetItem {
  id: number;
  preset_id: number;
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  sodium: number;
  fiber: number;
  memo?: string;
  sort_order?: number;
  item_category?: MealPresetItemCategory;
  base_amount?: number;
  unit?: string;
}

export interface MealPresetWithItems extends MealPreset {
  items: MealPresetItem[];
}

export interface NutritionGoals {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  sodium: number;
  fiber: number;
  gender?: 'male' | 'female';
  age?: number;
  height?: number;
  weight?: number;
  activity_level?: 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';
  goal_type?: 'cut' | 'maintain' | 'bulk';
  setting_mode?: 'cal_pfc' | 'pfc_p' | 'cal_p_weight_f' | 'manual';
  pfc_ratio?: { p: number; f: number; c: number };
  fat_per_weight?: number;
  ai_url?: string;
}

export interface AutophagyConfig {
  id?: number;
  enabled: boolean;
  target_hours: number;
  start_time?: string;
  notified: boolean;
  auto_sync_with_last_meal: boolean;
}




