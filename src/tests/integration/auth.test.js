const request = require('supertest');
const { app } = require('../../app');
const { usersModel } = require('../../models/index');
const { setupMemoryDb } = require('../helpers/memoryDb');

setupMemoryDb();

describe('Auth integration endpoints', () => {
	describe('POST /api/auth/register', () => {
		it('should register a user, force role user, and omit password and _id', async () => {
			const res = await request(app)
				.post('/api/auth/register')
				.send({
					name: '  Jane Doe  ',
					email: '  Jane.Doe+Tag@Gmail.com  ',
					password: 'Password1',
					role: 'admin'
				});

			expect(res.statusCode).toBe(201);
			expect(res.body.success).toBe(true);
			expect(res.body.data.token).toBeDefined();
			expect(res.body.data.user.id).toBeDefined();
			expect(res.body.data.user._id).toBeUndefined();
			expect(res.body.data.user.password).toBeUndefined();
			expect(res.body.data.user.name).toBe('Jane Doe');
			expect(res.body.data.user.email).toBe(
				'jane.doe+tag@gmail.com'
			);
			expect(res.body.data.user.role).toBe('user');
			expect(res.body.data.user.createdAt).toBeDefined();
			expect(res.body.data.user.updatedAt).toBeDefined();

			const persisted = await usersModel
				.findById(res.body.data.user.id)
				.select('+password');
			expect(persisted.password).not.toBe('Password1');
			expect(persisted.role).toBe('user');
		});

		it('should return 409 for duplicate email regardless of casing or spaces', async () => {
			await usersModel.create({
				name: 'Existing User',
				email: 'dup.user@gmail.com',
				password: 'Password1'
			});

			const res = await request(app)
				.post('/api/auth/register')
				.send({
					name: 'New User',
					email: '  DUP.USER@GMAIL.COM  ',
					password: 'Password1'
				});

			expect(res.statusCode).toBe(409);
			expect(res.body.success).toBe(false);
			expect(res.body.message).toBe('Email already exists');
		});

		it('should enforce password policy boundaries (8-72 chars, letter and number)', async () => {
			const invalidPasswords = [
				'Pass12', // 6 chars
				'Pass123', // 7 chars
				'a'.repeat(72) + '1', // 73 chars
				'OnlyLettersHere', // no number
				'1234567890' // no letter
			];

			for (const password of invalidPasswords) {
				const res = await request(app)
					.post('/api/auth/register')
					.send({
						name: 'Test User',
						email: 'policy@example.com',
						password
					});

				expect(res.statusCode).toBe(400);
				expect(res.body.success).toBe(false);
				expect(res.body.errors).toBeInstanceOf(Array);
			}

			for (const password of [
				'Abcdefg1',
				'A'.repeat(71) + '1'
			]) {
				const res = await request(app)
					.post('/api/auth/register')
					.send({
						name: 'Valid User',
						email: `valid-${password.length}@example.com`,
						password
					});

				expect(res.statusCode).toBe(201);
			}
		});

		it('should reject whitespace-only name and non-string payloads with 400', async () => {
			const res = await request(app)
				.post('/api/auth/register')
				.send({
					name: '   ',
					email: { $ne: '' },
					password: 12345678
				});

			expect(res.statusCode).toBe(400);
			expect(res.body.success).toBe(false);
			expect(res.body.errors.length).toBeGreaterThanOrEqual(
				3
			);
		});

		it('should return 409 when unique index race condition (E11000) occurs', async () => {
			jest.spyOn(usersModel, 'create').mockRejectedValueOnce({
				code: 11000,
				keyPattern: { email: 1 }
			});

			const res = await request(app)
				.post('/api/auth/register')
				.send({
					name: 'Race User',
					email: 'race@example.com',
					password: 'Password1'
				});

			expect(res.statusCode).toBe(409);
			expect(res.body.message).toBe('Email already exists');
		});

		it('should handle internal server errors safely on registration', async () => {
			jest.spyOn(usersModel, 'create').mockRejectedValueOnce(
				new Error('Sensitive DB error')
			);

			const res = await request(app)
				.post('/api/auth/register')
				.send({
					name: 'Error User',
					email: 'err@example.com',
					password: 'Password1'
				});

			expect(res.statusCode).toBe(500);
			expect(res.body).toEqual({
				success: false,
				message: 'Internal Server Error'
			});
		});
	});

	describe('POST /api/auth/login', () => {
		it('should login with normalized email preserving Gmail dots and plus tags', async () => {
			await request(app).post('/api/auth/register').send({
				name: 'Juan Perez',
				email: '  Juan.Perez+news@Gmail.com  ',
				password: 'Password1'
			});

			const res = await request(app)
				.post('/api/auth/login')
				.send({
					email: '  juan.perez+news@gmail.com ',
					password: 'Password1'
				});

			expect(res.statusCode).toBe(200);
			expect(res.body.success).toBe(true);
			expect(res.body.data.token).toBeDefined();
			expect(res.body.data.user.id).toBeDefined();
			expect(res.body.data.user._id).toBeUndefined();
			expect(res.body.data.user.password).toBeUndefined();
			expect(res.body.data.user.email).toBe(
				'juan.perez+news@gmail.com'
			);
		});

		it('should reject NoSQL injection and non-string login fields with 400', async () => {
			const res = await request(app)
				.post('/api/auth/login')
				.send({
					email: { $ne: '' },
					password: { $gt: '' }
				});

			expect(res.statusCode).toBe(400);
			expect(res.body.success).toBe(false);
			expect(res.body.errors.length).toBeGreaterThanOrEqual(
				2
			);
		});

		it('should return generic 401 for non-existent email and wrong password', async () => {
			await usersModel.create({
				name: 'Real User',
				email: 'real@example.com',
				password: 'Password1'
			});

			const unknownRes = await request(app)
				.post('/api/auth/login')
				.send({
					email: 'missing@example.com',
					password: 'Password1'
				});
			const wrongPassRes = await request(app)
				.post('/api/auth/login')
				.send({
					email: 'real@example.com',
					password: 'WrongPassword1'
				});

			expect(unknownRes.statusCode).toBe(401);
			expect(wrongPassRes.statusCode).toBe(401);
			expect(unknownRes.body).toEqual(wrongPassRes.body);
			expect(unknownRes.body.message).toBe(
				'Invalid email or password'
			);
		});

		it('should handle internal server errors safely on login', async () => {
			jest.spyOn(
				usersModel,
				'findOne'
			).mockImplementationOnce(() => {
				throw new Error('DB down');
			});

			const res = await request(app)
				.post('/api/auth/login')
				.send({
					email: 'real@example.com',
					password: 'Password1'
				});

			expect(res.statusCode).toBe(500);
			expect(res.body).toEqual({
				success: false,
				message: 'Internal Server Error'
			});
		});
	});
});
