import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import './App.css';

const API_BASE_URL = 'http://localhost:8000';

const formatDate = (value) => {
  if (!value) {
    return 'Not available';
  }

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));
};

function App() {
  const [token, setToken] = useState(localStorage.getItem('github_token') || '');
  const [errorState, setErrorState] = useState(null);
  const [repos, setRepos] = useState([]);
  const [issues, setIssues] = useState([]);
  const [commits, setCommits] = useState([]);
  const [createdIssue, setCreatedIssue] = useState(null);
  const [createdPullRequest, setCreatedPullRequest] = useState(null);
  const [repoName, setRepoName] = useState('');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueBody, setIssueBody] = useState('');
  const [pullRequestTitle, setPullRequestTitle] = useState('');
  const [pullRequestBody, setPullRequestBody] = useState('');
  const [pullRequestHead, setPullRequestHead] = useState('');
  const [pullRequestBase, setPullRequestBase] = useState('main');
  const [isPullRequestDraft, setIsPullRequestDraft] = useState(false);
  const resultsSectionRef = useRef(null);

  const hasResults =
    repos.length > 0 ||
    issues.length > 0 ||
    commits.length > 0 ||
    Boolean(createdIssue) ||
    Boolean(createdPullRequest);

  const getErrorState = (error, fallbackTitle, fallbackMessage) => {
    const detail = error?.response?.data?.detail;

    if (detail && typeof detail === 'object') {
      return {
        title: detail.title || fallbackTitle,
        message: detail.message || fallbackMessage,
        hint: detail.hint || '',
        statusCode: detail.status_code || error?.response?.status || null
      };
    }

    return {
      title: fallbackTitle,
      message: detail || error?.message || fallbackMessage,
      hint: '',
      statusCode: error?.response?.status || null
    };
  };

  const clearResults = () => {
    setRepos([]);
    setIssues([]);
    setCommits([]);
    setCreatedIssue(null);
    setCreatedPullRequest(null);
    setErrorState(null);
  };

  const requireAuthAndRepo = () => {
    if (!token) {
      setErrorState({
        title: 'GitHub login required',
        message: 'Please log in with GitHub first.',
        hint: 'Use the Connect GitHub button before running repository actions.',
        statusCode: 401
      });
      return false;
    }

    if (!repoName.trim()) {
      setErrorState({
        title: 'Repository name required',
        message: 'Enter a repository name in the format repo or owner/repo.',
        hint: 'Examples: MultiStepForm or octocat/Hello-World.',
        statusCode: 400
      });
      return false;
    }

    return true;
  };

  const handleLogin = async () => {
    try {
      setErrorState(null);
      const response = await axios.get(`${API_BASE_URL}/auth/login`);
      window.location.href = response.data.url;
    } catch (error) {
      console.error('Login failed', error);
      setErrorState(getErrorState(error, 'Login failed', 'Unable to start the GitHub login flow.'));
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('github_token');
    setToken('');
    setRepoName('');
    setIssueTitle('');
    setIssueBody('');
    setPullRequestTitle('');
    setPullRequestBody('');
    setPullRequestHead('');
    setPullRequestBase('main');
    setIsPullRequestDraft(false);
    clearResults();
  };

  const fetchRepos = async () => {
    if (!token) {
      setErrorState({
        title: 'GitHub login required',
        message: 'Please log in with GitHub first.',
        hint: 'Use the Connect GitHub button before fetching repositories.',
        statusCode: 401
      });
      return;
    }

    try {
      setErrorState(null);
      const response = await axios.get(`${API_BASE_URL}/repos`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setRepos(response.data.repos || []);
    } catch (error) {
      console.error('Fetch repos failed', error);
      setErrorState(getErrorState(error, 'Could not fetch repositories', 'Fetching repositories failed.'));
    }
  };

  const createIssue = async () => {
    if (!requireAuthAndRepo()) {
      return;
    }

    if (!issueTitle.trim()) {
      setErrorState({
        title: 'Issue title required',
        message: 'Enter an issue title before creating the issue.',
        hint: 'A short descriptive title is enough to create the issue.',
        statusCode: 400
      });
      return;
    }

    try {
      setErrorState(null);
      const response = await axios.post(`${API_BASE_URL}/issues`, {
        repo: repoName,
        title: issueTitle,
        body: issueBody
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCreatedIssue(response.data);
      setIssueTitle('');
      setIssueBody('');
    } catch (error) {
      console.error('Create issue failed', error);
      setErrorState(getErrorState(error, 'Could not create issue', 'Creating the issue failed.'));
    }
  };

  const createPullRequest = async () => {
    if (!requireAuthAndRepo()) {
      return;
    }

    if (!pullRequestTitle.trim()) {
      setErrorState({
        title: 'Pull request title required',
        message: 'Enter a title before creating the pull request.',
        hint: 'A concise summary of the branch changes works best.',
        statusCode: 400
      });
      return;
    }

    if (!pullRequestHead.trim()) {
      setErrorState({
        title: 'Head branch required',
        message: 'Enter the source branch that contains your changes.',
        hint: 'Example: feature/login-ui or username:feature/login-ui.',
        statusCode: 400
      });
      return;
    }

    if (!pullRequestBase.trim()) {
      setErrorState({
        title: 'Base branch required',
        message: 'Enter the target branch you want to merge into.',
        hint: 'Example: main or develop.',
        statusCode: 400
      });
      return;
    }

    if (pullRequestHead.trim() === pullRequestBase.trim()) {
      setErrorState({
        title: 'Choose different branches',
        message: 'Head and base branches cannot be the same for a pull request.',
        hint: 'Use a feature branch as head and a target branch like main as base.',
        statusCode: 400
      });
      return;
    }

    try {
      setErrorState(null);
      const response = await axios.post(`${API_BASE_URL}/pull-requests`, {
        repo: repoName,
        title: pullRequestTitle,
        body: pullRequestBody,
        head: pullRequestHead,
        base: pullRequestBase,
        draft: isPullRequestDraft
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCreatedPullRequest(response.data);
      setPullRequestTitle('');
      setPullRequestBody('');
      setPullRequestHead('');
      setPullRequestBase('main');
      setIsPullRequestDraft(false);
    } catch (error) {
      console.error('Create pull request failed', error);
      setErrorState(getErrorState(error, 'Could not create pull request', 'Creating the pull request failed.'));
    }
  };

  const listIssues = async () => {
    if (!requireAuthAndRepo()) {
      return;
    }

    try {
      setErrorState(null);
      const response = await axios.get(`${API_BASE_URL}/issues/${repoName}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIssues(response.data.issues || []);
    } catch (error) {
      console.error('List issues failed', error);
      setErrorState(getErrorState(error, 'Could not list issues', 'Listing issues failed.'));
    }
  };

  const fetchCommits = async () => {
    if (!requireAuthAndRepo()) {
      return;
    }

    try {
      setErrorState(null);
      const response = await axios.get(`${API_BASE_URL}/commits/${repoName}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCommits(response.data.commits || []);
    } catch (error) {
      console.error('Fetch commits failed', error);
      setErrorState(getErrorState(error, 'Could not fetch commits', 'Fetching commits failed.'));
    }
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const accessToken = urlParams.get('access_token');
    const authError = urlParams.get('auth_error');

    if (accessToken) {
      setToken(accessToken);
      localStorage.setItem('github_token', accessToken);
      setErrorState(null);
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (authError) {
      setErrorState({
        title: 'GitHub authentication failed',
        message: authError,
        hint: 'Try connecting GitHub again.',
        statusCode: 400
      });
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!hasResults || !resultsSectionRef.current) {
      return;
    }

    resultsSectionRef.current.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }, [hasResults, repos, issues, commits, createdIssue, createdPullRequest]);

  return (
    <div className="app-shell">
      <div className="app-background" />
      {errorState && (
        <div className="feedback-popup" role="alert" aria-live="assertive">
          <div className="feedback-popup-card">
            <div className="feedback-header">
              <strong>{errorState.title}</strong>
              {errorState.statusCode && <span className="status-pill warning">HTTP {errorState.statusCode}</span>}
            </div>
            <p className="feedback-popup-message">{errorState.message}</p>
            {errorState.hint && <p className="feedback-hint">Hint: {errorState.hint}</p>}
            <div className="feedback-popup-actions">
              <button className="ghost-button" onClick={() => setErrorState(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
      <main className="app-layout">
        <section className="hero-panel">
          <div className="hero-copy">
            <span className="eyebrow">GitHub Operations Console</span>
            <h1>Run the four required GitHub actions from one clean workspace.</h1>
            <p>
              Authenticate once, inspect repositories, review issues, create a new issue,
              and browse commit activity without leaving the dashboard.
            </p>
            <div className="hero-badges">
              <span className="hero-badge">4 GitHub actions</span>
              <span className="hero-badge">OAuth secured</span>
              <span className="hero-badge">Live API workflow</span>
            </div>
          </div>
          <div className="hero-status-card">
            <div className="hero-status-top">
              <p className="status-label">Session</p>
              <span className={`connection-chip ${token ? 'online' : 'offline'}`}>
                {token ? 'Active' : 'Waiting'}
              </span>
            </div>
            <div className="hero-status-main">
              <strong>{token ? 'Connected to GitHub' : 'Authentication required'}</strong>
              <p className="hero-status-text">
                {token
                  ? 'OAuth token is available for API requests and all workflow actions are ready to use.'
                  : 'Sign in to unlock repositories, issues, commits, and pull request actions.'}
              </p>
            </div>
            <div className="session-grid">
              <div className="session-item">
                <span className="session-item-label">Authentication</span>
                <strong>OAuth 2.0</strong>
              </div>
              <div className="session-item">
                <span className="session-item-label">Coverage</span>
                <strong>Repos, Issues, Commits, PRs</strong>
              </div>
              <div className="session-item">
                <span className="session-item-label">Status</span>
                <strong>{token ? 'Ready for requests' : 'Login needed'}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="auth-panel">
          <div>
            <h2>Secure access to your GitHub account</h2>
          </div>
          <div className="auth-actions">
            {!token ? (
              <button className="primary-button" onClick={handleLogin}>Connect GitHub</button>
            ) : (
              <>
                <span className="status-pill success">Signed in</span>
                <button className="secondary-button" onClick={handleLogout}>Sign Out</button>
              </>
            )}
          </div>
        </section>

        <section className="workflow-stack">
          <article className="control-card action-section compact-section">
            <div className="action-summary">
              <div className="card-header">
                <h3>Repositories</h3>
              </div>
              <p className="card-description">
                Fetch the repositories available to the authenticated user and review their latest activity.
              </p>
            </div>
            <div className="action-panel single-action-panel">
              <button className="primary-button" onClick={fetchRepos}>Fetch Repositories</button>
            </div>
          </article>

          <article className="control-card action-section compact-section">
            <div className="action-summary">
              <div className="card-header">
                <h3>Target repository</h3>
              </div>
              <p className="card-description">
                Use a repository name like <code>MultiStepForm</code> or a full path like <code>owner/MultiStepForm</code>.
              </p>
            </div>
            <div className="action-panel lookup-panel">
              <div className="field-group">
                <label className="field-label" htmlFor="repoName">Repository</label>
                <input
                  id="repoName"
                  type="text"
                  placeholder="repo or owner/repo"
                  value={repoName}
                  onChange={(event) => setRepoName(event.target.value)}
                />
              </div>
              <div className="button-row horizontal-buttons">
                <button className="secondary-button" onClick={listIssues}>List Issues</button>
                <button className="secondary-button" onClick={fetchCommits}>Fetch Commits</button>
              </div>
            </div>
          </article>

          <article className="control-card action-section">
            <div className="action-summary">
              <div className="card-header">
                <h3>Create issue</h3>
              </div>
              <p className="card-description">
                Submit a new issue to the selected repository with a concise title and optional details.
              </p>
            </div>
            <div className="action-panel form-panel">
              <div className="field-group">
                <label className="field-label" htmlFor="createIssueRepoName">Repository</label>
                <input
                  id="createIssueRepoName"
                  type="text"
                  placeholder="repo or owner/repo"
                  value={repoName}
                  onChange={(event) => setRepoName(event.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="issueTitle">Issue title</label>
                <input
                  id="issueTitle"
                  type="text"
                  placeholder="Add a short, actionable title"
                  value={issueTitle}
                  onChange={(event) => setIssueTitle(event.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="issueBody">Issue details</label>
                <textarea
                  id="issueBody"
                  placeholder="Describe the bug, task, or requested change"
                  value={issueBody}
                  onChange={(event) => setIssueBody(event.target.value)}
                />
              </div>
              <button className="primary-button" onClick={createIssue}>Create Issue</button>
            </div>
          </article>

          <article className="control-card action-section">
            <div className="action-summary">
              <div className="card-header">
                <h3>Create pull request</h3>
              </div>
              <p className="card-description">
                Open a pull request by choosing a repository, source branch, target branch, and summary.
              </p>
            </div>
            <div className="action-panel form-panel">
              <div className="field-group">
                <label className="field-label" htmlFor="pullRequestRepoName">Repository</label>
                <input
                  id="pullRequestRepoName"
                  type="text"
                  placeholder="repo or owner/repo"
                  value={repoName}
                  onChange={(event) => setRepoName(event.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pullRequestTitle">Pull request title</label>
                <input
                  id="pullRequestTitle"
                  type="text"
                  placeholder="Summarize the proposed change"
                  value={pullRequestTitle}
                  onChange={(event) => setPullRequestTitle(event.target.value)}
                />
              </div>
              <div className="dual-field-grid">
                <div className="field-group">
                  <label className="field-label" htmlFor="pullRequestHead">Head branch</label>
                  <input
                    id="pullRequestHead"
                    type="text"
                    placeholder="feature/new-ui"
                    value={pullRequestHead}
                    onChange={(event) => setPullRequestHead(event.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="pullRequestBase">Base branch</label>
                  <input
                    id="pullRequestBase"
                    type="text"
                    placeholder="main"
                    value={pullRequestBase}
                    onChange={(event) => setPullRequestBase(event.target.value)}
                  />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pullRequestBody">Pull request details</label>
                <textarea
                  id="pullRequestBody"
                  placeholder="Explain what changed and what reviewers should focus on"
                  value={pullRequestBody}
                  onChange={(event) => setPullRequestBody(event.target.value)}
                />
              </div>
              <label className="checkbox-row" htmlFor="pullRequestDraft">
                <input
                  id="pullRequestDraft"
                  type="checkbox"
                  checked={isPullRequestDraft}
                  onChange={(event) => setIsPullRequestDraft(event.target.checked)}
                />
                <span>Create as draft pull request</span>
              </label>
              <button className="primary-button" onClick={createPullRequest}>Create Pull Request</button>
            </div>
          </article>
        </section>

        <section className="results-section" ref={resultsSectionRef}>
          <div className="results-header">
            <div>
              <p className="section-kicker">Results</p>
              <h2>Fetched GitHub data</h2>
              <p>Review repositories, issues, commits, and issue creation feedback here.</p>
            </div>
            {hasResults && (
              <button className="ghost-button" onClick={clearResults}>Clear Results</button>
            )}
          </div>

          {!hasResults ? (
            <div className="empty-state">
              <h3>No results yet</h3>
              <p>Run any action above to populate the dashboard with GitHub data.</p>
            </div>
          ) : (
            <div className="results-stack">
              {createdIssue && (
                <section className="result-panel success-panel">
                  <div className="result-title-row">
                    <h3>Issue created successfully</h3>
                    <span className="status-pill success">Open</span>
                  </div>
                  <p className="result-title">{createdIssue.title}</p>
                  <div className="meta-row">
                    <span>#{createdIssue.number}</span>
                    <span>{createdIssue.repository_url ? 'GitHub issue created' : 'Issue submitted'}</span>
                    <span>{formatDate(createdIssue.created_at)}</span>
                  </div>
                  {createdIssue.html_url && (
                    <a className="result-link" href={createdIssue.html_url} target="_blank" rel="noreferrer">
                      Open issue on GitHub
                    </a>
                  )}
                </section>
              )}

              {createdPullRequest && (
                <section className="result-panel success-panel">
                  <div className="result-title-row">
                    <h3>Pull request created successfully</h3>
                    <span className="status-pill success">{createdPullRequest.draft ? 'Draft' : 'Open'}</span>
                  </div>
                  <p className="result-title">{createdPullRequest.title}</p>
                  <div className="meta-row">
                    <span>#{createdPullRequest.number}</span>
                    <span>{createdPullRequest.head?.ref || 'Unknown head'} -> {createdPullRequest.base?.ref || 'Unknown base'}</span>
                    <span>{formatDate(createdPullRequest.created_at)}</span>
                  </div>
                  {createdPullRequest.html_url && (
                    <a className="result-link" href={createdPullRequest.html_url} target="_blank" rel="noreferrer">
                      Open pull request on GitHub
                    </a>
                  )}
                </section>
              )}

              {repos.length > 0 && (
                <section className="result-panel">
                  <div className="result-title-row">
                    <h3>Repositories</h3>
                    <span className="status-pill">{repos.length} found</span>
                  </div>
                  <div className="item-grid">
                    {repos.map((repo) => (
                      <article className="result-card" key={repo.id}>
                        <div className="result-card-top">
                          <strong>{repo.full_name || repo.name}</strong>
                          <span className={`status-pill ${repo.private ? 'warning' : 'neutral'}`}>
                            {repo.private ? 'Private' : 'Public'}
                          </span>
                        </div>
                        <p>{repo.description || 'No description provided for this repository.'}</p>
                        <div className="meta-row">
                          <span>Default branch: {repo.default_branch || 'main'}</span>
                          <span>Updated {formatDate(repo.updated_at)}</span>
                        </div>
                        {repo.html_url && (
                          <a className="result-link" href={repo.html_url} target="_blank" rel="noreferrer">
                            View repository
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {issues.length > 0 && (
                <section className="result-panel">
                  <div className="result-title-row">
                    <h3>Issues</h3>
                    <span className="status-pill">{issues.length} found</span>
                  </div>
                  <div className="item-grid">
                    {issues.map((issue) => (
                      <article className="result-card" key={issue.id}>
                        <div className="result-card-top">
                          <strong>{issue.title}</strong>
                          <span className={`status-pill ${issue.state === 'open' ? 'success' : 'neutral'}`}>
                            {issue.state}
                          </span>
                        </div>
                        <div className="meta-row">
                          <span>#{issue.number}</span>
                          <span>{issue.user?.login || 'Unknown author'}</span>
                          <span>{formatDate(issue.created_at)}</span>
                        </div>
                        {issue.html_url && (
                          <a className="result-link" href={issue.html_url} target="_blank" rel="noreferrer">
                            Open issue
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {commits.length > 0 && (
                <section className="result-panel">
                  <div className="result-title-row">
                    <h3>Commits</h3>
                    <span className="status-pill">{commits.length} found</span>
                  </div>
                  <div className="item-grid">
                    {commits.map((commit) => (
                      <article className="result-card" key={commit.sha}>
                        <div className="result-card-top">
                          <strong>{commit.commit?.message?.split('\n')[0] || 'Commit message unavailable'}</strong>
                          <span className="status-pill neutral">{commit.sha?.slice(0, 7)}</span>
                        </div>
                        <div className="meta-row">
                          <span>{commit.commit?.author?.name || commit.author?.login || 'Unknown author'}</span>
                          <span>{formatDate(commit.commit?.author?.date)}</span>
                        </div>
                        {commit.html_url && (
                          <a className="result-link" href={commit.html_url} target="_blank" rel="noreferrer">
                            View commit
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
