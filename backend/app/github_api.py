import logging
import re
from typing import Dict, Iterable, List, Optional

import requests

GITHUB_API_BASE = "https://api.github.com"
logger = logging.getLogger(__name__)
REPO_NAME_PATTERN = re.compile(r"^[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)?$")


class GitHubAPIError(Exception):
    def __init__(self, status_code: int, detail: str, *, title: Optional[str] = None, hint: Optional[str] = None):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        self.title = title or "GitHub API error"
        self.hint = hint

    def as_dict(self) -> Dict[str, object]:
        payload: Dict[str, object] = {
            "title": self.title,
            "message": self.detail,
            "status_code": self.status_code,
        }
        if self.hint:
            payload["hint"] = self.hint
        return payload


def _build_headers(access_token: str) -> Dict[str, str]:
    return {
        "Authorization": f"token {access_token}",
        "Accept": "application/vnd.github.v3+json",
    }


def _get_error_detail(response: requests.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        payload = None

    if isinstance(payload, dict):
        message = payload.get("message")
        errors = payload.get("errors")
        if isinstance(errors, list) and errors:
            return f"{message}: {errors[0]}"
        if message:
            return message

    text = response.text.strip()
    return text or "GitHub API request failed"


def _request_github(
    method: str,
    endpoint: str,
    access_token: str,
    *,
    expected_statuses: Iterable[int],
    json: Dict | None = None,
) -> Dict | List:
    try:
        response = requests.request(
            method,
            f"{GITHUB_API_BASE}{endpoint}",
            headers=_build_headers(access_token),
            json=json,
            timeout=15,
        )
    except requests.RequestException as exc:
        raise GitHubAPIError(
            502,
            f"GitHub request failed: {exc}",
            title="GitHub connection failed",
            hint="Check your internet connection and try again."
        ) from exc

    if response.status_code not in set(expected_statuses):
        raise GitHubAPIError(response.status_code, _get_error_detail(response))

    try:
        return response.json()
    except ValueError as exc:
        raise GitHubAPIError(
            502,
            "GitHub returned an invalid JSON response",
            title="Invalid GitHub response",
            hint="Try the request again in a moment."
        ) from exc


def _raise_repo_error(action: str, repo_path: str, exc: GitHubAPIError) -> None:
    if exc.status_code == 404:
        raise GitHubAPIError(
            404,
            f"The repository '{repo_path}' was not found or your GitHub account cannot access it.",
            title="Repository not found",
            hint="Check the repository name. If it belongs to another account, use the full owner/repo format."
        ) from exc

    if exc.status_code == 403:
        raise GitHubAPIError(
            403,
            f"GitHub denied permission to {action.lower()} for '{repo_path}'.",
            title="Access denied",
            hint="Make sure your GitHub account has access to this repository and the required OAuth scopes."
        ) from exc

    if exc.status_code == 410 and action == "Create Issue":
        raise GitHubAPIError(
            410,
            f"Issues are disabled for '{repo_path}', so a new issue cannot be created.",
            title="Issues are disabled",
            hint="Enable issues in the repository settings or choose a different repository."
        ) from exc

    if exc.status_code == 409 and action == "Fetch Commits":
        raise GitHubAPIError(
            409,
            f"'{repo_path}' does not have any commits yet.",
            title="No commits available",
            hint="Create an initial commit in the repository and try again."
        ) from exc

    if exc.status_code == 422 and action == "Create Issue":
        raise GitHubAPIError(
            422,
            f"GitHub could not create the issue in '{repo_path}'. {exc.detail}",
            title="Issue validation failed",
            hint="Check the issue title and repository permissions, then try again."
        ) from exc

    if exc.status_code == 422 and action == "Create Pull Request":
        if "No commits between" in exc.detail:
            raise GitHubAPIError(
                422,
                f"There are no new commits to merge from '{repo_path}'. GitHub cannot create a pull request because the head branch does not contain changes ahead of the base branch.",
                title="No changes to merge",
                hint="Push commits to the head branch first, or choose a different head/base branch combination."
            ) from exc

        if "A pull request already exists" in exc.detail:
            raise GitHubAPIError(
                422,
                f"A pull request already exists for this branch combination in '{repo_path}'.",
                title="Pull request already exists",
                hint="Open the existing pull request on GitHub or choose a different head/base branch combination."
            ) from exc

        raise GitHubAPIError(
            422,
            f"GitHub could not create the pull request in '{repo_path}'. {exc.detail}",
            title="Pull request validation failed",
            hint="Check the base branch, head branch, title, and whether a pull request already exists for this branch pair."
        ) from exc

    raise GitHubAPIError(
        exc.status_code,
        f"{action} failed for '{repo_path}'. {exc.detail}",
        title=f"{action} failed",
        hint="Review the repository name and GitHub response, then try again."
    ) from exc


def _resolve_repo(access_token: str, repo: str) -> str:
    normalized_repo = repo.strip().strip("/")
    if not normalized_repo:
        raise GitHubAPIError(
            400,
            "Repository name is required.",
            title="Repository name missing",
            hint="Enter a repository as repo or owner/repo."
        )

    if not REPO_NAME_PATTERN.fullmatch(normalized_repo):
        raise GitHubAPIError(
            400,
            f"'{repo}' is not a valid repository value.",
            title="Invalid repository format",
            hint="Use repo or owner/repo and avoid extra slashes or spaces."
        )

    if "/" in normalized_repo:
        return normalized_repo

    user = _request_github("GET", "/user", access_token, expected_statuses=(200,))
    login = user.get("login")
    if not login:
        raise GitHubAPIError(
            502,
            "GitHub did not return the authenticated user login.",
            title="Authentication lookup failed",
            hint="Sign out and connect GitHub again."
        )

    return f"{login}/{normalized_repo}"


def get_user_repos(access_token: str) -> List[Dict]:
    try:
        repos = _request_github("GET", "/user/repos", access_token, expected_statuses=(200,))
    except GitHubAPIError as exc:
        if exc.status_code == 401:
            raise GitHubAPIError(
                401,
                "Your GitHub session is no longer valid.",
                title="Authentication expired",
                hint="Reconnect your GitHub account and try again."
            ) from exc
        raise GitHubAPIError(
            exc.status_code,
            f"Fetching repositories failed. {exc.detail}",
            title="Could not fetch repositories",
            hint="Try again after reconnecting GitHub."
        ) from exc
    return repos if isinstance(repos, list) else []


def create_issue(access_token: str, repo: str, title: str, body: str) -> Dict:
    repo_path = _resolve_repo(access_token, repo)
    if not title.strip():
        raise GitHubAPIError(
            400,
            "Issue title is required.",
            title="Issue title missing",
            hint="Enter a short title before creating the issue."
        )

    logger.info("Creating GitHub issue in repo '%s'", repo_path)
    try:
        issue = _request_github(
            "POST",
            f"/repos/{repo_path}/issues",
            access_token,
            expected_statuses=(201,),
            json={"title": title.strip(), "body": body.strip()},
        )
    except GitHubAPIError as exc:
        _raise_repo_error("Create Issue", repo_path, exc)
    return issue if isinstance(issue, dict) else {}


def create_pull_request(
    access_token: str,
    repo: str,
    title: str,
    body: str,
    head: str,
    base: str,
    draft: bool = False,
) -> Dict:
    repo_path = _resolve_repo(access_token, repo)

    if not title.strip():
        raise GitHubAPIError(
            400,
            "Pull request title is required.",
            title="Pull request title missing",
            hint="Enter a short title before creating the pull request."
        )

    normalized_head = head.strip()
    normalized_base = base.strip()

    if not normalized_head:
        raise GitHubAPIError(
            400,
            "Head branch is required.",
            title="Head branch missing",
            hint="Enter the branch that contains your changes."
        )

    if not normalized_base:
        raise GitHubAPIError(
            400,
            "Base branch is required.",
            title="Base branch missing",
            hint="Enter the target branch you want to merge into."
        )

    if normalized_head == normalized_base:
        raise GitHubAPIError(
            400,
            "Head and base branches must be different to create a pull request.",
            title="Invalid branch selection",
            hint="Choose a source branch and a different target branch."
        )

    logger.info(
        "Creating GitHub pull request in repo '%s' from head '%s' into base '%s'",
        repo_path,
        normalized_head,
        normalized_base,
    )

    try:
        pull_request = _request_github(
            "POST",
            f"/repos/{repo_path}/pulls",
            access_token,
            expected_statuses=(201,),
            json={
                "title": title.strip(),
                "body": body.strip(),
                "head": normalized_head,
                "base": normalized_base,
                "draft": draft,
            },
        )
    except GitHubAPIError as exc:
        _raise_repo_error("Create Pull Request", repo_path, exc)

    return pull_request if isinstance(pull_request, dict) else {}


def list_issues(access_token: str, repo: str) -> List[Dict]:
    repo_path = _resolve_repo(access_token, repo)
    logger.info("Listing GitHub issues for repo '%s'", repo_path)
    try:
        issues = _request_github(
            "GET",
            f"/repos/{repo_path}/issues",
            access_token,
            expected_statuses=(200,),
        )
    except GitHubAPIError as exc:
        _raise_repo_error("List Issues", repo_path, exc)
    return issues if isinstance(issues, list) else []


def get_commits(access_token: str, repo: str) -> List[Dict]:
    repo_path = _resolve_repo(access_token, repo)
    logger.info("Fetching GitHub commits for repo '%s'", repo_path)
    try:
        commits = _request_github(
            "GET",
            f"/repos/{repo_path}/commits",
            access_token,
            expected_statuses=(200,),
        )
    except GitHubAPIError as exc:
        _raise_repo_error("Fetch Commits", repo_path, exc)
    return commits if isinstance(commits, list) else []
