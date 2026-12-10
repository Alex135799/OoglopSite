export type SongStatus = 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED';

export interface MusicFolder {
  userId: string;
  folderId: string;
  entityType: 'FOLDER';
  name: string;
  nameKey: string;
  parentFolderId: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface FolderNode extends MusicFolder {
  children: FolderNode[];
}

export interface ChordEvent {
  name: string;
  startMs: number;
  barIndex: number;
  frets?: number[];
  baseFret?: number;
}

export interface Song {
  userId: string;
  songId: string;
  entityType: 'SONG';
  title: string;
  artist: string;
  folderId: string | null;
  sourceFormat: string;
  s3Key: string;
  sourceETag?: string;
  sizeBytes: number;
  status: SongStatus;
  parseError?: string;
  trackNames: string[];
  durationMs: number;
  tempo: number;
  timeSignature: string;
  tuning: string;
  capo: number;
  gradedNoteCount: number;
  chordBeatCount: number;
  chords: ChordEvent[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface TimelineEvent {
  id: string;
  trackIndex: number;
  barIndex: number;
  beatIndex: number;
  startMs: number;
  durationMs: number;
  midi: number;
  string?: number;
  fret?: number;
  graded: boolean;
  chordBeat: boolean;
  chordName?: string;
  unsupportedTechnique?: string;
}

export type NoteOutcome = 'hit' | 'miss' | 'wrong_pitch' | 'extra';

export interface NoteResult {
  eventId: string | null;
  barIndex: number;
  beatIndex: number;
  expectedMidi: number | null;
  playedMidi: number | null;
  expectedMs: number | null;
  playedMs: number | null;
  deltaMs: number | null;
  outcome: NoteOutcome;
}

export type PerformanceKind = 'PERFORMANCE' | 'PRACTICE';
export type ScoringPreset = 'beginner' | 'standard' | 'strict';

export interface SectionSummary {
  barStart: number;
  barEnd: number;
  graded: number;
  hit: number;
  missed: number;
  accuracy: number;
}

export interface PerformanceSummary {
  userId: string;
  performanceId: string;
  entityType: 'PERFORMANCE';
  songId: string;
  songTitleSnapshot: string;
  kind: PerformanceKind;
  startedAt: string;
  createdAt: string;
  localDate: string;
  timezone: string;
  preset: ScoringPreset;
  tempoPercent: number;
  trackIndex: number;
  sessionDurationMs: number;
  activePracticeMs: number;
  notesGraded: number;
  notesHit: number;
  notesMissed: number;
  notesWrongPitch: number;
  notesExtra: number;
  accuracy: number;
  timingMeanAbsMs: number;
  timingBiasMs: number;
  bestStreak: number;
  sections: SectionSummary[];
  noteChunkCount: number;
}

export interface PerformanceDetail {
  summary: PerformanceSummary;
  results: NoteResult[];
}

export interface SongStats {
  songId: string;
  attempts: number;
  totalPracticeMs: number;
  totalGraded: number;
  totalHit: number;
  totalMissed: number;
  totalAccuracySum: number;
  lastAccuracy: number;
  lastPracticedAt: string;
}

export interface GlobalStats {
  totalPerformances: number;
  totalPracticeMs: number;
  totalGraded: number;
  totalHit: number;
  totalMissed: number;
  totalAccuracySum: number;
  lastPracticedAt: string | null;
}

export interface DayStat {
  localDate: string;
  practiceMs: number;
  performanceCount: number;
}

export interface StreakSummary {
  current: number;
  longest: number;
  practicedToday: boolean;
}

export interface DetectedNote {
  midi: number;
  startMs: number;
  endMs: number;
  confidence: number;
}

export interface PitchSample {
  midi: number;
  frequency: number;
  cents: number;
  confidence: number;
  atMs: number;
  rms: number;
}
