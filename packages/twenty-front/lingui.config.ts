import { defineConfig } from '@lingui/conf';
import { formatter } from '@lingui/format-po';
const SOURCE_LOCALE = 'en';

export default defineConfig({
  sourceLocale: SOURCE_LOCALE,
  locales: ['en'],
  fallbackLocales: {
    default: SOURCE_LOCALE,
  },
  catalogs: [
    {
      path: '<rootDir>/src/locales/{locale}',
      include: ['src'],
      exclude: [
        '**/__tests__/**',
        '**/__stories__/**',
        '**/__mocks__/**',
        '**/*.test.*',
        '**/*.spec.*',
        '**/*.stories.*',
        '**/generated/**',
        '**/generated-metadata/**',
        '**/generated-admin/**',
        '**/locales/**',
      ],
    },
  ],
  catalogsMergePath: '<rootDir>/src/locales/generated/{locale}',
  compileNamespace: 'ts',
  format: formatter({ lineNumbers: false, printLinguiId: true }),
});
