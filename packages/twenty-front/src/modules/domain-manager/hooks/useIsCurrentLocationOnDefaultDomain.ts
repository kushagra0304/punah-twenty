import { tokenPairState } from '@/auth/states/tokenPairState';
import { isWorkspaceAccessToken } from '@/auth/utils/isWorkspaceAccessToken';
import { isMultiWorkspaceEnabledState } from '@/client-config/states/isMultiWorkspaceEnabledState';
import { isPunahSharedHostModeState } from '@/client-config/states/isPunahSharedHostModeState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useReadDefaultDomainFromConfiguration } from '@/domain-manager/hooks/useReadDefaultDomainFromConfiguration';

export const useIsCurrentLocationOnDefaultDomain = () => {
  const isMultiWorkspaceEnabled = useAtomStateValue(
    isMultiWorkspaceEnabledState,
  );
  const isPunahSharedHostMode = useAtomStateValue(isPunahSharedHostModeState);
  const tokenPair = useAtomStateValue(tokenPairState);
  const { defaultDomain } = useReadDefaultDomainFromConfiguration();

  if (isPunahSharedHostMode) {
    return {
      isDefaultDomain: !isWorkspaceAccessToken(tokenPair),
    };
  }

  const isDefaultDomain = isMultiWorkspaceEnabled
    ? window.location.hostname === defaultDomain
    : true;

  return {
    isDefaultDomain,
  };
};
