const mongoose = require('mongoose');

const dbConnect = async uri => {
	const targetUri = uri || process.env.DB_URI;

	if (!targetUri || typeof targetUri !== 'string' || !targetUri.trim()) {
		throw new Error('DB_URI is required to connect to MongoDB');
	}

	await mongoose.connect(targetUri);
	return mongoose.connection;
};

const dbDisconnect = async () => {
	if (mongoose.connection.readyState !== 0) {
		await mongoose.disconnect();
	}
};

module.exports = {
	dbConnect,
	dbDisconnect
};
