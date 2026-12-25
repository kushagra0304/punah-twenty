import { Injectable, type OnModuleInit } from '@nestjs/common';

import {
  type I18n,
  type MessageOptions,
  setupI18n,
} from '@lingui/core';
import { type APP_LOCALES, SOURCE_LOCALE } from 'twenty-shared/translations';

import { messages as enMessages } from 'src/engine/core-modules/i18n/locales/generated/en';

// English-only server i18n service.
@Injectable()
export class I18nService implements OnModuleInit {
  private enI18nInstance: I18n = setupI18n();

  async loadTranslations() {
    const localeI18n = setupI18n();

    localeI18n.load(SOURCE_LOCALE, enMessages);
    localeI18n.activate(SOURCE_LOCALE);

    this.enI18nInstance = localeI18n;
  }

  getI18nInstance(_locale?: keyof typeof APP_LOCALES) {
    return this.enI18nInstance;
  }

  translateMessage({
    messageId,
    values,
    locale = SOURCE_LOCALE,
    options,
  }: {
    messageId: string;
    values?: Record<string, string>;
    locale?: keyof typeof APP_LOCALES;
    options?: MessageOptions;
  }) {
    const i18n = this.getI18nInstance(locale);

    return i18n._(messageId, values, options);
  }

  async onModuleInit() {
    await this.loadTranslations();
  }
}
