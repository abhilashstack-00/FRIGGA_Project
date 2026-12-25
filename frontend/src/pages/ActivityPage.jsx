import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatWhen } from '../utils/time.js';

const SENTENCES = {
  booked: ({ person, server }) => `${person} booked ${server}`,
  refused: ({ person, server, otherPerson }) =>
    `${person} tried to book ${server}, but ${otherPerson ? `${otherPerson} had it` : 'it was already booked'}`,
  extended: ({ person, server, otherPerson }) =>
    `${person} added 30 minutes to ${otherPerson ? `${otherPerson}'s booking of ` : ''}${server}`,
  released: ({ person, server, otherPerson }) =>
    `${person} released ${otherPerson ? `${otherPerson}'s booking of ` : ''}${server}`,
  'deploy allowed': ({ person, server }) => `${person} was allowed to deploy to ${server}`,
  'deploy stopped': ({ person, server, otherPerson, start }) => {
    const reason = start ? 'the booking was ending too soon' : 'nobody had booked it';
    return `${person} was stopped from deploying to ${server}, because ${otherPerson ? `${otherPerson} had it` : reason}`;
  },
  'server added': ({ person, server }) => `${person} added the server ${server}`,
  'server removed': ({ person, server }) => `${person} removed the server ${server}`,
};

const describeMissing = ({ server, start, end }) =>
  (start ? `${server}, ${formatWhen(start)} to ${formatWhen(end)}` : `the server ${server}`);

function describeCheck({ isIntact, brokenAt, count, askedFor, missing }) {
  if (brokenAt) return `The log is broken at entry ${brokenAt}. That entry was changed, or one is missing there.`;
  if (!isIntact) return 'The entry with this fingerprint is gone. Entries were removed, or the log was rewritten.';
  if (missing.length > 0) {
    return `The ${count} entries here are as they were written, but some are missing. They could not be saved at the time: ${missing.map(describeMissing).join('; ')}.`;
  }
  if (count === 0) return 'The log is empty.';
  return `All ${count} entries are exactly as they were written${askedFor ? ', and the one you saved is still there' : ''}.`;
}

export function ActivityPage() {
  const [entries, setEntries] = useState(null);
  const [savedFingerprint, setSavedFingerprint] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  // Runs one request and shows what went wrong, if anything did.
  async function run(action) {
    setError('');
    try {
      await action();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const load = () => run(async () => setEntries((await api.log()).entries));
  const loadOlder = () =>
    run(async () => {
      const older = (await api.log(entries.at(-1).number)).entries;
      setEntries([...entries, ...older]);
    });
  useEffect(() => {
    load();
  }, []);

  function check(event) {
    event.preventDefault();
    setResult(null);
    // Loads the list again too, so it shows what the check has just looked at.
    run(async () => {
      const askedFor = savedFingerprint.trim();
      setResult({ ...(await api.checkLog(askedFor)), askedFor });
      setEntries((await api.log()).entries);
    });
  }

  return (
    <>
      <div className="page-head">
        <h1>Activity</h1>
        <form className="log-check" onSubmit={check}>
          <label>
            Fingerprint you saved earlier (optional)
            <input
              value={savedFingerprint}
              onChange={(event) => setSavedFingerprint(event.target.value)}
              pattern="\s*[0-9a-fA-F]{16}\s*"
              title="16 characters: digits and the letters a to f"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <button className="button">Check the log</button>
        </form>
      </div>

      <div className="page activity-page">
        <div role="status">
          {result && (
            <p className={`form-message ${result.isIntact && result.missing.length === 0 ? 'success' : 'error'}`}>
              {describeCheck(result)}
            </p>
          )}
          {result?.isIntact && result.fingerprint && (
            <p>
              Newest fingerprint: <code>{result.fingerprint}</code>. Write it down. If you enter it here
              later, the check also proves that nothing up to now was removed or rewritten.
            </p>
          )}
        </div>
        {error && (
          <div>
            <p className="form-message error" role="alert">{error}</p>
            {!entries && <button type="button" className="button" onClick={load}>Try again</button>}
          </div>
        )}

        {!entries && !error && <p>Loading the activity…</p>}
        {entries?.length === 0 && <p className="quiet">Nothing has happened yet. Bookings will show up here.</p>}
        <ul className="log">
          {entries?.map((entry) => (
            <li key={entry.number} className={entry.number === result?.brokenAt ? 'log-broken' : undefined}>
              <span className="log-number">{entry.number}</span>
              <div>
                <strong>{SENTENCES[entry.action](entry)}</strong>
                {entry.start && (
                  <span>{formatWhen(entry.start)} to {formatWhen(entry.end)}: {entry.purpose}</span>
                )}
              </div>
              <div className="quiet">
                <time dateTime={entry.at}>{formatWhen(entry.at)}</time>
                <code>{entry.fingerprint}</code>
              </div>
            </li>
          ))}
        </ul>
        {/* Entries count down to 1, so a higher number at the bottom means there are more. */}
        {entries?.at(-1)?.number > 1 && (
          <button type="button" className="button button-secondary" onClick={loadOlder}>Show older activity</button>
        )}
      </div>
    </>
  );
}
