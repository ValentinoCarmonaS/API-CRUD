const request = require('supertest');
const jwt = require('jsonwebtoken');
const { app } = require('../../app');
const { usersModel } = require('../../models/index');
const { setupMemoryDb } = require('../helpers/memoryDb');

setupMemoryDb();

const signToken = user =>
	jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
		algorithm: 'HS256',
		expiresIn: '1h'
	});

const assertSafeUserShape = user => {
	expect(user.id).toBeDefined();
	expect(user._id).toBeUndefined();
	expect(user.password).toBeUndefined();
	expect(user.name).toBeDefined();
	expect(user.email).toBeDefined();
	expect(user.role).toMatch(/^(user|admin)$/);
	expect(user.createdAt).toBeDefined();
	expect(user.updatedAt).toBeDefined();
};

describe('Users integration endpoints', () => {
	let admin;
	let adminToken;
	let regularUser;
	let regularToken;
	let otherUser;

	beforeEach(async () => {
		admin = await usersModel.create({
			name: 'Admin User',
			email: 'admin@example.com',
			password: 'Password1',
			role: 'admin'
		});
		adminToken = signToken(admin);

		regularUser = await usersModel.create({
			name: 'Regular User',
			email: 'user@example.com',
			password: 'Password1',
			role: 'user'
		});
		regularToken = signToken(regularUser);

		otherUser = await usersModel.create({
			name: 'Other User',
			email: 'other@example.com',
			password: 'Password1',
			role: 'user'
		});
	});

	describe('RBAC, BOLA, BFLA, and anti-enumeration', () => {
		it('should forbid regular user from creating or listing users', async () => {
			const createRes = await request(app)
				.post('/api/users')
				.set('Authorization', `Bearer ${regularToken}`)
				.send({
					name: 'Blocked User',
					email: 'blocked@example.com',
					password: 'Password1'
				});
			expect(createRes.statusCode).toBe(403);

			const listRes = await request(app)
				.get('/api/users')
				.set('Authorization', `Bearer ${regularToken}`);
			expect(listRes.statusCode).toBe(403);
		});

		it('should forbid regular user from accessing another user ID whether it exists or not', async () => {
			const nonExistentId = '507f1f77bcf86cd799439011';
			for (const targetId of [otherUser.id, nonExistentId]) {
				const getRes = await request(app)
					.get(`/api/users/${targetId}`)
					.set(
						'Authorization',
						`Bearer ${regularToken}`
					);
				expect(getRes.statusCode).toBe(403);

				const putRes = await request(app)
					.put(`/api/users/${targetId}`)
					.set(
						'Authorization',
						`Bearer ${regularToken}`
					)
					.send({
						name: 'Hijacked Name',
						email: 'hijacked@example.com'
					});
				expect(putRes.statusCode).toBe(403);

				const patchRes = await request(app)
					.patch(`/api/users/${targetId}`)
					.set(
						'Authorization',
						`Bearer ${regularToken}`
					)
					.send({ name: 'Hijacked' });
				expect(patchRes.statusCode).toBe(403);

				const deleteRes = await request(app)
					.delete(`/api/users/${targetId}`)
					.set(
						'Authorization',
						`Bearer ${regularToken}`
					);
				expect(deleteRes.statusCode).toBe(403);
			}
		});

		it('should forbid regular user from sending role on own profile update', async () => {
			for (const attemptedRole of ['admin', 'user']) {
				const patchRes = await request(app)
					.patch(`/api/users/${regularUser.id}`)
					.set(
						'Authorization',
						`Bearer ${regularToken}`
					)
					.send({ role: attemptedRole });
				expect(patchRes.statusCode).toBe(403);

				const putRes = await request(app)
					.put(`/api/users/${regularUser.id}`)
					.set(
						'Authorization',
						`Bearer ${regularToken}`
					)
					.send({
						name: 'Regular User',
						email: 'user@example.com',
						role: attemptedRole
					});
				expect(putRes.statusCode).toBe(403);
			}

			const refreshed = await usersModel.findById(
				regularUser.id
			);
			expect(refreshed.role).toBe('user');
		});

		it('should reject JWT after user has been deleted', async () => {
			const otherToken = signToken(otherUser);

			const deleteRes = await request(app)
				.delete(`/api/users/${otherUser.id}`)
				.set('Authorization', `Bearer ${otherToken}`);
			expect(deleteRes.statusCode).toBe(200);
			assertSafeUserShape(deleteRes.body.data.user);

			const afterDeleteRes = await request(app)
				.get(`/api/users/${otherUser.id}`)
				.set('Authorization', `Bearer ${otherToken}`);
			expect(afterDeleteRes.statusCode).toBe(401);
		});
	});

	describe('Admin CRUD and pagination', () => {
		it('should create a user with explicit role and return safe shape', async () => {
			const res = await request(app)
				.post('/api/users')
				.set('Authorization', `Bearer ${adminToken}`)
				.send({
					name: 'Second Admin',
					email: 'ADMIN2@EXAMPLE.COM',
					password: 'Password1',
					role: 'admin'
				});

			expect(res.statusCode).toBe(201);
			expect(res.body.success).toBe(true);
			expect(res.body.data.user.role).toBe('admin');
			expect(res.body.data.user.email).toBe(
				'admin2@example.com'
			);
			assertSafeUserShape(res.body.data.user);
		});

		it('should return 409 when creating a user with an existing email', async () => {
			const res = await request(app)
				.post('/api/users')
				.set('Authorization', `Bearer ${adminToken}`)
				.send({
					name: 'Duplicate',
					email: 'user@example.com',
					password: 'Password1'
				});

			expect(res.statusCode).toBe(409);
			expect(res.body.message).toBe('Email already exists');
		});

		it('should paginate and filter users deterministically', async () => {
			const page1Res = await request(app)
				.get('/api/users?page=1&limit=2')
				.set('Authorization', `Bearer ${adminToken}`);

			expect(page1Res.statusCode).toBe(200);
			expect(page1Res.body.data.users).toHaveLength(2);
			page1Res.body.data.users.forEach(assertSafeUserShape);
			expect(page1Res.body.data.pagination).toEqual({
				page: 1,
				limit: 2,
				total: 3,
				totalPages: 2
			});

			const filteredRes = await request(app)
				.get('/api/users?role=admin')
				.set('Authorization', `Bearer ${adminToken}`);

			expect(filteredRes.statusCode).toBe(200);
			expect(filteredRes.body.data.users).toHaveLength(1);
			expect(filteredRes.body.data.users[0].id).toBe(
				admin.id
			);

			const emptyPageRes = await request(app)
				.get('/api/users?page=5&limit=10')
				.set('Authorization', `Bearer ${adminToken}`);

			expect(emptyPageRes.statusCode).toBe(200);
			expect(emptyPageRes.body.data.users).toEqual([]);
			expect(emptyPageRes.body.data.pagination.total).toBe(3);
		});

		it('should return 400 for invalid pagination or role query parameters', async () => {
			for (const query of [
				'page=0',
				'limit=0',
				'limit=101',
				'page=abc',
				'role=superadmin'
			]) {
				const res = await request(app)
					.get(`/api/users?${query}`)
					.set(
						'Authorization',
						`Bearer ${adminToken}`
					);
				expect(res.statusCode).toBe(400);
				expect(res.body.errors).toBeInstanceOf(Array);
			}
		});

		it('should read a user by ID and handle 400 and 404', async () => {
			const okRes = await request(app)
				.get(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`);
			expect(okRes.statusCode).toBe(200);
			assertSafeUserShape(okRes.body.data.user);

			const invalidIdRes = await request(app)
				.get('/api/users/invalid-id')
				.set('Authorization', `Bearer ${adminToken}`);
			expect(invalidIdRes.statusCode).toBe(400);

			const notFoundRes = await request(app)
				.get('/api/users/507f1f77bcf86cd799439011')
				.set('Authorization', `Bearer ${adminToken}`);
			expect(notFoundRes.statusCode).toBe(404);
		});
	});

	describe('PUT vs PATCH, password re-hashing, and conflicts', () => {
		it('should require both name and email on PUT', async () => {
			const missingEmail = await request(app)
				.put(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({ name: 'Only Name' });
			expect(missingEmail.statusCode).toBe(400);

			const missingName = await request(app)
				.put(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({ email: 'only-email@example.com' });
			expect(missingName.statusCode).toBe(400);
		});

		it('should allow PUT keeping own email and return 409 for another user email', async () => {
			const ownEmailRes = await request(app)
				.put(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({
					name: 'Updated Name',
					email: 'USER@EXAMPLE.COM'
				});
			expect(ownEmailRes.statusCode).toBe(200);
			expect(ownEmailRes.body.data.user.name).toBe(
				'Updated Name'
			);
			assertSafeUserShape(ownEmailRes.body.data.user);

			const takenEmailRes = await request(app)
				.put(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({
					name: 'Updated Name',
					email: 'other@example.com'
				});
			expect(takenEmailRes.statusCode).toBe(409);
			expect(takenEmailRes.body.message).toBe(
				'Email already exists'
			);
		});

		it('should reject empty PATCH body or unknown-only fields with 400', async () => {
			const emptyRes = await request(app)
				.patch(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({});
			expect(emptyRes.statusCode).toBe(400);

			const unknownRes = await request(app)
				.patch(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({ foo: 'bar' });
			expect(unknownRes.statusCode).toBe(400);
		});

		it('should re-hash password on PATCH and allow login only with new password', async () => {
			const patchRes = await request(app)
				.patch(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({ password: 'NewPassword2' });

			expect(patchRes.statusCode).toBe(200);
			assertSafeUserShape(patchRes.body.data.user);

			const persisted = await usersModel
				.findById(regularUser.id)
				.select('+password');
			expect(persisted.password).not.toBe('NewPassword2');
			expect(persisted.password).toMatch(/^\$2[aby]\$10\$/);

			const oldLogin = await request(app)
				.post('/api/auth/login')
				.send({
					email: 'user@example.com',
					password: 'Password1'
				});
			expect(oldLogin.statusCode).toBe(401);

			const newLogin = await request(app)
				.post('/api/auth/login')
				.send({
					email: 'user@example.com',
					password: 'NewPassword2'
				});
			expect(newLogin.statusCode).toBe(200);
		});

		it('should return 404 when admin updates or deletes non-existent user', async () => {
			const nonExistentId = '507f1f77bcf86cd799439011';

			const patchRes = await request(app)
				.patch(`/api/users/${nonExistentId}`)
				.set('Authorization', `Bearer ${adminToken}`)
				.send({ name: 'Ghost' });
			expect(patchRes.statusCode).toBe(404);

			const deleteRes = await request(app)
				.delete(`/api/users/${nonExistentId}`)
				.set('Authorization', `Bearer ${adminToken}`);
			expect(deleteRes.statusCode).toBe(404);
		});

		it('should return 409 on E11000 race condition during update', async () => {
			jest.spyOn(
				usersModel.prototype,
				'save'
			).mockRejectedValueOnce({
				code: 11000,
				keyPattern: { email: 1 }
			});

			const res = await request(app)
				.patch(`/api/users/${regularUser.id}`)
				.set('Authorization', `Bearer ${regularToken}`)
				.send({ name: 'Race Update' });

			expect(res.statusCode).toBe(409);
			expect(res.body.message).toBe('Email already exists');
		});
	});

	describe('Last admin protection', () => {
		it('should prevent demoting or deleting the sole admin user', async () => {
			const demoteRes = await request(app)
				.patch(`/api/users/${admin.id}`)
				.set('Authorization', `Bearer ${adminToken}`)
				.send({ role: 'user' });
			expect(demoteRes.statusCode).toBe(409);
			expect(demoteRes.body.message).toBe(
				'Cannot demote the last admin user'
			);

			const deleteRes = await request(app)
				.delete(`/api/users/${admin.id}`)
				.set('Authorization', `Bearer ${adminToken}`);
			expect(deleteRes.statusCode).toBe(409);
			expect(deleteRes.body.message).toBe(
				'Cannot delete the last admin user'
			);
		});

		it('should allow demoting and deleting an admin when another admin exists', async () => {
			const secondAdmin = await usersModel.create({
				name: 'Second Admin',
				email: 'admin2@example.com',
				password: 'Password1',
				role: 'admin'
			});

			const demoteRes = await request(app)
				.patch(`/api/users/${secondAdmin.id}`)
				.set('Authorization', `Bearer ${adminToken}`)
				.send({ role: 'user' });
			expect(demoteRes.statusCode).toBe(200);
			expect(demoteRes.body.data.user.role).toBe('user');

			const thirdAdmin = await usersModel.create({
				name: 'Third Admin',
				email: 'admin3@example.com',
				password: 'Password1',
				role: 'admin'
			});

			const deleteRes = await request(app)
				.delete(`/api/users/${thirdAdmin.id}`)
				.set('Authorization', `Bearer ${adminToken}`);
			expect(deleteRes.statusCode).toBe(200);
			assertSafeUserShape(deleteRes.body.data.user);
		});
	});

	describe('Error handling', () => {
		it('should return sanitized 500 on unexpected DB failures', async () => {
			jest.spyOn(usersModel, 'find').mockImplementationOnce(
				() => {
					throw new Error('DB crash');
				}
			);
			const listRes = await request(app)
				.get('/api/users')
				.set('Authorization', `Bearer ${adminToken}`);
			expect(listRes.statusCode).toBe(500);
			expect(listRes.body).toEqual({
				success: false,
				message: 'Internal Server Error'
			});
		});
	});
});
