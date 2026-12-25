import { defineConfig } from '@lingui/conf';
import { formatter } from '@lingui/format-po';
const SOURCE_LOCALE = 'en';

export default defineConfig({
  sourceLocale: SOURCE_LOCALE,
  locales: ['en'],
  fallbackLocales: {
    default: SOURCE_LOCALE,
  },
  extractorParserOptions: {
    tsExperimentalDecorators: true,
  },
  catalogs: [
    {
      path: '<rootDir>/src/engine/core-modules/i18n/locales/{locale}',
      include: ['src'],
      exclude: [
        '**/__tests__/**',
        '**/__mocks__/**',
        '**/*.test.*',
        '**/*.spec.*',
        '**/*.integration-spec.*',
        '**/locales/**',
      ],
    },
  ],
  catalogsMergePath:
    '<rootDir>/src/engine/core-modules/i18n/locales/generated/{locale}',
  compileNamespace: 'ts',
  format: formatter({ lineNumbers: false, printLinguiId: true }),
});
