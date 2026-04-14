# Routes module
from .auth import router as auth_router
from .campaigns import router as campaigns_router
from .stores import router as stores_router
from .admin import router as admin_router
from .pricing import router as pricing_router
from .forecast import router as forecast_router

__all__ = [
    'auth_router',
    'campaigns_router', 
    'stores_router',
    'admin_router',
    'pricing_router',
    'forecast_router'
]
