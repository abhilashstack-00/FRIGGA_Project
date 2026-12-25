import { useRef } from 'react';
import { COUNT, FIRST, hourText, timeText } from './day.js';
import { limit } from './numbers.js';

const BOXES = Array.from({ length: COUNT }, (_, box) => box);

/**
 * The row of half hours. Drag across the boxes, drag the gold part to another time,
 * or use the two handles with the arrow keys.
 */
export function TimeStrip({ start, length, onChange }) {
  const grab = useRef(null);
  const from = start - FIRST;
  const to = from + length;

  function choose(newFrom, newTo) {
    if (newFrom === from && newTo === to) return;
    onChange({ start: FIRST + newFrom, length: newTo - newFrom });
  }

  function boxUnder({ clientX, currentTarget }) {
    const { left, width } = currentTarget.getBoundingClientRect();
    return limit(Math.floor(((clientX - left) / width) * COUNT), 0, COUNT - 1);
  }

  function press(event) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = boxUnder(event);
    const isInside = box >= from && box < to;
    grab.current = { box, from, isInside };
    if (!isInside) choose(box, box + 1);
  }

  function drag(event) {
    if (!grab.current) return;
    const box = boxUnder(event);
    if (grab.current.isInside) {
      const newFrom = limit(grab.current.from + box - grab.current.box, 0, COUNT - length);
      choose(newFrom, newFrom + length);
    } else {
      choose(Math.min(box, grab.current.box), Math.max(box, grab.current.box) + 1);
    }
  }

  const release = () => (grab.current = null);

  return (
    <div className="strip" role="group" aria-label="Time">
      <div className="boxes" onPointerDown={press} onPointerMove={drag} onPointerUp={release} onPointerCancel={release}>
        {BOXES.map((box) => <i key={box} className={box >= from && box < to ? 'on' : undefined} />)}
      </div>
      <input
        type="range"
        min="0"
        max={COUNT}
        value={from}
        onChange={(event) => choose(Math.min(Number(event.target.value), to - 1), to)}
        aria-label="Start time"
        aria-valuetext={timeText(FIRST + from)}
      />
      <input
        type="range"
        min="0"
        max={COUNT}
        value={to}
        onChange={(event) => choose(from, Math.max(Number(event.target.value), from + 1))}
        aria-label="End time"
        aria-valuetext={timeText(FIRST + to)}
      />
      <div className="hours" aria-hidden="true">
        {BOXES.filter((box) => (FIRST + box) % 2 === 0).map((box) => (
          <span key={box} style={{ gridColumn: `${box + 1} / span 2` }}>{hourText(FIRST + box)}</span>
        ))}
      </div>
    </div>
  );
}
