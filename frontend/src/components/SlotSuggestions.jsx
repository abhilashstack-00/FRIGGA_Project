import { formatLength, formatTime, formatWhen } from '../utils/time.js';

const LONG_ENOUGH = 4 * 60; // minutes. More free time than this makes no difference to the score.

// One reason for each thing the finder compares, good or bad, so people can judge for themselves.
function reasonsFor({ waitMinutes, matchingWords, hoursUsed, freeMinutesAfter }) {
  const words = matchingWords.map((word) => `"${word}"`).join(', ');
  const freeAfter =
    freeMinutesAfter === null || freeMinutesAfter >= LONG_ENOUGH ? '4 hours or more' : formatLength(freeMinutesAfter);
  return [
    waitMinutes === 0 ? 'Free at the time you picked' : `Free ${formatLength(waitMinutes)} after the time you picked`,
    words ? `Known for ${words}` : 'Not known for this kind of work',
    `In use for ${hoursUsed} hours in the last 4 weeks`,
    freeMinutesAfter === 0 ? 'Someone has it right after you' : `Still free for ${freeAfter} after you`,
  ];
}

export function SlotSuggestions({ suggestions, onPick }) {
  if (suggestions.length === 0) {
    return <p>No server is free for that long on this day. Try a shorter booking or another day.</p>;
  }
  return (
    <ol className="suggestions">
      {suggestions.map((suggestion) => (
        <li key={suggestion.server.id}>
          <p className="score">Score <strong>{Math.round(suggestion.score * 100)}</strong> of 100</p>
          <div>
            <strong>
              {suggestion.server.name}, {formatTime(suggestion.start)} to {formatWhen(suggestion.end, new Date(suggestion.start))}
            </strong>
            <ul>
              {reasonsFor(suggestion).map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
          </div>
          <button type="button" className="button button-secondary" onClick={() => onPick(suggestion)}>
            Choose {suggestion.server.name}
          </button>
        </li>
      ))}
    </ol>
  );
}
