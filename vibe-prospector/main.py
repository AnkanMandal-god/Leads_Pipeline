import asyncio
import sys
import time
from datetime import datetime, timezone
from urllib.parse import urlparse

from loguru import logger

from config import settings, reload_settings, clear_trigger_scrape, write_runtime
from database import close_pool, get_leads_by_status, init_db, update_lead_data
from modules.auditor import audit_website
from modules.enricher import enrich_lead
from modules.scraper import fetch_and_parse_maps

logger.remove()
logger.add(
    sys.stdout,
    colorize=True,
    format="<green>{time:YYYY-MM-DD HH:mm:ss}</green> | <level>{level: <8}</level> | <cyan>{name}</cyan> - <level>{message}</level>",
    level="DEBUG",
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _extract_domain(url: str) -> str:
    try:
        parsed = urlparse(url)
        return parsed.netloc or url
    except Exception:
        return url


def _is_india_lead(lead: dict) -> bool:
    """Detect India leads by address or phone prefix."""
    address: str = (lead.get("address") or "").lower()
    phone: str = (lead.get("phone") or "")
    return "india" in address or phone.startswith("+91")


async def _route_enriched(lead_id: int, name: str, lead: dict, result: dict) -> None:
    """
    Shared post-enrichment routing used by both the no-website and has-website paths.

    Rules:
      - India lead with a known phone number  → 30_Ready_for_Outreach (no email needed)
      - International lead with email found   → 30_Ready_for_Outreach
      - International lead with no email      → 00_Discarded
    """
    if _is_india_lead(lead) and lead.get("phone"):
        await update_lead_data(lead_id, {
            "pipeline_status": "30_Ready_for_Outreach",
            "contact_name": result.get("contact_name"),
            "contact_email": result.get("contact_email"),
        })
        logger.info(f"Lead '{name}' → 30_Ready_for_Outreach (India lead, phone on file)")
    elif result.get("contact_email"):
        await update_lead_data(lead_id, {
            "pipeline_status": "30_Ready_for_Outreach",
            "contact_name": result["contact_name"],
            "contact_email": result["contact_email"],
        })
        logger.info(f"Lead '{name}' → 30_Ready_for_Outreach ({result['contact_email']})")
    else:
        await update_lead_data(lead_id, {"pipeline_status": "00_Discarded"})
        logger.info(f"Lead '{name}' → 00_Discarded (international, no email found)")


async def process_audits(semaphore: asyncio.Semaphore) -> None:
    leads = await get_leads_by_status("10_Raw_Scraped")
    if not leads:
        logger.info("Auditor: no leads pending audit.")
        return

    logger.info(f"Auditor: processing {len(leads)} leads.")

    async def audit_one(lead: dict) -> None:
        lead_id: int = lead["id"]
        name: str = lead["business_name"]
        url: str = lead["website_url"]

        async with semaphore:
            try:
                result = await audit_website(url)

                if result["passed_audit"] is True:
                    # Slow / structurally poor site → send to enricher
                    await update_lead_data(lead_id, {
                        "pipeline_status": "20_Audit_Passed",
                        "mobile_speed_score": result["mobile_score"],
                        "desktop_speed_score": result["desktop_score"],
                        "ai_ux_critique": result["critique"],
                    })
                    logger.info(f"Lead '{name}' → 20_Audit_Passed (mobile: {result['mobile_score']})")

                elif result["passed_audit"] is None:
                    # PageSpeed inconclusive → manual review
                    await update_lead_data(lead_id, {
                        "pipeline_status": "99_Manual_Review",
                        "mobile_speed_score": result["mobile_score"],
                        "desktop_speed_score": result["desktop_score"],
                    })
                    logger.info(f"Lead '{name}' → 99_Manual_Review (PageSpeed inconclusive)")

                else:
                    # Site is fast / good structure → manual review (not a discard)
                    await update_lead_data(lead_id, {
                        "pipeline_status": "99_Manual_Review",
                        "mobile_speed_score": result["mobile_score"],
                        "desktop_speed_score": result["desktop_score"],
                    })
                    logger.info(
                        f"Lead '{name}' → 99_Manual_Review "
                        f"(site is fast/well-structured, mobile: {result['mobile_score']})"
                    )

            except Exception:
                logger.exception(f"Audit failed for lead '{name}' (ID {lead_id}) — marking 99_Manual_Review.")
                await update_lead_data(lead_id, {"pipeline_status": "99_Manual_Review"})

    await asyncio.gather(*[audit_one(lead) for lead in leads])


async def process_enrichments() -> None:
    leads = await get_leads_by_status("20_Audit_Passed")
    if not leads:
        logger.info("Enricher: no leads pending enrichment.")
        return

    logger.info(f"Enricher: processing {len(leads)} leads.")

    for lead in leads:
        lead_id: int = lead["id"]
        name: str = lead["business_name"]
        url: str | None = lead.get("website_url")

        try:
            # India leads with a phone number skip Apollo entirely
            if _is_india_lead(lead) and lead.get("phone"):
                logger.info(f"Lead '{name}' is an India lead with phone — skipping Apollo lookup.")
                await _route_enriched(lead_id, name, lead, {"contact_name": None, "contact_email": None})
                continue

            domain = _extract_domain(url) if url else name
            result = await enrich_lead(domain)
            await _route_enriched(lead_id, name, lead, result)

        except Exception:
            logger.exception(f"Enrichment failed for lead '{name}' (ID {lead_id}) — marking 99_Manual_Review.")
            await update_lead_data(lead_id, {"pipeline_status": "99_Manual_Review"})


async def run_initial_scrape() -> None:
    """Run a seed scrape on startup if no leads exist yet."""
    fresh = reload_settings()
    from database import get_pool
    pool = await get_pool()
    async with pool.acquire() as conn:
        count = await conn.fetchval("SELECT COUNT(*) FROM leads")

    if count == 0:
        logger.info("No leads found — running initial seed scrape...")
        write_runtime(scraper_running=True, last_scrape_at=_now_iso())
        try:
            await fetch_and_parse_maps(
                query=fresh.SCRAPER_QUERY,
                location=fresh.SCRAPER_LOCATION,
                limit=fresh.SCRAPER_LIMIT,
            )
        finally:
            write_runtime(scraper_running=False)
    else:
        logger.info(f"Found {count} existing leads — skipping seed scrape.")


async def main() -> None:
    logger.info("=== Vibe Prospector Pipeline Starting ===")
    logger.info(
        f"Config: DB={settings.DB_HOST}:{settings.DB_PORT}/{settings.DB_NAME} | "
        f"OpenAI={'set' if settings.OPENAI_API_KEY != 'sk-placeholder' else 'PLACEHOLDER'} | "
        f"Apollo={'set' if settings.APOLLO_API_KEY != 'apollo-placeholder' else 'PLACEHOLDER'} | "
        f"Apify={'set' if settings.APIFY_API_TOKEN else 'NOT SET (mock mode)'}"
    )

    await init_db()
    await run_initial_scrape()

    # Per-stage timers — track when each stage last ran (epoch seconds)
    last_scrape_t = 0.0
    last_audit_t = 0.0
    last_enrich_t = 0.0

    try:
        while True:
            fresh = reload_settings()
            semaphore = asyncio.Semaphore(fresh.MAX_AUDIT_CONCURRENCY)
            now = time.monotonic()

            triggered = fresh.TRIGGER_SCRAPE
            scraper_due = (now - last_scrape_t) >= fresh.SCRAPER_INTERVAL_SECONDS
            auditor_due = (now - last_audit_t) >= fresh.AUDITOR_INTERVAL_SECONDS
            enricher_due = (now - last_enrich_t) >= fresh.ENRICHER_INTERVAL_SECONDS

            logger.debug(
                f"Tick | scraper={'TRIGGER' if triggered else ('DUE' if scraper_due else 'wait')} "
                f"| auditor={'DUE' if auditor_due else 'wait'} "
                f"| enricher={'DUE' if enricher_due else 'wait'}"
            )

            # ── Scraper ──────────────────────────────────────────────────
            # An explicit trigger always fires regardless of the enabled toggle.
            if triggered or (fresh.SCRAPER_ENABLED and scraper_due):
                if triggered:
                    logger.info("Trigger flag detected — running scrape now.")
                    clear_trigger_scrape()
                else:
                    logger.info(f"Scraper interval elapsed ({fresh.SCRAPER_INTERVAL_SECONDS}s) — running scrape.")

                last_scrape_t = now
                write_runtime(scraper_running=True, last_scrape_at=_now_iso())
                try:
                    await fetch_and_parse_maps(
                        query=fresh.SCRAPER_QUERY,
                        location=fresh.SCRAPER_LOCATION,
                        limit=fresh.SCRAPER_LIMIT,
                    )
                finally:
                    write_runtime(scraper_running=False)

            # ── Auditor ──────────────────────────────────────────────────
            if fresh.AUDITOR_ENABLED and auditor_due:
                last_audit_t = now
                write_runtime(last_audit_at=_now_iso())
                await process_audits(semaphore)
            elif not fresh.AUDITOR_ENABLED:
                logger.debug("Auditor: disabled — skipping.")

            # ── Enricher ─────────────────────────────────────────────────
            if fresh.ENRICHER_ENABLED and enricher_due:
                last_enrich_t = now
                write_runtime(last_enrich_at=_now_iso())
                await process_enrichments()
            elif not fresh.ENRICHER_ENABLED:
                logger.debug("Enricher: disabled — skipping.")

            await asyncio.sleep(fresh.POLL_INTERVAL_SECONDS)

    except asyncio.CancelledError:
        logger.info("Pipeline loop cancelled.")
    except KeyboardInterrupt:
        logger.info("Interrupted by user.")
    finally:
        write_runtime(scraper_running=False)
        await close_pool()
        logger.info("=== Vibe Prospector Pipeline Stopped ===")


if __name__ == "__main__":
    asyncio.run(main())
