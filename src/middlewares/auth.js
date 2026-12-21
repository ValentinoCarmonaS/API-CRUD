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
				new AppError(
					'Authentication token required',
					401
				)
			);
		}

		const token = authHeader.slice(7).trim();
		if (!token) {
			return next(
				new AppError(
					'Authentication token required',
					401
				)
			);
		}

		const { jwtSecret } = getEnvConfig();
		const decoded = jwt.verify(token, jwtSecret, {
			algorithms: ['HS256']
		});

		if (!decoded || typeof decoded.id !== 'string') {
			return next(
				new AppError('Invalid or expired token', 401)
			);
		}

		const user = await usersModel.findById(decoded.id);
		if (!user) {
			return next(
				new AppError('Invalid or expired token', 401)
			);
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
			return next(
				new AppError('Invalid or expired token', 401)
			);
		}
		return next(error);
	}
};

/**
 * Restricts access to requests whose authenticated user holds one of the allowed roles.
 */
const authorizeRoles =
	(...allowedRoles) =>
	(req, _res, next) => {
		if (!req.user || !allowedRoles.includes(req.user.role)) {
			return next(
				new AppError('Insufficient permissions', 403)
			);
		}
		return next();
	};

/**
 * Allows access only to admins or the owner of the target resource ID.
 * Runs before database lookups to prevent user ID enumeration.
 */
const authorizeAdminOrSelf = (req, _res, next) => {
	if (
		!req.user ||
		(req.user.role !== 'admin' && req.user.id !== req.params.id)
	) {
		return next(new AppError('Insufficient permissions', 403));
	}
	return next();
};

module.exports = {
	authenticate,
	authorizeRoles,
	authorizeAdminOrSelf
};
