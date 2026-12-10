import type { ChordEvent, TimelineEvent } from './types';

export interface ParsedScore {
  title: string;
  artist: string;
  trackNames: string[];
  durationMs: number;
  tempo: number;
  timeSignature: string;
  tuning: string;
  capo: number;
  gradedNoteCount: number;
  chordBeatCount: number;
  chords: ChordEvent[];
  events: TimelineEvent[];
}

function midiName(midi: number): string {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const rounded = Math.round(midi);
  return `${names[((rounded % 12) + 12) % 12]}${Math.floor(rounded / 12) - 1}`;
}

function unsupportedTechnique(note: any): string | null {
  if (note.hasBend) return 'bend';
  if (note.isVibrato) return 'vibrato';
  if (note.isHammerPullOrigin) return 'hammer-on/pull-off';
  if (note.isGhost) return 'ghost note';
  if (note.isDead) return 'dead note';
  if (note.harmonicType && note.harmonicType !== 0) return 'harmonic';
  return null;
}

export function buildTimelineFromScore(score: any): ParsedScore {
  const tempo = Number(score?.tempo) || 120;
  const msPerTick = 60_000 / (tempo * 960);
  const events: TimelineEvent[] = [];
  const chords: ChordEvent[] = [];
  const chordKeys = new Set<string>();
  let durationMs = 0;
  let gradedNoteCount = 0;
  let chordBeatCount = 0;

  const tracks = (score?.tracks ?? []) as any[];
  tracks.forEach((track, trackIndex) => {
    (track.staves ?? []).forEach((staff: any) => {
      (staff.bars ?? []).forEach((bar: any) => {
        const barIndex = Number(bar.masterBar?.index ?? 0);
        (bar.voices ?? []).forEach((voice: any, voiceIndex: number) => {
          (voice.beats ?? []).forEach((beat: any) => {
            if (beat.isRest || !beat.notes?.length) {
              return;
            }
            const notes = (beat.notes as any[]).filter((note) => !note.isPercussion);
            if (notes.length === 0) {
              return;
            }
            const startMs = Number(beat.absolutePlaybackStart ?? 0) * msPerTick;
            const noteDurationMs = Math.max(1, Number(beat.playbackDuration ?? 0) * msPerTick);
            durationMs = Math.max(durationMs, startMs + noteDurationMs);
            const chord = beat.chord as
              | { name: string; strings?: number[]; firstFret?: number }
              | null
              | undefined;
            const isChordBeat = notes.length > 1;
            if (isChordBeat) {
              chordBeatCount += 1;
            }
            if (chord?.name && !chordKeys.has(`${chord.name}@${startMs}`)) {
              chordKeys.add(`${chord.name}@${startMs}`);
              chords.push({
                name: chord.name,
                startMs: Math.round(startMs),
                barIndex,
                frets: chord.strings ? [...chord.strings].reverse() : undefined,
                baseFret: chord.firstFret || 1,
              });
            }
            notes.forEach((note: any, noteIndex: number) => {
              const midi = Number(note.realValue);
              if (!Number.isFinite(midi)) {
                return;
              }
              const unsupported = unsupportedTechnique(note);
              const graded = notes.length === 1 && !unsupported;
              if (graded) {
                gradedNoteCount += 1;
              }
              events.push({
                id: `t${trackIndex}-b${barIndex}-v${voiceIndex}-bt${Number(beat.index ?? 0)}-n${noteIndex}`,
                trackIndex,
                barIndex,
                beatIndex: Number(beat.index ?? 0),
                startMs: Math.round(startMs),
                durationMs: Math.round(noteDurationMs),
                midi,
                string: note.string || undefined,
                fret: note.fret >= 0 ? note.fret : undefined,
                graded,
                chordBeat: isChordBeat,
                chordName: chord?.name,
                unsupportedTechnique: unsupported ?? undefined,
              });
            });
          });
        });
      });
    });
  });

  events.sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
  const firstStaff = tracks[0]?.staves?.[0];
  const tuning = Array.isArray(firstStaff?.tuning)
    ? (firstStaff.tuning as number[]).map((midi) => midiName(midi)).join(' ')
    : '';
  const masterBar = score?.masterBars?.[0];
  const timeSignature =
    masterBar?.timeSignatureNumerator && masterBar?.timeSignatureDenominator
      ? `${masterBar.timeSignatureNumerator}/${masterBar.timeSignatureDenominator}`
      : '';

  return {
    title: String(score?.title ?? ''),
    artist: String(score?.artist ?? ''),
    trackNames: tracks.map((track) => String(track.name ?? 'Track')),
    durationMs: Math.round(durationMs),
    tempo,
    timeSignature,
    tuning,
    capo: Number(firstStaff?.capo ?? 0),
    gradedNoteCount,
    chordBeatCount,
    chords,
    events,
  };
}

export async function parseScoreFile(file: File): Promise<ParsedScore> {
  const alphaTab = await import('@coderline/alphatab');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const settings = new alphaTab.Settings();
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, settings);
  if (!score) {
    throw new Error('alphaTab could not read this score.');
  }
  return buildTimelineFromScore(score);
}
