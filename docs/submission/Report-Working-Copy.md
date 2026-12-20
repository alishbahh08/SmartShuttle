# SmartShuttle

**COMSATS University Islamabad, Abbottabad Campus**  
**Courses** CSC418 DevOps for Cloud Computing and Advanced Database  
**Group** [Five members and registration numbers]  
**Source repository** [Reviewed GitHub repository URL]  
**Public deployment** [HTTPS URL]  
**Submission** [Actual date]

## Project description

SmartShuttle helps students find campus departures and reserve seats. Drivers update shuttle coordinates and the transport office manages routes, trips and demand. A one-seat route illustrates a race for the final seat and automatic waitlist promotion.

## Architecture

The browser uses a public Azure Load Balancer to reach the React web deployment. Nginx serves the frontend and forwards API traffic to an internal Express service. Express uses MongoDB Atlas. Prometheus scrapes API pods and Grafana queries Prometheus. Jenkins builds and tests the two containers, publishes approved images to ACR and deploys to AKS.

```mermaid
flowchart LR
  Browser --> Web["Azure load balancer and React web"]
  Web --> API["Express API on AKS"]
  API --> Mongo["MongoDB Atlas"]
  Prometheus --> API
  Grafana --> Prometheus
```

## Data modeling and correctness

Routes embed ordered stops. Trips reference their route and driver. The reservations collection uniquely indexes a user and trip and stores the lifecycle state. A trip-level transaction updates the booked count and reservation together. It serializes changes through the trip document. A confirmed cancellation promotes the oldest waiting student. If no one is waiting, it decrements the booked count.

| Mechanism | Purpose |
|---|---|
| Compound index and explain | Compare an upcoming-trip lookup against a forced collection scan |
| Text index | Search route names and descriptions |
| 2dsphere index | Find recently located shuttles within 15 km |
| Unique and TTL indexes | Prevent duplicate reservations and remove expired sessions |
| Aggregations | Route occupancy, per-day demand and cumulative confirmed reservations |

## Pipeline and cloud

A reviewed GitHub main-branch change triggers Jenkins Poll SCM. Jenkins builds the API, web, and test target. It starts a disposable Compose stack and tests MongoDB and the web proxy. Main publishes Git-SHA images to ACR and applies AKS Deployments and Services. Two API and two web replicas run with readiness and liveness probes. A failed rollout attempts to restore previous image references. Prometheus and Grafana show API health, latency, error rate, CPU and memory.

## Verification and evidence

Local verification covered the React build and the Node suite against a MongoDB 7 replica set, plus a built-assets and API smoke check with a temporary local reverse proxy. The following live evidence belongs to the group:

1. [Add screenshot of reviewed GitHub PRs and commits from all five members.]
2. [Add screenshot of Jenkins stages, test log, and matching ACR image tags.]
3. [Add screenshot of the HTTPS app, external address, and AKS pods.]
4. [Add screenshot of pod recovery and rollout/rollback history.]
5. [Add screenshot of live Grafana metrics and note the test traffic.]
6. [Add Query Lab results and explain the measured plan difference.]

## Challenges and lessons

A unique index stops duplicate student/trip records. The conditional capacity update and transaction are what protect the final seat. The local database uses a replica-set topology to exercise the same reservation mechanism used by the cloud deployment. Add the challenges your team actually encountered during Jenkins, networking, rollout and monitoring, with what you changed and how you verified the fix.

## Individual contributions

**Member 1** [Name, registration number, contribution paragraph, commit SHA, reviewed PR URL]  
**Member 2** [Name, registration number, contribution paragraph, commit SHA, reviewed PR URL]  
**Member 3** [Name, registration number, contribution paragraph, commit SHA, reviewed PR URL]  
**Member 4** [Name, registration number, contribution paragraph, commit SHA, reviewed PR URL]  
**Member 5** [Name, registration number, contribution paragraph, commit SHA, reviewed PR URL]

## References

- CSC418 DevOps for Cloud Computing Semester Project (Lab Final) Guidelines, COMSATS University Islamabad, Abbottabad Campus.
- [MongoDB Node driver transactions](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/)
- [Azure AKS and ACR integration](https://learn.microsoft.com/en-us/azure/aks/cluster-container-registry-integration)
- [Kubernetes rolling updates](https://kubernetes.io/docs/tasks/run-application/update-deployment-rolling/)
- [Jenkins agents](https://www.jenkins.io/doc/book/using/using-agents/)
