const jwt = require('jsonwebtoken');
const {
	authenticate,
	authorizeRoles,
	authorizeAdminOrSelf
} = require('../../middlewares/auth');
const { usersModel } = require('../../models/index');
const { setupMemoryDb } = require('../helpers/memoryDb');

setupMemoryDb();

describe('authenticate middleware', () => {
	const secret = process.env.JWT_SECRET;

	it('should reject request without Authorization header', async () => {
		const req = { headers: {} };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Authentication token required');
	});

	it('should reject request with non-Bearer Authorization header', async () => {
		const req = { headers: { authorization: 'Basic abc123' } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Authentication token required');
	});

	it('should reject request with empty Bearer token', async () => {
		const req = { headers: { authorization: 'Bearer    ' } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Authentication token required');
	});

	it('should reject malformed JWT', async () => {
		const req = { headers: { authorization: 'Bearer not-a-jwt' } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Invalid or expired token');
	});

	it('should reject JWT signed with a different secret', async () => {
		const token = jwt.sign(
			{ id: '507f1f77bcf86cd799439011', role: 'user' },
			'different-secret-key-with-32-plus-chars',
			{ algorithm: 'HS256', expiresIn: '1h' }
		);
		const req = { headers: { authorization: `Bearer ${token}` } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Invalid or expired token');
	});

	it('should reject expired JWT (-1s)', async () => {
		const token = jwt.sign(
			{ id: '507f1f77bcf86cd799439011', role: 'user' },
			secret,
			{ algorithm: 'HS256', expiresIn: '-1s' }
		);
		const req = { headers: { authorization: `Bearer ${token}` } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Invalid or expired token');
	});

	it('should reject JWT signed with non-HS256 algorithm', async () => {
		const token = jwt.sign(
			{ id: '507f1f77bcf86cd799439011', role: 'user' },
			secret,
			{ algorithm: 'HS512', expiresIn: '1h' }
		);
		const req = { headers: { authorization: `Bearer ${token}` } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Invalid or expired token');
	});

	it('should reject JWT with missing or non-string id claim', async () => {
		const token = jwt.sign({ role: 'admin' }, secret, {
			algorithm: 'HS256',
			expiresIn: '1h'
		});
		const req = { headers: { authorization: `Bearer ${token}` } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Invalid or expired token');
	});

	it('should reject valid JWT when user no longer exists in DB', async () => {
		const token = jwt.sign(
			{ id: '507f1f77bcf86cd799439011', role: 'admin' },
			secret,
			{ algorithm: 'HS256', expiresIn: '1h' }
		);
		const req = { headers: { authorization: `Bearer ${token}` } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(401);
		expect(err.message).toBe('Invalid or expired token');
	});

	it('should attach live DB role instead of stale token role', async () => {
		const user = await usersModel.create({
			name: 'Changed Role',
			email: 'changed@example.com',
			password: 'Password1',
			role: 'user'
		});

		const staleAdminToken = jwt.sign(
			{ id: user.id, role: 'admin' },
			secret,
			{ algorithm: 'HS256', expiresIn: '1h' }
		);
		const req = {
			headers: { authorization: `Bearer ${staleAdminToken}` }
		};
		const next = jest.fn();

		await authenticate(req, {}, next);

		expect(next).toHaveBeenCalledWith();
		expect(req.user).toEqual({ id: user.id, role: 'user' });
	});

	it('should forward unexpected DB errors to next()', async () => {
		const userId = '507f1f77bcf86cd799439011';
		const token = jwt.sign({ id: userId, role: 'user' }, secret, {
			algorithm: 'HS256',
			expiresIn: '1h'
		});
		const dbError = new Error('DB unavailable');
		jest.spyOn(usersModel, 'findById').mockRejectedValueOnce(
			dbError
		);

		const req = { headers: { authorization: `Bearer ${token}` } };
		const next = jest.fn();

		await authenticate(req, {}, next);

		expect(next).toHaveBeenCalledWith(dbError);
	});
});

describe('authorizeRoles middleware', () => {
	it('should allow user with an allowed role', () => {
		const middleware = authorizeRoles('admin');
		const next = jest.fn();

		middleware({ user: { id: '1', role: 'admin' } }, {}, next);

		expect(next).toHaveBeenCalledWith();
	});

	it('should reject user with disallowed role with 403', () => {
		const middleware = authorizeRoles('admin');
		const next = jest.fn();

		middleware({ user: { id: '1', role: 'user' } }, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(403);
		expect(err.message).toBe('Insufficient permissions');
	});

	it('should reject unauthenticated request with 403', () => {
		const middleware = authorizeRoles('admin', 'user');
		const next = jest.fn();

		middleware({}, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(403);
	});
});

describe('authorizeAdminOrSelf middleware', () => {
	it('should allow admin to access any user ID', () => {
		const next = jest.fn();

		authorizeAdminOrSelf(
			{
				user: { id: 'admin-id', role: 'admin' },
				params: { id: 'other-id' }
			},
			{},
			next
		);

		expect(next).toHaveBeenCalledWith();
	});

	it('should allow regular user to access own ID', () => {
		const next = jest.fn();

		authorizeAdminOrSelf(
			{
				user: { id: 'user-id', role: 'user' },
				params: { id: 'user-id' }
			},
			{},
			next
		);

		expect(next).toHaveBeenCalledWith();
	});

	it('should reject regular user accessing another ID with 403', () => {
		const next = jest.fn();

		authorizeAdminOrSelf(
			{
				user: { id: 'user-id', role: 'user' },
				params: { id: 'other-id' }
			},
			{},
			next
		);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(403);
		expect(err.message).toBe('Insufficient permissions');
	});

	it('should reject unauthenticated request with 403', () => {
		const next = jest.fn();

		authorizeAdminOrSelf({ params: { id: 'any-id' } }, {}, next);

		const err = next.mock.calls[0][0];
		expect(err.statusCode).toBe(403);
	});
});
