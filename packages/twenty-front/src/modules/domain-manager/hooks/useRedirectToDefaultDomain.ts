import { returnToPathState } from '@/auth/states/returnToPathState';
import { isPunahSharedHostModeState } from '@/client-config/states/isPunahSharedHostModeState';
import { useLastAuthenticatedWorkspaceDomain } from '@/domain-manager/hooks/useLastAuthenticatedWorkspaceDomain';
import { useReadDefaultDomainFromConfiguration } from '@/domain-manager/hooks/useReadDefaultDomainFromConfiguration';
import { useRedirect } from '@/domain-manager/hooks/useRedirect';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { isNonEmptyString } from '@sniptt/guards';
import { useStore } from 'jotai';
import { AppPath } from 'twenty-shared/types';

export const useRedirectToDefaultDomain = () => {
  const { defaultDomain } = useReadDefaultDomainFromConfiguration();
  const isPunahSharedHostMode = useAtomStateValue(isPunahSharedHostModeState);
  const { setLastAuthenticateWorkspaceDomain } =
    useLastAuthenticatedWorkspaceDomain();
  const store = useStore();

  const { redirect } = useRedirect();
  const redirectToDefaultDomain = () => {
    if (isPunahSharedHostMode) {
      setLastAuthenticateWorkspaceDomain(null);
      if (window.location.pathname !== AppPath.SignInUp) {
        redirect(`${window.location.origin}${AppPath.SignInUp}`);
      }
      return;
    }

    const url = new URL(window.location.href);
    if (url.hostname !== defaultDomain) {
      setLastAuthenticateWorkspaceDomain(null);

      const returnToPath = store.get(returnToPathState.atom);
      if (
        isNonEmptyString(returnToPath) &&
        !url.searchParams.has('returnToPath')
      ) {
        url.searchParams.set('returnToPath', returnToPath);
      }

      url.hostname = defaultDomain;
      redirect(url.toString());
    }
  };

  return {
    redirectToDefaultDomain,
  };
};
