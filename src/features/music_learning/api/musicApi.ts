import type { ParsedScore } from '../domain/scoreParser';
import type {
  DayStat,
  GlobalStats,
  MusicFolder,
  NoteResult,
  PerformanceSummary,
  Song,
  SongStats,
  StreakSummary,
  TimelineEvent,
} from '../domain/types';
import type { ApiClient } from './client';

export interface PresignedUpload {
  url: string;
  fields: Record<string, string>;
}

export interface SongStatsResponse {
  stats: SongStats;
  history: PerformanceSummary[];
}

export interface MyStatsResponse {
  global: GlobalStats;
  days: DayStat[];
  streak: StreakSummary;
  songs: (SongStats & { title?: string })[];
}

export interface SongListResponse {
  songs: Song[];
}

export interface FolderListResponse {
  folders: MusicFolder[];
}

export interface CreateSongInput {
  title: string;
  artist: string;
  folderId: string | null;
  sourceFormat: string;
  sizeBytes: number;
  fileName: string;
}

export interface CreateSongResponse {
  songId: string;
  upload: PresignedUpload;
}

export interface ScoreResponse {
  events: TimelineEvent[];
  trackNames: string[];
  durationMs: number;
}

export interface SavePerformanceResponse {
  summary: PerformanceSummary;
}

export function createMusicApi(client: ApiClient) {
  return {
    getMe: () => client.get<{ userId: string; email: string }>('/me'),

    listFolders: () => client.get<FolderListResponse>('/folders'),
    createFolder: (input: { name: string; parentFolderId: string | null; sortOrder?: number }) =>
      client.post<{ folder: MusicFolder }>('/folders', input),
    updateFolder: (
      folderId: string,
      input: { name?: string; parentFolderId?: string | null; sortOrder?: number },
    ) => client.patch<{ folder: MusicFolder }>(`/folders/${folderId}`, input),
    deleteFolder: (folderId: string) => client.delete(`/folders/${folderId}`),

    listSongs: () => client.get<SongListResponse>('/songs'),
    getSong: (songId: string) => client.get<{ song: Song }>(`/songs/${songId}`),
    createSong: (input: CreateSongInput) =>
      client.post<CreateSongResponse>('/songs', input),
    getSongFileUrl: (songId: string) =>
      client.get<{ url: string }>(`/songs/${songId}/file`),
    getScore: (songId: string) => client.get<ScoreResponse>(`/songs/${songId}/score`),
    submitScore: (songId: string, score: ParsedScore) =>
      client.post<{ song: Song }>(`/songs/${songId}/score`, score),
    updateSong: (
      songId: string,
      input: { title?: string; artist?: string; folderId?: string | null },
    ) => client.patch<{ song: Song }>(`/songs/${songId}`, input),
    deleteSong: (songId: string) => client.delete(`/songs/${songId}`),

    savePerformance: (songId: string, summary: PerformanceSummary, chunks: NoteResult[][]) =>
      client.post<SavePerformanceResponse>(`/songs/${songId}/performances`, {
        summary,
        chunks,
      }),
    listSongPerformances: (songId: string, limit = 20) =>
      client.get<{ performances: PerformanceSummary[] }>(
        `/songs/${songId}/performances?limit=${limit}`,
      ),
    listRecentPerformances: (limit = 10) =>
      client.get<{ performances: PerformanceSummary[] }>(`/performances?limit=${limit}`),
    getPerformance: (performanceId: string) =>
      client.get<{ summary: PerformanceSummary; results: NoteResult[] }>(
        `/performances/${performanceId}`,
      ),

    getSongStats: (songId: string) =>
      client.get<SongStatsResponse>(`/stats/song/${songId}`),
    getMyStats: () => client.get<MyStatsResponse>('/stats/me'),
  };
}

export type MusicApi = ReturnType<typeof createMusicApi>;

export async function uploadSongFile(upload: PresignedUpload, file: File): Promise<void> {
  const form = new FormData();
  for (const [key, value] of Object.entries(upload.fields)) {
    form.append(key, value);
  }
  form.append('file', file);

  const response = await fetch(upload.url, { method: 'POST', body: form });
  if (!response.ok) {
    throw new Error(`Upload failed with ${response.status}.`);
  }
}
