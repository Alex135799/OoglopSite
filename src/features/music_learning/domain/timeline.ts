import type { TimelineEvent } from './types';

export const DEFAULT_SCORE_CHUNK_SIZE = 400;
export const NOTE_RESULT_CHUNK_SIZE = 250;

export function flattenTimelineChunks(chunks: TimelineEvent[][]): TimelineEvent[] {
  return chunks.flat().sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
}

export function chunkTimeline(
  events: TimelineEvent[],
  chunkSize = DEFAULT_SCORE_CHUNK_SIZE,
): TimelineEvent[][] {
  const size = Math.max(1, chunkSize);
  const chunks: TimelineEvent[][] = [];
  for (let i = 0; i < events.length; i += size) {
    chunks.push(events.slice(i, i + size));
  }
  return chunks;
}

export function eventsForTrack(events: TimelineEvent[], trackIndex: number): TimelineEvent[] {
  return events
    .filter((event) => event.trackIndex === trackIndex)
    .sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
}

export function gradedEventsForTrack(events: TimelineEvent[], trackIndex: number): TimelineEvent[] {
  return eventsForTrack(events, trackIndex).filter((event) => event.graded);
}

export function timelineDurationMs(events: TimelineEvent[]): number {
  return events.reduce((max, event) => Math.max(max, event.startMs + event.durationMs), 0);
}

export function trackIndexes(events: TimelineEvent[]): number[] {
  return [...new Set(events.map((event) => event.trackIndex))].sort((a, b) => a - b);
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const octave = Math.floor(rounded / 12) - 1;
  return `${NOTE_NAMES[((rounded % 12) + 12) % 12]}${octave}`;
}

export function formatBarRange(from: number, to: number): string {
  return from === to ? `Bar ${from + 1}` : `Bars ${from + 1}–${to + 1}`;
}
