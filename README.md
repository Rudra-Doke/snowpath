# SNOWPATH

**Winter-aware accessibility intelligence for wheelchair users and people with mobility limitations.**

SNOWPATH combines mapped pedestrian accessibility observations, time-sensitive community reports, wheelchair-oriented route options, and route-experience feedback to help people understand the evidence available around a journey.

The current pilot workspace is focused on **Madison, Wisconsin, USA**.

> **Important:** SNOWPATH does not certify that a route is safe or accessible. Its maps and summaries present available evidence and its limitations. Missing reports do not mean that hazards are absent.

## What it does

- **Accessibility explorer:** displays Project Sidewalk observations on a pedestrian map, with category filters and observation details.
- **Wheelchair route planning:** requests routes from the configured routing provider and shows the alternatives the provider actually returns. SNOWPATH does not invent missing alternatives.
- **Route evidence:** summarizes Project Sidewalk observations and active community winter reports within a 35-metre corridor of each returned route. These are proximity counts, not a safety score or a percentage of accessible pavement.
- **Winter hazard reports:** lets community members submit and review observations such as snow, ice, slush, snowbanks, and blocked curb ramps.
- **Route feedback:** records whether a route was passable, partially blocked, blocked, or affected by an accessibility issue. Feedback can be associated with a calculated route.
- **Live data coverage:** checks the local API endpoints and displays current response status, record counts, and retrieval timestamps.
- **Theme modes:** supports DIAMONDHEAD light, CHROMASTONE dark, and system appearance modes.
- **Simulated journey preview:** animates a demonstration marker along a selected route. It is explicitly labelled simulated and is not GPS tracking.

## Evidence and safety principles

SNOWPATH intentionally preserves uncertainty:

1. **No safety score or safety verdict.** Route evidence is descriptive and does not guarantee passability.
2. **Historical accessibility data is not live condition data.** Project Sidewalk observations may be older than the current journey.
3. **Community reports are unverified.** Hazard reports and route feedback remain community observations until independently confirmed.
4. **No report is not proof of no hazard.** Sparse or missing reports must not be interpreted as an all-clear.
5. **Provider output is represented honestly.** Only routes returned by the routing provider are displayed as route alternatives.
6. **Simulated movement is not live location.** The journey preview does not use or represent a person's GPS position.

## Architecture

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, and Leaflet.
- **Backend:** Python AWS Lambda handler served locally through AWS SAM CLI.
- **Local data store:** DynamoDB Local, using the `SnowPathData` table and its `GSI1` index.
- **Accessibility evidence:** Project Sidewalk data for the Madison pilot area.
- **Routing:** configured HeiGIT/openrouteservice-compatible routing endpoint with a wheelchair profile where supported by the provider.
- **Basemap:** OpenStreetMap geographic data rendered with the configured CARTO basemap style.

The development workflow is local-first. The presence of AWS SAM tooling and DynamoDB Local does **not** imply that the application is deployed to AWS cloud infrastructure.

## Main API endpoints

The local API listens on port `3002` by default.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/v1/health` | Backend health check |
| `GET` | `/v1/accessibility` | Project Sidewalk accessibility observations |
| `POST` | `/v1/routes` | Calculate wheelchair-oriented route options and attach evidence summaries |
| `GET` | `/v1/hazards` | Retrieve community winter hazard reports |
| `POST` | `/v1/hazards` | Submit a community winter hazard report |
| `GET` | `/v1/feedback` | Retrieve community route feedback |
| `POST` | `/v1/feedback` | Submit community route feedback |

Community submissions are stored with a community source and an `UNVERIFIED` verification status. The Madison pilot boundary is validated by the backend.

## Local development

### Prerequisites

- Windows, macOS, or Linux
- Node.js and npm
- Python 3.13
- Docker Desktop or Docker Engine
- AWS SAM CLI
- AWS CLI
- Local configuration values for the routing provider and CARTO basemap, where required

### 1. Configure local-only settings

Create the local configuration files required by your environment. Keep credentials and machine-specific settings out of Git.

Common settings include:

- Backend: `TABLE_NAME`, `DYNAMODB_ENDPOINT`, `AWS_DEFAULT_REGION`, and the routing provider key (`ORS_API_KEY`).
- Frontend: `NEXT_PUBLIC_CARTO_API_KEY` when required by the configured CARTO basemap URL.

The local files `backend/env.local.json` and `frontend/.env.local` are intentionally excluded from version control. Do not commit real API keys, AWS credentials, session tokens, or populated local environment files. Use placeholders in any example configuration committed to the repository.

### 2. Start local DynamoDB

Start Docker and the existing DynamoDB Local service. Ensure the `SnowPathData` table exists with the key schema and `GSI1` index expected by the backend. Do not remove the persistent Docker volume when restarting the development environment.

### 3. Build and start the backend

From the `backend` directory:

```powershell
sam build
sam validate
sam local start-api --port 3002 --env-vars env.local.json
```

The local environment file is required by the command above and must be created locally; it is not included in the public repository.

### 4. Start the frontend

In a separate terminal, from the `frontend` directory:

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

### 5. Verify the local API

Open these endpoints in a browser or call them from a terminal:

```text
http://127.0.0.1:3002/v1/health
http://127.0.0.1:3002/v1/accessibility
http://127.0.0.1:3002/v1/hazards
http://127.0.0.1:3002/v1/feedback
```

Route calculation uses `POST /v1/routes` with a JSON body containing a wheelchair profile and two longitude/latitude points inside the Madison pilot area. Exact request and response fields are defined in the backend handler and routing module.

## Repository layout

```text
backend/
  app.py                 Lambda API handler
  hazards.py             DynamoDB access and hazard-report logic
  project_sidewalk.py    Project Sidewalk data retrieval
  route_evidence.py      Corridor-based route evidence summaries
  route_feedback.py      Route feedback validation and persistence
  routing.py             Routing-provider integration
  template.yaml          AWS SAM template
  test_route_evidence.py Route evidence tests

frontend/
  src/app/               Next.js application and global styles
  src/components/        Map, API status, theme, and coverage components
```

Local-only environment files, generated builds, caches, and backups should remain untracked.

## Known limitations

- The initial pilot boundary and evidence sources are specific to Madison, Wisconsin.
- Data freshness differs by source. An API retrieval timestamp only indicates when the API was queried; it does not make the underlying observations current.
- Route quality depends on the routing provider's mapped network attributes and the availability of returned alternatives.
- Community reports and feedback are not independently verified by default.
- The simulated journey preview is for demonstration only; live GPS navigation is not implemented.
- Live Data Coverage reports API availability and returned data. It is not an independent audit of source completeness or accuracy.

## Development status

The local prototype includes the explorer map, accessibility category filters, wheelchair-oriented route calculation, route evidence summaries, community hazard reporting, route-linked feedback, live API coverage checks, and theme switching. Local verification should be repeated after code or infrastructure changes.

## License

No license is specified in this repository yet. All rights reserved unless and until a license is added.
