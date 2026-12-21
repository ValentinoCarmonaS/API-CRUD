const request = require('supertest');
const mongoose = require('mongoose');
const { createApp, app } = require('../../app');
const { specs, buildSwaggerSpecs } = require('../../../swagger/swagger');
const { setupMemoryDb } = require('../helpers/memoryDb');

setupMemoryDb();

describe('App hardening and operational endpoints', () => {
	describe('GET /health', () => {
		it('should return 200 when database is connected', async () => {
			const res = await request(app).get('/health');

			expect(res.statusCode).toBe(200);
			expect(res.body).toEqual({
				success: true,
				message: 'OK',
				data: {
					status: 'ok',
					database: 'connected'
				}
			});
		});

		it('should return 503 when database is disconnected', async () => {
			const originalDescriptor =
				Object.getOwnPropertyDescriptor(
					mongoose.connection,
					'readyState'
				);
			Object.defineProperty(
				mongoose.connection,
				'readyState',
				{
					value: 0,
					configurable: true
				}
			);

			try {
				const res = await request(app).get('/health');
				expect(res.statusCode).toBe(503);
				expect(res.body).toEqual({
					success: false,
					message: 'Service unavailable',
					data: {
						status: 'error',
						database: 'disconnected'
					}
				});
			} finally {
				if (originalDescriptor) {
					Object.defineProperty(
						mongoose.connection,
						'readyState',
						originalDescriptor
					);
				} else {
					delete mongoose.connection.readyState;
				}
			}
		});
	});

	describe('Security headers, 404, and payload limits', () => {
		it('should include helmet security headers and disable x-powered-by', async () => {
			const res = await request(app).get('/health');

			expect(res.headers['x-powered-by']).toBeUndefined();
			expect(res.headers['x-content-type-options']).toBe(
				'nosniff'
			);
			expect(res.headers['x-frame-options']).toBe(
				'SAMEORIGIN'
			);
		});

		it('should return 404 on unknown route', async () => {
			const res = await request(app).get('/api/nonexistent');

			expect(res.statusCode).toBe(404);
			expect(res.body).toEqual({
				success: false,
				message: 'Route not found'
			});
		});

		it('should return 400 on malformed JSON payload', async () => {
			const res = await request(app)
				.post('/api/auth/login')
				.set('Content-Type', 'application/json')
				.send('{ invalid json');

			expect(res.statusCode).toBe(400);
			expect(res.body).toEqual({
				success: false,
				message: 'Invalid JSON payload'
			});
		});

		it('should return 413 when JSON payload exceeds 10kb', async () => {
			const hugePayload = { name: 'a'.repeat(12 * 1024) };
			const res = await request(app)
				.post('/api/auth/login')
				.send(hugePayload);

			expect(res.statusCode).toBe(413);
			expect(res.body).toEqual({
				success: false,
				message: 'Payload too large'
			});
		});
	});

	describe('CORS allowlist', () => {
		it('should allow configured origin and block unlisted origin with 403', async () => {
			const allowedRes = await request(app)
				.get('/health')
				.set('Origin', 'http://localhost:3000');

			expect(allowedRes.statusCode).toBe(200);
			expect(
				allowedRes.headers[
					'access-control-allow-origin'
				]
			).toBe('http://localhost:3000');

			const blockedRes = await request(app)
				.get('/health')
				.set('Origin', 'https://evil.example.com');

			expect(blockedRes.statusCode).toBe(403);
			expect(blockedRes.body).toEqual({
				success: false,
				message: 'Origin not allowed by CORS'
			});
		});

		it('should allow same-origin requests even when CORS_ORIGIN allowlist is empty', async () => {
			const isolatedApp = createApp({ corsOrigins: [] });

			const res = await request(isolatedApp)
				.post('/api/auth/login')
				.set('Host', 'api.local:3000')
				.set('Origin', 'http://api.local:3000')
				.send({});

			expect(res.statusCode).toBe(400);
			expect(res.headers['access-control-allow-origin']).toBe(
				'http://api.local:3000'
			);
		});

		it('should allow HTTPS same-origin requests behind Render reverse proxy with trustProxy enabled', async () => {
			const renderApp = createApp({
				corsOrigins: [],
				trustProxy: 1
			});

			const res = await request(renderApp)
				.post('/api/auth/login')
				.set('Host', 'api-crud.onrender.com')
				.set('X-Forwarded-Proto', 'https')
				.set('Origin', 'https://api-crud.onrender.com')
				.send({});

			expect(res.statusCode).toBe(400);
			expect(res.headers['access-control-allow-origin']).toBe(
				'https://api-crud.onrender.com'
			);

			const crossOriginRes = await request(renderApp)
				.get('/health')
				.set('Host', 'api-crud.onrender.com')
				.set('X-Forwarded-Proto', 'https')
				.set('Origin', 'https://evil.example.com');

			expect(crossOriginRes.statusCode).toBe(403);
		});
	});

	describe('Swagger server configuration', () => {
		it('should default Swagger server URL to relative root /', () => {
			expect(specs.servers[0].url).toBe('/');
		});

		it('should include valid configured URLs and ignore invalid schemes', () => {
			const withValidUrl = buildSwaggerSpecs({
				RENDER_EXTERNAL_URL:
					'https://api-crud.onrender.com/'
			});
			expect(withValidUrl.servers).toEqual([
				{ url: '/', description: 'Current server' },
				{
					url: 'https://api-crud.onrender.com',
					description: 'Configured server'
				}
			]);

			const withInvalidScheme = buildSwaggerSpecs({
				APP_URL: 'api-crud.onrender.com'
			});
			expect(withInvalidScheme.servers).toEqual([
				{ url: '/', description: 'Current server' }
			]);
		});
	});

	describe('Rate limiting', () => {
		it('should return 429 when auth rate limit is exceeded', async () => {
			const limitedApp = createApp({
				rateLimitEnabled: true,
				rateLimitWindowMs: 60000,
				authRateLimitMax: 2,
				rateLimitMax: 10
			});

			const req1 = await request(limitedApp)
				.post('/api/auth/login')
				.send({});
			const req2 = await request(limitedApp)
				.post('/api/auth/login')
				.send({});
			const req3 = await request(limitedApp)
				.post('/api/auth/login')
				.send({});

			expect(req1.statusCode).toBe(400);
			expect(req2.statusCode).toBe(400);
			expect(req3.statusCode).toBe(429);
			expect(req3.body).toEqual({
				success: false,
				message: 'Too many requests, please try again later'
			});
		});
	});
});
