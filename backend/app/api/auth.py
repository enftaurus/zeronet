"""
api/auth.py — Authentication router.

POST /sourcelogin      → OAuth exchange, create/find user, set JWT httpOnly cookie
POST /destinationlogin → Same OAuth exchange but links account to existing user_id from cookie
"""

from typing import Optional
from fastapi import APIRouter, Cookie, HTTPException, Response, status
from loguru import logger

from app.core.config import get_settings
from app.core.database import get_db
from app.core.jwt_handler import create_token, verify_token
from app.repositories.google_account_repository import GoogleAccountRepository
from app.repositories.user_repository import UserRepository
from app.schemas import LoginResponse, OAuthCodeRequest, UserOut
from app.services.auth_service import handle_login, handle_destination_login

router = APIRouter(tags=["auth"])

COOKIE_NAME = "driveshift_token"
COOKIE_MAX_AGE = 60 * 60 * 24  # 24 hours


def _set_auth_cookie(response: Response, user_id: str, google_account_id: str) -> None:
    token = create_token(user_id, google_account_id)
    settings = get_settings()
    is_local = settings.db_mode.lower() == "local"
    
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        max_age=COOKIE_MAX_AGE,
        samesite="lax" if is_local else "none",
        secure=not is_local,
    )


@router.post("/sourcelogin", response_model=LoginResponse)
async def source_login(body: OAuthCodeRequest, response: Response) -> LoginResponse:
    """Exchange OAuth code, find/create user, store encrypted tokens, set JWT cookie."""
    db = get_db()
    account_repo = GoogleAccountRepository(db)
    user_repo = UserRepository(db)

    try:
        user_data = await handle_login(body.code, account_repo, user_repo)
    except ValueError as exc:
        logger.warning("source login rejected: {}", str(exc))
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        logger.error("source login failed: {}", str(exc))
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="Google authentication failed")

    _set_auth_cookie(response, user_data["id"], user_data["google_account_id"])
    logger.info("source login OK — {} (user: {})", user_data["email"], user_data["id"])
    return LoginResponse(success=True, user=UserOut(**user_data))


@router.post("/destinationlogin", response_model=LoginResponse)
async def destination_login(
    body: OAuthCodeRequest,
    driveshift_token: Optional[str] = Cookie(None),
) -> LoginResponse:
    """
    Connect the destination Google account.
    Reads user_id from the JWT cookie set during source login,
    so both accounts are linked to the same user.
    """
    if not driveshift_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated — complete source login first")

    session = verify_token(driveshift_token)
    if not session:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired session")

    user_id = session["user_id"]
    source_account_id = session["google_account_id"]

    db = get_db()
    account_repo = GoogleAccountRepository(db)

    try:
        account_data = await handle_destination_login(body.code, user_id, account_repo)
        
        # Save connection between source and destination accounts
        accounts = account_repo.get_all_for_user(user_id)
        dst = next((a for a in accounts if a["google_email"] == account_data["email"]), None)
        if source_account_id and dst and source_account_id != dst["id"]:
            account_repo.add_connection(source_account_id, dst["id"])
    except ValueError as exc:
        logger.warning("destination login rejected: {}", str(exc))
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        logger.error("destination login failed: {}", str(exc))
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="Google authentication failed")

    logger.info("destination login OK — {} (user: {})", account_data["email"], user_id)
    return LoginResponse(success=True, user=UserOut(**account_data))


@router.get("/me", response_model=LoginResponse)
def get_me(driveshift_token: Optional[str] = Cookie(None)) -> LoginResponse:
    """
    Restore session from JWT cookie.
    Called by the frontend on every page load to check if the user is still logged in.
    Returns 401 if cookie is missing or expired.
    """
    if not driveshift_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")

    session = verify_token(driveshift_token)
    if not session:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired session")

    user_id = session["user_id"]
    google_account_id = session["google_account_id"]

    db = get_db()
    user_repo = UserRepository(db)
    account_repo = GoogleAccountRepository(db)

    user = user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")

    # Use the logged in Google account directly for the display email/picture
    source = account_repo.get_by_id(google_account_id) if google_account_id else None

    return LoginResponse(
        success=True,
        user=UserOut(
            id=user_id,
            google_account_id=google_account_id,
            email=source["google_email"] if source else user["email"],
            name=source["google_name"] if source else user["name"],
            picture=source.get("picture_url") if source else user.get("picture_url"),
        ),
    )


@router.post("/logout")
def logout(response: Response):
    """Clear session token cookie."""
    response.delete_cookie(
        key=COOKIE_NAME,
        httponly=True,
        samesite="none",
        secure=True,
    )
    return {"success": True}

