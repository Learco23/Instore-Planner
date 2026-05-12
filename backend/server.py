"""
RM Instore Planner - DOOH Planning Tool
Refactored Server Entry Point

This is the main FastAPI application entry point.
All routes are now organized in separate modules under /routes.
"""
from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

# Core modules
from core.database import client, db

# Import all routers
from routes import (
    auth_router,
    countries_router,
    stores_router,
    customers_router,
    networks_router,
    cpm_router,
    currencies_router,
    surcharges_router,
    seasons_router,
    loops_router,
    campaigns_router,
    line_items_router,
    pricing_router,
    imports_router,
    exports_router,
    salesforce_router,
    forecast_router,
    stats_router,
    admin_router,
    screen_packages_router,
    holidays_router,
)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# Lifespan context manager for startup/shutdown
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("RM Instore Planner starting up...")
    logger.info("MongoDB connection established")
    yield
    # Shutdown
    logger.info("Shutting down...")
    client.close()


# Create FastAPI app
app = FastAPI(
    title="RM Instore Planner API",
    description="DOOH Planning Tool for MediaMarktSaturn",
    version="2.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create main API router with /api prefix
api_router = APIRouter()

# Include all route modules
api_router.include_router(auth_router)
api_router.include_router(countries_router)
api_router.include_router(stores_router)
api_router.include_router(customers_router)
api_router.include_router(networks_router)
api_router.include_router(cpm_router)
api_router.include_router(currencies_router)
api_router.include_router(surcharges_router)
api_router.include_router(seasons_router)
api_router.include_router(loops_router)
api_router.include_router(campaigns_router)
api_router.include_router(line_items_router)
api_router.include_router(pricing_router)
api_router.include_router(imports_router)
api_router.include_router(exports_router)
api_router.include_router(salesforce_router)
api_router.include_router(forecast_router)
api_router.include_router(stats_router)
api_router.include_router(admin_router)
api_router.include_router(screen_packages_router)
api_router.include_router(holidays_router)

# Mount API router
app.include_router(api_router, prefix="/api")


# Health check endpoint
@app.get("/health")
async def health_check():
    return {"status": "healthy", "version": "2.0.0"}


@app.get("/")
async def root():
    return {
        "name": "RM Instore Planner API",
        "version": "2.0.0",
        "description": "DOOH Planning Tool for MediaMarktSaturn",
        "docs": "/docs"
    }


if __name__ == "__main__":
    import uvicorn
    import os
    # Cloud Run uses PORT environment variable
    port = int(os.environ.get("PORT", 8001))
    uvicorn.run(app, host="0.0.0.0", port=port)
