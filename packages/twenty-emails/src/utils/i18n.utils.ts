import { type Messages } from '@lingui/core';
import { createI18nInstanceFactory } from 'twenty-shared/i18n';
import { APP_LOCALES } from 'twenty-shared/translations';
import { messages as enMessages } from '@/locales/generated/en';

const messages = Object.fromEntries(
  Object.values(APP_LOCALES).map((locale) => [locale, enMessages]),
) as Record<keyof typeof APP_LOCALES, Messages>;

export const createI18nInstance = createI18nInstanceFactory(messages);
