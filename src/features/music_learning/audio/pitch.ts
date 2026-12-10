import { PitchDetector } from 'pitchy';
import type { PitchSample } from '../domain/types';

export interface PitchTrackerOptions {
  frameSize?: number;
  minConfidence?: number;
  minFrequency?: number;
  maxFrequency?: number;
}

function rms(input: Float32Array): number {
  let sum = 0;
  for (const value of input) {
    sum += value * value;
  }
  return Math.sqrt(sum / input.length);
}

export class PitchTracker {
  private readonly detector: PitchDetector<Float32Array>;
  private readonly minConfidence: number;
  private readonly minFrequency: number;
  private readonly maxFrequency: number;

  constructor(options: PitchTrackerOptions = {}) {
    const frameSize = options.frameSize ?? 4096;
    this.detector = PitchDetector.forFloat32Array(frameSize);
    this.minConfidence = options.minConfidence ?? 0.9;
    this.minFrequency = options.minFrequency ?? 60;
    this.maxFrequency = options.maxFrequency ?? 1400;
  }

  detect(input: Float32Array, sampleRate: number, atMs: number): PitchSample | null {
    if (input.length === 0) {
      return null;
    }
    const [frequency, confidence] = this.detector.findPitch(input, sampleRate);
    if (
      !Number.isFinite(frequency) ||
      frequency < this.minFrequency ||
      frequency > this.maxFrequency ||
      confidence < this.minConfidence
    ) {
      return null;
    }

    const midiFloat = 69 + 12 * Math.log2(frequency / 440);
    const midi = Math.round(midiFloat);
    return {
      midi,
      frequency,
      cents: (midiFloat - midi) * 100,
      confidence,
      atMs,
      rms: rms(input),
    };
  }
}
