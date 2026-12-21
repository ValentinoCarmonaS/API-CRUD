const request = require('supertest');
const { app } = require('../../app');
const { seedAdmin } = require('../../utils/seedAdmin');
const { setupMemoryDb } = require('../helpers/memoryDb');

setupMemoryDb();

describe('seedAdmin utility', () => {
	it('should throw when ADMIN_NAME is missing or invalid', async () => {
		await expect(
			seedAdmin({
				name: 'A',
				email: 'admin@example.com',
				password: 'Password1'
			})
		).rejects.toThrow('ADMIN_NAME');
	});

	it('should throw when ADMIN_EMAIL is invalid', async () => {
		await expect(
			seedAdmin({
				name: 'Admin User',
				email: 'not-an-email',
				password: 'Password1'
			})
		).rejects.toThrow('ADMIN_EMAIL');
	});

	it('should throw when ADMIN_PASSWORD violates password policy', async () => {
		await expect(
			seedAdmin({
				name: 'Admin User',
				email: 'admin@example.com',
				password: 'weak'
			})
		).rejects.toThrow('ADMIN_PASSWORD');
	});

	it('should create admin without double hashing so login works, and be idempotent', async () => {
		const config = {
			name: '  Root Admin  ',
			email: '  Root.Admin@Gmail.com  ',
			password: 'Password1'
		};

		const firstRun = await seedAdmin(config);
		expect(firstRun.created).toBe(true);
		expect(firstRun.user.role).toBe('admin');
		expect(firstRun.user.name).toBe('Root Admin');
		expect(firstRun.user.email).toBe('root.admin@gmail.com');
		expect(firstRun.user.password).toBeUndefined();
		expect(firstRun.user._id).toBeUndefined();

		const loginRes = await request(app)
			.post('/api/auth/login')
			.send({
				email: 'root.admin@gmail.com',
				password: 'Password1'
			});
		expect(loginRes.statusCode).toBe(200);
		expect(loginRes.body.data.user.role).toBe('admin');

		const secondRun = await seedAdmin(config);
		expect(secondRun.created).toBe(false);
		expect(secondRun.user.id).toBe(firstRun.user.id);
	});
});
