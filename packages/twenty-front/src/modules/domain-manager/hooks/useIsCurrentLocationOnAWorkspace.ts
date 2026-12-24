import { tokenPairState } from '@/auth/states/tokenPairState';
import { isWorkspaceAccessToken } from '@/auth/utils/isWorkspaceAccessToken';
import { isMultiWorkspaceEnabledState } from '@/client-config/states/isMultiWorkspaceEnabledState';
import { isPunahSharedHostModeState } from '@/client-config/states/isPunahSharedHostModeState';
import { useReadDefaultDomainFromConfiguration } from '@/domain-manager/hooks/useReadDefaultDomainFromConfiguration';
import { domainConfigurationState } from '@/domain-manager/states/domainConfigurationState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { isDefined } from 'twenty-shared/utils';

export const useIsCurrentLocationOnAWorkspace = () => {
  const { defaultDomain } = useReadDefaultDomainFromConfiguration();

  const isMultiWorkspaceEnabled = useAtomStateValue(
    isMultiWorkspaceEnabledState,
  );
  const isPunahSharedHostMode = useAtomStateValue(isPunahSharedHostModeState);
  const tokenPair = useAtomStateValue(tokenPairState);
  const domainConfiguration = useAtomStateValue(domainConfigurationState);

  if (isPunahSharedHostMode) {
    return {
      isOnAWorkspace: isWorkspaceAccessToken(tokenPair),
    };
  }

  if (
    isMultiWorkspaceEnabled &&
    (!isDefined(domainConfiguration.frontDomain) ||
      !isDefined(domainConfiguration.defaultSubdomain))
  ) {
    throw new Error('frontDomain and defaultSubdomain are required');
  }

  const isOnAWorkspace = !isMultiWorkspaceEnabled
    ? true
    : window.location.hostname !== defaultDomain;

  return {
    isOnAWorkspace,
  };
};
