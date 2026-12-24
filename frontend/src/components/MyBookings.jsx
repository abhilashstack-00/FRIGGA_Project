import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatWhen } from '../utils/time.js';

// "board" is only used as a signal: whenever the board reloads, this list does too.
export function MyBookings({ board, onChanged }) {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);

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

  async function runBookingAction(booking, action) {
    setPendingAction({ bookingId: booking.id, action });
    setError('');
    try {
      if (action === 'release') {
        await api.releaseBooking(booking.id);
      } else {
        await api.extendBooking(booking.id);
      }
      onChanged();
    } catch (requestError) {
      const conflict = requestError.details?.conflict;
      const message = conflict
        ? `${conflict.user.name} has ${booking.serverName} from ${formatWhen(conflict.start)} to ${formatWhen(conflict.end)}.`
        : requestError.message;
      setError(message);
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <section className="my-bookings">
      <h2>Your bookings</h2>
      {error && <p className="form-message error" role="alert">{error}</p>}
      {bookings?.length === 0 && <p className="quiet">Nothing booked yet. Pick a free time on the board to start.</p>}
      <ul>
        {bookings?.map((booking) => (
          <li key={booking.id}>
            <div className="my-booking">
              <strong>{booking.serverName}</strong>
              <span>{formatWhen(booking.start)} to {formatWhen(booking.end)}</span>
            </div>
            <span className="quiet">{booking.purpose}</span>
            <div className="booking-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={pendingAction !== null}
                onClick={() => runBookingAction(booking, 'release')}
              >
                {pendingAction?.bookingId === booking.id && pendingAction.action === 'release' ? 'Releasing…' : 'Release'}
              </button>
              <button
                type="button"
                className="button button-extend"
                disabled={pendingAction !== null}
                onClick={() => runBookingAction(booking, 'extend')}
              >
                {pendingAction?.bookingId === booking.id && pendingAction.action === 'extend'
                  ? 'Adding time…'
                  : 'Add 30 minutes'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
