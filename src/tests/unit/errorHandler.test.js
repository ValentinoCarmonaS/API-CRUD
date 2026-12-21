const AppError = require('../../utils/appError');
const {
	notFoundHandler,
	errorHandler
} = require('../../middlewares/errorHandler');

const createMockRes = () => {
	const res = {};
	res.status = jest.fn().mockReturnValue(res);
	res.json = jest.fn().mockReturnValue(res);
	return res;
};

describe('Error handling middlewares', () => {
	describe('notFoundHandler', () => {
		it('should forward a 404 AppError', () => {
			const next = jest.fn();
			notFoundHandler({}, {}, next);

			expect(next).toHaveBeenCalledTimes(1);
			const err = next.mock.calls[0][0];
			expect(err).toBeInstanceOf(AppError);
			expect(err.statusCode).toBe(404);
			expect(err.message).toBe('Route not found');
		});
	});

	describe('errorHandler', () => {
		it('should handle malformed JSON SyntaxError with 400', () => {
			const err = new SyntaxError('Unexpected token');
			err.status = 400;
			err.body = '{invalid}';
			const res = createMockRes();

			errorHandler(err, {}, res, jest.fn());

			expect(res.status).toHaveBeenCalledWith(400);
			expect(res.json).toHaveBeenCalledWith({
				success: false,
				message: 'Invalid JSON payload'
			});
		});

		it('should handle payload too large with 413', () => {
			const err = { type: 'entity.too.large', status: 413 };
			const res = createMockRes();

			errorHandler(err, {}, res, jest.fn());

			expect(res.status).toHaveBeenCalledWith(413);
			expect(res.json).toHaveBeenCalledWith({
				success: false,
				message: 'Payload too large'
			});
		});

		it('should handle duplicate email key error (11000) with 409', () => {
			const err = { code: 11000, keyPattern: { email: 1 } };
			const res = createMockRes();

			errorHandler(err, {}, res, jest.fn());

			expect(res.status).toHaveBeenCalledWith(409);
			expect(res.json).toHaveBeenCalledWith({
				success: false,
				message: 'Email already exists'
			});
		});

		it('should handle generic duplicate key error (11000) with 409', () => {
			const err = {
				code: 11000,
				keyPattern: { username: 1 }
			};
			const res = createMockRes();

			errorHandler(err, {}, res, jest.fn());

			expect(res.status).toHaveBeenCalledWith(409);
			expect(res.json).toHaveBeenCalledWith({
				success: false,
				message: 'Resource already exists'
			});
		});

		it('should handle Mongoose ValidationError with 400 and formatted errors', () => {
			const err = {
				name: 'ValidationError',
				errors: {
					name: {
						path: 'name',
						message: 'Name is required'
					},
					email: {
						path: '',
						message: 'Invalid email'
					}
				}
			};
			const res = createMockRes();

			errorHandler(err, {}, res, jest.fn());

			expect(res.status).toHaveBeenCalledWith(400);
			expect(res.json).toHaveBeenCalledWith({
				success: false,
				message: 'Validation failed',
				errors: [
					{
						field: 'name',
						message: 'Name is required'
					},
					{
						field: 'body',
						message: 'Invalid email'
					}
				]
			});
		});

		it('should handle Mongoose CastError with 400', () => {
			const err = { name: 'CastError' };
			const res = createMockRes();

			errorHandler(err, {}, res, jest.fn());

			expect(res.status).toHaveBeenCalledWith(400);
			expect(res.json).toHaveBeenCalledWith({
				success: false,
				message: 'Invalid identifier format'
			});
		});

		it('should handle operational AppError with and without errors array', () => {
			const resWithErrors = createMockRes();
			const validationErr = new AppError(
				'Validation failed',
				400,
				[{ field: 'email', message: 'Required' }]
			);
			errorHandler(
				validationErr,
				{},
				resWithErrors,
				jest.fn()
			);

			expect(resWithErrors.status).toHaveBeenCalledWith(400);
			expect(resWithErrors.json).toHaveBeenCalledWith({
				success: false,
				message: 'Validation failed',
				errors: [
					{ field: 'email', message: 'Required' }
				]
			});

			const resSimple = createMockRes();
			const authErr = new AppError('Unauthorized', 401);
			errorHandler(authErr, {}, resSimple, jest.fn());

			expect(resSimple.status).toHaveBeenCalledWith(401);
			expect(resSimple.json).toHaveBeenCalledWith({
				success: false,
				message: 'Unauthorized'
			});
		});

		it('should hide internal details for unexpected errors regardless of NODE_ENV', () => {
			const originalEnv = process.env.NODE_ENV;
			const err = new Error('Sensitive DB credential leak');

			try {
				for (const env of [
					'production',
					'development'
				]) {
					process.env.NODE_ENV = env;
					const res = createMockRes();
					errorHandler(err, {}, res, jest.fn());

					expect(res.status).toHaveBeenCalledWith(
						500
					);
					expect(res.json).toHaveBeenCalledWith({
						success: false,
						message: 'Internal Server Error'
					});
				}
			} finally {
				process.env.NODE_ENV = originalEnv;
			}
		});
	});
});
