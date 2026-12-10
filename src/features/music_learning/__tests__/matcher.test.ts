import { describe, expect, it } from 'vitest';
import { NoteMatcher, scoringWindowMs } from '../domain/matcher';
import type { TimelineEvent } from '../domain/types';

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

describe('NoteMatcher', () => {
  it('matches a correct pitch inside the window', () => {
    const matcher = new NoteMatcher([event('n1', 1000, 64)], 150);
    const update = matcher.handleDetected({ midi: 64, atMs: 1040 });
    expect(update?.result.outcome).toBe('hit');
    expect(update?.result.deltaMs).toBe(40);
    expect(matcher.finish().results).toHaveLength(1);
  });

  it('records a wrong pitch without a hit', () => {
    const matcher = new NoteMatcher([event('n1', 1000, 64)], 150);
    const update = matcher.handleDetected({ midi: 65, atMs: 1000 });
    expect(update?.result.outcome).toBe('wrong_pitch');
  });

  it('marks a note missed once its window closes', () => {
    const matcher = new NoteMatcher([event('n1', 1000, 64)], 150);
    expect(matcher.advanceTo(1075)).toHaveLength(0);
    const missed = matcher.advanceTo(1076);
    expect(missed).toHaveLength(1);
    expect(missed[0].outcome).toBe('miss');
  });

  it('records notes that do not match any expected event as extras', () => {
    const matcher = new NoteMatcher([event('n1', 1000, 64)], 150);
    const update = matcher.handleDetected({ midi: 60, atMs: 2000 });
    expect(update?.result.outcome).toBe('extra');
    expect(matcher.finish().extras).toHaveLength(1);
  });

  it('handles out-of-order detections by nearest time', () => {
    const matcher = new NoteMatcher([event('n1', 1000, 64), event('n2', 1200, 67)], 150);
    expect(matcher.handleDetected({ midi: 67, atMs: 1210 })?.result.eventId).toBe('n2');
    expect(matcher.handleDetected({ midi: 64, atMs: 990 })?.result.eventId).toBe('n1');
  });

  it('finish fills every unmatched expected event as a miss', () => {
    const matcher = new NoteMatcher([event('n1', 1000, 64), event('n2', 1200, 67)], 150);
    matcher.handleDetected({ midi: 64, atMs: 1000 });
    const snapshot = matcher.finish();
    expect(snapshot.results.map((result) => result.outcome)).toEqual(['hit', 'miss']);
  });

  it('exposes preset windows', () => {
    expect(scoringWindowMs('beginner')).toBe(250);
    expect(scoringWindowMs('standard')).toBe(150);
    expect(scoringWindowMs('strict')).toBe(80);
  });
});
