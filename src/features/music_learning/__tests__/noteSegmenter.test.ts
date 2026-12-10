import { describe, expect, it } from 'vitest';
import { NoteSegmenter } from '../audio/noteSegmenter';
import type { PitchSample } from '../domain/types';

function sample(midi: number, atMs: number, confidence = 0.99): PitchSample {
  return {
    midi,
    frequency: 440,
    cents: 0,
    confidence,
    atMs,
    rms: 0.1,
  };
}

describe('NoteSegmenter', () => {
  it('emits a note after a stable pitch and minimum duration', () => {
    const segmenter = new NoteSegmenter({ minDurationMs: 50, gapMs: 80 });
    expect(segmenter.push(sample(64, 0))).toBeNull();
    expect(segmenter.push(sample(64, 30))).toBeNull();
    expect(segmenter.push(sample(64, 70))).toBeNull();
    expect(segmenter.flush(80)).toMatchObject({ midi: 64, startMs: 0, endMs: 70 });
  });

  it('closes a note when the pitch changes', () => {
    const segmenter = new NoteSegmenter({ minDurationMs: 20 });
    segmenter.push(sample(64, 0));
    segmenter.push(sample(64, 40));
    const note = segmenter.push(sample(67, 80));
    expect(note?.midi).toBe(64);
    segmenter.push(sample(67, 120));
    expect(segmenter.flush(140)?.midi).toBe(67);
  });

  it('ignores low-confidence samples and drops very short notes', () => {
    const segmenter = new NoteSegmenter({ minDurationMs: 50 });
    expect(segmenter.push(sample(64, 0, 0.2))).toBeNull();
    segmenter.push(sample(64, 10));
    segmenter.push(sample(64, 30));
    expect(segmenter.flush(40)).toBeNull();
  });
});
