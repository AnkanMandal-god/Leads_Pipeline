import httpx
from loguru import logger
from typing import Any
from config import settings
from database import insert_raw_leads


def _clean_url(url: str) -> str:
    url = url.strip()
    if url and not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url


async def fetch_and_parse_maps(query: str, location: str) -> list[dict[str, Any]]:
    """Fetch leads from Outscraper Google Maps API and ingest into the DB.

    Falls back to a small mock payload when the API key is a placeholder.
    """
    logger.info(f"Scraper: fetching '{query}' in '{location}'")

    raw_results: list[dict[str, Any]] = []

    if settings.OUTSCRAPER_API_KEY and settings.OUTSCRAPER_API_KEY != "outscraper-placeholder":
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.get(
                    "https://api.outscraper.com/maps/search-v3",
                    params={
                        "query": f"{query} {location}",
                        "limit": 20,
                        "async": False,
                        "fields": "name,site,phone",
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
            {"name": "Mock Gym NYC", "site": "http://mockgym.com", "phone": "+1-555-0001"},
            {"name": "No-Site Barbershop", "site": "", "phone": "+1-555-0002"},
            {"name": "Slow Pages Dental", "site": "slowpages.dental.example.com", "phone": "+1-555-0003"},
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

        leads.append({
            "business_name": business_name,
            "website_url": website_url,
            "phone": phone or None,
            "pipeline_status": status,
        })

    await insert_raw_leads(leads)
    logger.info(f"Scraper complete: {len(leads)} leads processed.")
    return leads
