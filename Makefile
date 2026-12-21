# Makefile

DOCKER_COMPOSE = docker compose
NPM = npm

.PHONY: build up down test format format-check dev seed-admin

build: ## Builds the Docker image.
	@echo "Building Docker image..."
	$(DOCKER_COMPOSE) build

up: ## Starts the containers.
	@echo "Starting containers..."
	$(DOCKER_COMPOSE) up -d

down: ## Stops and removes the containers.
	@echo "Stopping and removing containers..."
	$(DOCKER_COMPOSE) down

test: ## Runs unit and integration tests using mongodb-memory-server.
	@echo "Running tests..."
	$(NPM) test

format: ## Formats the codebase using Prettier.
	@echo "Formatting code..."
	$(NPM) run format

format-check: ## Checks code formatting using Prettier.
	@echo "Checking formatting..."
	$(NPM) run format:check

dev: ## Starts the development server locally.
	@echo "Starting development server..."
	$(NPM) run dev

seed-admin: ## Creates the initial admin user from environment variables.
	@echo "Seeding initial admin..."
	$(NPM) run seed:admin
