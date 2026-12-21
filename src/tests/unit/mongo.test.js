const mongoose = require('mongoose');
const { dbConnect, dbDisconnect } = require('../../config/mongo');

describe('MongoDB configuration', () => {
	const originalDbUri = process.env.DB_URI;

	afterEach(() => {
		process.env.DB_URI = originalDbUri;
		jest.restoreAllMocks();
	});

	it('should throw when DB_URI is missing', async () => {
		delete process.env.DB_URI;
		await expect(dbConnect()).rejects.toThrow(
			'DB_URI is required to connect to MongoDB'
		);
	});

	it('should propagate connection errors from mongoose.connect', async () => {
		const connectError = new Error('Connection refused');
		jest.spyOn(mongoose, 'connect').mockRejectedValueOnce(
			connectError
		);

		await expect(
			dbConnect('mongodb://invalid:27017/test')
		).rejects.toBe(connectError);
	});

	it('should connect and return mongoose.connection', async () => {
		jest.spyOn(mongoose, 'connect').mockResolvedValueOnce(mongoose);

		const connection = await dbConnect(
			'mongodb://localhost:27017/test'
		);
		expect(connection).toBe(mongoose.connection);
	});

	it('should skip disconnect when already disconnected', async () => {
		const spy = jest
			.spyOn(mongoose, 'disconnect')
			.mockResolvedValueOnce();
		const originalReadyState = Object.getOwnPropertyDescriptor(
			mongoose.connection,
			'readyState'
		);
		Object.defineProperty(mongoose.connection, 'readyState', {
			value: 0,
			configurable: true
		});

		try {
			await dbDisconnect();
			expect(spy).not.toHaveBeenCalled();
		} finally {
			if (originalReadyState) {
				Object.defineProperty(
					mongoose.connection,
					'readyState',
					originalReadyState
				);
			} else {
				delete mongoose.connection.readyState;
			}
		}
	});

	it('should call mongoose.disconnect when connected', async () => {
		const spy = jest
			.spyOn(mongoose, 'disconnect')
			.mockResolvedValueOnce();
		const originalReadyState = Object.getOwnPropertyDescriptor(
			mongoose.connection,
			'readyState'
		);
		Object.defineProperty(mongoose.connection, 'readyState', {
			value: 1,
			configurable: true
		});

		try {
			await dbDisconnect();
			expect(spy).toHaveBeenCalledTimes(1);
		} finally {
			if (originalReadyState) {
				Object.defineProperty(
					mongoose.connection,
					'readyState',
					originalReadyState
				);
			} else {
				delete mongoose.connection.readyState;
			}
		}
	});
});
