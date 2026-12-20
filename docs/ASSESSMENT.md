# CSC418 submission and live demo

The uploaded CSC418 brief sets the group form deadline for **29 November 2026, 11:59 p.m.** and the CUOnline document deadline for **20 December 2026**. The group must have exactly five students and all five must attend the last-week demo. Each student may be asked about any part of the application or pipeline.

[Group details form](https://forms.cloud.microsoft/r/f4XGEnWQWP)

| Rubric | Marks | Implemented material | Evidence the group must supply |
|---|---:|---|---|
| Group submission | 5 | Title, stack and role suggestions below | Five names and form submission receipt |
| Application and design | 15 | React dashboards, API, database and report architecture | Live role and booking walkthrough |
| Source-control practice | 10 | README and .gitignore | Shared GitHub link, feature branches, meaningful commits from all five students and reviewed PRs |
| Docker and CI/CD | 20 | Two Dockerfiles and test stage, Compose, Jenkins pipeline with Poll SCM | Jenkins branch job, polling log, successful main build and image tags |
| Cloud and Kubernetes | 20 | Azure script, manifests, two replicas, health probes and rolling deploy script | Public application address, pod recovery and rolling update/rollback |
| Testing and monitoring | 10 | Integration suite, Prometheus config and Grafana dashboard | Test output, failing test blocking delivery and a live dashboard screenshot |
| Demo and viva | 15 | Script below | Present the pipeline, a genuine change and answers from five members |
| Report and presentation | 5 | Included PDF draft and PPTX deck | Complete the contributions, evidence and actual lessons. Submit through CUOnline. |

## Suggested ownership

1. Student dashboard and accessibility
2. Driver and admin workflows and API roles
3. MongoDB modeling, indexes, transaction walkthrough and query evidence
4. Docker, integration tests, Jenkins and reviewed PR workflow
5. AKS, monitoring and deployment evidence

Record a paragraph per member with their actual work, commit hashes and reviewed PR URLs. Each member should create and push their own branch, for example `feature/student-departures`, and request a teammate’s review. Require a pull request and at least one approval for `main` in GitHub. The included pipeline publishes only builds on the main branch. Use contributor access only for trusted group members on the Docker-capable Jenkins agent.

## Demo agenda

1. Two minutes on the campus transport problem, the services and the replica set.
2. Two minutes on the app. In separate browser profiles book the one-seat trip with two student accounts. Confirm one, waitlist the other, cancel the first and refresh the second account. Show query plans with the admin account.
3. Three minutes on delivery. Prepare a small reviewed UI change before the slot. Merge it to main and show Poll SCM detecting it. Run another harmless PR with an intentionally failing assertion to illustrate the test gate, or show a previously recorded run.
4. Two minutes on AKS. Compare the deployed Git SHA and complete the pod recovery and rolling update drills from the deployment guide.
5. One minute on Grafana. Refresh departures several times and show response rate, p95, CPU and resident memory. Allow at least two scrape intervals.
6. Answer questions on conflict retries, scope of the TLS and namespace configuration, CI credential handling, and Kubernetes probes.

Capture genuine screenshots of GitHub reviews and commits, Jenkins stages and test logs, the public app, pod replacement or rollback, and Grafana. Redact passwords, tokens, keys and connection URIs.

## Initialize the shared repository

Create an empty GitHub repository for your team and invite the other four members as collaborators. From an extracted copy:

```bash
git init -b main
git add .
git commit -m "Initialize SmartShuttle project and delivery configuration"
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
git switch -c feature/your-assigned-work
# After making and testing your own changes
git add path/to/changed-files
git commit -m "Describe your tested change"
git push -u origin feature/your-assigned-work
```

Open the PR from your branch to main and request a teammate's review. Enable main-branch protection after the first push. Record each person's actual contribution and corresponding reviewed PR.
