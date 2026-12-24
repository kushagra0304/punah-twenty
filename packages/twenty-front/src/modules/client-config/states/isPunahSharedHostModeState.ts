import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

export const isPunahSharedHostModeState = createAtomState<boolean>({
  key: 'isPunahSharedHostModeState',
  defaultValue: false,
});
