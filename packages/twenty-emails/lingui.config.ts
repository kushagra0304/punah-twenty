import { defineConfig } from '@lingui/conf';
import { formatter } from '@lingui/format-po';
const SOURCE_LOCALE = 'en';

export default defineConfig({
  sourceLocale: 'en',
  locales: ['en'],
  fallbackLocales: {
    default: SOURCE_LOCALE,
  },
  extractorParserOptions: {
    tsExperimentalDecorators: true,
  },
  catalogs: [
    {
      path: '<rootDir>/src/locales/{locale}',
      include: ['src'],
      exclude: ['**/locales/**'],
    },
  ],
  catalogsMergePath: '<rootDir>/src/locales/generated/{locale}',
  compileNamespace: 'ts',
  format: formatter({ lineNumbers: false, printLinguiId: true }),
});
