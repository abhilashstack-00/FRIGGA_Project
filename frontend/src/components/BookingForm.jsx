import { useEffect, useState } from 'react';
import { api } from '../api.js';
import {
  dayRange, formatDay, formatLength, formatTime, formatWhen, MAX_BOOKING_HOURS, SLOT_MINUTES, toDay,
} from '../utils/time.js';
import { SlotSuggestions } from './SlotSuggestions.jsx';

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
  const [found, setFound] = useState(null); // { question, suggestions }
  const [isSearching, setIsSearching] = useState(false);

  // Suggestions are only shown while they answer what the form asks now.
  const question = `${toDay(start)} ${minutes} ${purpose}`;

  // A message is about one server and time, so clear it when either changes.
  useEffect(() => setMessage(null), [server.id, start.getTime(), minutes]);

  async function suggest(event) {
    // Shows the browser's own message if the purpose is still empty, because the finder needs it.
    if (!event.currentTarget.form.reportValidity()) return;
    setIsSearching(true);
    setMessage(null);
    try {
      const { suggestions } = await api.suggestions({ purpose, minutes, from: start, to: dayRange(toDay(start)).to });
      setFound({ question, suggestions });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setIsSearching(false);
    }
  }

  function pick(suggestion) {
    onChange({ serverId: suggestion.server.id, start: new Date(suggestion.start).getTime() });
    setFound(null);
  }

  async function submit(event) {
    event.preventDefault();
    setFound(null);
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
      <div className="booking-actions">
        <button className="button" disabled={isSaving}>
          {isSaving ? 'Booking…' : `Book ${server.name} until ${formatWhen(end, start)}`}
        </button>
        <button type="button" className="button button-secondary" disabled={isSearching} onClick={suggest}>
          {isSearching ? 'Looking…' : `Suggest a slot from ${formatTime(start)}`}
        </button>
      </div>
      {found?.question === question && <SlotSuggestions suggestions={found.suggestions} onPick={pick} />}
      <p className={`form-message ${message?.type ?? ''}`} role={message?.type === 'error' ? 'alert' : 'status'}>
        {message?.text}
      </p>
    </form>
  );
}
