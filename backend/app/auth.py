import os
from urllib.parse import urlencode

import requests
from dotenv import load_dotenv
from fastapi import HTTPException, Request

load_dotenv()


def _error_detail(title: str, message: str, hint: str | None = None) -> dict:
    detail = {
        "title": title,
        "message": message,
    }
    if hint:
        detail["hint"] = hint
    return detail


def _get_required_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value or value.startswith("your_"):
        raise HTTPException(
            status_code=500,
            detail=_error_detail(
                "Server configuration missing",
                f"{name} is not configured.",
                "Update backend/.env with your GitHub OAuth app credentials."
            ),
        )
    return value


def get_current_user(request: Request) -> dict:
    token = request.headers.get("Authorization", "").strip()
    if not token:
        raise HTTPException(
            status_code=401,
            detail=_error_detail(
                "Authorization required",
                "No Authorization header was provided.",
                "Log in with GitHub first, then retry the request."
            ),
        )

    if not token.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail=_error_detail(
                "Invalid authorization format",
                "Authorization header must use the Bearer token format.",
                "Send the token as: Authorization: Bearer <github_token>."
            ),
        )

    access_token = token.replace("Bearer ", "", 1).strip()
    if not access_token:
        raise HTTPException(
            status_code=401,
            detail=_error_detail(
                "Missing access token",
                "Bearer token is empty.",
                "Reconnect GitHub and try again."
            ),
        )

    return {"access_token": access_token}


def get_github_oauth_url() -> str:
    params = urlencode(
        {
            "client_id": _get_required_env("GITHUB_CLIENT_ID"),
            "redirect_uri": _get_required_env("OAUTH_REDIRECT_URI"),
            "scope": "repo user",
        }
    )
    return f"https://github.com/login/oauth/authorize?{params}"


def exchange_code_for_token(code: str) -> dict:
    data = {
        "client_id": _get_required_env("GITHUB_CLIENT_ID"),
        "client_secret": _get_required_env("GITHUB_CLIENT_SECRET"),
        "code": code,
        "redirect_uri": _get_required_env("OAUTH_REDIRECT_URI"),
    }

    try:
        response = requests.post(
            "https://github.com/login/oauth/access_token",
            data=data,
            headers={"Accept": "application/json"},
            timeout=15,
        )
    except requests.RequestException as exc:
        raise HTTPException(
            status_code=502,
            detail=_error_detail(
                "GitHub token exchange failed",
                f"Unable to exchange the GitHub authorization code. {exc}",
                "Try the GitHub login flow again."
            ),
        ) from exc

    try:
        token_data = response.json()
    except ValueError as exc:
        raise HTTPException(
            status_code=502,
            detail=_error_detail(
                "Invalid GitHub response",
                "GitHub returned an invalid token response.",
                "Try the GitHub login flow again."
            ),
        ) from exc

    if response.status_code == 200 and token_data.get("access_token"):
        return token_data

    detail = token_data.get("error_description") or token_data.get("error") or "Failed to exchange code"
    raise HTTPException(
        status_code=400,
        detail=_error_detail(
            "GitHub authentication failed",
            detail,
            "Retry login and confirm your OAuth app callback URL is correct."
        ),
    )
