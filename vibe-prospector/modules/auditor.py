import httpx
from openai import AsyncOpenAI
from loguru import logger
from typing import Any
from config import settings

_openai_client: AsyncOpenAI | None = None


def _get_openai() -> AsyncOpenAI:
    global _openai_client
    if _openai_client is None:
        _openai_client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
    return _openai_client


async def _fetch_pagespeed(website_url: str) -> dict[str, int | None]:
    scores: dict[str, int | None] = {"mobile": None, "desktop": None}
    for strategy in ("mobile", "desktop"):
        try:
            params: dict[str, str] = {
                "url": website_url,
                "category": "performance",
                "strategy": strategy,
            }
            if settings.PAGESPEED_API_KEY:
                params["key"] = settings.PAGESPEED_API_KEY

            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.get(
                    "https://www.googleapis.com/pagespeedonline/v5/runPagespeed",
                    params=params,
                )
                resp.raise_for_status()
                data = resp.json()
                score_raw = (
                    data.get("lighthouseResult", {})
                    .get("categories", {})
                    .get("performance", {})
                    .get("score")
                )
                if score_raw is not None:
                    scores[strategy] = int(score_raw * 100)
        except Exception:
            logger.exception(f"PageSpeed API failed for {website_url} ({strategy})")
    return scores


async def _fetch_jina_markdown(website_url: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.get(f"https://r.jina.ai/{website_url}")
            resp.raise_for_status()
            return resp.text[:8000]
    except Exception:
        logger.exception(f"Jina Reader failed for {website_url}")
        return ""


async def _generate_critique(markdown: str, website_url: str) -> str:
    if not markdown:
        return "Could not fetch page content for analysis."
    try:
        client = _get_openai()
        response = await client.chat.completions.create(
            model=settings.OPENAI_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a direct, elite B2B conversion optimization expert. "
                        "Analyze this homepage copy/structure. Provide exactly 2 bullet points "
                        "highlighting critical conversion rate or layout flaws. Keep it punchy, "
                        "specific, and clear of marketing fluff."
                    ),
                },
                {
                    "role": "user",
                    "content": f"Website: {website_url}\n\n---\n\n{markdown}",
                },
            ],
            max_tokens=settings.OPENAI_MAX_TOKENS,
        )
        return response.choices[0].message.content or ""
    except Exception:
        logger.exception(f"OpenAI critique failed for {website_url}")
        return "AI critique unavailable."


async def audit_website(website_url: str) -> dict[str, Any]:
    logger.info(f"Auditor: starting audit for {website_url}")

    # Reload thresholds fresh each call (picks up dashboard changes on next cycle)
    from config import reload_settings
    fresh = reload_settings()
    pass_threshold = fresh.AUDIT_MOBILE_PASS_THRESHOLD
    discard_threshold = fresh.AUDIT_MOBILE_DISCARD_THRESHOLD

    scores = await _fetch_pagespeed(website_url)
    mobile_score: int | None = scores["mobile"]
    desktop_score: int | None = scores["desktop"]

    if mobile_score is None:
        logger.warning(f"Audit INCONCLUSIVE for {website_url} — PageSpeed returned no score.")
        return {
            "passed_audit": None,
            "mobile_score": None,
            "desktop_score": desktop_score,
            "critique": None,
        }

    if mobile_score >= discard_threshold:
        logger.info(f"Audit FAILED for {website_url} — mobile score {mobile_score} >= {discard_threshold} (site is fast).")
        return {
            "passed_audit": False,
            "mobile_score": mobile_score,
            "desktop_score": desktop_score,
            "critique": None,
        }

    if mobile_score >= pass_threshold:
        logger.info(f"Audit BORDERLINE for {website_url} — mobile score {mobile_score} ({pass_threshold}-{discard_threshold - 1}). Discarding.")
        return {
            "passed_audit": False,
            "mobile_score": mobile_score,
            "desktop_score": desktop_score,
            "critique": None,
        }

    markdown = await _fetch_jina_markdown(website_url)
    critique = await _generate_critique(markdown, website_url)

    logger.info(f"Audit PASSED for {website_url} — mobile score {mobile_score}.")
    return {
        "passed_audit": True,
        "mobile_score": mobile_score,
        "desktop_score": desktop_score,
        "critique": critique,
    }
