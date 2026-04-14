# Core module - Configuration, Database, Authentication
from .config import settings, CONTACT_CLASSES, get_contact_class
from .database import db, client
from .auth import (
    security, 
    get_current_user, 
    get_admin_user, 
    create_access_token,
    SECRET_KEY,
    ALGORITHM,
    ACCESS_TOKEN_EXPIRE_HOURS,
    ADMIN_PASSWORD
)

__all__ = [
    'settings',
    'CONTACT_CLASSES', 
    'get_contact_class',
    'db',
    'client',
    'security',
    'get_current_user',
    'get_admin_user',
    'create_access_token',
    'SECRET_KEY',
    'ALGORITHM',
    'ACCESS_TOKEN_EXPIRE_HOURS',
    'ADMIN_PASSWORD'
]
