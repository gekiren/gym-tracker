import { format } from 'date-fns';
import i18n, { translateExercise, translateStance } from '../i18n';
import { roundVolume } from './workoutStats';

type SetData = {
  set_number: number;
  weight: number;
  reps: number;
  rpe?: number;
  rest_seconds?: number;
  work_seconds?: number;
  stance?: string | null;
};

type WorkoutExerciseData = {
  exercise_name: string;
  notes?: string;
  sets: SetData[];
  default_stance?: string | null;
};

type WorkoutData = {
  title: string;
  start_time: string;
  notes?: string;
  exercises: WorkoutExerciseData[];
};

/**
 * ワークアウト内容をMarkdown形式に変換します。
 */
export const formatWorkoutToMarkdown = (workout: WorkoutData): string => {
  const dateStr = format(new Date(workout.start_time), 'yyyy-MM-dd HH:mm');
  let md = `# ${workout.title}\n`;
  md += `**${i18n.t('ui.markdown.date_label')}**: ${dateStr}\n\n`;
  
  if (workout.notes) {
    md += `> ${workout.notes}\n\n`;
  }

  md += `## ${i18n.t('ui.markdown.content_title')}\n`;
  workout.exercises.forEach((ex) => {
    md += `### ${translateExercise(ex.exercise_name)}\n`;
    if (ex.notes) {
      md += `${i18n.t('ui.markdown.exercise_note')}: ${ex.notes}\n\n`;
    }
    md += `| Set | Stance | Weight | Reps | RPE | Time/Rest |\n`;
    md += `|---|---|---|---|---|---|\n`;
    ex.sets.forEach((set) => {
      const w = set.weight ? `${set.weight} ${i18n.t('ui.common.weight_unit')}` : '-';
      const r = set.reps ? `${set.reps}` : '-';
      const rpe = set.rpe ? `@${set.rpe}` : '-';
      const stance = set.stance ? translateStance(set.stance) : '-';
      let timeStr = '';
      const fmtTime = (secs: number) => {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return m > 0 ? `${m}m${s.toString().padStart(2, '0')}s` : `${s}s`;
      };
      if (set.work_seconds != null && set.work_seconds > 0) timeStr += `${fmtTime(set.work_seconds)}`;
      if (set.rest_seconds != null && set.rest_seconds > 0) {
         if (timeStr) timeStr += ' / ';
         timeStr += `rest ${fmtTime(set.rest_seconds)}`;
      }
      if (!timeStr) timeStr = '-';
      md += `| ${set.set_number} | ${stance} | ${w} | ${r} | ${rpe} | ${timeStr} |\n`;
    });
    md += `\n`;
  });

  return md;
};

/**
 * 特定の種目のこれまでの履歴をMarkdown形式に変換します。
 */
export const formatExerciseHistoryToMarkdown = (exerciseName: string, history: { date: string, maxWeight: number, totalVolume: number }[]): string => {
  let md = `# ${i18n.t('ui.markdown.history_title', { name: translateExercise(exerciseName) })}\n\n`;
  md += `| ${i18n.t('ui.markdown.date_label')} | ${i18n.t('ui.markdown.max_weight')} | ${i18n.t('ui.markdown.volume')} |\n`;
  md += `|---|---|---|\n`;
  history.forEach((h) => {
    const d = format(new Date(h.date), 'yyyy-MM-dd');
    md += `| ${d} | ${h.maxWeight} ${i18n.t('ui.common.weight_unit')} | ${roundVolume(h.totalVolume)} ${i18n.t('ui.common.weight_unit')} |\n`;
  });
  return md;
};
