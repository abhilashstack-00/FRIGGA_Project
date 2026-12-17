import { useEffect, useState } from 'react';
import { api } from '../api.js';
import {
  formatDay, formatLength, formatTime, formatWhen, MAX_BOOKING_HOURS, SLOT_MINUTES,
} from '../utils/time.js';

const LENGTHS = Array.from(
  { length: (MAX_BOOKING_HOURS * 60) / SLOT_MINUTES },
  (_, index) => (index + 1) * SLOT_MINUTES
);

// BoardPage holds the selection, so clicking the board and using this form stay in step.
export function BookingForm({ servers, times, selection, onChange, onDone }) {
  const { server, start, end, minutes } = selection;
  const [purpose, setPurpose] = useState('');
  const [message, setMessage] = useState(null); // { type: 'error' | 'success', text }
  const [isSaving, setIsSaving] = useState(false);

  // A message is about one server and time, so clear it when either changes.
  useEffect(() => setMessage(null), [server.id, start.getTime(), minutes]);

  async function submit(event) {
    event.preventDefault();
    // Keep this choice on screen. Otherwise the form moves on to the next free server as
    // soon as this one is booked, and the message below is cleared with it.
    onChange({ serverId: server.id, start: start.getTime() });
    setIsSaving(true);
    setMessage(null);
    try {
      await api.createBooking({
        serverId: server.id,
        start: start.toISOString(),
        end: end.toISOString(),
        purpose,
      });
      setPurpose('');
      setMessage({
        type: 'success',
        text: `Booked. ${server.name} is yours from ${formatWhen(start)} to ${formatWhen(end)}.`,
      });
    } catch (error) {
      const conflict = error.details?.conflict;
      const text = conflict
        ? `${conflict.user.name} has ${server.name} from ${formatWhen(conflict.start)} to ${formatWhen(conflict.end)}. Pick another time or server.`
        : error.message;
      setMessage({ type: 'error', text });
    } finally {
      setIsSaving(false);
      onDone(); // reload the board either way, because a refusal means it was out of date
    }
  }

  return (
    <form className="booking-form" onSubmit={submit}>
      <h2>Book a server on {formatDay(start)}</h2>
      <div className="fields">
        <label>
          Server
          <select value={server.id} onChange={(event) => onChange({ serverId: event.target.value })}>
            {servers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>
          Start
          <select value={start.getTime()} onChange={(event) => onChange({ start: Number(event.target.value) })}>
            {times.map((time) => <option key={time.getTime()} value={time.getTime()}>{formatTime(time)}</option>)}
          </select>
        </label>
        <label>
          Length
          <select value={minutes} onChange={(event) => onChange({ minutes: Number(event.target.value) })}>
            {LENGTHS.map((length) => <option key={length} value={length}>{formatLength(length)}</option>)}
          </select>
        </label>
        <label className="field-wide">
          What is it for?
          <input
            value={purpose}
            onChange={(event) => setPurpose(event.target.value)}
            placeholder="Testing the new payment page"
            minLength={3}
            maxLength={120}
            required
          />
        </label>
      </div>
      <button className="button" disabled={isSaving}>
        {isSaving ? 'Booking…' : `Book ${server.name} until ${formatWhen(end, start)}`}
      </button>
      <p className={`form-message ${message?.type ?? ''}`} role={message?.type === 'error' ? 'alert' : 'status'}>
        {message?.text}
      </p>
    </form>
  );
}
