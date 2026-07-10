import httpx
from loguru import logger
from typing import Any
from config import settings


async def enrich_lead(domain: str) -> dict[str, str | None]:
    """Query Apollo.io to find a decision-maker email for the given domain."""
    logger.info(f"Enricher: looking up contacts for domain '{domain}'")

    if not settings.APOLLO_API_KEY or settings.APOLLO_API_KEY == "apollo-placeholder":
        logger.warning(f"APOLLO_API_KEY not set — skipping enrichment for '{domain}'.")
        return {"contact_name": None, "contact_email": None}

    target_titles: list[str] = settings.ENRICHER_TARGET_TITLES or ["Owner", "Founder", "CEO", "Director"]

    for title in target_titles:
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                resp = await client.post(
                    "https://api.apollo.io/v1/people/match",
                    json={
                        "api_key": settings.APOLLO_API_KEY,
                        "domain": domain,
                        "title": title,
                        "reveal_personal_emails": False,
                    },
                    headers={"Content-Type": "application/json"},
                )
                resp.raise_for_status()
                data: dict[str, Any] = resp.json()

                person = data.get("person") or {}
                email: str | None = person.get("email")
                name: str | None = (
                    f"{person.get('first_name', '')} {person.get('last_name', '')}".strip() or None
                )

                if email:
                    logger.info(f"Enricher: found contact '{name}' <{email}> at '{domain}'.")
                    return {"contact_name": name, "contact_email": email}

        except httpx.HTTPStatusError as exc:
            logger.warning(
                f"Enricher: Apollo returned {exc.response.status_code} for '{domain}' / '{title}'."
            )
        except Exception:
            logger.exception(f"Enricher: unexpected error for domain '{domain}' / title '{title}'.")

    logger.info(f"Enricher: no contact found for domain '{domain}'.")
    return {"contact_name": None, "contact_email": None}
