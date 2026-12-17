import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingForm } from '../components/BookingForm.jsx';
import { MyBookings } from '../components/MyBookings.jsx';
import { Timeline } from '../components/Timeline.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBoard } from '../hooks/useBoard.js';
import { addDays, addMinutes, formatTime, MAX_DAYS_AHEAD, startTimes, toDay } from '../utils/time.js';

function headline(servers) {
  const free = servers.filter((server) => server.status === 'free');
  if (free.length === 0) return 'Every server is in use right now';
  if (free.length === servers.length) return 'Every server is free right now';
  if (free.length === 1) return `Only ${free[0].name} is free right now`;
  return `${free.length} of ${servers.length} servers are free right now`;
}

// Turns the user's choice into a real server and time. Until they choose, or if their
// choice is gone, it suggests the earliest start time (9 am on a later day) and a
// server that is free for the whole booking.
function getSelection(board, times, choice) {
  if (times.length === 0) return null;
  const isLaterDay = times[0] > board.now;
  const start =
    times.find((time) => time.getTime() === choice.start) ??
    times.find((time) => isLaterDay && time.getHours() === 9) ??
    times[0];
  const end = addMinutes(start, choice.minutes);
  const isFree = (server) =>
    server.bookings.every((booking) => new Date(booking.end) <= start || new Date(booking.start) >= end);
  const server =
    board.servers.find((item) => item.id === choice.serverId) ??
    board.servers.find(isFree) ??
    board.servers[0];
  return { server, start, end, minutes: choice.minutes };
}

export function BoardPage() {
  const { user } = useAuth();
  const today = toDay(new Date());
  // The API counts the limit in hours from now, so the day it ends on is only partly
  // bookable. Stopping a day earlier means every time the form offers will work.
  const lastDay = addDays(today, MAX_DAYS_AHEAD - 1);
  const [pickedDay, setPickedDay] = useState(today);
  const day = pickedDay < today ? today : pickedDay; // moves on if the page is open past midnight
  const [choice, setChoice] = useState({ serverId: null, start: null, minutes: 60 });
  const { board, error, refresh } = useBoard(day);

  if (!board) {
    return error ? (
      <div className="page-message">
        <p role="alert">{error}</p>
        <button type="button" className="button" onClick={refresh}>Try again</button>
      </div>
    ) : (
      <p className="page-message">Loading the board…</p>
    );
  }

  if (board.servers.length === 0) {
    return (
      <div className="page-message">
        <h1>No servers yet</h1>
        {user.role === 'admin' ? (
          <p><Link to="/servers">Add your first server</Link> so people can book it.</p>
        ) : (
          <p>Ask an admin to add the servers your team shares.</p>
        )}
      </div>
    );
  }

  const times = startTimes(board.day, board.now);
  const selection = getSelection(board, times, choice);
  // Keeps what is on screen and applies the change, so a suggestion can't shift under the user.
  const changeChoice = (change) =>
    setChoice({
      serverId: selection.server.id,
      start: selection.start.getTime(),
      minutes: selection.minutes,
      ...change,
    });

  return (
    <div className="board-page">
      <div className="board-top">
        <div>
          <h1>{headline(board.servers)}</h1>
          <p className="quiet">
            {error ? `${error} Showing the board from ${formatTime(board.now)}.` : `Updated at ${formatTime(board.now)}`}
          </p>
        </div>
        <div className="day-picker">
          <button type="button" onClick={() => setPickedDay(addDays(day, -1))} disabled={day <= today}>Previous day</button>
          <input
            type="date"
            aria-label="Day to show"
            value={day}
            min={today}
            max={lastDay}
            onChange={(event) => {
              const picked = event.target.value;
              if (picked >= today && picked <= lastDay) setPickedDay(picked);
            }}
          />
          <button type="button" onClick={() => setPickedDay(addDays(day, 1))} disabled={day >= lastDay}>Next day</button>
        </div>
      </div>

      <Timeline
        board={board}
        userId={user.id}
        selection={selection}
        onPickTime={(serverId, start) => selection && changeChoice({ serverId, start })}
      />

      <div className="board-bottom">
        {selection && (
          <BookingForm
            servers={board.servers}
            times={times}
            selection={selection}
            onChange={changeChoice}
            onDone={refresh}
          />
        )}
        <MyBookings board={board} onReleased={refresh} />
      </div>
    </div>
  );
}
