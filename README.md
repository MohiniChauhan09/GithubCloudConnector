# GitHub Cloud Connector

A full-stack GitHub connector built with FastAPI and React. The project uses GitHub OAuth for authentication and lets users perform GitHub actions from a single dashboard.

## Features
- OAuth 2.0 login with GitHub
- Fetch repositories for the authenticated user
- Create an issue in a repository
- List issues from a repository
- Fetch commits from a repository
- Create a pull request
- Structured error handling for invalid inputs and GitHub API failures

## Tech Stack
- Backend: FastAPI, Python
- Frontend: React
- API integration: GitHub REST API

## Setup Instructions

### Prerequisites
- Python 3.8+
- Node.js 14+
- A GitHub OAuth App

### 1. Create a GitHub OAuth App
1. Go to GitHub `Settings > Developer settings > OAuth Apps`.
2. Click `New OAuth App`.
3. Set:
   - Application name: `GitHub Connector`
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:8000/auth/callback`
4. Save the app and copy the `Client ID` and `Client Secret`.

### 2. Configure Backend Environment Variables
Create `backend/.env` with:

```env
GITHUB_CLIENT_ID=your_client_id
GITHUB_CLIENT_SECRET=your_client_secret
OAUTH_REDIRECT_URI=http://localhost:8000/auth/callback
```

### 3. Install Dependencies

Backend:
```powershell
cd backend
pip install -r requirements.txt
```

Frontend:
```powershell
cd frontend
npm install
```

## How To Run The Project

### Run the Backend
```powershell
cd backend
uvicorn app.main:app --reload
```

The backend runs at `http://localhost:8000`.

### Run the Frontend
Open a second terminal:

```powershell
cd frontend
npm start
```

The frontend runs at `http://localhost:3000`.

### Use the App
1. Open `http://localhost:3000`.
2. Click `Connect GitHub`.
3. Complete GitHub login.
4. Use the dashboard to:
   - fetch repositories
   - list issues
   - create issues
   - fetch commits
   - create pull requests

## API Endpoints

### Authentication
- `GET /auth/login`
  Returns the GitHub OAuth login URL.

- `GET /auth/callback?code=<code>`
  Handles the GitHub OAuth callback and redirects back to the frontend.

### GitHub Actions
- `GET /repos`
  Fetch repositories for the authenticated user.

- `POST /issues`
  Create an issue in a repository.

  Example body:
  ```json
  {
    "repo": "owner/repo",
    "title": "Bug report",
    "body": "Describe the issue here"
  }
  ```

- `GET /issues/{repo}`
  List issues from a repository.

- `GET /commits/{repo}`
  Fetch commits from a repository.

- `POST /pull-requests`
  Create a pull request.

  Example body:
  ```json
  {
    "repo": "owner/repo",
    "title": "Add new feature",
    "body": "This PR adds the new feature",
    "head": "feature-branch",
    "base": "main",
    "draft": false
  }
  ```

## Notes
- Repository input supports both `repo` and `owner/repo` in the UI.
- The frontend automatically scrolls to the Results section after successful actions.
- `.env` should not be committed to GitHub.
