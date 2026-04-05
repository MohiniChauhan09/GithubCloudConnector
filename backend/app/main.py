import os
from urllib.parse import urlencode

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from .auth import get_current_user, get_github_oauth_url, exchange_code_for_token
from .github_api import GitHubAPIError, get_user_repos, create_issue, list_issues, get_commits, create_pull_request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, constr
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.exceptions import RequestValidationError

load_dotenv()

app = FastAPI(title="GitHub Connector", description="A simple GitHub cloud connector with OAuth authentication")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")


def _format_http_exception_detail(detail: object) -> str:
    if isinstance(detail, dict):
        return str(detail.get("message") or detail.get("title") or "Request failed")
    return str(detail)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError):
    first_error = exc.errors()[0] if exc.errors() else {}
    location = " -> ".join(str(part) for part in first_error.get("loc", [])[1:])
    message = first_error.get("msg", "Invalid request input.")

    return JSONResponse(
        status_code=422,
        content={
            "detail": {
                "title": "Invalid request input",
                "message": message,
                "hint": f"Check the '{location or 'request'}' field and try again.",
                "status_code": 422,
            }
        },
    )

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "GitHub Connector API"}

@app.get("/auth/login")
def login():
    return {"url": get_github_oauth_url()}

@app.get("/auth/callback")
def auth_callback(code: str):
    try:
        token_data = exchange_code_for_token(code)
        access_token = token_data.get("access_token")
        if not access_token:
            raise HTTPException(
                status_code=400,
                detail={
                    "title": "GitHub authentication failed",
                    "message": "GitHub did not return an access token.",
                    "hint": "Retry login and confirm the OAuth app is configured correctly."
                }
            )
        redirect_query = urlencode({"access_token": access_token})
    except HTTPException as exc:
        redirect_query = urlencode({"auth_error": _format_http_exception_detail(exc.detail)})

    return RedirectResponse(url=f"{FRONTEND_URL}/?{redirect_query}", status_code=302)

@app.get("/repos")
async def get_repos(user: dict = Depends(get_current_user)):
    try:
        repos = get_user_repos(user["access_token"])
        return {"repos": repos}
    except GitHubAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.as_dict()) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail={
                "title": "Unexpected server error",
                "message": "An unexpected error occurred while fetching repositories.",
                "hint": "Try again in a moment."
            }
        ) from exc

class CreateIssueRequest(BaseModel):
    repo: constr(strip_whitespace=True, min_length=1)
    title: constr(strip_whitespace=True, min_length=1)
    body: str = ""


class CreatePullRequestRequest(BaseModel):
    repo: constr(strip_whitespace=True, min_length=1)
    title: constr(strip_whitespace=True, min_length=1)
    body: str = ""
    head: constr(strip_whitespace=True, min_length=1)
    base: constr(strip_whitespace=True, min_length=1)
    draft: bool = False

@app.post("/issues")
async def create_issue_endpoint(request: CreateIssueRequest, user: dict = Depends(get_current_user)):
    try:
        issue = create_issue(user["access_token"], request.repo, request.title, request.body)
        return issue
    except GitHubAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.as_dict()) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail={
                "title": "Unexpected server error",
                "message": "An unexpected error occurred while creating the issue.",
                "hint": "Try again in a moment."
            }
        ) from exc


@app.post("/pull-requests")
async def create_pull_request_endpoint(request: CreatePullRequestRequest, user: dict = Depends(get_current_user)):
    try:
        pull_request = create_pull_request(
            user["access_token"],
            request.repo,
            request.title,
            request.body,
            request.head,
            request.base,
            request.draft,
        )
        return pull_request
    except GitHubAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.as_dict()) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail={
                "title": "Unexpected server error",
                "message": "An unexpected error occurred while creating the pull request.",
                "hint": "Try again in a moment."
            }
        ) from exc

@app.get("/issues/{repo:path}")
async def list_issues_endpoint(repo: str, user: dict = Depends(get_current_user)):
    try:
        issues = list_issues(user["access_token"], repo)
        return {"issues": issues}
    except GitHubAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.as_dict()) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail={
                "title": "Unexpected server error",
                "message": "An unexpected error occurred while listing issues.",
                "hint": "Try again in a moment."
            }
        ) from exc

@app.get("/commits/{repo:path}")
async def get_commits_endpoint(repo: str, user: dict = Depends(get_current_user)):
    try:
        commits = get_commits(user["access_token"], repo)
        return {"commits": commits}
    except GitHubAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.as_dict()) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail={
                "title": "Unexpected server error",
                "message": "An unexpected error occurred while fetching commits.",
                "hint": "Try again in a moment."
            }
        ) from exc
