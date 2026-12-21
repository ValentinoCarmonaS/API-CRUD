const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { dbConnect, dbDisconnect } = require('../config/mongo');
const { usersModel } = require('../models/index');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
	process.env.JWT_SECRET || 'test-jwt-secret-key-with-at-least-32-characters';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.CORS_ORIGIN = 'http://localhost:3000';

let mongoServer;

beforeAll(async () => {
	mongoServer = await MongoMemoryServer.create();
	await dbConnect(mongoServer.getUri());
	await usersModel.init();
}, 60000);

afterEach(async () => {
	if (mongoose.connection.readyState === 1) {
		const collections = Object.values(mongoose.connection.collections);
		await Promise.all(
			collections.map(collection => collection.deleteMany({}))
		);
	}
});

afterAll(async () => {
	await dbDisconnect();
	if (mongoServer) {
		await mongoServer.stop();
	}
});
