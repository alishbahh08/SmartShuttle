# SmartShuttle

SmartShuttle is a campus transport system for COMSATS University Islamabad, Abbottabad Campus. It is designed for the Advanced Database semester project and CSC418 DevOps for Cloud Computing lab final.

| Role | Working features |
|---|---|
| Student | Browse departures by route, search nearby shuttles, reserve or join a waitlist, and cancel reservations |
| Driver | View assigned trips and submit a timestamped GPS position |
| Transport admin | Create routes, search the catalogue, schedule and close trips, inspect demand and run the MongoDB Query Lab |

## Run locally

From the directory containing `compose.yaml`, use Docker Desktop with Compose v2 or Docker Engine with the Compose plugin.

1. Copy `.env.example` to `.env` and set `DEMO_PASSWORD` to a new 12–72 byte demo password. Set `GRAFANA_PASSWORD` if starting monitoring.
2. Run the following commands.

```sh
docker compose up -d --build --wait
docker compose exec api npm run seed
docker compose --profile test build test
docker compose --profile test run --rm test
```

3. Open [localhost:8080](http://localhost:8080). Use Register for a new student or Staff login for seeded email accounts. All four demo accounts use the password from your local `.env`.

| Role | Email |
|---|---|
| Student 1 | student@smartshuttle.test |
| Student 2 | student2@smartshuttle.test |
| Driver | driver@smartshuttle.test |
| Admin | admin@smartshuttle.test |

The seed adds future trips relative to the day it runs, including one trip with one seat. Run it again when the demo journeys depart. Existing accounts retain their original passwords. Port 8080 binds to localhost. MongoDB uses an isolated development network, a single voting member and a named volume.

```sh
docker compose --profile monitoring up -d
docker compose logs -f api
docker compose --profile monitoring down
```

Grafana runs at [localhost:3001](http://localhost:3001) with username `admin` and the password from `.env`. Open **SmartShuttle Operations**. Prometheus runs at [localhost:9090](http://localhost:9090).

### Node development

With MongoDB 7+ already running as an initialized replica set, export `MONGO_URI` and `DEMO_PASSWORD` in the API terminal. Set the same MongoDB URI for integration tests. The Vite dev server proxies `/api` to port 3000.

```sh
npm --prefix api ci
npm --prefix web ci
npm --prefix api run seed
npm --prefix api start
# In a second terminal
npm --prefix web run dev
# Verification
npm --prefix web run build
npm --prefix api test
```

The API tests skip replica-set and reverse-proxy checks when `MONGO_URI` and `WEB_URL`, respectively, are missing. The Compose test service supplies both variables. The suite uses an isolated, randomly named test database and drops it at the end. Use the integration suite only with a development or dedicated CI database server.

## Phases and assessment

| Phase | Source and evidence |
|---|---|
| 0. Group setup | Exactly five members and project details. See [submission and demo checklist](docs/ASSESSMENT.md). |
| 1. Foundation | React web, Express API, MongoDB seed and indexes. See [database and API](docs/DATABASE.md). |
| 2. Pipeline | Dockerfiles, Compose, automated tests, and declarative [Jenkinsfile](Jenkinsfile). |
| 3. Cloud | AKS, ACR, GitHub Poll SCM and Jenkins VM setup. See [deployment guide](docs/DEPLOYMENT.md). |
| 4. Polish | Prometheus and Grafana, self-healing, rolling updates, rollback, report and slides. |
| 5. Demo | Live feature change, pipeline, rollout and dashboard evidence. See [submission and demo checklist](docs/ASSESSMENT.md). |

The repository uses lockfiles, lightweight SVG interface icons from Lucide, and original application code. The report and slides are editable drafts for the group to complete with genuine deployment and contribution evidence. This demo uses seeded accounts and manual GPS input. The application assumes a transport office manages scheduling and a student has one reservation per trip.

## Frontend demo

From the `web` directory, run `npm ci` and `npm run dev`, then open the address Vite prints. On the sign-in screen, choose Student, Driver or Admin under **Explore with sample data**. Use **Switch role / sign in** to return to that screen.

Demo changes are kept in memory and reset when the page reloads. The route illustration is a schematic and the Query Lab displays sample execution statistics in demo mode. For the database-backed workflow, start the project services using the instructions above and sign in with a seeded account.

## Student accounts

With the API and MongoDB running, choose **Register** on the sign-in screen and enter a name, a COMSATS registration number such as `FA23-BCS-001`, and a password of at least 12 characters. Registration numbers are stored in uppercase and must be unique. New accounts have the student role. Use **Student login** with the registration number and password. Existing email-based accounts can sign in through **Staff login**.

The public signup flow checks the number's format and uniqueness. It does not verify enrollment against a university roster. The static hosted demo shows the form and uses sample roles for exploration.
