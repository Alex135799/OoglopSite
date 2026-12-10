import type { NoteResult, TimelineEvent } from './types';

export interface Detection {
  midi: number;
  atMs: number;
}

export interface MatchUpdate {
  result: NoteResult;
  expected: TimelineEvent | null;
}

export interface MatcherSnapshot {
  results: NoteResult[];
  expected: TimelineEvent[];
  extras: NoteResult[];
}

export class NoteMatcher {
  private readonly expected: TimelineEvent[];
  private readonly windowMs: number;
  private readonly halfWindowMs: number;
  private readonly results: (NoteResult | null)[];
  private readonly matched: boolean[];
  private readonly extras: NoteResult[] = [];
  private scanStart = 0;

  constructor(expected: TimelineEvent[], windowMs: number) {
    this.expected = [...expected].sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
    this.windowMs = Math.max(1, windowMs);
    this.halfWindowMs = this.windowMs / 2;
    this.results = new Array(this.expected.length).fill(null);
    this.matched = new Array(this.expected.length).fill(false);
  }

  get expectedEvents(): TimelineEvent[] {
    return this.expected;
  }

  get extrasSoFar(): NoteResult[] {
    return [...this.extras];
  }

  handleDetected(detection: Detection): MatchUpdate | null {
    let bestIndex = -1;
    let bestDelta = Number.POSITIVE_INFINITY;

    for (let i = this.scanStart; i < this.expected.length; i += 1) {
      const event = this.expected[i];
      if (event.startMs > detection.atMs + this.halfWindowMs) {
        break;
      }
      if (this.matched[i]) {
        continue;
      }
      const delta = Math.abs(event.startMs - detection.atMs);
      if (delta <= this.halfWindowMs && delta < bestDelta) {
        bestIndex = i;
        bestDelta = delta;
      }
    }

    if (bestIndex < 0) {
      const extra: NoteResult = {
        eventId: null,
        barIndex: -1,
        beatIndex: -1,
        expectedMidi: null,
        playedMidi: detection.midi,
        expectedMs: null,
        playedMs: detection.atMs,
        deltaMs: null,
        outcome: 'extra',
      };
      this.extras.push(extra);
      return { result: extra, expected: null };
    }

    const event = this.expected[bestIndex];
    const hit = event.midi === detection.midi;
    const result: NoteResult = {
      eventId: event.id,
      barIndex: event.barIndex,
      beatIndex: event.beatIndex,
      expectedMidi: event.midi,
      playedMidi: detection.midi,
      expectedMs: event.startMs,
      playedMs: detection.atMs,
      deltaMs: detection.atMs - event.startMs,
      outcome: hit ? 'hit' : 'wrong_pitch',
    };
    this.results[bestIndex] = result;
    this.matched[bestIndex] = true;
    this.advanceScanStart();
    return { result, expected: event };
  }

  advanceTo(nowMs: number): NoteResult[] {
    const missed: NoteResult[] = [];
    for (let i = this.scanStart; i < this.expected.length; i += 1) {
      const event = this.expected[i];
      if (event.startMs + this.halfWindowMs >= nowMs) {
        break;
      }
      if (!this.matched[i] && !this.results[i]) {
        const result: NoteResult = {
          eventId: event.id,
          barIndex: event.barIndex,
          beatIndex: event.beatIndex,
          expectedMidi: event.midi,
          playedMidi: null,
          expectedMs: event.startMs,
          playedMs: null,
          deltaMs: null,
          outcome: 'miss',
        };
        this.results[i] = result;
        missed.push(result);
      }
    }
    this.advanceScanStart();
    return missed;
  }

  finish(): MatcherSnapshot {
    const last = this.expected[this.expected.length - 1];
    this.advanceTo(last ? last.startMs + this.halfWindowMs + 1 : Number.POSITIVE_INFINITY);
    for (let i = 0; i < this.expected.length; i += 1) {
      if (!this.results[i]) {
        const event = this.expected[i];
        this.results[i] = {
          eventId: event.id,
          barIndex: event.barIndex,
          beatIndex: event.beatIndex,
          expectedMidi: event.midi,
          playedMidi: null,
          expectedMs: event.startMs,
          playedMs: null,
          deltaMs: null,
          outcome: 'miss',
        };
      }
    }
    return {
      results: this.results.filter((result): result is NoteResult => result !== null),
      expected: [...this.expected],
      extras: [...this.extras],
    };
  }

  private advanceScanStart() {
    while (this.scanStart < this.expected.length && this.results[this.scanStart]) {
      this.scanStart += 1;
    }
  }
}

export function scoringWindowMs(preset: 'beginner' | 'standard' | 'strict'): number {
  if (preset === 'beginner') {
    return 250;
  }
  if (preset === 'strict') {
    return 80;
  }
  return 150;
}
