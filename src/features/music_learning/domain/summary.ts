import { localDateFor } from './stats';
import { NOTE_RESULT_CHUNK_SIZE } from './timeline';
import type {
  NoteResult,
  PerformanceKind,
  PerformanceSummary,
  ScoringPreset,
  SectionSummary,
  Song,
  TimelineEvent,
} from './types';

export interface BuildSummaryInput {
  userId: string;
  song: Pick<Song, 'songId' | 'title'>;
  performanceId?: string;
  kind: PerformanceKind;
  preset: ScoringPreset;
  tempoPercent: number;
  trackIndex: number;
  startedAt: string;
  endedAt: string;
  activePracticeMs: number;
  sessionDurationMs: number;
  timezone: string;
  expected: TimelineEvent[];
  results: NoteResult[];
  resultsPerChunk?: number;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `perf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildSections(expected: TimelineEvent[], byEventId: Map<string, NoteResult>): SectionSummary[] {
  const groups = new Map<number, { barStart: number; barEnd: number; graded: number; hit: number; missed: number }>();
  for (const event of expected) {
    const groupIndex = Math.floor(event.barIndex / 8);
    const barStart = groupIndex * 8;
    const barEnd = barStart + 7;
    const group = groups.get(groupIndex) ?? { barStart, barEnd, graded: 0, hit: 0, missed: 0 };
    group.graded += 1;
    group.barEnd = Math.max(group.barEnd, event.barIndex);
    const result = byEventId.get(event.id);
    if (result?.outcome === 'hit') {
      group.hit += 1;
    } else if (result?.outcome === 'miss' || result?.outcome === 'wrong_pitch') {
      group.missed += 1;
    }
    groups.set(groupIndex, group);
  }

  return [...groups.values()]
    .sort((a, b) => a.barStart - b.barStart)
    .map((group) => ({
      barStart: group.barStart,
      barEnd: group.barEnd,
      graded: group.graded,
      hit: group.hit,
      missed: group.missed,
      accuracy: group.graded > 0 ? group.hit / group.graded : 0,
    }));
}

export function buildPerformanceSummary(input: BuildSummaryInput): PerformanceSummary {
  const expected = input.expected;
  const byEventId = new Map<string, NoteResult>();
  let extras = 0;
  for (const result of input.results) {
    if (result.eventId) {
      byEventId.set(result.eventId, result);
    } else if (result.outcome === 'extra') {
      extras += 1;
    }
  }

  let hits = 0;
  let misses = 0;
  let wrongPitch = 0;
  let timingAbsSum = 0;
  let timingSignedSum = 0;
  let timingCount = 0;
  let bestStreak = 0;
  let streak = 0;

  for (const event of expected) {
    const result = byEventId.get(event.id);
    if (result?.outcome === 'hit') {
      hits += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      if (result.deltaMs !== null) {
        timingAbsSum += Math.abs(result.deltaMs);
        timingSignedSum += result.deltaMs;
        timingCount += 1;
      }
    } else {
      streak = 0;
      if (result?.outcome === 'wrong_pitch') {
        wrongPitch += 1;
      } else {
        misses += 1;
      }
    }
  }

  const graded = expected.length;
  const totalStoredResults = input.results.length;
  const createdAt = input.endedAt;
  const performanceId = input.performanceId ?? newId();

  return {
    userId: input.userId,
    performanceId,
    entityType: 'PERFORMANCE',
    songId: input.song.songId,
    songTitleSnapshot: input.song.title,
    kind: input.kind,
    startedAt: input.startedAt,
    createdAt,
    localDate: localDateFor(createdAt, input.timezone),
    timezone: input.timezone,
    preset: input.preset,
    tempoPercent: input.tempoPercent,
    trackIndex: input.trackIndex,
    sessionDurationMs: Math.max(0, input.sessionDurationMs),
    activePracticeMs: Math.max(0, input.activePracticeMs),
    notesGraded: graded,
    notesHit: hits,
    notesMissed: misses,
    notesWrongPitch: wrongPitch,
    notesExtra: extras,
    accuracy: graded > 0 ? hits / graded : 0,
    timingMeanAbsMs: timingCount > 0 ? timingAbsSum / timingCount : 0,
    timingBiasMs: timingCount > 0 ? timingSignedSum / timingCount : 0,
    bestStreak,
    sections: buildSections(expected, byEventId),
    noteChunkCount: Math.ceil(totalStoredResults / (input.resultsPerChunk ?? NOTE_RESULT_CHUNK_SIZE)),
  };
}

export function chunkNoteResults(
  results: NoteResult[],
  chunkSize = NOTE_RESULT_CHUNK_SIZE,
): NoteResult[][] {
  const size = Math.max(1, chunkSize);
  const chunks: NoteResult[][] = [];
  for (let i = 0; i < results.length; i += size) {
    chunks.push(results.slice(i, i + size));
  }
  return chunks;
}

export function buildResultsForSave(
  expected: TimelineEvent[],
  results: NoteResult[],
  maxExtras = 500,
): NoteResult[] {
  const byEventId = new Map<string, NoteResult>();
  const extras: NoteResult[] = [];
  for (const result of results) {
    if (result.eventId) {
      byEventId.set(result.eventId, result);
    } else if (result.outcome === 'extra' && extras.length < maxExtras) {
      extras.push(result);
    }
  }

  const complete: NoteResult[] = expected.map((event) => {
    return (
      byEventId.get(event.id) ?? {
        eventId: event.id,
        barIndex: event.barIndex,
        beatIndex: event.beatIndex,
        expectedMidi: event.midi,
        playedMidi: null,
        expectedMs: event.startMs,
        playedMs: null,
        deltaMs: null,
        outcome: 'miss',
      }
    );
  });

  return [...complete, ...extras].sort((a, b) => {
    const aTime = a.expectedMs ?? a.playedMs ?? 0;
    const bTime = b.expectedMs ?? b.playedMs ?? 0;
    return aTime - bTime;
  });
}
