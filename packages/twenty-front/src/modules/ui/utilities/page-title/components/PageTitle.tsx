import { punahHostBrandingState } from '@/client-config/states/punahHostBrandingState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { Helmet } from 'react-helmet-async';

type PageTitleProps = {
  title: string;
};

export const PageTitle = (props: PageTitleProps) => {
  const punahHostBranding = useAtomStateValue(punahHostBrandingState);

  const formattedTitle = (() => {
    if (!punahHostBranding?.partnerName) {
      return props.title;
    }

    const brand = `${punahHostBranding.partnerName} CRM`;

    if (!props.title || props.title.trim() === 'Twenty') {
      return brand;
    }

    return props.title
      .replace(/\s*[-|·]\s*Twenty$/i, ` | ${brand}`)
      .replace(/^Twenty$/i, brand);
  })();

  return (
    <Helmet>
      <title>{formattedTitle}</title>
    </Helmet>
  );
};
