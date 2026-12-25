import { type AuthTokenPair } from '~/generated-metadata/graphql';

export const isWorkspaceAccessToken = (
  tokenPair: AuthTokenPair | null | undefined,
): boolean => {
  const token = tokenPair?.accessOrWorkspaceAgnosticToken?.token;

  if (!token) {
    return false;
  }

  try {
    const parts = token.split('.');

    if (parts.length < 2) {
      return false;
    }

    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const decoded = JSON.parse(atob(padded)) as {
      type?: string;
      workspaceId?: string;
      exp?: number;
    };

    const isNotExpired =
      typeof decoded.exp === 'number' && decoded.exp * 1000 > Date.now();

    return (
      isNotExpired &&
      Boolean(decoded.workspaceId) &&
      (decoded.type === 'ACCESS' || decoded.type === 'PLAYGROUND')
    );
  } catch {
    return false;
  }
};
