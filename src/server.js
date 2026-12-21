const { validateEnv } = require('./config/env');
const { dbConnect, dbDisconnect } = require('./config/mongo');
const { app } = require('./app');

const shutdown = async (server, signal = 'SIGTERM') => {
	console.log(`Received ${signal}. Shutting down gracefully...`);
	if (server && typeof server.close === 'function') {
		await new Promise((resolve, reject) => {
			server.close(err => (err ? reject(err) : resolve()));
		});
	}
	await dbDisconnect();
};

const startServer = async (env = process.env) => {
	const config = validateEnv(env);
	await dbConnect(config.dbUri);

	const server = app.listen(config.port, () => {
		console.log(`Server listening on port ${config.port}`);
	});

	const handleSignal = signal => {
		shutdown(server, signal)
			.then(() => process.exit(0))
			.catch(err => {
				console.error('Error during shutdown:', err);
				process.exit(1);
			});
	};

	process.once('SIGTERM', () => handleSignal('SIGTERM'));
	process.once('SIGINT', () => handleSignal('SIGINT'));

	return server;
};

if (require.main === module) {
	startServer().catch(err => {
		console.error('Failed to start server:', err);
		process.exit(1);
	});
}

module.exports = {
	startServer,
	shutdown
};
