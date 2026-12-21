const { usersModel } = require('../models/index');
const AppError = require('../utils/appError');
const { normalizeEmailValue } = require('../middlewares/validateUser');

const createUser = async (req, res, next) => {
	try {
		const { name, password, role = 'user' } = req.body;
		const email = normalizeEmailValue(req.body.email);

		const existingUser = await usersModel.findOne({ email });
		if (existingUser) {
			return next(new AppError('Email already exists', 409));
		}

		const user = await usersModel.create({
			name,
			email,
			password,
			role
		});

		return res.status(201).json({
			success: true,
			message: 'User created successfully',
			data: {
				user: user.toJSON()
			}
		});
	} catch (error) {
		return next(error);
	}
};

const readUsers = async (req, res, next) => {
	try {
		const page = Number(req.query.page) || 1;
		const limit = Number(req.query.limit) || 10;
		const filter = {};

		if (req.query.role) {
			filter.role = req.query.role;
		}

		const skip = (page - 1) * limit;
		const [users, total] = await Promise.all([
			usersModel
				.find(filter)
				.sort({ createdAt: -1, _id: -1 })
				.skip(skip)
				.limit(limit),
			usersModel.countDocuments(filter)
		]);

		const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

		return res.status(200).json({
			success: true,
			message: 'Users fetched successfully',
			data: {
				users: users.map(user => user.toJSON()),
				pagination: {
					page,
					limit,
					total,
					totalPages
				}
			}
		});
	} catch (error) {
		return next(error);
	}
};

const readUser = async (req, res, next) => {
	try {
		const { id } = req.params;
		const user = await usersModel.findById(id);

		if (!user) {
			return next(new AppError('User not found', 404));
		}

		return res.status(200).json({
			success: true,
			message: 'User fetched successfully',
			data: {
				user: user.toJSON()
			}
		});
	} catch (error) {
		return next(error);
	}
};

const updateUser = async (req, res, next) => {
	try {
		const { id } = req.params;
		const hasRoleField = Object.prototype.hasOwnProperty.call(
			req.body,
			'role'
		);

		if (req.user.role !== 'admin' && hasRoleField) {
			return next(
				new AppError(
					'Insufficient permissions to change role',
					403
				)
			);
		}

		const user = await usersModel.findById(id);
		if (!user) {
			return next(new AppError('User not found', 404));
		}

		if (
			Object.prototype.hasOwnProperty.call(req.body, 'email')
		) {
			const normalizedEmail = normalizeEmailValue(
				req.body.email
			);
			if (normalizedEmail !== user.email) {
				const existingUser = await usersModel.findOne({
					email: normalizedEmail
				});
				if (existingUser) {
					return next(
						new AppError(
							'Email already exists',
							409
						)
					);
				}
			}
			user.email = normalizedEmail;
		}

		if (
			hasRoleField &&
			req.user.role === 'admin' &&
			req.body.role === 'user' &&
			user.role === 'admin'
		) {
			const adminCount = await usersModel.countDocuments({
				role: 'admin'
			});
			if (adminCount <= 1) {
				return next(
					new AppError(
						'Cannot demote the last admin user',
						409
					)
				);
			}
		}

		if (Object.prototype.hasOwnProperty.call(req.body, 'name')) {
			user.name = req.body.name;
		}

		if (
			Object.prototype.hasOwnProperty.call(
				req.body,
				'password'
			)
		) {
			user.password = req.body.password;
		}

		if (hasRoleField && req.user.role === 'admin') {
			user.role = req.body.role;
		}

		await user.save();

		return res.status(200).json({
			success: true,
			message: 'User updated successfully',
			data: {
				user: user.toJSON()
			}
		});
	} catch (error) {
		return next(error);
	}
};

const deleteUser = async (req, res, next) => {
	try {
		const { id } = req.params;
		const user = await usersModel.findById(id);

		if (!user) {
			return next(new AppError('User not found', 404));
		}

		if (user.role === 'admin') {
			const adminCount = await usersModel.countDocuments({
				role: 'admin'
			});
			if (adminCount <= 1) {
				return next(
					new AppError(
						'Cannot delete the last admin user',
						409
					)
				);
			}
		}

		await user.deleteOne();

		return res.status(200).json({
			success: true,
			message: 'User deleted successfully',
			data: {
				user: user.toJSON()
			}
		});
	} catch (error) {
		return next(error);
	}
};

module.exports = {
	createUser,
	readUsers,
	readUser,
	updateUser,
	deleteUser
};
