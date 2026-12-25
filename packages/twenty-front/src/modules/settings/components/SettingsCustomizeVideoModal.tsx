import { type IconComponent } from 'twenty-ui/display';

export type SettingsCustomizeVideoModalTab = {
  id: string;
  title: string;
  Icon: IconComponent;
  vimeoId: string;
};

type SettingsCustomizeVideoModalProps = {
  modalInstanceId: string;
  tabsInstanceId: string;
  tabs: SettingsCustomizeVideoModalTab[];
};

export const SettingsCustomizeVideoModal = (
  _props: SettingsCustomizeVideoModalProps,
) => {
  return null;
};
