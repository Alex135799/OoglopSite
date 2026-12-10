import { useCallback, useEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import type * as alphaTab from '@coderline/alphatab';
import { musicAssetBase } from '../config';
import type { NoteResult } from '../domain/types';

export type ScoreViewMode = 'score' | 'tab' | 'both';

interface ScoreViewerProps {
  fileUrl: string;
  viewMode?: ScoreViewMode;
  zoom?: number;
  feedbackResults?: NoteResult[];
  onReady?: (api: alphaTab.AlphaTabApi) => void;
  onPosition?: (currentMs: number, endMs: number) => void;
  onFinished?: () => void;
  onError?: (message: string) => void;
}

function staveProfile(api: typeof alphaTab, mode: ScoreViewMode): alphaTab.StaveProfile {
  if (mode === 'score') {
    return api.StaveProfile.Score;
  }
  if (mode === 'tab') {
    return api.StaveProfile.Tab;
  }
  return api.StaveProfile.ScoreTab;
}

export function ScoreViewer({
  fileUrl,
  viewMode = 'both',
  zoom = 1,
  feedbackResults = [],
  onReady,
  onPosition,
  onFinished,
  onError,
}: ScoreViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const alphaTabRef = useRef<typeof alphaTab | null>(null);
  const noteBoundsRef = useRef(new Map<string, { x: number; y: number; w: number; h: number }>());
  const feedbackRef = useRef<NoteResult[]>(feedbackResults);
  const callbacks = useRef({ onReady, onPosition, onFinished, onError });
  callbacks.current = { onReady, onPosition, onFinished, onError };
  feedbackRef.current = feedbackResults;

  const drawFeedback = useCallback(() => {
    const svg = overlayRef.current;
    const host = hostRef.current;
    if (!svg || !host) {
      return;
    }
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }
    const surface = host.querySelector('.at-surface') as HTMLElement | null;
    const surfaceRect = (surface ?? host).getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const namespace = 'http://www.w3.org/2000/svg';
    const drawn = new Set<string>();

    for (const result of feedbackRef.current) {
      if (!result.eventId || drawn.has(result.eventId)) {
        continue;
      }
      const color =
        result.outcome === 'hit'
          ? '#2e7d32'
          : result.outcome === 'wrong_pitch' || result.outcome === 'miss'
            ? '#c62828'
            : null;
      const bounds = noteBoundsRef.current.get(result.eventId);
      if (!color || !bounds) {
        continue;
      }
      drawn.add(result.eventId);
      const rect = document.createElementNS(namespace, 'rect');
      rect.setAttribute('x', String(surfaceRect.left - hostRect.left + bounds.x - 2));
      rect.setAttribute('y', String(surfaceRect.top - hostRect.top + bounds.y - 2));
      rect.setAttribute('width', String(bounds.w + 4));
      rect.setAttribute('height', String(bounds.h + 4));
      rect.setAttribute('rx', '3');
      rect.setAttribute('fill', color);
      rect.setAttribute('fill-opacity', '0.28');
      rect.setAttribute('stroke', color);
      rect.setAttribute('stroke-width', '1.5');
      svg.appendChild(rect);
    }
  }, []);

  const rebuildNoteBounds = useCallback(() => {
    const api = apiRef.current;
    const score = api?.score;
    const lookup = api?.boundsLookup;
    if (!score || !lookup) {
      return;
    }
    const map = new Map<string, { x: number; y: number; w: number; h: number }>();
    (score.tracks as any[]).forEach((track, trackIndex) => {
      (track.staves as any[]).forEach((staff) => {
        (staff.bars as any[]).forEach((bar) => {
          const barIndex = Number(bar.masterBar?.index ?? 0);
          (bar.voices as any[]).forEach((voice, voiceIndex) => {
            (voice.beats as any[]).forEach((beat) => {
              const beatBounds = lookup.findBeat(beat);
              const notes = (beat.notes as any[]).filter((note) => !note.isPercussion);
              notes.forEach((note, noteIndex) => {
                const noteBounds = beatBounds?.notes?.find((item) => item.note === note);
                if (!noteBounds) {
                  return;
                }
                map.set(
                  `t${trackIndex}-b${barIndex}-v${voiceIndex}-bt${Number(beat.index ?? 0)}-n${noteIndex}`,
                  {
                    x: noteBounds.noteHeadBounds.x,
                    y: noteBounds.noteHeadBounds.y,
                    w: noteBounds.noteHeadBounds.w,
                    h: noteBounds.noteHeadBounds.h,
                  },
                );
              });
            });
          });
        });
      });
    });
    noteBoundsRef.current = map;
    drawFeedback();
  }, [drawFeedback]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const onScroll = () => drawFeedback();
    host.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      host.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [drawFeedback]);

  useEffect(() => {
    drawFeedback();
  }, [feedbackResults, drawFeedback]);

  useEffect(() => {
    let disposed = false;
    let api: alphaTab.AlphaTabApi | null = null;

    void (async () => {
      try {
        const alphaTabModule = await import('@coderline/alphatab');
        if (disposed || !hostRef.current) {
          return;
        }
        alphaTabRef.current = alphaTabModule;
        api = new alphaTabModule.AlphaTabApi(hostRef.current, {
          core: {
            file: fileUrl,
            fontDirectory: `${musicAssetBase}font/`,
            includeNoteBounds: true,
          },
          player: {
            enablePlayer: true,
            soundFont: `${musicAssetBase}soundfont/sonivox.sf2`,
            scrollElement: hostRef.current,
          },
          display: {
            staveProfile: staveProfile(alphaTabModule, viewMode),
          },
        });
        apiRef.current = api;
        api.scoreLoaded.on(() => {
          if (!api) {
            return;
          }
          api.settings.display.scale = zoom;
          api.settings.display.staveProfile = staveProfile(alphaTabModule, viewMode);
          api.render();
          callbacks.current.onReady?.(api);
        });
        api.playerPositionChanged.on((args) => {
          callbacks.current.onPosition?.(args.currentTime, args.endTime);
        });
        api.playerFinished.on(() => {
          callbacks.current.onFinished?.();
        });
        api.postRenderFinished.on(() => {
          rebuildNoteBounds();
        });
        api.error.on((error) => {
          callbacks.current.onError?.(error instanceof Error ? error.message : String(error));
        });
      } catch (error) {
        callbacks.current.onError?.(
          error instanceof Error ? error.message : 'The score renderer could not start.',
        );
      }
    })();

    return () => {
      disposed = true;
      api?.destroy();
      apiRef.current = null;
    };
    // The API is created once per score URL. Styling changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileUrl]);

  useEffect(() => {
    const api = apiRef.current;
    const alphaTabModule = alphaTabRef.current;
    if (!api || !alphaTabModule) {
      return;
    }
    api.settings.display.staveProfile = staveProfile(alphaTabModule, viewMode);
    api.render();
  }, [viewMode]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) {
      return;
    }
    api.settings.display.scale = zoom;
    api.render();
  }, [zoom]);

  return (
    <Box sx={{ position: 'relative' }}>
      <Box
        ref={hostRef}
        sx={{
          overflow: 'auto',
          maxHeight: '72vh',
          minHeight: 240,
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          bgcolor: 'background.paper',
          '& .at-surface': { maxWidth: '100%' },
        }}
      />
      <Box
        component="svg"
        ref={overlayRef}
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          overflow: 'visible',
          zIndex: 2,
        }}
      />
    </Box>
  );
}
