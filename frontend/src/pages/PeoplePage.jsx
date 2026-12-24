import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { CopyField } from '../components/CopyField.jsx';
import { formatWhen } from '../utils/time.js';

function Person({ person, onSave }) {
  const [serverAccount, setServerAccount] = useState(person.serverAccount);

  function submit(event) {
    event.preventDefault();
    onSave(person, serverAccount);
  }

  return (
    <li>
      <div>
        <strong>{person.name}{person.role === 'admin' && ' (admin)'}</strong>
        <span className="quiet">{person.email}</span>
        <span className="quiet">{person.hasSshKey ? 'SSH key added' : 'No SSH key yet'}</span>
      </div>
      <form className="person-form" onSubmit={submit}>
        <label>
          Server account
          <input
            aria-label={`Server account of ${person.name}`}
            value={serverAccount}
            onChange={(event) => setServerAccount(event.target.value)}
            pattern="[a-z_][a-z0-9_\-]*"
            title="Small letters, digits, - and _, starting with a letter"
            maxLength={32}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <button className="button button-secondary" disabled={serverAccount === person.serverAccount}>Save</button>
      </form>
    </li>
  );
}

export function PeoplePage() {
  const [people, setPeople] = useState(null);
  const [invites, setInvites] = useState([]);
  const [name, setName] = useState('');
  const [newInvite, setNewInvite] = useState(null);
  const [message, setMessage] = useState(null); // { type: 'error' | 'success', text }

  async function load() {
    const [{ users }, { invites: openInvites }] = await Promise.all([api.users(), api.invites()]);
    setPeople(users);
    setInvites(openInvites);
  }

  // Runs one change, reloads both lists and shows how it went.
  async function run(action, successText) {
    setMessage(null);
    try {
      await action();
      await load();
      if (successText) setMessage({ type: 'success', text: successText });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    }
  }

  useEffect(() => {
    run(async () => {});
  }, []);

  function invite(event) {
    event.preventDefault();
    run(async () => {
      setNewInvite((await api.createInvite(name)).invite);
      setName('');
    });
  }

  function cancel({ id, name: invitedName }) {
    run(async () => {
      await api.cancelInvite(id);
      if (newInvite?.id === id) setNewInvite(null);
    }, `Cancelled the invite for ${invitedName}.`);
  }

  const saveAccount = (person, serverAccount) =>
    run(() => api.saveServerAccount(person.id, serverAccount), `Saved ${person.name}.`);

  return (
    <>
      <div className="page-head">
        <h1>People</h1>
        <form className="invite-form" onSubmit={invite}>
          <label>
            Who do you want to invite?
            <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={50} required />
          </label>
          <button className="button">Create invite link</button>
        </form>
      </div>
      <div className="page servers-page">
        <p className={`form-message ${message?.type ?? ''}`} role={message?.type === 'error' ? 'alert' : 'status'}>
          {message?.text}
        </p>
        {newInvite && (
          <section className="shown-once">
            {/* What follows the # stays in the browser, so the token never shows up in a server's logs. */}
            <CopyField
              key={newInvite.id}
              label={`Send this link to ${newInvite.name}`}
              value={`${window.location.origin}/register#${newInvite.token}`}
            />
            <p className="quiet">You only see it now. It works once, until {formatWhen(newInvite.expiresAt)}.</p>
          </section>
        )}
        {invites.length > 0 && (
          <section>
            <h2>Open invites</h2>
            <ul className="server-list">
              {invites.map((openInvite) => (
                <li key={openInvite.id}>
                  <div>
                    <strong>{openInvite.name}</strong>
                    <span className="quiet">Works until {formatWhen(openInvite.expiresAt)}</span>
                  </div>
                  <button type="button" className="link-button" onClick={() => cancel(openInvite)} aria-label={`Cancel the invite for ${openInvite.name}`}>
                    Cancel
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2>Accounts</h2>
          <p className="quiet">The server account is the name a person logs in with on servers that use the login guard.</p>
          {!people && !message && <p>Loading the people…</p>}
          <ul className="server-list">
            {people?.map((person) => <Person key={person.id} person={person} onSave={saveAccount} />)}
          </ul>
        </section>
      </div>
    </>
  );
}
