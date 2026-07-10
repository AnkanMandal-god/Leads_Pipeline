import asyncpg
from loguru import logger
from typing import Any
from config import settings

_pool: asyncpg.Pool | None = None


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(
            host=settings.DB_HOST,
            port=settings.DB_PORT,
            database=settings.DB_NAME,
            user=settings.DB_USER,
            password=settings.DB_PASSWORD,
            min_size=2,
            max_size=10,
        )
        logger.info("Database connection pool created.")
    return _pool


async def init_db() -> None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS leads (
                id SERIAL PRIMARY KEY,
                business_name VARCHAR(255) NOT NULL,
                website_url TEXT,
                phone VARCHAR(50),
                pipeline_status VARCHAR(50) NOT NULL DEFAULT '10_Raw_Scraped',
                desktop_speed_score INTEGER,
                mobile_speed_score INTEGER,
                ai_ux_critique TEXT,
                contact_email VARCHAR(255),
                contact_name VARCHAR(255),
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMP NOT NULL DEFAULT NOW()
            );
        """)
        logger.info("Database initialized — 'leads' table ready.")


async def insert_raw_leads(leads_list: list[dict[str, Any]]) -> int:
    pool = await get_pool()
    inserted = 0
    async with pool.acquire() as conn:
        for lead in leads_list:
            result = await conn.execute(
                """
                INSERT INTO leads (business_name, website_url, phone, pipeline_status)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT DO NOTHING
                """,
                lead.get("business_name", ""),
                lead.get("website_url"),
                lead.get("phone"),
                lead.get("pipeline_status", "10_Raw_Scraped"),
            )
            if result == "INSERT 0 1":
                inserted += 1
    logger.info(f"Inserted {inserted} new raw leads (duplicates skipped).")
    return inserted


async def get_leads_by_status(status: str) -> list[dict[str, Any]]:
    pool = await get_pool()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT * FROM leads WHERE pipeline_status = $1", status
        )
    return [dict(row) for row in rows]


async def update_lead_data(lead_id: int, updates: dict[str, Any]) -> None:
    if not updates:
        return
    pool = await get_pool()
    updates["updated_at"] = "NOW()"

    set_clauses = []
    values: list[Any] = []
    idx = 1
    for key, value in updates.items():
        if value == "NOW()":
            set_clauses.append(f"{key} = NOW()")
        else:
            set_clauses.append(f"{key} = ${idx}")
            values.append(value)
            idx += 1

    query = f"UPDATE leads SET {', '.join(set_clauses)} WHERE id = ${idx}"
    values.append(lead_id)

    async with pool.acquire() as conn:
        await conn.execute(query, *values)
    logger.debug(f"Lead ID {lead_id} updated: {list(updates.keys())}")


async def close_pool() -> None:
    global _pool
    if _pool:
        await _pool.close()
        _pool = None
        logger.info("Database pool closed.")
