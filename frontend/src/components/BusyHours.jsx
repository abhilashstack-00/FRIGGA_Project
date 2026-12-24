import { useState } from 'react';
import { formatHour, formatLength } from '../utils/time.js';

// Round numbers for the scale, such as 0, 10, 20 and 30.
function getTicks(highest) {
  const power = 10 ** Math.floor(Math.log10(highest));
  const step = Math.max(1, [power / 5, power / 2, power, power * 2].find((size) => highest / size <= 5));
  const ticks = [];
  for (let tick = 0; tick < highest + step; tick += step) ticks.push(tick);
  return ticks;
}

const describeHour = (hours, hour) =>
  `${formatHour(hour)} to ${formatHour(hour + 1)}: ${hours[hour] ? formatLength(hours[hour] * 60) : 'not used'}`;

// One column for each hour of the day. "hours" has 24 numbers, starting at midnight.
export function BusyHours({ hours }) {
  const [pointedAt, setPointedAt] = useState(null);
  const highest = Math.max(...hours);
  const ticks = getTicks(highest);
  const top = ticks.at(-1);
  const busiestHour = hours.indexOf(highest);
  const busiest = `Busiest from ${describeHour(hours, busiestHour)}`;

  return (
    <>
      <p className="quiet">{pointedAt === null ? busiest : describeHour(hours, pointedAt)}</p>
      <div className="hour-chart" role="img" aria-label={busiest} onPointerLeave={() => setPointedAt(null)}>
        {ticks.map((tick) => (
          <span key={tick} className="tick" style={{ bottom: `${(tick / top) * 100}%` }}>{tick}</span>
        ))}
        {hours.map((value, hour) => (
          <div
            key={hour}
            className={hour === (pointedAt ?? busiestHour) ? 'hour hour-described' : 'hour'}
            onPointerEnter={() => setPointedAt(hour)}
          >
            <div className="column" style={{ height: `${(value / top) * 100}%` }} />
            {hour % 3 === 0 && <span>{formatHour(hour)}</span>}
          </div>
        ))}
      </div>
      <details>
        <summary>Show as a table</summary>
        <table className="hour-table">
          <thead>
            <tr><th scope="col">Time of day</th><th scope="col">Hours used</th></tr>
          </thead>
          <tbody>
            {hours.map((value, hour) => (
              <tr key={hour}>
                <th scope="row">{formatHour(hour)} to {formatHour(hour + 1)}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
