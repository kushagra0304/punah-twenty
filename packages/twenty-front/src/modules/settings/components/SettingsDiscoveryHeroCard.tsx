import { type SettingsCustomizeVideoModalTab } from '@/settings/components/SettingsCustomizeVideoModal';
import { styled } from '@linaria/react';
import { useContext } from 'react';
import { Card } from 'twenty-ui/layout';
import { ThemeContext, themeCssVariables } from 'twenty-ui/theme-constants';

const COVER_HEIGHT = 150;

const StyledCoverContainer = styled.div`
  background: ${themeCssVariables.background.secondary};
  box-sizing: border-box;
  height: ${COVER_HEIGHT}px;
  overflow: hidden;
  position: relative;
`;

const StyledImage = styled.img`
  display: block;
  height: 100%;
  inset: 0;
  object-fit: cover;
  object-position: center top;
  position: absolute;
  width: 100%;
`;

type SettingsDiscoveryHeroCardProps = {
  lightSrc: string;
  darkSrc: string;
  instanceIdPrefix: string;
  tabs: SettingsCustomizeVideoModalTab[];
  playButtonAriaLabel?: string;
};

export const SettingsDiscoveryHeroCard = ({
  lightSrc,
  darkSrc,
}: SettingsDiscoveryHeroCardProps) => {
  const { colorScheme } = useContext(ThemeContext);

  const src = colorScheme === 'light' ? lightSrc : darkSrc;

  return (
    <Card rounded>
      <StyledCoverContainer>
        <StyledImage src={src} alt="" aria-hidden />
      </StyledCoverContainer>
    </Card>
  );
};
