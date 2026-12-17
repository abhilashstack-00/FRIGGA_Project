import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatWhen } from '../utils/time.js';

// "board" is only used as a signal: whenever the board reloads, this list does too.
export function MyBookings({ board }) {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    api.myBookings()
      .then((data) => {
        if (!isCurrent) return;
        setBookings(data.bookings);
        setError('');
      })
      .catch((requestError) => {
        if (isCurrent) setError(requestError.message);
      });
    return () => {
      isCurrent = false;
    };
  }, [board]);

  return (
    <section className="my-bookings">
      <h2>Your bookings</h2>
      {error && <p className="form-message error" role="alert">{error}</p>}
      {bookings?.length === 0 && <p className="quiet">Nothing booked yet. Pick a free time on the board to start.</p>}
      <ul>
        {bookings?.map((booking) => (
          <li key={booking.id}>
            <strong>{booking.serverName}</strong>
            <span>{formatWhen(booking.start)} to {formatWhen(booking.end)}</span>
            <span className="quiet">{booking.purpose}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
