const env = import.meta.env;

export const musicConfig = {
  region: (env.VITE_COGNITO_REGION as string | undefined) ?? 'us-east-1',
  userPoolId: (env.VITE_COGNITO_USER_POOL_ID as string | undefined) ?? '',
  userPoolClientId: (env.VITE_COGNITO_CLIENT_ID as string | undefined) ?? '',
  apiBaseUrl: ((env.VITE_MUSIC_API_URL as string | undefined) ?? '').replace(/\/$/, ''),
};

export const isMusicAuthConfigured = Boolean(
  musicConfig.userPoolId && musicConfig.userPoolClientId,
);

export const isMusicApiConfigured = Boolean(musicConfig.apiBaseUrl);

export const musicAssetBase = import.meta.env.BASE_URL;
