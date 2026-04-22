"""
Routes package for DOOH Planning Tool
"""
from .auth import router as auth_router
from .countries import router as countries_router
from .stores import router as stores_router
from .customers import router as customers_router
from .networks import router as networks_router
from .cpm import router as cpm_router
from .currencies import router as currencies_router
from .surcharges import router as surcharges_router
from .seasons import router as seasons_router
from .loops import router as loops_router
from .campaigns import router as campaigns_router
from .line_items import router as line_items_router
from .pricing import router as pricing_router
from .imports import router as imports_router
from .exports import router as exports_router
from .salesforce import router as salesforce_router
from .forecast import router as forecast_router
from .stats import router as stats_router
from .admin import router as admin_router
from .screen_packages import router as screen_packages_router
from .holidays import router as holidays_router

__all__ = [
    'auth_router',
    'countries_router',
    'stores_router',
    'customers_router',
    'networks_router',
    'cpm_router',
    'currencies_router',
    'surcharges_router',
    'seasons_router',
    'loops_router',
    'campaigns_router',
    'line_items_router',
    'pricing_router',
    'imports_router',
    'exports_router',
    'salesforce_router',
    'forecast_router',
    'stats_router',
    'admin_router',
    'screen_packages_router',
    'holidays_router',
]
