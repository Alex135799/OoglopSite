import type { DetectedNote, PitchSample } from '../domain/types';

export interface SegmenterOptions {
  minConfidence?: number;
  minDurationMs?: number;
  gapMs?: number;
}

export class NoteSegmenter {
  private readonly minConfidence: number;
  private readonly minDurationMs: number;
  private readonly gapMs: number;
  private current: { midi: number; startMs: number; lastMs: number; confidence: number } | null = null;

  constructor(options: SegmenterOptions = {}) {
    this.minConfidence = options.minConfidence ?? 0.9;
    this.minDurationMs = options.minDurationMs ?? 50;
    this.gapMs = options.gapMs ?? 80;
  }

  push(sample: PitchSample): DetectedNote | null {
    if (sample.confidence < this.minConfidence) {
      if (this.current && sample.atMs - this.current.lastMs > this.gapMs) {
        return this.close();
      }
      return null;
    }

    if (!this.current) {
      this.current = {
        midi: sample.midi,
        startMs: sample.atMs,
        lastMs: sample.atMs,
        confidence: sample.confidence,
      };
      return null;
    }

    if (sample.midi !== this.current.midi || sample.atMs - this.current.lastMs > this.gapMs) {
      const closed = this.close();
      this.current = {
        midi: sample.midi,
        startMs: sample.atMs,
        lastMs: sample.atMs,
        confidence: sample.confidence,
      };
      return closed;
    }

    this.current.lastMs = sample.atMs;
    this.current.confidence = Math.max(this.current.confidence, sample.confidence);
    return null;
  }

  flush(atMs?: number): DetectedNote | null {
    if (!this.current) {
      return null;
    }
    if (atMs !== undefined && atMs - this.current.lastMs > this.gapMs) {
      return this.close();
    }
    return this.close();
  }

  reset(): void {
    this.current = null;
  }

  private close(): DetectedNote | null {
    if (!this.current) {
      return null;
    }
    const note = this.current;
    this.current = null;
    if (note.lastMs - note.startMs < this.minDurationMs) {
      return null;
    }
    return {
      midi: note.midi,
      startMs: note.startMs,
      endMs: note.lastMs,
      confidence: note.confidence,
    };
  }
}
