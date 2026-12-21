process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
	process.env.JWT_SECRET ||
	'test-jwt-secret-key-with-at-least-32-characters';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.CORS_ORIGIN = 'http://localhost:3000';
