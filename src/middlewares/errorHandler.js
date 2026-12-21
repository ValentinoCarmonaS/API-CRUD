const AppError = require('../utils/appError');

const notFoundHandler = (req, res, next) => {
	next(new AppError('Route not found', 404));
};

const errorHandler = (err, req, res, _next) => {
	if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
		return res.status(400).json({
			success: false,
			message: 'Invalid JSON payload'
		});
	}

	if (err.type === 'entity.too.large' || err.status === 413) {
		return res.status(413).json({
			success: false,
			message: 'Payload too large'
		});
	}

	if (err.code === 11000) {
		const isEmailDuplicate =
			err.keyPattern &&
			Object.prototype.hasOwnProperty.call(
				err.keyPattern,
				'email'
			);
		return res.status(409).json({
			success: false,
			message: isEmailDuplicate
				? 'Email already exists'
				: 'Resource already exists'
		});
	}

	if (err.name === 'ValidationError' && err.errors) {
		const errors = Object.values(err.errors).map(errorItem => ({
			field: errorItem.path || 'body',
			message: errorItem.message
		}));
		return res.status(400).json({
			success: false,
			message: 'Validation failed',
			errors
		});
	}

	if (err.name === 'CastError') {
		return res.status(400).json({
			success: false,
			message: 'Invalid identifier format'
		});
	}

	if (err.isOperational) {
		const response = {
			success: false,
			message: err.message
		};
		if (err.errors) {
			response.errors = err.errors;
		}
		return res.status(err.statusCode || 500).json(response);
	}

	return res.status(500).json({
		success: false,
		message: 'Internal Server Error'
	});
};

module.exports = {
	notFoundHandler,
	errorHandler
};
