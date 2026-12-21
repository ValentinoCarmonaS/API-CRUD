const jwt = require('jsonwebtoken');
const { getEnvConfig } = require('../config/env');
const { usersModel } = require('../models/index');
const AppError = require('../utils/appError');
const { normalizeEmailValue } = require('../middlewares/validateUser');

const signToken = user => {
	const { jwtSecret, jwtExpiresIn } = getEnvConfig();
	return jwt.sign({ id: user.id, role: user.role }, jwtSecret, {
		algorithm: 'HS256',
		expiresIn: jwtExpiresIn
	});
};

const loginUser = async (req, res, next) => {
	try {
		const email = normalizeEmailValue(req.body.email);
		const { password } = req.body;

		const user = await usersModel
			.findOne({ email })
			.select('+password');
		if (!user) {
			return next(
				new AppError('Invalid email or password', 401)
			);
		}

		const isMatch = await user.comparePassword(password);
		if (!isMatch) {
			return next(
				new AppError('Invalid email or password', 401)
			);
		}

		const token = signToken(user);

		return res.status(200).json({
			success: true,
			message: 'Login successful',
			data: {
				token,
				user: user.toJSON()
			}
		});
	} catch (err) {
		return next(err);
	}
};

const registerUser = async (req, res, next) => {
	try {
		const { name, password } = req.body;
		const email = normalizeEmailValue(req.body.email);

		const existingUser = await usersModel.findOne({ email });
		if (existingUser) {
			return next(new AppError('Email already exists', 409));
		}

		const user = await usersModel.create({
			name,
			email,
			password,
			role: 'user'
		});

		const token = signToken(user);

		return res.status(201).json({
			success: true,
			message: 'User registered successfully',
			data: {
				token,
				user: user.toJSON()
			}
		});
	} catch (err) {
		return next(err);
	}
};

module.exports = {
	loginUser,
	registerUser
};
