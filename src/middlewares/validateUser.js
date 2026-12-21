const { body, param, query, validationResult } = require('express-validator');
const AppError = require('../utils/appError');

const ALLOWED_UPDATE_FIELDS = ['name', 'email', 'password', 'role'];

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

const requiredNameRule = () =>
	body('name')
		.isString()
		.withMessage('Name must be a string')
		.trim()
		.isLength({ min: 2, max: 50 })
		.withMessage('Name must be between 2 and 50 characters');

const optionalNameRule = () =>
	body('name')
		.optional()
		.isString()
		.withMessage('Name must be a string')
		.trim()
		.isLength({ min: 2, max: 50 })
		.withMessage('Name must be between 2 and 50 characters');

const requiredEmailRule = () =>
	body('email')
		.isString()
		.withMessage('Email must be a string')
		.customSanitizer(normalizeEmailValue)
		.isEmail()
		.withMessage('Invalid email format');

const optionalEmailRule = () =>
	body('email')
		.optional()
		.isString()
		.withMessage('Email must be a string')
		.customSanitizer(normalizeEmailValue)
		.isEmail()
		.withMessage('Invalid email format');

const requiredPasswordRule = () =>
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
		.withMessage('Password must contain at least one number');

const optionalPasswordRule = () =>
	body('password')
		.optional()
		.isString()
		.withMessage('Password must be a string')
		.bail()
		.isLength({ min: 8, max: 72 })
		.withMessage('Password must be between 8 and 72 characters')
		.bail()
		.matches(/[A-Za-z]/)
		.withMessage('Password must contain at least one letter')
		.matches(/[0-9]/)
		.withMessage('Password must contain at least one number');

const optionalRoleRule = () =>
	body('role')
		.optional()
		.isString()
		.withMessage('Role must be a string')
		.bail()
		.isIn(['user', 'admin'])
		.withMessage('Role must be either user or admin');

const requireAtLeastOneAllowedField = (req, _res, next) => {
	const hasAllowedField =
		req.body &&
		typeof req.body === 'object' &&
		ALLOWED_UPDATE_FIELDS.some(field =>
			Object.prototype.hasOwnProperty.call(req.body, field)
		);

	if (!hasAllowedField) {
		return next(
			new AppError('Validation failed', 400, [
				{
					field: 'body',
					message: 'At least one valid field (name, email, password, role) is required'
				}
			])
		);
	}
	return next();
};

const validateRegister = [
	requiredNameRule(),
	requiredEmailRule(),
	requiredPasswordRule(),
	handleValidationErrors
];

const validateLogin = [
	requiredEmailRule(),
	body('password')
		.isString()
		.withMessage('Password must be a string')
		.bail()
		.notEmpty()
		.withMessage('Password is required'),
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

const validateCreateUser = [
	requiredNameRule(),
	requiredEmailRule(),
	requiredPasswordRule(),
	optionalRoleRule(),
	handleValidationErrors
];

const validatePutUser = [
	requiredNameRule(),
	requiredEmailRule(),
	optionalPasswordRule(),
	optionalRoleRule(),
	handleValidationErrors
];

const validatePatchUser = [
	requireAtLeastOneAllowedField,
	optionalNameRule(),
	optionalEmailRule(),
	optionalPasswordRule(),
	optionalRoleRule(),
	handleValidationErrors
];

const validateListUsersQuery = [
	query('page')
		.optional()
		.isInt({ min: 1 })
		.withMessage(
			'Page must be an integer greater than or equal to 1'
		)
		.toInt(),
	query('limit')
		.optional()
		.isInt({ min: 1, max: 100 })
		.withMessage('Limit must be an integer between 1 and 100')
		.toInt(),
	query('role')
		.optional()
		.isString()
		.withMessage('Role filter must be a string')
		.bail()
		.isIn(['user', 'admin'])
		.withMessage('Role filter must be either user or admin'),
	handleValidationErrors
];

module.exports = {
	ALLOWED_UPDATE_FIELDS,
	isValidPassword,
	normalizeEmailValue,
	handleValidationErrors,
	validateRegister,
	validateLogin,
	validateUserId,
	validateCreateUser,
	validatePutUser,
	validatePatchUser,
	validateListUsersQuery
};
