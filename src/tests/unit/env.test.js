const { getEnvConfig, validateEnv } = require('../../config/env');

describe('Environment configuration', () => {
	describe('getEnvConfig', () => {
		it('should return defaults when optional variables are missing', () => {
			const config = getEnvConfig({});

			expect(config.port).toBe(3000);
			expect(config.nodeEnv).toBe('development');
			expect(config.dbUri).toBe('');
			expect(config.jwtSecret).toBe('');
			expect(config.jwtExpiresIn).toBe('1h');
			expect(config.corsOrigins).toEqual([]);
			expect(config.appUrl).toBe('http://localhost:3000');
			expect(config.rateLimitEnabled).toBe(true);
			expect(config.rateLimitWindowMs).toBe(900000);
			expect(config.rateLimitMax).toBe(100);
			expect(config.authRateLimitMax).toBe(10);
		});

		it('should parse CORS_ORIGIN list and numeric limits', () => {
			const config = getEnvConfig({
				PORT: '4000',
				NODE_ENV: 'production',
				DB_URI: 'mongodb://localhost:27017/app',
				JWT_SECRET: 'a'.repeat(32),
				JWT_EXPIRES_IN: '2h',
				CORS_ORIGIN: ' https://a.com, , https://b.com ',
				APP_URL: 'https://api.a.com',
				RATE_LIMIT_ENABLED: 'false',
				RATE_LIMIT_WINDOW_MS: '60000',
				RATE_LIMIT_MAX: '50',
				AUTH_RATE_LIMIT_MAX: '5'
			});

			expect(config.port).toBe(4000);
			expect(config.corsOrigins).toEqual([
				'https://a.com',
				'https://b.com'
			]);
			expect(config.appUrl).toBe('https://api.a.com');
			expect(config.rateLimitEnabled).toBe(false);
			expect(config.rateLimitWindowMs).toBe(60000);
			expect(config.rateLimitMax).toBe(50);
			expect(config.authRateLimitMax).toBe(5);
		});

		it('should default rateLimitEnabled to false in test mode', () => {
			const config = getEnvConfig({ NODE_ENV: 'test' });
			expect(config.rateLimitEnabled).toBe(false);
		});

		it('should fall back when numeric values are invalid', () => {
			const config = getEnvConfig({
				PORT: 'not-a-number',
				RATE_LIMIT_MAX: '-5',
				AUTH_RATE_LIMIT_MAX: '0'
			});

			expect(config.port).toBe(3000);
			expect(config.rateLimitMax).toBe(100);
			expect(config.authRateLimitMax).toBe(10);
		});

		it('should strip trailing slashes from CORS_ORIGIN and APP_URL and fall back to RENDER_EXTERNAL_URL', () => {
			const config = getEnvConfig({
				CORS_ORIGIN:
					' https://a.com/// , https://b.com/ ',
				RENDER_EXTERNAL_URL:
					'https://api-crud.onrender.com/'
			});

			expect(config.corsOrigins).toEqual([
				'https://a.com',
				'https://b.com'
			]);
			expect(config.appUrl).toBe(
				'https://api-crud.onrender.com'
			);

			const explicitConfig = getEnvConfig({
				APP_URL: 'https://custom.example.com/',
				RENDER_EXTERNAL_URL:
					'https://api-crud.onrender.com'
			});
			expect(explicitConfig.appUrl).toBe(
				'https://custom.example.com'
			);
		});

		it('should configure trustProxy defaults for production/Render and honor explicit TRUST_PROXY overrides', () => {
			expect(getEnvConfig({}).trustProxy).toBe(false);
			expect(
				getEnvConfig({ NODE_ENV: 'test' }).trustProxy
			).toBe(false);
			expect(
				getEnvConfig({ NODE_ENV: 'production' })
					.trustProxy
			).toBe(1);
			expect(
				getEnvConfig({ RENDER: 'true' }).trustProxy
			).toBe(1);
			expect(
				getEnvConfig({
					NODE_ENV: 'production',
					TRUST_PROXY: 'false'
				}).trustProxy
			).toBe(false);
			expect(
				getEnvConfig({ TRUST_PROXY: 'true' }).trustProxy
			).toBe(true);
			expect(
				getEnvConfig({ TRUST_PROXY: '2' }).trustProxy
			).toBe(2);
			expect(
				getEnvConfig({ TRUST_PROXY: 'invalid' })
					.trustProxy
			).toBe(false);
		});
	});

	describe('validateEnv', () => {
		it('should throw when JWT_SECRET is missing', () => {
			expect(() =>
				validateEnv({
					NODE_ENV: 'test'
				})
			).toThrow('JWT_SECRET is required');
		});

		it('should throw when JWT_SECRET is shorter than 32 characters in production', () => {
			expect(() =>
				validateEnv({
					NODE_ENV: 'production',
					DB_URI: 'mongodb://localhost:27017/prod',
					JWT_SECRET: 'short-secret'
				})
			).toThrow(
				'JWT_SECRET must be at least 32 characters in production'
			);
		});

		it('should throw when DB_URI is missing outside test', () => {
			expect(() =>
				validateEnv({
					NODE_ENV: 'development',
					JWT_SECRET: 'dev-secret'
				})
			).toThrow(
				'DB_URI is required outside the test environment'
			);
		});

		it('should pass in test without DB_URI when JWT_SECRET is set', () => {
			const config = validateEnv({
				NODE_ENV: 'test',
				JWT_SECRET: 'test-secret'
			});

			expect(config.jwtSecret).toBe('test-secret');
		});

		it('should pass in production with valid DB_URI and 32+ char JWT_SECRET', () => {
			const config = validateEnv({
				NODE_ENV: 'production',
				DB_URI: 'mongodb://localhost:27017/prod',
				JWT_SECRET: 'x'.repeat(32)
			});

			expect(config.nodeEnv).toBe('production');
		});
	});
});
