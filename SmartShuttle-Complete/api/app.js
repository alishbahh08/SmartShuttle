import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  Registry,
} from 'prom-client';
import {
  analytics,
  id,
  Problem,
  reservation,
  routeJoin,
  upcoming,
} from './db.js';

const digest = (token) => createHash('sha256').update(token).digest('hex');
const safeUser = ({ _id, name, email, registrationNumber, role }) => ({
  _id, name, email, registrationNumber, role,
});
const registrationNumberFor = value => {
  const normalized = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^(FA|SP)\d{2}-[A-Z][A-Z0-9]{1,9}-\d{3,5}$/.test(normalized))
    throw new Problem(400, 'Enter a registration number like FA23-BCS-001');
  return normalized;
};
const authenticationLimit = (limit, message) => rateLimit({
  windowMs: 60000,
  limit,
  // The trusted Nginx proxy overwrites this header.
  keyGenerator: req => req.get('x-client-ip') || 'local',
  message: { message },
});
const nonempty = (value, limit = 80) => {
  if (typeof value !== 'string' || !value.trim() || value.length > limit)
    throw new Problem(400, 'Invalid text field');
  return value.trim();
};

export function makeApp(store) {
  const { db } = store;
  const app = express();
  const register = new Registry();
  collectDefaultMetrics({ register });
  const labels = ['method', 'status'];
  const requests = new Counter({
    name: 'shuttle_http_requests_total',
    help: 'API requests',
    labelNames: labels,
    registers: [register],
  });
  const duration = new Histogram({
    name: 'shuttle_http_duration_seconds',
    help: 'API request duration',
    labelNames: labels,
    registers: [register],
  });
  app.disable('x-powered-by');
  app.use(helmet(), express.json({ limit: '32kb' }));
  app.use('/api', (req, res, next) => {
    const end = duration.startTimer();
    res.once('finish', () => {
      const values = { method: req.method, status: String(res.statusCode) };
      requests.inc(values);
      end(values);
    });
    next();
  });
  app.get('/live', (_, res) => res.json({ ok: true }));
  app.get('/api/health', async (_, res) => {
    await db.command({ ping: 1 });
    res.json({ ok: true });
  });
  app.get('/metrics', async (_, res) =>
    res.type(register.contentType).send(await register.metrics()),
  );
  app.post(
    '/api/register',
    authenticationLimit(8, 'Too many signup attempts. Try again in a minute.'),
    async (req, res) => {
      const registrationNumber = registrationNumberFor(req.body?.registrationNumber);
      const name = nonempty(req.body?.name);
      const password = req.body?.password;
      if (typeof password !== 'string' || [...password].length < 12 || Buffer.byteLength(password) > 72)
        throw new Problem(400, 'Use at least 12 characters for your password, up to 72 UTF-8 bytes');
      const student = {
        name,
        registrationNumber,
        passwordHash: await bcrypt.hash(password, 11),
        role: 'student',
      };
      try {
        const { insertedId } = await db.collection('users').insertOne(student);
        res.status(201).json({ user: safeUser({ ...student, _id: insertedId }) });
      } catch (error) {
        if (error.code === 11000) throw new Problem(409, 'This registration number already has an account');
        throw error;
      }
    },
  );
  app.post(
    '/api/login',
    authenticationLimit(30, 'Too many sign-in attempts'),
    async (req, res) => {
      const identifier = req.body?.registrationNumber !== undefined
        ? { registrationNumber: registrationNumberFor(req.body.registrationNumber), role: 'student' }
        : { email: nonempty(req.body?.email, 254).toLowerCase() };
      const { password } = req.body ?? {};
      if (
        typeof password !== 'string' ||
        !password ||
        Buffer.byteLength(password) > 72
      )
        throw new Problem(400, 'Invalid password');
      const user = await db.collection('users').findOne(identifier);
      if (!user || !(await bcrypt.compare(password, user.passwordHash)))
        throw new Problem(401, 'Invalid credentials');
      const token = randomBytes(32).toString('hex');
      await db
        .collection('sessions')
        .insertOne({
          _id: digest(token),
          userId: user._id,
          expiresAt: new Date(Date.now() + 8 * 3600000),
        });
      res.json({ token, user: safeUser(user) });
    },
  );
  app.use('/api', async (req, _, next) => {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(
      req.get('authorization') || '',
    )?.[1];
    if (!token) throw new Problem(401, 'Sign in to continue');
    req.sessionId = digest(token);
    const session = await db
      .collection('sessions')
      .findOne({ _id: req.sessionId, expiresAt: { $gt: new Date() } });
    req.user =
      session &&
      (await db
        .collection('users')
        .findOne({ _id: session.userId }, { projection: { passwordHash: 0 } }));
    if (!req.user) throw new Problem(401, 'Session expired');
    next();
  });
  const allow =
    (...roles) =>
    (req, _, next) => {
      if (!roles.includes(req.user.role))
        throw new Problem(403, 'Permission denied');
      next();
    };
  app.get('/api/me', (req, res) => res.json(req.user));
  app.post('/api/logout', async (req, res) => {
    await db.collection('sessions').deleteOne({ _id: req.sessionId });
    res.sendStatus(204);
  });
  app.get('/api/routes', async (req, res) => {
    const filter = req.query.q
      ? { $text: { $search: nonempty(req.query.q) } }
      : {};
    res.json(
      await db
        .collection('routes')
        .find(filter)
        .sort({ code: 1 })
        .limit(100)
        .toArray(),
    );
  });
  app.get('/api/trips', async (req, res) => {
    const filter = upcoming();
    if (req.user.role === 'driver')
      filter.departure = { $gte: new Date(Date.now() - 8 * 3600000) };
    if (req.query.route) filter.routeId = id(req.query.route);
    if (req.user.role === 'driver') filter.driverId = req.user._id;
    const stages = [];
    if (req.query.lng !== undefined || req.query.lat !== undefined) {
      const location = point(req.query.lng, req.query.lat);
      filter.locatedAt = { $gte: new Date(Date.now() - 15 * 60000) };
      stages.push({
        $geoNear: {
          near: location,
          key: 'location',
          distanceField: 'distanceMeters',
          maxDistance: 15000,
          spherical: true,
          query: filter,
        },
      });
    } else stages.push({ $match: filter }, { $sort: { departure: 1, _id: 1 } });
    res.json(
      await db
        .collection('trips')
        .aggregate([
          ...stages,
          { $limit: 100 },
          ...routeJoin,
          { $project: { driverId: 0, revision: 0 } },
        ])
        .toArray(),
    );
  });
  app.get('/api/reservations', allow('student'), async (req, res) => {
    res.json(
      await db
        .collection('reservations')
        .aggregate([
          { $match: { userId: req.user._id } },
          { $sort: { updatedAt: -1 } },
          { $limit: 100 },
          {
            $lookup: {
              from: 'trips',
              localField: 'tripId',
              foreignField: '_id',
              as: 'trip',
            },
          },
          { $unwind: '$trip' },
          {
            $lookup: {
              from: 'routes',
              localField: 'trip.routeId',
              foreignField: '_id',
              as: 'route',
            },
          },
          { $unwind: '$route' },
          {
            $project: {
              status: 1,
              tripId: 1,
              departure: '$trip.departure',
              shuttle: '$trip.shuttle',
              route: '$route.name',
            },
          },
        ])
        .toArray(),
    );
  });
  app.post('/api/reservations/:trip', allow('student'), async (req, res) =>
    res.json(await reservation(store, req.user._id, id(req.params.trip))),
  );
  app.delete('/api/reservations/:trip', allow('student'), async (req, res) =>
    res.json(await reservation(store, req.user._id, id(req.params.trip), true)),
  );
  app.post('/api/routes', allow('admin'), async (req, res) => {
    const { code, name, description, stops } = req.body ?? {};
    if (!Array.isArray(stops) || stops.length < 2 || stops.length > 20)
      throw new Problem(400, 'Enter 2–20 stops');
    const route = {
      code: nonempty(code, 12).toUpperCase(),
      name: nonempty(name),
      description: nonempty(description, 250),
      stops: stops.map((stop) => ({ name: nonempty(stop) })),
    };
    const result = await db.collection('routes').insertOne(route);
    res.status(201).json({ ...route, _id: result.insertedId });
  });
  app.get('/api/drivers', allow('admin'), async (_, res) =>
    res.json(
      await db
        .collection('users')
        .find({ role: 'driver' }, { projection: { name: 1 } })
        .sort({ name: 1 })
        .limit(100)
        .toArray(),
    ),
  );
  app.post('/api/trips', allow('admin'), async (req, res) => {
    const { routeId, driverId, shuttle, departure, capacity } = req.body ?? {};
    const date = new Date(typeof departure === 'string' ? departure : NaN);
    if (
      !(date > new Date()) ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 100
    )
      throw new Problem(
        400,
        'Enter a future departure and capacity from 1 to 100',
      );
    const trip = {
      routeId: id(routeId),
      driverId: id(driverId),
      shuttle: nonempty(shuttle, 30),
      departure: date,
      capacity,
      booked: 0,
      revision: 0,
      status: 'scheduled',
    };
    const [route, driver] = await Promise.all([
      db.collection('routes').findOne({ _id: trip.routeId }),
      db.collection('users').findOne({ _id: trip.driverId, role: 'driver' }),
    ]);
    if (!route || !driver)
      throw new Problem(400, 'Choose an existing route and driver');
    const { insertedId } = await db.collection('trips').insertOne(trip);
    res.status(201).json({ _id: insertedId });
  });
  app.get('/api/dispatch', allow('admin'), async (_, res) =>
    res.json(
      await db
        .collection('trips')
        .aggregate([
          { $match: { status: 'scheduled' } },
          { $sort: { departure: 1, _id: 1 } },
          { $limit: 100 },
          ...routeJoin,
        ])
        .toArray(),
    ),
  );
  app.patch('/api/trips/:trip/status', allow('admin'), async (req, res) => {
    const status = req.body?.status;
    if (!['completed', 'cancelled'].includes(status))
      throw new Problem(400, 'Choose completed or cancelled');
    const tripId = id(req.params.trip);
    await store.client.withSession((session) =>
      session.withTransaction(
        async () => {
          const filter = { _id: tripId, status: 'scheduled' };
          if (status === 'completed') filter.departure = { $lte: new Date() };
          const update = { $set: { status }, $inc: { revision: 1 } };
          if (status === 'cancelled') update.$set.booked = 0;
          const result = await db
            .collection('trips')
            .updateOne(filter, update, { session });
          if (!result.matchedCount)
            throw new Problem(
              409,
              'Trip is already closed or has yet to depart',
            );
          const affected =
            status === 'cancelled' ? ['confirmed', 'waiting'] : ['waiting'];
          await db.collection('reservations').updateMany(
            { tripId, status: { $in: affected } },
            {
              $set: { status: 'cancelled' },
              $currentDate: { updatedAt: true },
            },
            { session },
          );
        },
        { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
      ),
    );
    res.sendStatus(204);
  });
  app.patch('/api/trips/:trip/location', allow('driver'), async (req, res) => {
    const filter = { _id: id(req.params.trip), driverId: req.user._id, status: 'scheduled' };
    const trips = db.collection('trips');
    const trip = await trips.findOne(filter);
    if (!trip) throw new Problem(404, 'Assigned trip unavailable');
    const route = await db.collection('routes').findOne({ _id: trip.routeId });
    const area = req.body?.area;
    if (typeof area !== 'string' || !route?.stops.some(stop => stop.name === area))
      throw new Problem(400, 'Choose a stop on this route');
    const place = await db.collection('locations').findOne({ _id: area });
    const update = { $set: { currentArea: area, locatedAt: new Date() } };
    // Never leave a previous stop's coordinates attached to a new report.
    if (place?.location?.type === 'Point' && Array.isArray(place.location.coordinates))
      update.$set.location = point(...place.location.coordinates);
    else update.$unset = { location: '' };
    const result = await trips.updateOne({ ...filter, routeId: trip.routeId }, update);
    if (!result.matchedCount)
      throw new Problem(404, 'Assigned trip unavailable');
    res.sendStatus(204);
  });
  app.get('/api/analytics', allow('admin'), async (_, res) =>
    res.json(await analytics(db)),
  );
  app.get('/api/query-lab', allow('admin'), async (_, res) => {
    const trips = db.collection('trips');
    const filter = upcoming();
    const runExplain = (hint) =>
      trips
        .find(filter)
        .sort({ departure: 1 })
        .limit(10)
        .hint(hint)
        .explain('executionStats');
    const [indexed, scan, indexes] = await Promise.all([
      runExplain('upcoming'),
      runExplain({ $natural: 1 }),
      trips.indexes(),
    ]);
    const stats = (result) => {
      const {
        nReturned,
        totalDocsExamined,
        totalKeysExamined,
        executionTimeMillis,
      } = result.executionStats;
      return {
        nReturned,
        totalDocsExamined,
        totalKeysExamined,
        executionTimeMillis,
      };
    };
    res.json({ filter, indexed: stats(indexed), scan: stats(scan), indexes });
  });
  app.use((_, res) => res.status(404).json({ message: 'Endpoint not found' }));
  app.use((err, _, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.code === 11000 ? 409 : err.status || 500;
    if (status >= 500) console.error(err.name, err.code ?? '');
    res
      .status(status)
      .json({
        message:
          status >= 500
            ? 'Service unavailable'
            : err.code === 11000
              ? 'Record already exists'
              : err.message,
      });
  });
  return app;
}

function point(lng, lat) {
  const number = (value) =>
    (typeof value === 'string' && value.trim()) || typeof value === 'number'
      ? Number(value)
      : NaN;
  const x = number(lng);
  const y = number(lat);
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    Math.abs(x) > 180 ||
    Math.abs(y) > 90
  )
    throw new Problem(400, 'Enter valid latitude and longitude');
  return { type: 'Point', coordinates: [x, y] };
}
