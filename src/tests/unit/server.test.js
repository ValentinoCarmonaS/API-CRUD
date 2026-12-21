jest.mock('../../config/mongo', () => ({
	dbConnect: jest.fn(),
	dbDisconnect: jest.fn()
}));

const { dbConnect, dbDisconnect } = require('../../config/mongo');
const { app } = require('../../app');
const { startServer, shutdown } = require('../../server');

describe('Server lifecycle', () => {
	afterEach(() => {
		jest.clearAllMocks();
		process.removeAllListeners('SIGTERM');
		process.removeAllListeners('SIGINT');
	});

	it('should fail fast without starting HTTP server when env is invalid', async () => {
		const listenSpy = jest.spyOn(app, 'listen');
		await expect(
			startServer({ NODE_ENV: 'production' })
		).rejects.toThrow('Invalid environment configuration');
		expect(listenSpy).not.toHaveBeenCalled();
	});

	it('should connect to DB and start listening with valid env', async () => {
		dbConnect.mockResolvedValueOnce({});
		const mockServer = { close: jest.fn(cb => cb()) };
		const listenSpy = jest
			.spyOn(app, 'listen')
			.mockImplementationOnce((_port, cb) => {
				if (cb) cb();
				return mockServer;
			});
		const logSpy = jest
			.spyOn(console, 'log')
			.mockImplementation(() => {});

		const server = await startServer({
			NODE_ENV: 'test',
			JWT_SECRET: 'valid-secret'
		});

		expect(dbConnect).toHaveBeenCalledTimes(1);
		expect(listenSpy).toHaveBeenCalledWith(
			3000,
			expect.any(Function)
		);
		expect(server).toBe(mockServer);
		expect(logSpy).toHaveBeenCalledWith(
			'Server listening on port 3000'
		);
	});

	it('should close HTTP server and disconnect DB on shutdown', async () => {
		dbDisconnect.mockResolvedValueOnce();
		const mockServer = { close: jest.fn(cb => cb()) };
		jest.spyOn(console, 'log').mockImplementation(() => {});

		await shutdown(mockServer, 'SIGINT');

		expect(mockServer.close).toHaveBeenCalledTimes(1);
		expect(dbDisconnect).toHaveBeenCalledTimes(1);
	});

	it('should reject shutdown when server.close fails', async () => {
		const closeError = new Error('Close failed');
		const mockServer = { close: jest.fn(cb => cb(closeError)) };
		jest.spyOn(console, 'log').mockImplementation(() => {});

		await expect(shutdown(mockServer, 'SIGTERM')).rejects.toBe(
			closeError
		);
	});
});
