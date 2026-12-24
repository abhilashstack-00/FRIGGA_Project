import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export function AccountPage() {
  const { user, saveAccount } = useAuth();
  const [githubUsername, setGithubUsername] = useState(user.githubUsername);
  const [sshKey, setSshKey] = useState(user.sshKey);
  const [message, setMessage] = useState(null); // { type: 'error' | 'success', text }

  async function save(event) {
    event.preventDefault();
    setMessage(null);
    try {
      await saveAccount({ githubUsername, sshKey });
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
          <label>
            Public SSH key
            <textarea
              value={sshKey}
              onChange={(event) => setSshKey(event.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="ssh-ed25519 AAAA…"
              autoComplete="off"
              spellCheck={false}
            />
            <small>
              On servers with the login guard, this key logs you in while you have the server booked. It is in the
              file that ends in .pub.
            </small>
          </label>
          <p>
            {user.serverAccount
              ? <>Your account on those servers is <code>{user.serverAccount}</code>.</>
              : 'You have no account on those servers yet. An admin can add one.'}
          </p>
          <button className="button">Save</button>
          <p className={`form-message ${message?.type ?? ''}`} role={message?.type === 'error' ? 'alert' : 'status'}>
            {message?.text}
          </p>
        </form>
      </div>
    </>
  );
}
