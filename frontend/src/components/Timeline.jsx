import { useEffect, useRef } from 'react';
import { dayRange, formatTime, formatWhen, SLOT_MINUTES } from '../utils/time.js';

const SLOT_MS = SLOT_MINUTES * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function statusText(server, now) {
  if (server.currentBooking) {
    return `${server.currentBooking.user.name} has it until ${formatWhen(server.currentBooking.end, now)}`;
  }
  if (server.nextBooking) return `Free until ${formatWhen(server.nextBooking.start, now)}`;
  return 'Free';
}

// Who has the server right now. Its name gets the same colour as that person's cards.
function holder(server, userId) {
  if (!server.currentBooking) return 'free';
  return server.currentBooking.user.id === userId ? 'mine' : 'taken';
}

// One row per server and one card per booking, placed by time.
// "selection" is what the form is about to book. It is drawn as an outline.
export function Timeline({ board, userId, selection, onPickTime }) {
  const scrollRef = useRef(null);
  const { from, to } = dayRange(board.day);
  const dayMs = to - from;
  const isToday = board.now >= from && board.now < to;
  const hours = Array.from({ length: Math.round(dayMs / HOUR_MS) }, (_, i) => new Date(from.getTime() + i * HOUR_MS));

  // How far along the day a time is, from 0 to 100.
  const percent = (time) => Math.min(100, Math.max(0, ((new Date(time) - from) / dayMs) * 100));
  // "--slots" is how many half hours of this day it covers. The stylesheet draws a pin for each.
  const position = ({ start, end }) => {
    const width = percent(end) - percent(start);
    return { left: `${percent(start)}%`, width: `${width}%`, '--slots': Math.round((width / 100) * (dayMs / SLOT_MS)) };
  };

  // Opens on the current time today, and on the working day for other days. It runs only
  // when the day changes, because running on every refresh would undo the user's scrolling.
  useEffect(() => {
    const track = scrollRef.current.querySelector('.track');
    // Goes back one hour, or two if a booking that is still running would be cut off otherwise.
    const hour = board.now.getHours();
    const isCutOff = ({ currentBooking }) => currentBooking && new Date(currentBooking.start).getHours() < hour - 1;
    const firstHour = isToday ? hour - (board.servers.some(isCutOff) ? 2 : 1) : 8;
    scrollRef.current.scrollLeft = (Math.max(0, firstHour) / 24) * track.offsetWidth;
  }, [board.day]);

  function pickTime(event, server) {
    const track = event.currentTarget.getBoundingClientRect();
    const clicked = ((event.clientX - track.left) / track.width) * dayMs;
    onPickTime(server.id, from.getTime() + Math.floor(clicked / SLOT_MS) * SLOT_MS);
  }

  return (
    <div className="timeline" ref={scrollRef} tabIndex={0} role="region" aria-label="Bookings by server">
      <div className="timeline-row timeline-hours" aria-hidden="true">
        <div className="server-cell board-key">
          <span className="key-mine">Yours</span>
          <span className="key-taken">Taken</span>
          {isToday && <span className="key-now">Now</span>}
        </div>
        <div className="track">
          {hours.map((hour) => (
            <span key={hour.getTime()} style={{ left: `${percent(hour)}%` }}>
              {hour.toLocaleTimeString('en-IN', { hour: 'numeric', hour12: true })}
            </span>
          ))}
        </div>
      </div>

      {board.servers.map((server) => (
        <div className="timeline-row" key={server.id}>
          <div className={`server-cell server-${holder(server, userId)}`}>
            <strong title={server.description}>{server.name}</strong>
            <span className="status">{statusText(server, board.now)}</span>
          </div>
          {/* Clicking is a shortcut. The form below does the same from the keyboard. */}
          <div className="track" onClick={(event) => pickTime(event, server)}>
            {isToday && <div className="track-past" style={{ width: `${percent(board.now)}%` }} />}
            {server.bookings.map((booking) => {
              const times = `${formatTime(booking.start)} to ${formatTime(booking.end)}`;
              return (
                <div
                  key={booking.id}
                  className={booking.user.id === userId ? 'card card-mine' : 'card'}
                  style={position(booking)}
                  title={`${booking.user.name}, ${times}: ${booking.purpose}`}
                  onClick={(event) => event.stopPropagation()}
                >
                  <strong>{booking.user.name}</strong>
                  <span>{booking.purpose}</span>
                  <span className="visually-hidden">{times}</span>
                </div>
              );
            })}
            {selection?.server.id === server.id && <div className="selection" style={position(selection)} />}
            {isToday && <div className="now-line" style={{ left: `${percent(board.now)}%` }} />}
          </div>
        </div>
      ))}
    </div>
  );
}
