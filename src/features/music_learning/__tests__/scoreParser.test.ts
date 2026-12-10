import { describe, expect, it } from 'vitest';
import { buildTimelineFromScore } from '../domain/scoreParser';

function scoreWith(beats: any[]) {
  return {
    title: 'Parser Fixture',
    artist: 'Test',
    tempo: 120,
    masterBars: [{ timeSignatureNumerator: 4, timeSignatureDenominator: 4 }],
    tracks: [
      {
        name: 'Guitar',
        staves: [
          {
            tuning: [40, 45, 50, 55, 59, 64],
            capo: 0,
            bars: [
              {
                masterBar: { index: 0 },
                voices: [{ beats }],
              },
            ],
          },
        ],
      },
    ],
  };
}

describe('client score parser', () => {
  it('builds a graded timeline with stable ids and seconds-to-ms timing', () => {
    const parsed = buildTimelineFromScore(
      scoreWith([
        {
          index: 0,
          isRest: false,
          absolutePlaybackStart: 0,
          playbackDuration: 960,
          notes: [{ index: 0, realValue: 64, string: 1, fret: 0, isPercussion: false }],
        },
        {
          index: 1,
          isRest: false,
          absolutePlaybackStart: 1920,
          playbackDuration: 960,
          notes: [{ index: 0, realValue: 67, string: 2, fret: 3, isPercussion: false }],
        },
      ]),
    );

    expect(parsed.events).toHaveLength(2);
    expect(parsed.events[0]).toMatchObject({
      id: 't0-b0-v0-bt0-n0',
      midi: 64,
      startMs: 0,
      durationMs: 500,
      graded: true,
    });
    expect(parsed.events[1]).toMatchObject({ midi: 67, startMs: 1000 });
    expect(parsed.gradedNoteCount).toBe(2);
    expect(parsed.timeSignature).toBe('4/4');
    expect(parsed.tuning).toBe('E2 A2 D3 G3 B3 E4');
  });

  it('marks chord beats and unsupported techniques as ungraded', () => {
    const parsed = buildTimelineFromScore(
      scoreWith([
        {
          index: 0,
          isRest: false,
          absolutePlaybackStart: 0,
          playbackDuration: 960,
          chord: { name: 'C', strings: [0, 1, 0, 2, 3, -1], firstFret: 1 },
          notes: [
            { index: 0, realValue: 48, isPercussion: false },
            { index: 1, realValue: 52, isPercussion: false },
            { index: 2, realValue: 55, isPercussion: false },
          ],
        },
        {
          index: 1,
          isRest: false,
          absolutePlaybackStart: 960,
          playbackDuration: 960,
          notes: [
            {
              index: 0,
              realValue: 64,
              isPercussion: false,
              hasBend: true,
            },
          ],
        },
      ]),
    );

    expect(parsed.events.filter((event) => event.graded)).toHaveLength(0);
    expect(parsed.chordBeatCount).toBe(1);
    expect(parsed.chords[0]).toMatchObject({ name: 'C', frets: [-1, 3, 2, 0, 1, 0] });
    expect(parsed.events[3].unsupportedTechnique).toBe('bend');
  });
});
