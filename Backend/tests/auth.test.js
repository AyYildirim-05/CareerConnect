const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const createMockFirestore = require('../config/mockFirestore');
const AuthController = require('../controllers/authController');
const {
  authenticateToken,
  optionalAuthenticateToken,
  authorizeRoles
} = require('../middleware/authMiddleware');

function createMockRes() {
  return {
    statusCode: 200,
    data: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    }
  };
}

test('AuthController.register validates email, password, and role', async () => {
  const res = createMockRes();
  await AuthController.register(
    { body: { email: 'bad-email', password: '123', role: 'Admin' } },
    res
  );

  assert.strictEqual(res.statusCode, 400);
  assert.ok(res.data.errors.email);
  assert.ok(res.data.errors.password);
  assert.ok(res.data.errors.role);
});

test('AuthController.register creates Job Seeker and Recruiter accounts and rejects duplicate emails', async (t) => {
  const mockFs = createMockFirestore();
  t.mock.method(db, 'getFirestore', () => mockFs);

  // Register Job Seeker
  const seekerRes = createMockRes();
  await AuthController.register(
    {
      body: {
        email: 'Alice@Example.com',
        password: 'Password123!',
        role: 'Job Seeker',
        profile: { firstName: 'Alice', lastName: 'Smith' }
      }
    },
    seekerRes
  );

  assert.strictEqual(seekerRes.statusCode, 201);
  assert.ok(seekerRes.data.token);
  assert.strictEqual(seekerRes.data.user.email, 'alice@example.com');
  assert.strictEqual(seekerRes.data.user.role, 'Job Seeker');
  assert.strictEqual(seekerRes.data.user.password_hash, undefined);

  // Duplicate email (case-insensitive)
  const dupRes = createMockRes();
  await AuthController.register(
    {
      body: {
        email: 'alice@example.com',
        password: 'Password123!',
        role: 'Recruiter'
      }
    },
    dupRes
  );
  assert.strictEqual(dupRes.statusCode, 400);
  assert.match(dupRes.data.errors.email, /already exists/i);

  // Register Recruiter
  const recRes = createMockRes();
  await AuthController.register(
    {
      body: {
        email: 'recruiter@example.com',
        password: 'Password123!',
        role: 'Recruiter',
        companyProfile: { companyName: 'Acme' }
      }
    },
    recRes
  );
  assert.strictEqual(recRes.statusCode, 201);
  assert.strictEqual(recRes.data.user.role, 'Recruiter');
});

test('AuthController.login authenticates valid credentials and rejects bad ones generically', async (t) => {
  const mockFs = createMockFirestore();
  t.mock.method(db, 'getFirestore', () => mockFs);

  const regRes = createMockRes();
  await AuthController.register(
    {
      body: {
        email: 'login@example.com',
        password: 'Password123!',
        role: 'Job Seeker'
      }
    },
    regRes
  );
  assert.strictEqual(regRes.statusCode, 201);

  // Missing fields
  const missingRes = createMockRes();
  await AuthController.login({ body: { email: 'login@example.com' } }, missingRes);
  assert.strictEqual(missingRes.statusCode, 400);

  // Wrong password
  const wrongPwRes = createMockRes();
  await AuthController.login(
    { body: { email: 'login@example.com', password: 'WrongPassword!' } },
    wrongPwRes
  );
  assert.strictEqual(wrongPwRes.statusCode, 401);

  // Unknown email returns same 401 generic error
  const unknownRes = createMockRes();
  await AuthController.login(
    { body: { email: 'nobody@example.com', password: 'Password123!' } },
    unknownRes
  );
  assert.strictEqual(unknownRes.statusCode, 401);
  assert.strictEqual(wrongPwRes.data.error, unknownRes.data.error);

  // Valid login
  const okRes = createMockRes();
  await AuthController.login(
    { body: { email: 'LOGIN@example.com', password: 'Password123!' } },
    okRes
  );
  assert.strictEqual(okRes.statusCode, 200);
  assert.ok(okRes.data.token);
  assert.strictEqual(okRes.data.user.email, 'login@example.com');
  assert.strictEqual(okRes.data.user.password_hash, undefined);
});

test('AuthController.getMe returns current user or 404 when missing', async (t) => {
  const mockFs = createMockFirestore();
  t.mock.method(db, 'getFirestore', () => mockFs);

  const regRes = createMockRes();
  await AuthController.register(
    {
      body: {
        email: 'me@example.com',
        password: 'Password123!',
        role: 'Job Seeker'
      }
    },
    regRes
  );

  const okRes = createMockRes();
  await AuthController.getMe({ user: { id: regRes.data.user.id } }, okRes);
  assert.strictEqual(okRes.statusCode, 200);
  assert.strictEqual(okRes.data.user.email, 'me@example.com');

  const notFoundRes = createMockRes();
  await AuthController.getMe({ user: { id: 'missing-id' } }, notFoundRes);
  assert.strictEqual(notFoundRes.statusCode, 404);
});

test('authMiddleware enforces JWT authentication and role-based access control', () => {
  const secret =
    process.env.JWT_SECRET || 'super_secret_jwt_key_careerconnect_2026';
  const validToken = jwt.sign(
    { id: 'u1', email: 'u1@example.com', role: 'Job Seeker' },
    secret,
    { expiresIn: '1h' }
  );

  // Missing token -> 401
  const noTokRes = createMockRes();
  let nextCalled = false;
  authenticateToken({ headers: {} }, noTokRes, () => {
    nextCalled = true;
  });
  assert.strictEqual(noTokRes.statusCode, 401);
  assert.strictEqual(nextCalled, false);

  // Invalid token -> 403
  const badTokRes = createMockRes();
  authenticateToken(
    { headers: { authorization: 'Bearer invalid.jwt.token' } },
    badTokRes,
    () => {
      nextCalled = true;
    }
  );
  assert.strictEqual(badTokRes.statusCode, 403);
  assert.strictEqual(nextCalled, false);

  // Valid token -> attaches req.user and calls next
  const req = { headers: { authorization: `Bearer ${validToken}` } };
  const okRes = createMockRes();
  authenticateToken(req, okRes, () => {
    nextCalled = true;
  });
  assert.strictEqual(nextCalled, true);
  assert.strictEqual(req.user.id, 'u1');

  // optionalAuthenticateToken passes through without token
  let optNext = false;
  optionalAuthenticateToken({ headers: {} }, createMockRes(), () => {
    optNext = true;
  });
  assert.strictEqual(optNext, true);

  // authorizeRoles blocks mismatched role and allows matching role
  const guard = authorizeRoles('Recruiter');
  const forbidRes = createMockRes();
  let guardNext = false;
  guard({ user: { role: 'Job Seeker' } }, forbidRes, () => {
    guardNext = true;
  });
  assert.strictEqual(forbidRes.statusCode, 403);
  assert.strictEqual(guardNext, false);

  guard({ user: { role: 'Recruiter' } }, createMockRes(), () => {
    guardNext = true;
  });
  assert.strictEqual(guardNext, true);
});
