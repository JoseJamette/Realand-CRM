/** Two Jest projects: fast unit tests (no I/O) and integration tests against a real PostgreSQL. */
const tsJest = { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', diagnostics: false }] };

module.exports = {
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/database/seed.ts', '!src/database/migrate.ts'],
  coverageReporters: ['text-summary', 'text', 'lcov'],
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      roots: ['<rootDir>/src'],
      testMatch: ['**/*.spec.ts'],
      transform: tsJest,
    },
    {
      displayName: 'integration',
      testEnvironment: 'node',
      roots: ['<rootDir>/test'],
      testMatch: ['**/*.int-spec.ts'],
      transform: tsJest,
      globalSetup: '<rootDir>/test/global-setup.ts',
      setupFiles: ['<rootDir>/test/env.ts'],
    },
  ],
};
