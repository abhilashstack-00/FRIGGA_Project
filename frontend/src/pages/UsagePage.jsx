import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { BusyHours } from '../components/BusyHours.jsx';
import { ServerHours } from '../components/ServerHours.jsx';
import { toLocalHours } from '../utils/time.js';

const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`;

export function UsagePage() {
  const [usage, setUsage] = useState(null);
  const [error, setError] = useState('');

  function load() {
    setError('');
    api.usage().then(setUsage, (requestError) => setError(requestError.message));
  }
  useEffect(load, []);

  if (!usage) {
    return error ? (
      <div className="page-message">
        <p role="alert">{error}</p>
        <button type="button" className="button" onClick={load}>Try again</button>
      </div>
    ) : (
      <p className="page-message">Loading the numbers…</p>
    );
  }

  const { days, hasSampleData, totals, servers, halfHours } = usage;
  const { clashes } = totals;
  const sampleNote = hasSampleData && <span className="quiet"> (sample data)</span>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{totals.hours > 0 ? `${servers[0].name} is the busiest server` : 'No server has been used yet'}</h1>
          <p className="quiet">The last {days} days</p>
        </div>
        {hasSampleData && (
          <p className="sample-note">
            This is sample data. The past bookings were made up for the demo, and the ones you make are
            added to them. Only the clashes are never made up.
          </p>
        )}
        <dl className="totals">
          <div>
            <dt>Bookings</dt>
            <dd>{totals.bookings.toLocaleString('en-IN')}</dd>
          </div>
          <div>
            <dt>Hours used</dt>
            <dd>{totals.hours.toLocaleString('en-IN')}</dd>
          </div>
          <div>
            <dt>Hours given back early</dt>
            <dd>{totals.hoursGivenBack.toLocaleString('en-IN')}</dd>
          </div>
          <div>
            <dt>Clashes stopped</dt>
            <dd>{(clashes.bookings + clashes.deployments).toLocaleString('en-IN')}</dd>
            <dd className="quiet">{count(clashes.bookings, 'booking')}, {count(clashes.deployments, 'deployment')}</dd>
          </div>
        </dl>
      </div>

      {totals.hours > 0 && (
        <div className="page charts">
          <section>
            <h2>Hours used per server{sampleNote}</h2>
            <ServerHours servers={servers} />
          </section>
          <section>
            <h2>When the servers are busy{sampleNote}</h2>
            <BusyHours hours={toLocalHours(halfHours)} />
          </section>
        </div>
      )}
    </>
  );
}
