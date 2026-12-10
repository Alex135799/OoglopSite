import type {
  DayStat,
  GlobalStats,
  PerformanceSummary,
  SongStats,
  StreakSummary,
} from './types';

export function localDateFor(iso: string, timezone: string): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(iso));
}

export function addDaysToLocalDate(localDate: string, days: number): string {
  const [year, month, day] = localDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function computeStreaks(days: DayStat[], todayLocalDate: string): StreakSummary {
  const active = [...new Set(days.filter((day) => day.performanceCount > 0).map((day) => day.localDate))].sort();

  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const date of active) {
    if (previous && addDaysToLocalDate(previous, 1) === date) {
      run += 1;
    } else {
      run = 1;
    }
    longest = Math.max(longest, run);
    previous = date;
  }

  const activeSet = new Set(active);
  const practicedToday = activeSet.has(todayLocalDate);
  let cursor = practicedToday ? todayLocalDate : addDaysToLocalDate(todayLocalDate, -1);
  let current = 0;
  while (activeSet.has(cursor)) {
    current += 1;
    cursor = addDaysToLocalDate(cursor, -1);
  }

  return { current, longest, practicedToday };
}

export function formatDurationMs(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0m';
  }
  const totalMinutes = Math.round(value / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

export function formatAccuracy(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function averageAccuracy(totalAccuracySum: number, attempts: number): number {
  return attempts > 0 ? totalAccuracySum / attempts : 0;
}

export interface HistorySummary {
  attempts: number;
  bestAccuracy: number;
  averageAccuracy: number;
  lastAccuracy: number;
  totalPracticeMs: number;
  lastPracticedAt: string | null;
  accuracyPoints: { createdAt: string; accuracy: number }[];
}

export function summarizeHistory(performances: PerformanceSummary[]): HistorySummary {
  const runs = performances.filter((performance) => performance.kind === 'PERFORMANCE');
  if (runs.length === 0) {
    return {
      attempts: 0,
      bestAccuracy: 0,
      averageAccuracy: 0,
      lastAccuracy: 0,
      totalPracticeMs: 0,
      lastPracticedAt: null,
      accuracyPoints: [],
    };
  }

  const sorted = [...runs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const totalAccuracy = runs.reduce((sum, run) => sum + run.accuracy, 0);
  const totalPracticeMs = runs.reduce((sum, run) => sum + run.activePracticeMs, 0);
  const last = sorted[sorted.length - 1];

  return {
    attempts: runs.length,
    bestAccuracy: Math.max(...runs.map((run) => run.accuracy)),
    averageAccuracy: totalAccuracy / runs.length,
    lastAccuracy: last.accuracy,
    totalPracticeMs,
    lastPracticedAt: last.createdAt,
    accuracyPoints: sorted.map((run) => ({ createdAt: run.createdAt, accuracy: run.accuracy })),
  };
}

export function mergeGlobalStats(previous: GlobalStats | null, summary: PerformanceSummary): GlobalStats {
  const isPerformance = summary.kind === 'PERFORMANCE';
  const base: GlobalStats = previous ?? {
    totalPerformances: 0,
    totalPracticeMs: 0,
    totalGraded: 0,
    totalHit: 0,
    totalMissed: 0,
    totalAccuracySum: 0,
    lastPracticedAt: null,
  };

  return {
    totalPerformances: base.totalPerformances + (isPerformance ? 1 : 0),
    totalPracticeMs: base.totalPracticeMs + summary.activePracticeMs,
    totalGraded: base.totalGraded + (isPerformance ? summary.notesGraded : 0),
    totalHit: base.totalHit + (isPerformance ? summary.notesHit : 0),
    totalMissed: base.totalMissed + (isPerformance ? summary.notesMissed : 0),
    totalAccuracySum: base.totalAccuracySum + (isPerformance ? summary.accuracy : 0),
    lastPracticedAt: summary.createdAt,
  };
}

export function mergeSongStats(previous: SongStats | null, summary: PerformanceSummary): SongStats {
  const isPerformance = summary.kind === 'PERFORMANCE';
  const base: SongStats = previous ?? {
    songId: summary.songId,
    attempts: 0,
    totalPracticeMs: 0,
    totalGraded: 0,
    totalHit: 0,
    totalMissed: 0,
    totalAccuracySum: 0,
    lastAccuracy: 0,
    lastPracticedAt: summary.createdAt,
  };

  return {
    songId: summary.songId,
    attempts: base.attempts + (isPerformance ? 1 : 0),
    totalPracticeMs: base.totalPracticeMs + summary.activePracticeMs,
    totalGraded: base.totalGraded + (isPerformance ? summary.notesGraded : 0),
    totalHit: base.totalHit + (isPerformance ? summary.notesHit : 0),
    totalMissed: base.totalMissed + (isPerformance ? summary.notesMissed : 0),
    totalAccuracySum: base.totalAccuracySum + (isPerformance ? summary.accuracy : 0),
    lastAccuracy: isPerformance ? summary.accuracy : base.lastAccuracy,
    lastPracticedAt: summary.createdAt,
  };
}
