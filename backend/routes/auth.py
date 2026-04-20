"""
Authentication routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from datetime import datetime, timezone, timedelta
import uuid

from core.database import db
from core.auth import (
    hash_password, verify_password, create_access_token, 
    get_current_user, security
)
from models.base import (
    UserCreate, UserLogin, UserResponse, TokenResponse,
    PasswordResetRequest, PasswordResetConfirm, ADMIN_EMAILS
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse)
async def register(user: UserCreate):
    existing = await db.users.find_one({"email": user.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = str(uuid.uuid4())
    user_role = "admin" if user.email.lower() in [e.lower() for e in ADMIN_EMAILS] else "read"
    
    user_doc = {
        "id": user_id,
        "email": user.email,
        "name": user.name,
        "password_hash": hash_password(user.password),
        "role": user_role,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    
    token = create_access_token(user_id)
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user_id, 
            email=user.email, 
            name=user.name, 
            created_at=user_doc["created_at"], 
            role=user_role
        )
    )


@router.post("/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    user_role = user.get("role", "read")
    if credentials.email.lower() in [e.lower() for e in ADMIN_EMAILS] and user_role != "admin":
        user_role = "admin"
        await db.users.update_one({"id": user["id"]}, {"$set": {"role": "admin"}})
    
    token = create_access_token(user["id"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user["id"], 
            email=user["email"], 
            name=user["name"], 
            created_at=user["created_at"], 
            role=user_role
        )
    )


@router.get("/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    user_role = user.get("role", "read")
    if user["email"].lower() in [e.lower() for e in ADMIN_EMAILS] and user_role != "admin":
        user_role = "admin"
        await db.users.update_one({"id": user["id"]}, {"$set": {"role": "admin"}})
    return UserResponse(
        id=user["id"], 
        email=user["email"], 
        name=user["name"], 
        created_at=user["created_at"], 
        role=user_role
    )


@router.post("/password-reset/request")
async def request_password_reset(request: PasswordResetRequest):
    """Request a password reset - generates a token"""
    user = await db.users.find_one({"email": request.email}, {"_id": 0})
    if not user:
        return {"message": "Wenn die E-Mail existiert, wurde ein Reset-Link gesendet"}
    
    reset_token = str(uuid.uuid4())
    expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    
    await db.password_resets.delete_many({"email": request.email})
    await db.password_resets.insert_one({
        "email": request.email,
        "token": reset_token,
        "expires_at": expires_at.isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    return {
        "message": "Reset-Link wurde generiert",
        "reset_token": reset_token,
        "expires_in": "1 hour"
    }


@router.post("/password-reset/confirm")
async def confirm_password_reset(request: PasswordResetConfirm):
    """Confirm password reset with token"""
    reset_doc = await db.password_resets.find_one({"token": request.token})
    if not reset_doc:
        raise HTTPException(status_code=400, detail="Ungültiger oder abgelaufener Token")
    
    expires_at = datetime.fromisoformat(
        reset_doc["expires_at"].replace('Z', '+00:00') if 'Z' in reset_doc["expires_at"] else reset_doc["expires_at"]
    )
    if datetime.now(timezone.utc) > expires_at:
        await db.password_resets.delete_one({"token": request.token})
        raise HTTPException(status_code=400, detail="Token ist abgelaufen")
    
    new_hash = hash_password(request.new_password)
    result = await db.users.update_one(
        {"email": reset_doc["email"]},
        {"$set": {"password_hash": new_hash}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Benutzer nicht gefunden")
    
    await db.password_resets.delete_one({"token": request.token})
    
    return {"message": "Passwort wurde erfolgreich geändert"}


@router.get("/password-reset/verify/{token}")
async def verify_reset_token(token: str):
    """Verify if a reset token is valid"""
    reset_doc = await db.password_resets.find_one({"token": token})
    if not reset_doc:
        raise HTTPException(status_code=400, detail="Ungültiger Token")
    
    expires_at = datetime.fromisoformat(
        reset_doc["expires_at"].replace('Z', '+00:00') if 'Z' in reset_doc["expires_at"] else reset_doc["expires_at"]
    )
    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=400, detail="Token ist abgelaufen")
    
    return {"valid": True, "email": reset_doc["email"]}
