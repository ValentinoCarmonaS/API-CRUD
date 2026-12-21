require('dotenv').config();

const parsePositiveInt = (value, fallback) => {
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizeOrigin = url =>
	typeof url === 'string' ? url.trim().replace(/\/+$/, '') : '';

const parseTrustProxy = (value, defaultValue) => {
	if (
		value === undefined ||
		value === null ||
		String(value).trim() === ''
	) {
		return defaultValue;
	}
	const normalized = String(value).trim().toLowerCase();
	if (normalized === 'true') {
		return true;
	}
	if (normalized === 'false') {
		return false;
	}
	const parsed = Number(normalized);
	if (Number.isInteger(parsed) && parsed >= 0) {
		return parsed;
	}
	return defaultValue;
};

const getEnvConfig = (env = process.env) => {
	const nodeEnv = env.NODE_ENV || 'development';
	const port = parsePositiveInt(env.PORT, 3000);
	const corsOrigins = (env.CORS_ORIGIN || '')
		.split(',')
		.map(normalizeOrigin)
		.filter(Boolean);
	const rateLimitEnabled =
		env.RATE_LIMIT_ENABLED !== undefined
			? env.RATE_LIMIT_ENABLED === 'true'
			: nodeEnv !== 'test';
	const rawAppUrl = env.APP_URL || env.RENDER_EXTERNAL_URL || '';
	const appUrl = normalizeOrigin(rawAppUrl) || `http://localhost:${port}`;
	const defaultTrustProxy =
		nodeEnv === 'production' || Boolean(env.RENDER) ? 1 : false;

	return {
		port,
		nodeEnv,
		dbUri: env.DB_URI || '',
		jwtSecret: env.JWT_SECRET || '',
		jwtExpiresIn: env.JWT_EXPIRES_IN || '1h',
		corsOrigins,
		appUrl,
		trustProxy: parseTrustProxy(env.TRUST_PROXY, defaultTrustProxy),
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
	normalizeOrigin,
	getEnvConfig,
	validateEnv
};
