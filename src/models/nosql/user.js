const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const transformUser = (_doc, ret) => ({
	id: ret._id ? ret._id.toString() : ret.id,
	name: ret.name,
	email: ret.email,
	role: ret.role,
	createdAt: ret.createdAt,
	updatedAt: ret.updatedAt
});

const UserSchema = new mongoose.Schema(
	{
		name: {
			type: String,
			required: true,
			trim: true,
			minlength: 2,
			maxlength: 50
		},
		email: {
			type: String,
			required: true,
			unique: true,
			lowercase: true,
			trim: true
		},
		password: {
			type: String,
			required: true,
			minlength: 8,
			select: false
		},
		role: {
			type: String,
			enum: ['user', 'admin'],
			default: 'user'
		}
	},
	{
		timestamps: true,
		versionKey: false,
		toJSON: {
			transform: transformUser
		},
		toObject: {
			transform: transformUser
		}
	}
);

UserSchema.pre('save', async function () {
	if (this.isModified('password')) {
		this.password = await bcrypt.hash(this.password, 10);
	}
});

UserSchema.methods.comparePassword = async function (candidatePassword) {
	return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('user', UserSchema);
