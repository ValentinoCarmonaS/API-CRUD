const jwt = require('jsonwebtoken');
const { getEnvConfig } = require('../config/env');
const { usersModel } = require('../models/index');
const AppError = require('../utils/appError');

/**
 * Authenticates requests using a Bearer JWT signed with HS256.
 * Verifies the user still exists and attaches their current database role.
 */
const authenticate = async (req, _res, next) => {
	try {
		const authHeader = req.headers.authorization;
		if (!authHeader || !authHeader.startsWith('Bearer ')) {
			return next(
				new AppError('Authentication token required', 401)
			);
		}

		const token = authHeader.slice(7).trim();
		if (!token) {
			return next(
				new AppError('Authentication token required', 401)
			);
		}

		const { jwtSecret } = getEnvConfig();
		const decoded = jwt.verify(token, jwtSecret, {
			algorithms: ['HS256']
		});

		if (!decoded || typeof decoded.id !== 'string') {
			return next(new AppError('Invalid or expired token', 401));
		}

		const user = await usersModel.findById(decoded.id);
		if (!user) {
			return next(new AppError('Invalid or expired token', 401));
		}

		req.user = {
			id: user.id,
			role: user.role
		};

		return next();
	} catch (error) {
		if (
			error.name === 'JsonWebTokenError' ||
			error.name === 'TokenExpiredError' ||
			error.name === 'NotBeforeError' ||
			error.name === 'CastError'
		) {
			return next(new AppError('Invalid or expired token', 401));
		}
		return next(error);
	}
};

module.exports = {
	authenticate
};
