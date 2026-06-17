from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

# SQLite URL needs the aiosqlite driver
_url = settings.DATABASE_URL
if _url.startswith("sqlite:///") and "aiosqlite" not in _url:
    _url = _url.replace("sqlite:///", "sqlite+aiosqlite:///")

engine = create_async_engine(_url, echo=False, future=True)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    pass


async def init_db():
    from app.models import user, conversation  # noqa: F401 – register models
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
