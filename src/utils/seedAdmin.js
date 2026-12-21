require('dotenv').config();
const { dbConnect, dbDisconnect } = require('../config/mongo');
const { usersModel } = require('../models/index');
const {
	isValidPassword,
	normalizeEmailValue
} = require('../middlewares/validateUser');

const seedAdmin = async (config = {}) => {
	const name =
		typeof (config.name ?? process.env.ADMIN_NAME) === 'string'
			? (config.name ?? process.env.ADMIN_NAME).trim()
			: '';
	const email = normalizeEmailValue(
		config.email ?? process.env.ADMIN_EMAIL ?? ''
	);
	const password = config.password ?? process.env.ADMIN_PASSWORD ?? '';

	if (name.length < 2 || name.length > 50) {
		throw new Error(
			'ADMIN_NAME must be between 2 and 50 characters'
		);
	}

	if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		throw new Error('ADMIN_EMAIL must be a valid email address');
	}

	if (!isValidPassword(password)) {
		throw new Error(
			'ADMIN_PASSWORD must be between 8 and 72 characters and contain at least one letter and one number'
		);
	}

	const existingAdmin = await usersModel.findOne({ email });
	if (existingAdmin) {
		return { created: false, user: existingAdmin.toJSON() };
	}

	const user = await usersModel.create({
		name,
		email,
		password,
		role: 'admin'
	});

	return { created: true, user: user.toJSON() };
};

if (require.main === module) {
	(async () => {
		try {
			await dbConnect();
			const result = await seedAdmin();
			if (result.created) {
				console.log('Admin created successfully');
			} else {
				console.log('Admin already exists');
			}
		} catch (err) {
			console.error('Error seeding admin:', err.message);
			process.exitCode = 1;
		} finally {
			await dbDisconnect();
		}
	})();
}

module.exports = { seedAdmin };
