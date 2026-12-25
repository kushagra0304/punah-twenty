import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

export type PunahHostBranding = {
  partnerName: string;
  appsHomeUrl: string;
  launchUrl: string;
};

export const punahHostBrandingState =
  createAtomState<PunahHostBranding | null>({
    key: 'punahHostBrandingState',
    defaultValue: null,
  });
