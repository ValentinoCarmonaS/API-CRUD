module.exports = {
	testEnvironment: 'node',
	testTimeout: 30000,
	setupFilesAfterEnv: ['./src/tests/setup.js'],
	testPathIgnorePatterns: ['/node_modules/'],
	testMatch: ['**/tests/**/*.test.js'],
	moduleFileExtensions: ['js', 'json'],
	verbose: true,
	clearMocks: true,
	maxWorkers: 1,
	collectCoverage: true,
	coverageDirectory: 'coverage',
	coverageProvider: 'babel',
	coveragePathIgnorePatterns: ['/node_modules/', '/src/tests/'],
	coverageThreshold: {
		global: {
			branches: 85,
			functions: 85,
			lines: 85,
			statements: 85
		}
	}
};
