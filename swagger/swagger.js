const swaggerJSDoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const { normalizeOrigin } = require('../src/config/env');

const buildServers = (env = process.env) => {
	const servers = [
		{
			url: '/',
			description: 'Current server'
		}
	];
	const configuredUrl = normalizeOrigin(
		env.APP_URL || env.RENDER_EXTERNAL_URL || ''
	);
	if (configuredUrl && /^https?:\/\//i.test(configuredUrl)) {
		servers.push({
			url: configuredUrl,
			description: 'Configured server'
		});
	}
	return servers;
};

const buildSwaggerOptions = (env = process.env) => ({
	definition: {
		openapi: '3.0.0',
		info: {
			title: 'API CRUD',
			version: '1.0.0',
			description:
				'RESTful User Management API with JWT authentication, RBAC, and MongoDB',
			contact: {
				name: 'Valentino Carmona',
				url: 'https://github.com/ValentinoCarmonaS/API-CRUD'
			},
			license: {
				name: 'MIT',
				url: 'https://opensource.org/licenses/MIT'
			}
		},
		servers: buildServers(env),
		components: {
			securitySchemes: {
				bearerAuth: {
					type: 'http',
					scheme: 'bearer',
					bearerFormat: 'JWT'
				}
			},
			schemas: {
				UserResponse: {
					type: 'object',
					properties: {
						id: {
							type: 'string',
							description:
								'Unique user identifier (MongoDB ObjectId)'
						},
						name: {
							type: 'string',
							description: 'User name'
						},
						email: {
							type: 'string',
							format: 'email',
							description:
								'Normalized user email'
						},
						role: {
							type: 'string',
							enum: ['user', 'admin'],
							description: 'User role'
						},
						createdAt: {
							type: 'string',
							format: 'date-time'
						},
						updatedAt: {
							type: 'string',
							format: 'date-time'
						}
					}
				},
				Pagination: {
					type: 'object',
					properties: {
						page: {
							type: 'integer',
							example: 1
						},
						limit: {
							type: 'integer',
							example: 10
						},
						total: {
							type: 'integer',
							example: 42
						},
						totalPages: {
							type: 'integer',
							example: 5
						}
					}
				},
				LoginRequest: {
					type: 'object',
					required: ['email', 'password'],
					properties: {
						email: {
							type: 'string',
							format: 'email',
							example: 'JohnDoe@example.com'
						},
						password: {
							type: 'string',
							example: 'Password123'
						}
					},
					example: {
						email: 'JohnDoe@example.com',
						password: 'Password123'
					}
				},
				RegisterRequest: {
					type: 'object',
					required: ['name', 'email', 'password'],
					properties: {
						name: {
							type: 'string',
							minLength: 2,
							maxLength: 50,
							example: 'John Doe'
						},
						email: {
							type: 'string',
							format: 'email',
							example: 'JohnDoe@example.com'
						},
						password: {
							type: 'string',
							minLength: 8,
							maxLength: 72,
							description:
								'Must contain at least one letter and one number',
							example: 'Password123'
						}
					},
					example: {
						name: 'John Doe',
						email: 'JohnDoe@example.com',
						password: 'Password123'
					}
				},
				CreateUserRequest: {
					type: 'object',
					required: ['name', 'email', 'password'],
					properties: {
						name: {
							type: 'string',
							minLength: 2,
							maxLength: 50
						},
						email: {
							type: 'string',
							format: 'email'
						},
						password: {
							type: 'string',
							minLength: 8,
							maxLength: 72
						},
						role: {
							type: 'string',
							enum: ['user', 'admin'],
							default: 'user'
						}
					}
				},
				PutUserRequest: {
					type: 'object',
					required: ['name', 'email'],
					properties: {
						name: {
							type: 'string',
							minLength: 2,
							maxLength: 50
						},
						email: {
							type: 'string',
							format: 'email'
						},
						password: {
							type: 'string',
							minLength: 8,
							maxLength: 72
						},
						role: {
							type: 'string',
							enum: ['user', 'admin'],
							description:
								'Admin only. Regular users receive 403 if provided.'
						}
					}
				},
				PatchUserRequest: {
					type: 'object',
					minProperties: 1,
					properties: {
						name: {
							type: 'string',
							minLength: 2,
							maxLength: 50
						},
						email: {
							type: 'string',
							format: 'email'
						},
						password: {
							type: 'string',
							minLength: 8,
							maxLength: 72
						},
						role: {
							type: 'string',
							enum: ['user', 'admin'],
							description:
								'Admin only. Regular users receive 403 if provided.'
						}
					}
				},
				AuthResponse: {
					type: 'object',
					properties: {
						success: { type: 'boolean' },
						message: { type: 'string' },
						data: {
							type: 'object',
							properties: {
								token: {
									type: 'string'
								},
								user: {
									$ref: '#/components/schemas/UserResponse'
								}
							}
						}
					}
				},
				UserDataResponse: {
					type: 'object',
					properties: {
						success: { type: 'boolean' },
						message: { type: 'string' },
						data: {
							type: 'object',
							properties: {
								user: {
									$ref: '#/components/schemas/UserResponse'
								}
							}
						}
					}
				},
				UsersListResponse: {
					type: 'object',
					properties: {
						success: { type: 'boolean' },
						message: { type: 'string' },
						data: {
							type: 'object',
							properties: {
								users: {
									type: 'array',
									items: {
										$ref: '#/components/schemas/UserResponse'
									}
								},
								pagination: {
									$ref: '#/components/schemas/Pagination'
								}
							}
						}
					}
				},
				HealthResponse: {
					type: 'object',
					properties: {
						success: { type: 'boolean' },
						message: { type: 'string' },
						data: {
							type: 'object',
							properties: {
								status: {
									type: 'string',
									example: 'ok'
								},
								database: {
									type: 'string',
									example: 'connected'
								}
							}
						}
					}
				},
				ErrorResponse: {
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							example: false
						},
						message: { type: 'string' }
					}
				},
				ValidationErrorResponse: {
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							example: false
						},
						message: {
							type: 'string',
							example: 'Validation failed'
						},
						errors: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									field: {
										type: 'string'
									},
									message: {
										type: 'string'
									}
								}
							}
						}
					}
				}
			}
		},
		paths: {
			'/health': {
				get: {
					summary: 'Health check',
					tags: ['System'],
					responses: {
						200: {
							description:
								'Service and database are healthy',
							content: {
								'application/json':
									{
										schema: {
											$ref: '#/components/schemas/HealthResponse'
										}
									}
							}
						},
						503: {
							description:
								'Database is disconnected',
							content: {
								'application/json':
									{
										schema: {
											$ref: '#/components/schemas/HealthResponse'
										}
									}
							}
						}
					}
				}
			}
		},
		security: []
	},
	apis: ['./src/controllers/*.js']
});

const buildSwaggerSpecs = (env = process.env) =>
	swaggerJSDoc(buildSwaggerOptions(env));

const specs = buildSwaggerSpecs();

module.exports = {
	swaggerUi,
	specs,
	buildSwaggerSpecs
};
