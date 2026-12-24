import { MongoClient, ObjectId } from 'mongodb';

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function id(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value))
    throw new Problem(400, 'Invalid identifier');
  return new ObjectId(value);
}
export async function connect() {
  const client = new MongoClient(
    process.env.MONGO_URI ||
      'mongodb://localhost:27017/?replicaSet=rs0&directConnection=true',
    { serverSelectionTimeoutMS: 10000 },
  );
  await client.connect();
  return { client, db: client.db(process.env.DB_NAME || 'smartshuttle') };
}
export async function indexes(db) {
  const users = db.collection('users');
  await users.createIndex({ email: 1 }, {
    name: 'unique_account_email',
    unique: true,
    partialFilterExpression: { email: { $type: 'string' } },
  });
  await users.dropIndex('email_1').catch(error => {
    if (error.code !== 27) throw error;
  });
  await Promise.all([
    users.createIndex({ registrationNumber: 1 }, {
      unique: true,
      partialFilterExpression: { registrationNumber: { $type: 'string' } },
    }),
    db
      .collection('sessions')
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection('routes')
      .createIndexes([
        { key: { code: 1 }, unique: true },
        { key: { name: 'text', description: 'text' } },
        { key: { 'stops.name': 1 } },
      ]),
    db
      .collection('trips')
      .createIndexes([
        { key: { status: 1, departure: 1 }, name: 'upcoming' },
        { key: { routeId: 1, departure: 1 } },
        { key: { location: '2dsphere' } },
      ]),
    db
      .collection('reservations')
      .createIndexes([
        { key: { userId: 1, tripId: 1 }, unique: true },
        { key: { tripId: 1, status: 1, queuedAt: 1, _id: 1 } },
        { key: { userId: 1, updatedAt: -1 } },
      ]),
  ]);
}
export async function reservation(
  { client, db },
  userId,
  tripId,
  cancel = false,
) {
  const trips = db.collection('trips');
  const seats = db.collection('reservations');
  return client.withSession((session) =>
    session.withTransaction(
      async () => {
        const opt = { session };
        // Serialize all reservation mutations for a trip, including waitlist changes.
        const trip = await trips.findOneAndUpdate(
          { _id: tripId, status: 'scheduled', departure: { $gt: new Date() } },
          { $inc: { revision: 1 } },
          { ...opt, returnDocument: 'after' },
        );
        if (!trip)
          throw new Problem(409, 'Reservations have closed for this trip');
        const key = { userId, tripId };
        const current = await seats.findOne(key, opt);
        const now = new Date();
        if (cancel) {
          if (!current || current.status === 'cancelled')
            return { status: 'cancelled' };
          await seats.updateOne(
            key,
            { $set: { status: 'cancelled', updatedAt: now } },
            opt,
          );
          if (current.status === 'confirmed') {
            const promoted = await seats.findOneAndUpdate(
              { tripId, status: 'waiting' },
              { $set: { status: 'confirmed', updatedAt: now } },
              { ...opt, sort: { queuedAt: 1, _id: 1 } },
            );
            if (!promoted)
              await trips.updateOne(
                { _id: tripId },
                { $inc: { booked: -1 } },
                opt,
              );
          }
          return { status: 'cancelled' };
        }
        if (current && current.status !== 'cancelled')
          return { status: current.status };
        const allocated = await trips.updateOne(
          { _id: tripId, $expr: { $lt: ['$booked', '$capacity'] } },
          { $inc: { booked: 1 } },
          opt,
        );
        const status = allocated.modifiedCount ? 'confirmed' : 'waiting';
        await seats.updateOne(
          key,
          { $set: { status, queuedAt: now, updatedAt: now } },
          { ...opt, upsert: true },
        );
        return { status };
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    ),
  );
}
export function upcoming(now = new Date()) {
  return { status: 'scheduled', departure: { $gte: now } };
}
export const routeJoin = [
  {
    $lookup: {
      from: 'routes',
      localField: 'routeId',
      foreignField: '_id',
      as: 'route',
    },
  },
  { $unwind: '$route' },
];
export async function analytics(db) {
  const since = new Date(Date.now() - 30 * 86400000);
  const [report] = await db
    .collection('trips')
    .aggregate([
      {
        $match: {
          departure: { $gte: since },
          status: { $in: ['scheduled', 'completed'] },
        },
      },
      ...routeJoin,
      {
        $facet: {
          demand: [
            {
              $group: {
                _id: '$route.name',
                trips: { $sum: 1 },
                seats: { $sum: '$booked' },
                capacity: { $sum: '$capacity' },
              },
            },
            {
              $addFields: {
                occupancy: {
                  $round: [
                    { $multiply: [{ $divide: ['$seats', '$capacity'] }, 100] },
                    1,
                  ],
                },
              },
            },
            { $sort: { seats: -1, _id: 1 } },
            { $limit: 20 },
          ],
          daily: [
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: '$departure',
                    timezone: 'Asia/Karachi',
                  },
                },
                seats: { $sum: '$booked' },
              },
            },
            { $sort: { _id: 1 } },
            {
              $setWindowFields: {
                sortBy: { _id: 1 },
                output: {
                  running: {
                    $sum: '$seats',
                    window: { documents: ['unbounded', 'current'] },
                  },
                },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ])
    .toArray();
  return report;
}
