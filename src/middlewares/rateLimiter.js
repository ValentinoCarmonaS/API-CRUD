const { rateLimit } = require('express-rate-limit');
const { getEnvConfig } = require('../config/env');

const createLimiter = (options = {}) => {
	const config = getEnvConfig();
	const enabled =
		options.enabled !== undefined
			? options.enabled
			: config.rateLimitEnabled;
	const windowMs = options.windowMs || config.rateLimitWindowMs;
	const max = options.max || config.rateLimitMax;

	return rateLimit({
		windowMs,
		limit: max,
		standardHeaders: true,
		legacyHeaders: false,
		skip: () => !enabled,
		handler: (_req, res) =>
			res.status(429).json({
				success: false,
				message: 'Too many requests, please try again later'
			})
	});
};

const createApiLimiter = (options = {}) => {
	const config = getEnvConfig();
	return createLimiter({
		max: config.rateLimitMax,
		...options
	});
};

const createAuthLimiter = (options = {}) => {
	const config = getEnvConfig();
	return createLimiter({
		max: config.authRateLimitMax,
		...options
	});
};

module.exports = {
	createApiLimiter,
	createAuthLimiter
};
