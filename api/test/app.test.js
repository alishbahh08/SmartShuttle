import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { makeApp } from '../app.js';
import { connect, id, upcoming } from '../db.js';
import { seed } from '../seed.js';

test('identifier and departure filters validate input', () => {
  assert.throws(() => id({ $ne: null }), { status: 400 });
  assert.throws(() => id('bad'), { status: 400 });
  const now = new Date();
  assert.deepEqual(upcoming(now), {
    status: 'scheduled',
    departure: { $gte: now },
  });
});
test('unauthenticated API and metrics', async () => {
  const server = makeApp({ db: {} }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const url = 'http://127.0.0.1:' + server.address().port;
    assert.equal((await fetch(url + '/api/trips')).status, 401);
    assert.match(
      await (await fetch(url + '/metrics')).text(),
      /shuttle_http_requests_total.*401/,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('signup normalizes student numbers, blocks duplicates and supports password login', async (t) => {
  const users = new Map();
  const collections = {
    users: {
      async insertOne(user) {
        if (users.has(user.registrationNumber)) throw Object.assign(new Error('Duplicate'), { code: 11000 });
        const _id = randomUUID();
        users.set(user.registrationNumber, { ...user, _id });
        return { insertedId: _id };
      },
      async findOne({ registrationNumber, role }) {
        const user = users.get(registrationNumber);
        return user?.role === role ? user : null;
      },
    },
    sessions: { async insertOne() {} },
  };
  const server = makeApp({ db: { collection: name => collections[name] } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const post = (route, data) => fetch('http://127.0.0.1:' + server.address().port + '/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const password = 'example-long-password';
  const signup = { name: 'Test Student', registrationNumber: '  fa23-bcs-001  ', password, role: 'admin' };
  assert.equal((await post('register', { ...signup, registrationNumber: 'invalid' })).status, 400);
  const registered = await post('register', signup);
  assert.equal(registered.status, 201);
  const { user } = await registered.json();
  assert.equal(user.registrationNumber, 'FA23-BCS-001');
  assert.equal(user.role, 'student');
  assert.equal(user.passwordHash, undefined);
  assert.equal((await post('register', signup)).status, 409);
  assert.equal((await post('login', { registrationNumber: 'fa23-bcs-001', password: 'wrong password' })).status, 401);
  const authenticated = await post('login', { registrationNumber: 'fa23-bcs-001', password });
  assert.equal(authenticated.status, 200);
  assert.equal((await authenticated.json()).user._id, user._id);
});

test(
  'MongoDB replica-set integration',
  { skip: !process.env.MONGO_URI, timeout: 60000 },
  async (t) => {
    const { client } = await connect();
    const db = client.db('shuttle_ci_' + randomUUID().replaceAll('-', ''));
    let server;
    t.after(async () => {
      try {
        if (server) await new Promise((resolve) => server.close(resolve));
        await db.dropDatabase();
      } finally {
        await client.close();
      }
    });
    const password = randomUUID();
    const { trips, users } = await seed(db, password);
    const trip = trips.find((row) => row.capacity === 1);
    server = makeApp({ client, db }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const call = (path, method = 'GET', token, body) =>
      fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: 'Bearer ' + token }),
        },
        body: JSON.stringify(body),
      });
    async function login(email) {
      const response = await call('/login', 'POST', null, { email, password });
      assert.equal(response.status, 200);
      return (await response.json()).token;
    }
    const [first, second, admin, driver] = await Promise.all(
      Object.values(users).map((u) => login(u.email)),
    );
    const endpoint = '/reservations/' + trip._id;
    const statuses = await Promise.all(
      [first, second].map(async (token) => {
        const response = await call(endpoint, 'POST', token);
        assert.equal(response.status, 200);
        return (await response.json()).status;
      }),
    );
    assert.deepEqual([...statuses].sort(), ['confirmed', 'waiting']);
    const [confirmed, waiting] =
      statuses[0] === 'confirmed' ? [first, second] : [second, first];
    assert.equal(
      (await (await call(endpoint, 'POST', confirmed)).json()).status,
      'confirmed',
    );
    assert.equal((await call(endpoint, 'DELETE', confirmed)).status, 200);
    assert.equal(
      (await (await call('/reservations', 'GET', waiting)).json())[0].status,
      'confirmed',
    );
    assert.equal(
      (await db.collection('trips').findOne({ _id: trip._id })).booked,
      1,
    );
    assert.equal((await call(endpoint, 'DELETE', waiting)).status, 200);
    assert.equal(
      (await db.collection('trips').findOne({ _id: trip._id })).booked,
      0,
    );
    await db.collection('locations').insertOne({
      _id: 'COMSATS Main Gate', location: { type: 'Point', coordinates: [73.2, 34.2] }
    });
    const locationPath = '/trips/' + trip._id + '/location';
    assert.equal(
      (await call(locationPath, 'PATCH', first, { area: 'COMSATS Main Gate' }))
        .status,
      403,
    );
    assert.equal(
      (await call(locationPath, 'PATCH', driver, { area: 'COMSATS Main Gate' }))
        .status,
      204,
    );
    const nearby = await call('/trips?lng=73.2&lat=34.2', 'GET', first);
    assert.equal((await nearby.json())[0].distanceMeters, 0);
    const report = await call('/analytics', 'GET', admin);
    assert.equal(report.status, 200);
    assert.equal((await report.json()).demand.length, 3);
    assert.equal((await call('/query-lab', 'GET', admin)).status, 200);
    assert.equal((await call('/query-lab', 'GET', first)).status, 403);
    const created = await call('/routes', 'POST', admin, {
      code: 'TEST',
      name: 'Hill shuttle',
      description: 'Library service',
      stops: ['Main Gate', 'Library'],
    });
    assert.equal(created.status, 201);
    assert.equal(
      (await (await call('/routes?q=Library', 'GET', admin)).json()).length,
      1,
    );
    assert.equal((await call(endpoint, 'POST', first)).status, 200);
    const statusPath = '/trips/' + trip._id + '/status';
    assert.equal(
      (await call(statusPath, 'PATCH', admin, { status: 'completed' })).status,
      409,
    );
    assert.equal(
      (await call(statusPath, 'PATCH', admin, { status: 'cancelled' })).status,
      204,
    );
    const cancelled = await db.collection('trips').findOne({ _id: trip._id });
    assert.equal(cancelled.booked, 0);
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(
      (await (await call('/reservations', 'GET', first)).json())[0].status,
      'cancelled',
    );
    assert.equal((await call(endpoint, 'POST', first)).status, 409);
    assert.equal((await call('/logout', 'POST', first)).status, 204);
    assert.equal((await call('/me', 'GET', first)).status, 401);
  },
);
test(
  'built web and reverse proxy smoke test',
  { skip: !process.env.WEB_URL },
  async () => {
    const home = await fetch(process.env.WEB_URL);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /SmartShuttle/);
    const asset = html.match(/src="(\/assets\/[^"]+)"/)[1];
    assert.equal(
      (await fetch(new URL(asset, process.env.WEB_URL))).status,
      200,
    );
    assert.deepEqual(
      await (await fetch(process.env.WEB_URL + '/api/health')).json(),
      { ok: true },
    );
  },
);
