// Don't use this hook directly! Prefer the high level hooks like:
// useRedirectToDefaultDomain and useRedirectToWorkspaceDomain

import { useDebouncedCallback } from 'use-debounce';

export const useRedirect = () => {
  const redirect = useDebouncedCallback((url: string, target?: string) => {
    const resolvedTarget = target ?? '_self';
    window.open(
      url,
      resolvedTarget,
      resolvedTarget === '_blank' ? 'noopener,noreferrer' : undefined,
    );
  }, 1);

  return {
    redirect,
  };
};
