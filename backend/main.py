from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api import ingestion, live_count, signal, simulation

app = FastAPI(title="Thrissur Smart Traffic Advisory API", version="0.1.0")

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "mode": "advisory_prototype"}


app.include_router(signal.router)
app.include_router(simulation.router)
app.include_router(ingestion.router)
app.include_router(live_count.router)
