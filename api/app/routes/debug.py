from fastapi import APIRouter

router = APIRouter(tags=["debug"])


@router.get("/debug/boom")
async def boom() -> None:
    raise RuntimeError("errore volontario di test")
