import { Amplify } from 'aws-amplify';
import { isMusicAuthConfigured, musicConfig } from '../config';

let configured = false;

export function ensureAmplifyConfigured(): boolean {
  if (!isMusicAuthConfigured) {
    return false;
  }
  if (!configured) {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: musicConfig.userPoolId,
          userPoolClientId: musicConfig.userPoolClientId,
          loginWith: { email: true },
        },
      },
    });
    configured = true;
  }
  return true;
}
