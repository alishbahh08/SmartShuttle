**For an existing local MongoDB on port 27217** keep mongod running, start Local-api.cmd and then Local-web.cmd. No merge or seed needed. Start.cmd below is for a separate Docker setup.

# SmartShuttle | Windows walkthrough

1. Extract the entire ZIP. Use Local-web.cmd for the updated UI.
2. For the real database, open Docker Desktop in Linux container mode. Wait for the engine. Double-click Start.cmd in this folder. The first build needs internet. It generates local passwords in .env once, starts MongoDB, Express and React with Nginx, then seeds accounts and future trips. Keep .env private. No separate Node or MongoDB installation is needed.
3. At http://localhost:8080 select Register. Use a fictional name, FA23-BCS-001 and a new password of 12 or more ASCII characters. Sign in under Student login. Avoid the sample role buttons for database work. Registration checks format only and does not verify university enrollment.
4. Open an InPrivate window and register FA23-BCS-002. Find the same one-seat departure in both windows. Reserve it as the first student. Refresh the second window and join the waitlist. Cancel from the first window. Refresh the second and check that the reservation is confirmed.
5. In PowerShell in this folder, inspect the records before and after cancellation.

    docker compose exec mongo mongosh smartshuttle

    show collections
    db.reservations.find({}, {tripId:1,userId:1,status:1,queuedAt:1})
    db.trips.find({capacity:1},{booked:1,departure:1})
    db.reservations.getIndexes()
    rs.status().members.map(m => m.stateStr)
    exit

The booked count should stay at 1 when the waiting student takes the seat. Read api/db.js to follow the transaction. This local replica set has one member for transactions. It cannot demonstrate failover or sharding.

6. Choose Staff login. Use admin@smartshuttle.test for the Query Lab or driver@smartshuttle.test for assigned trips. Use the value after DEMO_PASSWORD= in .env. Never share this file. Use test data only.
7. Run the integration checks from PowerShell.

    docker compose --profile test build test
    docker compose --profile test run --rm test

8. Stop with docker compose down. This preserves the database. Use docker compose up -d --wait to resume. Run docker compose exec api npm run seed when future trips run out. Existing account passwords are preserved.

## If startup fails

Run docker compose ps -a and docker compose logs --tail 30 api mongo web. Check that port 8080 is available and Docker Desktop is running. If sharing an error, remove credentials first.

## Source tour

Open this folder in VS Code. Start at web/src/main.jsx for the screens, api/app.js for HTTP endpoints, api/db.js for indexes and transactions, and api/seed.js for test data. See docs/DATABASE.md for queries. The original report, slides and deployment examples are drafts. Verify results yourself before submission. No cloud resources are required for this walkthrough.
