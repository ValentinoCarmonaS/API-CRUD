const { body, param, validationResult } = require('express-validator');
const AppError = require('../utils/appError');
const { usersModel } = require('../models/index');

const isValidPassword = value => {
	if (typeof value !== 'string') {
		return false;
	}
	return (
		value.length >= 8 &&
		value.length <= 72 &&
		/[A-Za-z]/.test(value) &&
		/[0-9]/.test(value)
	);
};

const normalizeEmailValue = value =>
	typeof value === 'string' ? value.trim().toLowerCase() : value;

const handleValidationErrors = (req, _res, next) => {
	const result = validationResult(req);
	if (!result.isEmpty()) {
		const errors = result.array().map(error => ({
			field: error.path || 'body',
			message: error.msg
		}));
		return next(new AppError('Validation failed', 400, errors));
	}
	return next();
};

const validateRegister = [
	body('name')
		.isString()
		.withMessage('Name must be a string')
		.trim()
		.isLength({ min: 2, max: 50 })
		.withMessage('Name must be between 2 and 50 characters'),
	body('email')
		.isString()
		.withMessage('Email must be a string')
		.customSanitizer(normalizeEmailValue)
		.isEmail()
		.withMessage('Invalid email format'),
	body('password')
		.isString()
		.withMessage('Password must be a string')
		.bail()
		.isLength({ min: 8, max: 72 })
		.withMessage('Password must be between 8 and 72 characters')
		.bail()
		.matches(/[A-Za-z]/)
		.withMessage('Password must contain at least one letter')
		.matches(/[0-9]/)
		.withMessage('Password must contain at least one number'),
	handleValidationErrors
];

const validateLogin = [
	body('email')
		.isString()
		.withMessage('Email must be a string')
		.customSanitizer(normalizeEmailValue)
		.isEmail()
		.withMessage('Invalid email format'),
	body('password')
		.isString()
		.withMessage('Password must be a string')
		.bail()
		.notEmpty()
		.withMessage('Password is required'),
	handleValidationErrors
];

// Temporary compatibility exports for routes/users.js until T026/T028
const validateUserInfo = [
	body('name')
		.optional()
		.isString()
		.withMessage('Name must be a string')
		.trim()
		.isLength({ min: 2, max: 50 })
		.withMessage('Name must be between 2 and 50 characters'),
	body('email')
		.optional()
		.isString()
		.withMessage('Email must be a string')
		.customSanitizer(normalizeEmailValue)
		.isEmail()
		.withMessage('Invalid email format')
		.custom(async (value, { req }) => {
			const user = await usersModel.findOne({ email: value });
			if (user && user._id.toString() !== req.params.id) {
				throw new Error('Email already exists');
			}
			return true;
		}),
	body('password')
		.optional()
		.isString()
		.withMessage('Password must be a string')
		.bail()
		.custom(value => {
			if (!isValidPassword(value)) {
				throw new Error(
					'Password must be between 8 and 72 characters and contain at least one letter and one number'
				);
			}
			return true;
		}),
	body('role')
		.optional()
		.isIn(['user', 'admin'])
		.withMessage('Role must be either user or admin'),
	handleValidationErrors
];

const validateUserId = [
	param('id')
		.isString()
		.withMessage('User ID must be a string')
		.trim()
		.isMongoId()
		.withMessage('Invalid user ID'),
	handleValidationErrors
];

const validateUserCreation = [
	body('name')
		.isString()
		.withMessage('Name must be a string')
		.trim()
		.notEmpty()
		.withMessage('Name is required'),
	body('email')
		.isString()
		.withMessage('Email must be a string')
		.trim()
		.notEmpty()
		.withMessage('Email is required'),
	body('password')
		.isString()
		.withMessage('Password must be a string')
		.notEmpty()
		.withMessage('Password is required'),
	handleValidationErrors
];

module.exports = {
	isValidPassword,
	normalizeEmailValue,
	handleValidationErrors,
	validateRegister,
	validateLogin,
	validateUserInfo,
	validateUserId,
	validateUserCreation
};
