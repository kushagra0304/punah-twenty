import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

export type PunahHostBranding = {
  partnerName: string;
  partnerKind: 'direct' | 'reseller';
  appsHomeUrl: string;
  appPortalOrigin: string;
  launchUrl: string;
};

export const punahHostBrandingState =
  createAtomState<PunahHostBranding | null>({
    key: 'punahHostBrandingState',
    defaultValue: null,
  });
