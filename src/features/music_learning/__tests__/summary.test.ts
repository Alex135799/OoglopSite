import { describe, expect, it } from 'vitest';
import {
  buildPerformanceSummary,
  buildResultsForSave,
  chunkNoteResults,
} from '../domain/summary';
import type { NoteResult, TimelineEvent } from '../domain/types';

function event(id: string, startMs: number, midi: number): TimelineEvent {
  return {
    id,
    trackIndex: 0,
    barIndex: 0,
    beatIndex: 0,
    startMs,
    durationMs: 200,
    midi,
    graded: true,
    chordBeat: false,
  };
}

function result(
  eventId: string,
  expectedMidi: number,
  outcome: NoteResult['outcome'],
  deltaMs: number | null = null,
): NoteResult {
  return {
    eventId,
    barIndex: 0,
    beatIndex: 0,
    expectedMidi,
    playedMidi: outcome === 'miss' ? null : expectedMidi,
    expectedMs: 0,
    playedMs: outcome === 'miss' ? null : deltaMs,
    deltaMs,
    outcome,
  };
}

const expected = [event('n1', 0, 60), event('n2', 500, 62), event('n3', 1000, 64)];

describe('performance summary', () => {
  it('builds accuracy, timing and streak fields from results', () => {
    const summary = buildPerformanceSummary({
      userId: 'u1',
      song: { songId: 's1', title: 'Song' },
      performanceId: 'p1',
      kind: 'PERFORMANCE',
      preset: 'standard',
      tempoPercent: 100,
      trackIndex: 0,
      startedAt: '2026-12-09T10:00:00.000Z',
      endedAt: '2026-12-09T10:05:00.000Z',
      activePracticeMs: 240_000,
      sessionDurationMs: 300_000,
      timezone: 'UTC',
      expected,
      results: [
        result('n1', 60, 'hit', 20),
        result('n2', 62, 'wrong_pitch', 10),
        result('n3', 64, 'hit', -10),
        {
          eventId: null,
          barIndex: -1,
          beatIndex: -1,
          expectedMidi: null,
          playedMidi: 70,
          expectedMs: null,
          playedMs: 750,
          deltaMs: null,
          outcome: 'extra',
        },
      ],
    });

    expect(summary.notesGraded).toBe(3);
    expect(summary.notesHit).toBe(2);
    expect(summary.notesWrongPitch).toBe(1);
    expect(summary.notesExtra).toBe(1);
    expect(summary.accuracy).toBeCloseTo(2 / 3);
    expect(summary.timingMeanAbsMs).toBe(15);
    expect(summary.timingBiasMs).toBe(5);
    expect(summary.bestStreak).toBe(1);
    expect(summary.localDate).toBe('2026-12-09');
    expect(summary.noteChunkCount).toBe(1);
  });

  it('synthesizes misses for expected notes that have no result', () => {
    const results = buildResultsForSave(expected, [result('n1', 60, 'hit', 0)]);
    expect(results.map((item) => item.outcome)).toEqual(['hit', 'miss', 'miss']);
  });

  it('caps extras and chunks note results', () => {
    const results = buildResultsForSave(
      [],
      Array.from({ length: 600 }, (_, index) => ({
        eventId: null,
        barIndex: -1,
        beatIndex: -1,
        expectedMidi: null,
        playedMidi: 60 + (index % 12),
        expectedMs: null,
        playedMs: index,
        deltaMs: null,
        outcome: 'extra' as const,
      })),
    );
    expect(results).toHaveLength(500);
    expect(chunkNoteResults(results, 250)).toHaveLength(2);
  });
});
