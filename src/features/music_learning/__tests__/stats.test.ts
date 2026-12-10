import { describe, expect, it } from 'vitest';
import {
  addDaysToLocalDate,
  averageAccuracy,
  computeStreaks,
  formatDurationMs,
  localDateFor,
  mergeGlobalStats,
  summarizeHistory,
} from '../domain/stats';
import type { DayStat, PerformanceSummary } from '../domain/types';

function summary(overrides: Partial<PerformanceSummary> = {}): PerformanceSummary {
  return {
    userId: 'u1',
    performanceId: 'p1',
    entityType: 'PERFORMANCE',
    songId: 's1',
    songTitleSnapshot: 'Song',
    kind: 'PERFORMANCE',
    startedAt: '2026-12-09T10:00:00.000Z',
    createdAt: '2026-12-09T10:05:00.000Z',
    localDate: '2026-12-09',
    timezone: 'UTC',
    preset: 'standard',
    tempoPercent: 100,
    trackIndex: 0,
    sessionDurationMs: 300_000,
    activePracticeMs: 240_000,
    notesGraded: 100,
    notesHit: 80,
    notesMissed: 20,
    notesWrongPitch: 0,
    notesExtra: 2,
    accuracy: 0.8,
    timingMeanAbsMs: 20,
    timingBiasMs: 5,
    bestStreak: 12,
    sections: [],
    noteChunkCount: 1,
    ...overrides,
  };
}

describe('stats domain', () => {
  it('formats local dates in the requested timezone', () => {
    expect(localDateFor('2026-12-09T02:00:00.000Z', 'America/New_York')).toBe('2026-12-08');
  });

  it('adds days across month boundaries', () => {
    expect(addDaysToLocalDate('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('computes current and longest streaks', () => {
    const days: DayStat[] = [
      { localDate: '2026-12-06', practiceMs: 1, performanceCount: 1 },
      { localDate: '2026-12-07', practiceMs: 1, performanceCount: 1 },
      { localDate: '2026-12-08', practiceMs: 1, performanceCount: 1 },
      { localDate: '2026-12-09', practiceMs: 1, performanceCount: 1 },
    ];
    expect(computeStreaks(days, '2026-12-09')).toEqual({
      current: 4,
      longest: 4,
      practicedToday: true,
    });
  });

  it('summarizes performance history', () => {
    const history = summarizeHistory([
      summary({ performanceId: 'p1', accuracy: 0.6, createdAt: '2026-12-01T10:00:00.000Z' }),
      summary({ performanceId: 'p2', accuracy: 0.9, createdAt: '2026-12-02T10:00:00.000Z' }),
      summary({ performanceId: 'p3', kind: 'PRACTICE', accuracy: 0.1 }),
    ]);
    expect(history.attempts).toBe(2);
    expect(history.bestAccuracy).toBe(0.9);
    expect(history.averageAccuracy).toBeCloseTo(0.75);
    expect(history.lastAccuracy).toBe(0.9);
  });

  it('does not add accuracy counters for practice sessions', () => {
    const merged = mergeGlobalStats(null, summary({ kind: 'PRACTICE', accuracy: 0 }));
    expect(merged.totalPerformances).toBe(0);
    expect(merged.totalGraded).toBe(0);
    expect(merged.totalPracticeMs).toBe(240_000);
  });

  it('formats durations and averages', () => {
    expect(formatDurationMs(0)).toBe('0m');
    expect(formatDurationMs(90_000)).toBe('2m');
    expect(formatDurationMs(3_600_000)).toBe('1h');
    expect(averageAccuracy(1.6, 2)).toBe(0.8);
  });
});
