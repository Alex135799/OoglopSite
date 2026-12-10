import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { musicConfig } from '../config';
import { createMusicApi } from './musicApi';
import type { MusicApi } from './musicApi';
import { ApiClient } from './client';
import { useMusicAuth } from '../auth/AuthProvider';

const MusicApiContext = createContext<MusicApi | null>(null);

export function MusicApiProvider({ children }: { children: ReactNode }) {
  const { getToken, signOut } = useMusicAuth();
  const api = useMemo(
    () =>
      createMusicApi(
        new ApiClient({
          baseUrl: musicConfig.apiBaseUrl,
          getToken,
          onUnauthorized: () => {
            void signOut();
          },
        }),
      ),
    [getToken, signOut],
  );

  return <MusicApiContext.Provider value={api}>{children}</MusicApiContext.Provider>;
}

export function useMusicApi(): MusicApi {
  const api = useContext(MusicApiContext);
  if (!api) {
    throw new Error('useMusicApi must be used inside MusicApiProvider');
  }
  return api;
}
