import httpx
from loguru import logger
from typing import Any
from config import settings
from database import insert_raw_leads, create_scrape_batch, update_batch_lead_count


def _clean_url(url: str) -> str:
    url = url.strip()
    if url and not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url


async def fetch_and_parse_maps(query: str, location: str, limit: int | None = None) -> list[dict[str, Any]]:
    """Fetch leads from Outscraper Google Maps API and ingest into the DB.

    Creates a scrape_batch record, stores leads with batch_id, has_website,
    business_category, address, rating, review_count, and place_id.
    Falls back to mock data when the API key is a placeholder.
    """
    limit = limit or settings.SCRAPER_LIMIT
    logger.info(f"Scraper: fetching '{query}' in '{location}' (limit={limit})")

    # Create batch record before scraping
    batch_id = await create_scrape_batch(query, location, limit)

    raw_results: list[dict[str, Any]] = []

    if settings.OUTSCRAPER_API_KEY and settings.OUTSCRAPER_API_KEY != "outscraper-placeholder":
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.get(
                    "https://api.outscraper.com/maps/search-v3",
                    params={
                        "query": f"{query} {location}",
                        "limit": limit,
                        "async": False,
                        "fields": "name,site,phone,place_id,full_address,type,rating,reviews",
                    },
                    headers={"X-API-KEY": settings.OUTSCRAPER_API_KEY},
                )
                resp.raise_for_status()
                data = resp.json()
                raw_results = data.get("data", [[]])[0]
        except Exception:
            logger.exception("Outscraper API call failed — falling back to mock data.")
    else:
        logger.warning("OUTSCRAPER_API_KEY not set — using mock data for testing.")
        raw_results = [
            {
                "name": "Mock Gym NYC", "site": "http://mockgym.com",
                "phone": "+1-555-0001", "type": "gym",
                "full_address": "123 Main St, New York, NY",
                "rating": 4.2, "reviews": 85, "place_id": "mock_place_001",
            },
            {
                "name": "No-Site Barbershop", "site": "",
                "phone": "+1-555-0002", "type": "barber_shop",
                "full_address": "456 Broadway, New York, NY",
                "rating": 3.8, "reviews": 24, "place_id": "mock_place_002",
            },
            {
                "name": "Slow Pages Dental", "site": "slowpages.dental.example.com",
                "phone": "+1-555-0003", "type": "dentist",
                "full_address": "789 5th Ave, New York, NY",
                "rating": 4.5, "reviews": 112, "place_id": "mock_place_003",
            },
        ]

    leads: list[dict[str, Any]] = []
    for item in raw_results:
        business_name: str = item.get("name", "").strip()
        website_raw: str = item.get("site", "") or ""
        phone: str = item.get("phone", "") or ""

        if not business_name:
            continue

        if website_raw.strip():
            website_url = _clean_url(website_raw.strip())
            status = "10_Raw_Scraped"
        else:
            website_url = None
            status = "20_Audit_Passed"
            logger.info(f"Lead '{business_name}' has no website — fast-tracked to 20_Audit_Passed.")

        # Rating may come as a float or string
        raw_rating = item.get("rating")
        try:
            rating = float(raw_rating) if raw_rating is not None else None
        except (TypeError, ValueError):
            rating = None

        raw_reviews = item.get("reviews") or item.get("reviews_count")
        try:
            review_count = int(raw_reviews) if raw_reviews is not None else None
        except (TypeError, ValueError):
            review_count = None

        leads.append({
            "business_name": business_name,
            "website_url": website_url,
            "phone": phone or None,
            "pipeline_status": status,
            "place_id": item.get("place_id") or None,
            "address": item.get("full_address") or item.get("address") or None,
            "business_category": item.get("type") or item.get("subtypes") or None,
            "rating": rating,
            "review_count": review_count,
        })

    inserted = await insert_raw_leads(leads, batch_id=batch_id)
    await update_batch_lead_count(batch_id, inserted)
    logger.info(f"Scraper complete: {len(leads)} processed, {inserted} new leads in batch #{batch_id}.")
    return leads
