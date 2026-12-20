# Advanced Database and API

## Data model

| Collection | Selected fields | Design |
|---|---|---|
| users | email, name, role, passwordHash | Email uniquely identifies an account. Passwords use bcrypt. |
| sessions | SHA-256 token digest as _id, userId, expiresAt | Server-side sessions work across API replicas. A TTL index cleans expired sessions. The API checks expiry on every request because TTL deletion is asynchronous. |
| routes | code, name, description, stops[] | Stop names are embedded in route order and read together. Unique code supports idempotent seeding. |
| trips | routeId, driverId, shuttle, departure, status, capacity, booked, revision, location, locatedAt | References route and driver. The denormalized booked counter is maintained transactionally. GeoJSON stores [longitude, latitude]. |
| reservations | userId, tripId, status, queuedAt, updatedAt | The collection represents the student–trip many-to-many relationship. A cancelled record can be reused by the same student, with a new queue time. |

## Implemented MongoDB work

| Demonstration | Query or mechanism | Where to run it |
|---|---|---|
| Upcoming departures | Status equality plus departure range, sort, optional route equality, $lookup and $unwind | Departures |
| Route catalogue | $text with a text index on name and description | Manage routes & trips |
| Nearby departures | $geoNear with 2dsphere index, max 15 km, location freshness of 15 minutes | Departures, enter latitude/longitude |
| Student history | $match userId, latest-first sort, two $lookups, $project | My reservations |
| Dashboard | $facet, $group, $sum, $divide, $multiply, $round, timezone-aware $dateToString and $setWindowFields | Analytics |
| Query lab | hint('upcoming'), hint({$natural:1}), explain('executionStats'), index list | Query lab |
| Booking | $expr, conditional $inc, unique compound index, updateOne upsert, withSession and withTransaction | Reserve or join waitlist |
| Cancellation and promotion | findOneAndUpdate with FIFO sort by queuedAt and _id, snapshot read concern, majority write concern | Cancel confirmed reservation |
| Trip closure | updateOne plus updateMany and $currentDate in one transaction | Admin Dispatch |
| Index types | Unique, compound, text, 2dsphere, multikey and TTL | api/db.js. The route stop multikey index supports exact stop-name queries in mongosh. |

Occupancy is confirmed bookings divided by total capacity within each route group. The dashboard includes scheduled and completed departures starting 30 days ago, including future schedules. Its daily running total groups by departure date in Pakistan time. These are booking measures. Physical boarding is outside scope.

The Query Lab forces both plans against the same filter and prints documents examined, index keys examined, records returned and timing. With three seeded records, timing may be indistinguishable. Use a populated demo database for a meaningful before/after comparison.

```javascript
// In mongosh against the local Compose database
use smartshuttle
db.routes.getIndexes()
db.routes.find({"stops.name":"Mandian"}).explain("executionStats")
db.reservations.getIndexes()
db.trips.find({status:"scheduled",departure:{$gte:new Date()}})
        .sort({departure:1}).limit(10).hint("upcoming").explain("executionStats")
```

### Booking invariants

Concurrent requests first update the same trip revision within a transaction. This creates a write conflict for competing transactions, allowing the driver to retry transient failures. The seat decrement or increment and reservation status changes commit together. Cancelling a confirmed reservation promotes the oldest waiting student in that transaction, leaving the booked count unchanged. When there is no waiting student, the count decreases. The unique (userId, tripId) index and status check make retries idempotent for an active reservation. Admin closure writes the same trip, so it also serializes against booking.

For a viva, show atomicity with promotion or trip closure, consistency with the capacity invariant, isolation with two students booking concurrently, and durability with majority write acknowledgment. A one-member local replica set enables transactions but provides zero database failover. The Azure path uses a managed replica set on MongoDB Atlas. API pod recovery demonstrates Kubernetes self-healing independently of database failover.

The earlier query catalogue proposed 148 methods, operators and administrative operations. Compare it against the implemented work above. Sharding, change streams, time-series GPS history, and destructive database administration are outside the working feature scope.

## API reference

Send `Authorization: Bearer TOKEN` after `POST /api/login`. Every business endpoint requires a session. IDs are MongoDB ObjectId hex strings. Trip timestamps are stored in UTC. The UI displays and accepts departures in Pakistan time.

| Method and path | Access | Parameters or purpose |
|---|---|---|
| GET /live | Probe | Process liveness |
| GET /api/health | Public | MongoDB ping and application readiness |
| GET /metrics | Internal | Prometheus metrics |
| POST /api/login | Public | email, password |
| GET /api/me | Signed-in | Current user |
| POST /api/logout | Signed-in | Revoke session |
| GET /api/routes | Signed-in | Optional q for text search |
| GET /api/trips | Signed-in | Optional route, lng and lat. Driver sees assigned trips. |
| GET /api/reservations | Student | Own reservation history |
| POST /api/reservations/:trip | Student | Confirm or waitlist |
| DELETE /api/reservations/:trip | Student | Cancel and promote next rider |
| PATCH /api/trips/:trip/location | Assigned driver | lng, lat |
| POST /api/routes | Admin | code, name, description, stops (array of names) |
| GET /api/drivers | Admin | Driver options |
| POST /api/trips | Admin | routeId, driverId, shuttle, departure (ISO timestamp), capacity |
| GET /api/dispatch | Admin | Scheduled trips for closure |
| PATCH /api/trips/:trip/status | Admin | status cancelled or completed. Completion requires departure time to have passed. |
| GET /api/analytics | Admin | Demand/occupancy and running seats |
| GET /api/query-lab | Admin | Compare forced index and scan |
