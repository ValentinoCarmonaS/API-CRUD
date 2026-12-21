const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { getEnvConfig, normalizeOrigin } = require('./config/env');
const { swaggerUi, specs } = require('../swagger/swagger');
const AppError = require('./utils/appError');
const {
	createApiLimiter,
	createAuthLimiter
} = require('./middlewares/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');
const apiRoutes = require('./routes/index');

const createApp = (options = {}) => {
	const config = {
		...getEnvConfig(),
		...options
	};

	const app = express();

	if (config.trustProxy) {
		app.set('trust proxy', config.trustProxy);
	}

	app.disable('x-powered-by');
	app.use(helmet());
	app.use(
		cors((req, callback) => {
			const origin = req.header('Origin');
			if (!origin) {
				return callback(null, {
					origin: true,
					credentials: true
				});
			}

			const normalizedOrigin = normalizeOrigin(origin);
			const host = req.get('host');
			const sameOrigin = host
				? `${req.protocol}://${host}`
				: '';

			if (
				normalizedOrigin === sameOrigin ||
				config.corsOrigins.includes(normalizedOrigin)
			) {
				return callback(null, {
					origin: true,
					credentials: true
				});
			}

			return callback(
				new AppError('Origin not allowed by CORS', 403)
			);
		})
	);
	app.use(express.json({ limit: '10kb' }));

	app.get('/health', (_req, res) => {
		const isConnected = mongoose.connection.readyState === 1;
		if (isConnected) {
			return res.status(200).json({
				success: true,
				message: 'OK',
				data: {
					status: 'ok',
					database: 'connected'
				}
			});
		}
		return res.status(503).json({
			success: false,
			message: 'Service unavailable',
			data: {
				status: 'error',
				database: 'disconnected'
			}
		});
	});

	app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs));

	app.use(
		'/api/auth',
		createAuthLimiter({
			enabled: config.rateLimitEnabled,
			windowMs: config.rateLimitWindowMs,
			max: config.authRateLimitMax
		})
	);
	app.use(
		'/api',
		createApiLimiter({
			enabled: config.rateLimitEnabled,
			windowMs: config.rateLimitWindowMs,
			max: config.rateLimitMax
		})
	);

	app.use('/api', apiRoutes);

	app.use(notFoundHandler);
	app.use(errorHandler);

	return app;
};

const app = createApp();

module.exports = { createApp, app };
