import { useState } from 'react';
import { api } from '../api.js';
import { CopyField } from '../components/CopyField.jsx';
import { useBoard } from '../hooks/useBoard.js';
import { toDay } from '../utils/time.js';

export function ServersPage() {
  const { board, error: loadError, refresh } = useBoard(toDay(new Date()));
  const [form, setForm] = useState({ name: '', description: '' });
  const [message, setMessage] = useState(null); // { type: 'error' | 'success', text }

  const [newKey, setNewKey] = useState(null); // { server, accessKey }

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  // Runs one change, then shows how it went and reloads the list.
  async function run(action, successText) {
    setMessage(null);
    try {
      await action();
      setMessage({ type: 'success', text: successText });
      return true;
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
      return false;
    } finally {
      refresh();
    }
  }

  async function add(event) {
    event.preventDefault();
    const added = await run(() => api.addServer(form), `Added ${form.name}.`);
    if (added) setForm({ name: '', description: '' });
  }

  function makeKey(server) {
    if (window.confirm(`Make a login key for ${server.name}? If it already has one, that one stops working.`)) {
      run(async () => setNewKey({ server, ...(await api.createAccessKey(server.id)) }), `Made a key for ${server.name}.`);
    }
  }

  function remove(server) {
    if (window.confirm(`Remove ${server.name}? People won't be able to book it.`)) {
      run(() => api.removeServer(server.id), `Removed ${server.name}.`);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Servers</h1>
        <form className="server-form" onSubmit={add}>
          <label>
            Name
            <input name="name" value={form.name} onChange={update} placeholder="Staging" minLength={2} maxLength={40} required />
          </label>
          <label>
            What it is for (optional)
            <input name="description" value={form.description} onChange={update} placeholder="Final check before a release" maxLength={120} />
          </label>
          <button className="button">Add server</button>
        </form>
      </div>
      <div className="page servers-page">
        <p className={`form-message ${message?.type ?? ''}`} role={message?.type === 'error' ? 'alert' : 'status'}>
          {message?.text}
        </p>
        {newKey && (
          <section className="shown-once">
            <CopyField key={newKey.accessKey} label={`Login key of ${newKey.server.name}`} value={newKey.accessKey} />
            <p className="quiet">You only see it now. The login guard asks for it when you install it on the server.</p>
          </section>
        )}
        {loadError && <p className="form-message error" role="alert">{loadError}</p>}
        {board?.servers.length === 0 && <p className="quiet">No servers yet. Add the first one above.</p>}
        <ul className="server-list">
          {board?.servers.map((server) => (
            <li key={server.id}>
              <div>
                <strong>{server.name}</strong>
                <span className="quiet">{server.description}</span>
              </div>
              <span>
                <button type="button" className="link-button" onClick={() => makeKey(server)} aria-label={`Make a login key for ${server.name}`}>
                  Login key
                </button>
                <button type="button" className="link-button" onClick={() => remove(server)} aria-label={`Remove ${server.name}`}>
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
