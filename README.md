# AI PR Analyzer

**[Open the live demo](https://ai-pr-analyzer.vercel.app/)** · **[Try a public pull request](https://github.com/fastapi/fastapi/pull/15613)** · **[View CI runs](https://github.com/JoseRamila/ai-pr-analyzer/actions/workflows/ci.yml)**

Paste the pull request URL into the demo and click **Analyze**. To see a larger change, try [FastAPI #12481](https://github.com/fastapi/fastapi/pull/12481), which proposes support for mixed Pydantic parameter models. Render may put the API to sleep when idle, so the first request can take a minute.

AI PR Analyzer turns a public GitHub pull request into a review brief: a summary, changed files and diff snippets when GitHub provides them, estimated impact, suggested tests, and a review checklist. It helps reviewers decide where to look first; it does not replace a human review.

![Example result rendered with synthetic data](docs/sample-analysis.png)

*Example output with synthetic data, not an actual review of the linked PR.*

## How it works

- **Frontend:** React, TypeScript, and Vite on Vercel.
- **Backend:** Python 3.12 and FastAPI on Render. The API validates the PR URL, fetches metadata and changed files through the GitHub API, and uses OpenAI for analysis. When OpenAI cannot produce a result, the app can provide a local, rules-based review instead.
- **Database:** PostgreSQL on Neon, accessed through SQLAlchemy and psycopg. Analysis results are stored server-side; only submit public pull requests. There is no public analysis history.
- **CI:** GitHub Actions runs backend tests against disposable PostgreSQL, checks TypeScript, and builds the frontend. It does not need production credentials.

See [the architecture notes](docs/architecture.md) for the request flow and design tradeoffs.

## Run locally

You need Docker with Compose, Node.js 22, and npm. You can also run the backend directly with Python 3.12.

1. Copy the root `.env.example` to `backend/.env`. Use the values below for Docker Compose, and keep your real credentials out of Git:

   ```dotenv
   DATABASE_URL=postgresql://postgres:postgres@database:5432/ai_pr_analyzer
   OPENAI_API_KEY=
   GITHUB_TOKEN=
   ```

   Leave the OpenAI key blank to run in local, rules-based mode. A GitHub token is optional for public PRs. Add a token with only the read access you need if you run into unauthenticated GitHub rate limits. Do not grant it access to private repositories.

2. Start the API and PostgreSQL from the repo root:

   ```bash
   docker compose up --build
   ```

   To run Python directly instead, start PostgreSQL with `docker compose up -d database`, change `@database` to `@localhost` in `backend/.env`, and run:

   ```bash
   cd backend
   python -m venv .venv
   # macOS/Linux: source .venv/bin/activate
   # Windows PowerShell: .venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   python -m uvicorn app.main:app --reload
   ```

3. Create `frontend/.env.local` with `VITE_API_BASE_URL=http://localhost:8000` and run:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

Open [the local frontend](http://localhost:5173) or [the API docs](http://localhost:8000/docs).

## API

`GET /health` checks whether the API is up. To analyze a PR:

```bash
curl -X POST http://localhost:8000/analyses \
  -H 'Content-Type: application/json' \
  -d '{"pr_url":"https://github.com/fastapi/fastapi/pull/15613"}'
```

In production, set `VITE_API_BASE_URL=https://ai-pr-analyzer-api.onrender.com` on Vercel. Set `DATABASE_URL` to the Neon connection string in the Render service's environment. Never put database credentials or API keys in a `VITE_` variable.

The demo caps submitted analyses per API process. Defaults are 6 per hour and 30 per day, configurable with `DEMO_MAX_ANALYSES_PER_HOUR` and `DEMO_MAX_ANALYSES_PER_DAY`. The counters reset when that process restarts; they are not shared across instances.

## Tests and build

Backend checks run locally without a database server or real credentials. From `backend/`:

```bash
python -m pip install -r requirements-dev.txt
python -m ruff check .
python -m ruff format --check .
python -m pytest -q
```

Pytest makes a temporary SQLite database by default; it does not use the application's `DATABASE_URL`. CI sets `TEST_DATABASE_URL` to a disposable PostgreSQL instance to exercise the deployed database dialect. Tests mock both upstream providers.

From `frontend/`, run `npm ci`, `npm run typecheck`, and `npm run build` to check the production build.
