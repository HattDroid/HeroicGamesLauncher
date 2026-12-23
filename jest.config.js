const project = (displayName, roots, options) => ({
  displayName,
  rootDir: __dirname,
  roots: roots.map((root) => `<rootDir>/src/${root}`),
  testMatch: ['**/__tests__/**/*.test.{ts,tsx}'],
  // The `backend/...`, `common/...` and `frontend/...` imports
  modulePaths: ['<rootDir>/src'],
  transform: { '^.+\\.tsx?$': 'ts-jest' },
  resetMocks: true,
  ...options
})

/** @type {import('ts-jest/dist/types').InitialOptionsTsJest} */
module.exports = {
  collectCoverageFrom: ['src/**/*.{ts,tsx}'],
  coverageReporters: ['text', 'html'],
  projects: [
    project('Backend', ['backend']),
    project('Frontend', ['frontend', 'common'], {
      setupFiles: ['<rootDir>/src/frontend/jest.setup.ts'],
      moduleNameMapper: {
        '\\.(png|jpg|jpeg|gif|svg|webp|ico)\\?react$':
          '<rootDir>/src/frontend/jest.reactComponentMock.js',
        '\\.(css|scss|png|jpg|jpeg|gif|svg|webp|ico)$':
          '<rootDir>/src/frontend/jest.assetMock.js'
      }
    })
  ]
}
