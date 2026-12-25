import { i18n } from '@lingui/core';
import { type APP_LOCALES, SOURCE_LOCALE } from 'twenty-shared/translations';

// English-only runtime locale loader (single-locale build).
export const dynamicActivate = async (_locale?: keyof typeof APP_LOCALES) => {
  const { messages } = await import('../../locales/generated/en.ts');
  i18n.load(SOURCE_LOCALE, messages);
  i18n.activate(SOURCE_LOCALE);
};
