require('dotenv').config();

const parsePositiveInt = (value, fallback) => {
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const getEnvConfig = (env = process.env) => {
	const nodeEnv = env.NODE_ENV || 'development';
	const port = parsePositiveInt(env.PORT, 3000);
	const corsOrigins = (env.CORS_ORIGIN || '')
		.split(',')
		.map(origin => origin.trim())
		.filter(Boolean);
	const rateLimitEnabled =
		env.RATE_LIMIT_ENABLED !== undefined
			? env.RATE_LIMIT_ENABLED === 'true'
			: nodeEnv !== 'test';

	return {
		port,
		nodeEnv,
		dbUri: env.DB_URI || '',
		jwtSecret: env.JWT_SECRET || '',
		jwtExpiresIn: env.JWT_EXPIRES_IN || '1h',
		corsOrigins,
		appUrl: env.APP_URL || `http://localhost:${port}`,
		rateLimitEnabled,
		rateLimitWindowMs: parsePositiveInt(
			env.RATE_LIMIT_WINDOW_MS,
			15 * 60 * 1000
		),
		rateLimitMax: parsePositiveInt(env.RATE_LIMIT_MAX, 100),
		authRateLimitMax: parsePositiveInt(env.AUTH_RATE_LIMIT_MAX, 10)
	};
};

const validateEnv = (env = process.env) => {
	const config = getEnvConfig(env);
	const errors = [];

	if (!config.jwtSecret.trim()) {
		errors.push('JWT_SECRET is required');
	} else if (
		config.nodeEnv === 'production' &&
		config.jwtSecret.length < 32
	) {
		errors.push(
			'JWT_SECRET must be at least 32 characters in production'
		);
	}

	if (config.nodeEnv !== 'test' && !config.dbUri.trim()) {
		errors.push('DB_URI is required outside the test environment');
	}

	if (errors.length > 0) {
		throw new Error(
			`Invalid environment configuration: ${errors.join('; ')}`
		);
	}

	return config;
};

module.exports = {
	getEnvConfig,
	validateEnv
};
