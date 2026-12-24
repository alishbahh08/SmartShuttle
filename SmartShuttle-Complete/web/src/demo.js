const hour = 3_600_000;
const now = Date.now();
const people = {
  student: { name: 'Areeba Khan', role: 'student' },
  driver: { _id: 'driver', name: 'Bilal Ahmed', role: 'driver' },
  admin: { name: 'Transport Office', role: 'admin' },
};
const routes = [
  ['C01', 'Campus Express', 'Supply Bazaar', 'Mandian'],
  ['C02', 'PMA Road Loop', 'PMA Road', 'Kakul'],
  ['C03', 'Mansehra Link', 'Qalandarabad', 'Mansehra'],
  ['C04', 'Inter-campus Shuttle', 'COMSATS Dhamtour Campus'],
].map(([code, name, ...stops]) => ({
  _id: code, code, name, description: stops.join(' via '),
  stops: ['COMSATS Main Gate', ...stops].map(name => ({ name })),
}));
const trips = routes.map((route, i) => ({
  _id: 'trip-' + i, route, shuttle: 'SS-0' + (i + 1),
  capacity: [24, 18, 12, 20][i], booked: [7, 4, 12, 5][i],
  departure: new Date(now + [2, 5, 24, 3][i] * hour).toISOString(),
  status: 'scheduled',
  location: { coordinates: [73.245 + i * .02, 34.196 + i * .01] },
  locatedAt: new Date(now).toISOString(),
}));
const reservations = [];

export const demoAuth = (role) => ({ token: 'demo:' + role, user: people[role] });

export function demoRequest(path, method, body) {
  const url = new URL(path, 'https://demo.invalid');
  const parts = url.pathname.split('/').slice(1);
  const [resource, id, field] = parts;
  const scheduled = trips.filter(t => t.status === 'scheduled');
  const trip = trips.find(t => t._id === id);
  if (resource === 'logout') return;
  if (resource === 'trips' && method === 'GET') {
    const route = url.searchParams.get('route');
    const lat = url.searchParams.get('lat');
    const lng = url.searchParams.get('lng');
    const matches = scheduled.filter(t => !route || t.route._id === route);
    if (lat === null || lng === null) return matches;
    return matches.map(t => {
      const [x, y] = t.location?.coordinates ?? [];
      const distanceMeters = Math.hypot((x - Number(lng)) * 92_000, (y - Number(lat)) * 111_000);
      return { ...t, distanceMeters };
    }).filter(t => t.distanceMeters <= 25_000).sort((a, b) => a.distanceMeters - b.distanceMeters);
  }
  if (resource === 'routes') {
    if (method === 'POST') {
      const code = body.code.trim().toUpperCase();
      if (routes.some(r => r.code === code)) throw new Error('That route code already exists.');
      const route = { ...body, _id: crypto.randomUUID(), code, stops: body.stops.map(name => ({ name })) };
      routes.push(route);
      return route;
    }
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    return routes.filter(r => (r.name + ' ' + r.description).toLowerCase().includes(q));
  }
  if (resource === 'reservations') {
    if (method === 'GET') return reservations.map(r => ({ ...r }));
    if (!trip || trip.status !== 'scheduled') throw new Error('This departure is unavailable.');
    const previous = reservations.find(r => r.tripId === id);
    if (method === 'DELETE') {
      if (!previous || previous.status === 'cancelled') throw new Error('This reservation is already cancelled.');
      if (previous.status === 'confirmed') trip.booked--;
      previous.status = 'cancelled';
      return previous;
    }
    if (previous && previous.status !== 'cancelled') return previous;
    const status = trip.booked < trip.capacity ? 'confirmed' : 'waitlisted';
    if (status === 'confirmed') trip.booked++;
    if (previous) {
      previous.status = status;
      return previous;
    }
    const reservation = { _id: crypto.randomUUID(), tripId: id, route: trip.route.name, shuttle: trip.shuttle, departure: trip.departure, status };
    reservations.push(reservation);
    return reservation;
  }
  if (resource === 'drivers') return [people.driver];
  if (resource === 'dispatch') return scheduled;
  if (resource === 'trips' && method === 'POST') {
    const route = routes.find(r => r._id === body.routeId);
    if (!route || Date.parse(body.departure) <= Date.now()) throw new Error('Choose a route and a future departure.');
    trips.push({ ...body, _id: crypto.randomUUID(), route, booked: 0, status: 'scheduled' });
    return;
  }
  if (resource === 'trips' && method === 'PATCH' && trip) {
    if (field === 'status') {
      trip.status = body.status;
      if (body.status === 'cancelled') {
        reservations.filter(r => r.tripId === id).forEach(r => { r.status = 'cancelled'; });
      }
    } else {
      trip.currentArea = body.area;
      delete trip.location;
      trip.locatedAt = new Date().toISOString();
    }
    return;
  }
  if (resource === 'analytics') {
    const demand = routes.map(route => {
      const matches = scheduled.filter(t => t.route._id === route._id);
      const seats = matches.reduce((sum, t) => sum + t.booked, 0);
      const capacity = matches.reduce((sum, t) => sum + t.capacity, 0);
      return { _id: route.code, trips: matches.length, seats, occupancy: capacity ? Math.round(seats / capacity * 100) : 0 };
    });
    const dates = {};
    scheduled.forEach(t => {
      const day = new Date(t.departure).toLocaleDateString('sv-SE', { timeZone: 'Asia/Karachi' });
      dates[day] = (dates[day] ?? 0) + t.booked;
    });
    let running = 0;
    const daily = Object.keys(dates).sort().map(day => ({ _id: day, seats: dates[day], running: running += dates[day] }));
    return { demand, daily };
  }
  if (resource === 'query-lab') {
    const stats = { nReturned: 3, executionTimeMillis: 1 };
    return {
      indexed: { ...stats, totalDocsExamined: 3, totalKeysExamined: 3 },
      scan: { ...stats, totalDocsExamined: 120, totalKeysExamined: 0 },
      indexes: [{ name: 'status_1_departure_1', key: { status: 1, departure: 1 } }],
    };
  }
  throw new Error('This action is unavailable in the campus demo.');
}
