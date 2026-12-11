// Loaded before every integration test file: point the app at the dedicated test database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://realand:realand@localhost:5432/realand_test';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'integration-test-secret-123456';
process.env.BCRYPT_ROUNDS = '4';
process.env.LOGIN_RATE_LIMIT = '1000';
process.env.RATE_LIMIT = '10000';
