import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { connect, indexes } from './db.js';

export async function seed(db, password) {
  const passwords = {
    student: password,
    driver: process.env.DEMO_DRIVER_PASSWORD || password,
    admin: process.env.DEMO_ADMIN_PASSWORD || password,
  };
  for (const value of Object.values(passwords)) {
    if (
      !value ||
      Buffer.byteLength(value) < 12 ||
      Buffer.byteLength(value) > 72 ||
      value.trim() !== value
    ) {
      throw new Error(
        'Supply demo passwords of 12–72 bytes without edge whitespace',
      );
    }
  }
  await indexes(db);
  const hashes = Object.fromEntries(
    await Promise.all(
      Object.entries(passwords).map(async ([role, value]) => [
        role,
        await bcrypt.hash(value, 11),
      ]),
    ),
  );
  const users = {};
  for (const [alias, name, role] of [
    ['student', 'Areeba Khan', 'student'],
    ['student2', 'Hamza Ali', 'student'],
    ['admin', 'Transport Office', 'admin'],
    ['driver', 'Bilal Ahmed', 'driver'],
  ]) {
    const email = alias + '@smartshuttle.test';
    users[alias] = await db
      .collection('users')
      .findOneAndUpdate(
        { email },
        { $setOnInsert: { email, name, role, passwordHash: hashes[role] } },
        { upsert: true, returnDocument: 'after' },
      );
  }
  const samples = [
    [
      'C01',
      'Campus Express',
      'Main campus via Supply Bazaar',
      ['COMSATS Main Gate', 'Supply Bazaar', 'Mandian'],
      'SS-01',
      24,
      3,
    ],
    [
      'C02',
      'PMA Road Loop',
      'Campus to PMA Road and Kakul',
      ['COMSATS Main Gate', 'PMA Road', 'Kakul'],
      'SS-02',
      18,
      7,
    ],
    [
      'C03',
      'Mansehra Link',
      'Limited seat demonstration trip',
      ['COMSATS Main Gate', 'Qalandarabad', 'Mansehra'],
      'SS-03',
      1,
      24,
    ],
  ];
  const trips = [];
  for (const [
    code,
    name,
    description,
    names,
    shuttle,
    capacity,
    hours,
  ] of samples) {
    const route = await db.collection('routes').findOneAndUpdate(
      { code },
      {
        $setOnInsert: {
          name,
          description,
          stops: names.map((stop) => ({ name: stop })),
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    const departure = new Date(Date.now() + hours * 3600000);
    trips.push(
      await db.collection('trips').findOneAndUpdate(
        {
          routeId: route._id,
          shuttle,
          departure: { $gt: new Date() },
          status: 'scheduled',
        },
        {
          $setOnInsert: {
            driverId: users.driver._id,
            departure,
            capacity,
            booked: 0,
            revision: 0,
            status: 'scheduled',
          },
        },
        { upsert: true, returnDocument: 'after' },
      ),
    );
  }
  return { users, trips };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { client, db } = await connect();
  try {
    await seed(db, process.env.DEMO_PASSWORD);
    console.log('Demo accounts and trips ready');
  } finally {
    await client.close();
  }
}
