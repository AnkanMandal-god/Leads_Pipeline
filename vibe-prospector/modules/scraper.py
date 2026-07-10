import asyncio
import httpx
from loguru import logger
from typing import Any
from config import settings
from database import insert_raw_leads, create_scrape_batch, update_batch_lead_count

# Apify Google Maps Scraper actor (compass/google-maps-scraper)
_APIFY_ACTOR_ID = "compass~google-maps-scraper"
_APIFY_BASE = "https://api.apify.com/v2"
_RUN_TIMEOUT_S = 180   # max seconds to wait for the actor run
_POLL_INTERVAL_S = 5   # how often to check run status


def _clean_url(url: str) -> str:
    url = url.strip()
    if url and not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url


async def _start_apify_run(client: httpx.AsyncClient, query: str, location: str, limit: int) -> str:
    """Start an Apify actor run and return the runId."""
    resp = await client.post(
        f"{_APIFY_BASE}/acts/{_APIFY_ACTOR_ID}/runs",
        params={"token": settings.APIFY_API_TOKEN},
        json={
            "searchStringsArray": [f"{query} {location}"],
            "maxCrawledPlacesPerSearch": limit,
            "language": "en",
            "maxImages": 0,
            "exportPlaceUrls": False,
            "includeHistogram": False,
            "includeOpeningHours": False,
            "includePeopleAlsoSearch": False,
        },
        timeout=30,
    )
    resp.raise_for_status()
    data = resp.json()
    run_id: str = data["data"]["id"]
    logger.info(f"Apify run started — runId={run_id}")
    return run_id


async def _wait_for_run(client: httpx.AsyncClient, run_id: str) -> str:
    """Poll until the run finishes; return the defaultDatasetId."""
    deadline = asyncio.get_event_loop().time() + _RUN_TIMEOUT_S
    while asyncio.get_event_loop().time() < deadline:
        resp = await client.get(
            f"{_APIFY_BASE}/actor-runs/{run_id}",
            params={"token": settings.APIFY_API_TOKEN},
            timeout=15,
        )
        resp.raise_for_status()
        run = resp.json()["data"]
        status: str = run["status"]
        if status == "SUCCEEDED":
            dataset_id: str = run["defaultDatasetId"]
            logger.info(f"Apify run {run_id} succeeded — datasetId={dataset_id}")
            return dataset_id
        if status in ("FAILED", "ABORTED", "TIMED-OUT"):
            raise RuntimeError(f"Apify run {run_id} ended with status '{status}'")
        logger.debug(f"Apify run {run_id} status={status} — waiting {_POLL_INTERVAL_S}s…")
        await asyncio.sleep(_POLL_INTERVAL_S)
    raise TimeoutError(f"Apify run {run_id} did not finish within {_RUN_TIMEOUT_S}s")


async def _fetch_dataset(client: httpx.AsyncClient, dataset_id: str) -> list[dict[str, Any]]:
    """Retrieve items from the finished dataset."""
    resp = await client.get(
        f"{_APIFY_BASE}/datasets/{dataset_id}/items",
        params={"token": settings.APIFY_API_TOKEN, "clean": "true", "format": "json"},
        timeout=30,
    )
    resp.raise_for_status()
    return resp.json()


async def fetch_and_parse_maps(query: str, location: str, limit: int | None = None) -> list[dict[str, Any]]:
    """Fetch leads from Apify Google Maps Scraper and ingest into the DB.

    Creates a scrape_batch record, stores leads with batch_id, has_website,
    business_category, address, rating, review_count, and place_id.
    Falls back to mock data when APIFY_API_TOKEN is not configured.
    """
    limit = limit or settings.SCRAPER_LIMIT
    logger.info(f"Scraper: fetching '{query}' in '{location}' (limit={limit})")

    batch_id = await create_scrape_batch(query, location, limit)

    raw_results: list[dict[str, Any]] = []

    if settings.APIFY_API_TOKEN:
        try:
            async with httpx.AsyncClient() as client:
                run_id = await _start_apify_run(client, query, location, limit)
                dataset_id = await _wait_for_run(client, run_id)
                raw_results = await _fetch_dataset(client, dataset_id)
            logger.info(f"Apify returned {len(raw_results)} raw records.")
        except Exception:
            logger.exception("Apify scrape failed — falling back to mock data.")
    else:
        logger.warning("APIFY_API_TOKEN not set — using mock data for testing.")
        raw_results = [
            {
                "title": "Mock Gym NYC", "website": "http://mockgym.com",
                "phone": "+1-555-0001", "categoryName": "gym",
                "address": "123 Main St, New York, NY",
                "totalScore": 4.2, "reviewsCount": 85, "placeId": "mock_place_001",
            },
            {
                "title": "No-Site Barbershop", "website": "",
                "phone": "+1-555-0002", "categoryName": "barber_shop",
                "address": "456 Broadway, New York, NY",
                "totalScore": 3.8, "reviewsCount": 24, "placeId": "mock_place_002",
            },
            {
                "title": "Slow Pages Dental", "website": "https://slowpages.dental.example.com",
                "phone": "+1-555-0003", "categoryName": "dentist",
                "address": "789 5th Ave, New York, NY",
                "totalScore": 4.5, "reviewsCount": 112, "placeId": "mock_place_003",
            },
        ]

    # ---------- Normalise Apify schema → internal schema ----------
    # Apify Google Maps Scraper uses:
    #   title, website, phone, placeId, address, categoryName, totalScore, reviewsCount
    leads: list[dict[str, Any]] = []
    for item in raw_results:
        business_name: str = (item.get("title") or item.get("name") or "").strip()
        website_raw: str = item.get("website") or item.get("site") or ""
        phone: str = item.get("phone") or ""

        if not business_name:
            continue

        if website_raw.strip():
            website_url = _clean_url(website_raw.strip())
            status = "10_Raw_Scraped"
        else:
            website_url = None
            status = "20_Audit_Passed"
            logger.info(f"Lead '{business_name}' has no website — fast-tracked to enricher.")

        raw_rating = item.get("totalScore") or item.get("rating")
        try:
            rating = float(raw_rating) if raw_rating is not None else None
        except (TypeError, ValueError):
            rating = None

        raw_reviews = item.get("reviewsCount") or item.get("reviews") or item.get("reviews_count")
        try:
            review_count = int(raw_reviews) if raw_reviews is not None else None
        except (TypeError, ValueError):
            review_count = None

        leads.append({
            "business_name": business_name,
            "website_url": website_url,
            "phone": phone or None,
            "pipeline_status": status,
            "place_id": item.get("placeId") or item.get("place_id") or None,
            "address": item.get("address") or item.get("full_address") or None,
            "business_category": item.get("categoryName") or item.get("type") or None,
            "rating": rating,
            "review_count": review_count,
        })

    inserted = await insert_raw_leads(leads, batch_id=batch_id)
    await update_batch_lead_count(batch_id, inserted)
    logger.info(f"Scraper complete: {len(leads)} processed, {inserted} new leads in batch #{batch_id}.")
    return leads
