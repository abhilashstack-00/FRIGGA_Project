import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export function AccountPage() {
  const { user, saveGithubUsername } = useAuth();
  const [githubUsername, setGithubUsername] = useState(user.githubUsername);
  const [message, setMessage] = useState(null); // { type: 'error' | 'success', text }

  async function save(event) {
    event.preventDefault();
    setMessage(null);
    try {
      await saveGithubUsername(githubUsername);
      setMessage({ type: 'success', text: 'Saved.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{user.name}</h1>
          <p className="quiet">{user.email}</p>
        </div>
      </div>
      <div className="page">
        <form className="account-form" onSubmit={save}>
          <label>
            GitHub username
            <input
              value={githubUsername}
              onChange={(event) => setGithubUsername(event.target.value)}
              maxLength={39}
              autoComplete="off"
              spellCheck={false}
            />
            <small>The deploy check uses it to know that it was you who started a pipeline on GitHub.</small>
          </label>
          <button className="button">Save</button>
          <p className={`form-message ${message?.type ?? ''}`} role={message?.type === 'error' ? 'alert' : 'status'}>
            {message?.text}
          </p>
        </form>
      </div>
    </>
  );
}
