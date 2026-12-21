const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { dbConnect, dbDisconnect } = require('../../config/mongo');
const { usersModel } = require('../../models/index');

const MONGO_MEMORY_VERSION = '7.0.14';

const setupMemoryDb = () => {
	let mongoServer;

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create({
			binary: {
				version: MONGO_MEMORY_VERSION
			}
		});
		await dbConnect(mongoServer.getUri());
		await usersModel.init();
	}, 60000);

	afterEach(async () => {
		if (mongoose.connection.readyState === 1) {
			const collections = Object.values(
				mongoose.connection.collections
			);
			await Promise.all(
				collections.map(collection =>
					collection.deleteMany({})
				)
			);
		}
	});

	afterAll(async () => {
		await dbDisconnect();
		if (mongoServer) {
			await mongoServer.stop();
		}
	});
};

module.exports = { setupMemoryDb };
