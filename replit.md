# Vibe Prospector

An asynchronous local prospecting pipeline that scrapes Google Maps leads, audits their websites for conversion weaknesses, and hunts for decision-maker contact emails — all driven by a PostgreSQL database hub.

## Run & Operate

- `Vibe Prospector Pipeline` workflow — runs `python main.py` from `vibe-prospector/`
- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- Required env: `DATABASE_URL`, `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` (Replit-managed)

## Stack

- Python 3.11 + asyncio + httpx
- PostgreSQL + asyncpg (connection pool)
- pydantic-settings for config
- loguru for structured colorized logging
- OpenAI gpt-4o-mini for homepage critique
- Google PageSpeed Insights API for performance scoring
- Jina Reader (`r.jina.ai`) for homepage markdown extraction
- Apollo.io for contact enrichment
- Outscraper for Google Maps scraping

## Where things live

- `vibe-prospector/main.py` — pipeline orchestrator loop (the entry point)
- `vibe-prospector/config.py` — Pydantic Settings (reads `.env` + Replit secrets)
- `vibe-prospector/database.py` — asyncpg pool + all DB operations
- `vibe-prospector/modules/scraper.py` — Outscraper ingestion & URL cleaning
- `vibe-prospector/modules/auditor.py` — PageSpeed + Jina + OpenAI critique
- `vibe-prospector/modules/enricher.py` — Apollo.io contact hunter

## Pipeline Status Flow

```
10_Raw_Scraped  →  audit  →  20_Audit_Passed  →  enrich  →  30_Ready_for_Outreach
                         ↘  00_Discarded (fast site, score ≥ 60)
                         ↘  99_Manual_Review  (PageSpeed inconclusive / API error)
No-website leads skip straight to 20_Audit_Passed (high intent).
```

## API Keys Required

Set these in Replit Secrets before running with real data:

| Secret | Purpose |
|---|---|
| `OPENAI_API_KEY` | GPT-4o-mini homepage critique |
| `APOLLO_API_KEY` | Contact email enrichment |
| `OUTSCRAPER_API_KEY` | Google Maps scraper |
| `PAGESPEED_API_KEY` | (Optional) Higher PageSpeed quota |

Without real keys the pipeline runs with mock data and skips API calls gracefully.

## Architecture decisions

- Hub-and-Spoke pattern: all modules read/write only via `database.py`; status field drives the pipeline stage
- Semaphore (5) on audit concurrency to avoid PageSpeed rate limits
- No-website leads fast-tracked to `20_Audit_Passed` — they're high-intent layout targets
- `passed_audit: None` routes to `99_Manual_Review` (PageSpeed unreachable), not silently discarded
- `.env` placeholders fall back to Replit's PGHOST/PGPORT/etc env vars automatically

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Run from inside `vibe-prospector/` directory (`cd vibe-prospector && python main.py`)
- The `.env` file uses literal values — shell `${VAR}` expansion does NOT work in python-dotenv; `config.py` reads Replit Postgres secrets via `os.getenv()` defaults instead
