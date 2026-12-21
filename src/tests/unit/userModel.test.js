const { usersModel } = require('../../models/index');
const { setupMemoryDb } = require('../helpers/memoryDb');

setupMemoryDb();

describe('User model', () => {
	it('should hash password on save and compare accurately', async () => {
		const user = await usersModel.create({
			name: 'Alice Smith',
			email: 'alice@example.com',
			password: 'Password1'
		});

		const persisted = await usersModel
			.findById(user.id)
			.select('+password');

		expect(persisted.password).not.toBe('Password1');
		expect(persisted.password).toMatch(/^\$2[aby]\$10\$/);
		await expect(
			persisted.comparePassword('Password1')
		).resolves.toBe(true);
		await expect(
			persisted.comparePassword('WrongPass1')
		).resolves.toBe(false);
	});

	it('should exclude password by default in queries', async () => {
		const created = await usersModel.create({
			name: 'Bob Jones',
			email: 'bob@example.com',
			password: 'Password1'
		});

		const found = await usersModel.findById(created.id);
		expect(found.password).toBeUndefined();
	});

	it('should serialize toJSON and toObject with id and without _id or password', async () => {
		const user = await usersModel.create({
			name: 'Carol White',
			email: 'carol@example.com',
			password: 'Password1'
		});

		const json = user.toJSON();
		const obj = user.toObject();

		for (const serialized of [json, obj]) {
			expect(serialized.id).toBe(user._id.toString());
			expect(serialized._id).toBeUndefined();
			expect(serialized.password).toBeUndefined();
			expect(serialized.name).toBe('Carol White');
			expect(serialized.email).toBe('carol@example.com');
			expect(serialized.role).toBe('user');
			expect(serialized.createdAt).toBeDefined();
			expect(serialized.updatedAt).toBeDefined();
		}
	});

	it('should trim and lowercase email while preserving dots and plus tags', async () => {
		const user = await usersModel.create({
			name: '  Dave Brown  ',
			email: '  Dave.Brown+Tag@Gmail.com  ',
			password: 'Password1'
		});

		expect(user.name).toBe('Dave Brown');
		expect(user.email).toBe('dave.brown+tag@gmail.com');
	});

	it('should enforce unique email constraint', async () => {
		await usersModel.create({
			name: 'Eve One',
			email: 'eve@example.com',
			password: 'Password1'
		});

		await expect(
			usersModel.create({
				name: 'Eve Two',
				email: 'EVE@example.com',
				password: 'Password1'
			})
		).rejects.toMatchObject({ code: 11000 });
	});

	it('should reject invalid name length, short password, and invalid role', async () => {
		await expect(
			usersModel.create({
				name: 'A',
				email: 'short-name@example.com',
				password: 'Password1'
			})
		).rejects.toThrow();

		await expect(
			usersModel.create({
				name: 'Short Pass',
				email: 'short-pass@example.com',
				password: 'Pass1'
			})
		).rejects.toThrow();

		await expect(
			usersModel.create({
				name: 'Bad Role',
				email: 'bad-role@example.com',
				password: 'Password1',
				role: 'superadmin'
			})
		).rejects.toThrow();
	});

	it('should re-hash password when modified and saved again', async () => {
		const user = await usersModel.create({
			name: 'Frank Miller',
			email: 'frank@example.com',
			password: 'OldPassword1'
		});

		user.password = 'NewPassword2';
		await user.save();

		const persisted = await usersModel
			.findById(user.id)
			.select('+password');
		await expect(
			persisted.comparePassword('OldPassword1')
		).resolves.toBe(false);
		await expect(
			persisted.comparePassword('NewPassword2')
		).resolves.toBe(true);
	});
});
