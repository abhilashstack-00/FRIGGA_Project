import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Choice } from '../home/Choice.jsx';
import {
  bookingAt, BOOKINGS, bookingText, findConflicts, FIRST, hourText, HOURS_USED, nextFree, NOW,
  rangeText, SERVERS, statusText, timeText,
} from '../home/day.js';
import { findTimes, WORK } from '../home/finder.js';
import { TimeStrip } from '../home/TimeStrip.jsx';
import { IS_DEMO } from '../demo.js';
import '../home/home.css';

const SERVER_NAMES = SERVERS.map(({ name }) => name);
const DEPLOYMENTS = ['Priya deploys', 'Rahul deploys'];
const ENTRIES = 28; // as many as there are bolts around the door
const EXAMPLE_ENTRY = 17; // the entry that the button changes
const BUSIEST = Math.max(...HOURS_USED);
const ENTRANCE = IS_DEMO ? { to: '/demo', text: 'Try the demo' } : { to: '/login', text: 'Log in' };

// The walk needs a mouse and a few megabytes. Everybody else gets still pictures instead.
const canWalk = () => window.matchMedia('(pointer: fine)').matches && !navigator.connection?.saveData;

// What visitors see before they log in: a vault door that explains the project while they
// scroll. The texts are here, and everything in 3D is in home/walk.js.
export function HomePage() {
  const page = useRef(null);
  const stage = useRef(null);
  const [isStill, setIsStill] = useState(() => !canWalk());
  const [walk, setWalk] = useState(null); // null until the door is ready

  const [plan, setPlan] = useState({ server: 0, start: FIRST, length: 5 });
  const [lockAnswer, setLockAnswer] = useState(null);
  const [server, setServer] = useState(0);
  const [work, setWork] = useState(0);
  const [person, setPerson] = useState(0);
  const [hour, setHour] = useState(HOURS_USED.indexOf(BUSIEST));
  const [changed, setChanged] = useState(); // the place of a changed log entry
  const [check, setCheck] = useState('none'); // 'none', 'running' or 'done'

  const conflicts = findConflicts(plan);
  // In 3D the lock answers: 'taken', or 'opening' as soon as the key fits, and later 'free'.
  const answer = isStill ? (conflicts.length ? 'taken' : 'free') : lockAnswer;
  const isBooked = answer === 'opening' || answer === 'free';
  const next = answer === 'taken' ? nextFree(plan) : undefined;
  // The door also shows the time that the visitor has just booked. Still pictures can't.
  const bookings = useMemo(
    () => (isBooked && !isStill ? [...BOOKINGS, { ...plan, who: 'You', what: 'Your new time' }] : BOOKINGS),
    [isBooked, isStill, plan],
  );
  const times = useMemo(() => findTimes(WORK[work], bookings), [work, bookings]);
  const isAllowed = person === 0;

  // The 3D part is large, so it only loads here, and never for people who are logged in.
  useEffect(() => {
    if (isStill) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    async function start() {
      const { prepareWalk } = await import('../home/walk.js');
      if (signal.aborted) return;
      const prepared = await prepareWalk({
        page: page.current,
        stage: stage.current,
        signal,
        onPlan: setPlan,
        onAnswer: setLockAnswer,
        onServer: setServer,
        onHour: setHour,
        onEntry: changeEntry,
      });
      if (!signal.aborted) setWalk(prepared);
    }
    start().catch((error) => {
      if (signal.aborted) return;
      console.warn('The 3D door could not start, so the page shows still pictures.', error);
      setIsStill(true);
    });
    return () => controller.abort();
  }, [isStill]);

  // The door shows what is chosen in the text.
  useEffect(() => {
    walk?.show({ plan, bookings, server, times, isAllowed, hour, changed });
  }, [walk, plan, bookings, server, times, isAllowed, hour, changed]);

  /** For links to a stop. Without the walk, the browser scrolls to it by itself. */
  const goTo = (id) => (event) => {
    if (!walk) return;
    event.preventDefault();
    walk.goTo(id);
  };

  function changeEntry(entry) {
    setChanged(entry);
    setCheck('none');
  }

  async function checkLog() {
    setCheck('running');
    await walk?.checkLog();
    setCheck('done');
  }

  const inUse = bookingAt(0, NOW);
  const inUseUntil = `${inUse.who} has ${SERVERS[0].name} until ${timeText(inUse.start + inUse.length)}`;
  const still = (name) => isStill && (
    <img className="still" src={`/stills/${name}.webp`} alt="" width="900" height="900" loading="lazy" />
  );

  return (
    <div className={isStill ? 'home home-still' : 'home'} ref={page}>
      <header>
        <a className="name" href="#door" onClick={goTo('door')}>Envault</a>
        <nav>
          <a href="#how" onClick={goTo('how')}>How it works</a>
          <a href="#key" onClick={goTo('key')}>Try a key</a>
        </nav>
        <Link to={ENTRANCE.to} className="action">{ENTRANCE.text}</Link>
      </header>

      {!isStill && (
        <div
          className={walk ? 'stage ready' : 'stage'}
          ref={stage}
          role="img"
          aria-label="A round vault door that is also a 24-hour clock with noon at the top. Its four rings show the bookings of four servers."
        />
      )}

      <main>
        <section id="door" tabIndex={-1}>
          {still('door')}
          <div className="words">
            <h1>Envault</h1>
            <p>Shared Development Environment Management System</p>
            <p>A team shares a few test servers. Envault gives each server to one person at a time.</p>
            {!isStill && <p className="hint">Scroll to walk up to the door</p>}
          </div>
        </section>

        <section id="key" tabIndex={-1}>
          {still('key')}
          <div className="words">
            <h2>Make your <br />own key</h2>
            <p>Choose a server and a time. Each half hour cuts one tooth.</p>
            <Choice
              legend="Server"
              options={SERVER_NAMES}
              value={plan.server}
              onChange={(chosen) => setPlan({ ...plan, server: chosen })}
            />
            <TimeStrip start={plan.start} length={plan.length} onChange={(time) => setPlan({ ...plan, ...time })} />
            <p className="chosen">{SERVER_NAMES[plan.server]}, {rangeText(plan)}</p>
            <a className="action gold" href="#lock" onClick={goTo('lock')}>Try the key</a>
            {!isStill && <p className="hint">Or drag the key into the lock</p>}
          </div>
        </section>

        <section id="lock" tabIndex={-1} aria-live="polite">
          {still(answer)}
          {answer === 'taken' && (
            <div className="words answer">
              <h2>This time <br />is taken</h2>
              <p className="refused">
                {conflicts.map((booking) => `${bookingText(booking, 'You already have')}.`).join(' ')}
              </p>
              <p>
                The key doesn&apos;t turn, and the door stays shut.
                {!isStill && ' The red teeth are the half hours that are taken.'}
              </p>
              <div className="actions">
                {next && (
                  <button type="button" className="action gold" onClick={() => (walk ? walk.tryAgain(next) : setPlan(next))}>
                    Use {next.server !== plan.server && `${SERVER_NAMES[next.server]}, `}{rangeText(next)}
                  </button>
                )}
                <a className="action" href="#key" onClick={goTo('key')}>Change the key</a>
              </div>
            </div>
          )}
          {answer === 'free' && (
            <div className="words answer">
              <h2>Your time <br />is free</h2>
              <p>The key turns, the door opens, and the board is waiting inside.</p>
              <a className="action gold" href="#board" onClick={goTo('board')}>Look at the board</a>
            </div>
          )}
        </section>

        {isBooked && (
          <section id="board" tabIndex={-1}>
            {still('board')}
            <div className="words">
              <h2>It&apos;s on <br />the board</h2>
              <p>
                You have {SERVER_NAMES[plan.server]} from {rangeText(plan)}. On the board your time is
                gold, and everybody else&apos;s is silver.
              </p>
              <div className="actions">
                <Link to={ENTRANCE.to} className="action gold">{ENTRANCE.text}</Link>
                <a className="action" href="#key" onClick={goTo('key')}>Make another key</a>
              </div>
              <p className="hint">Scroll on to see how it works</p>
            </div>
          </section>
        )}

        <section id="how" tabIndex={-1}>
          {still(`ring-${server + 1}`)}
          <div className="words">
            <h2>Read <br />the door</h2>
            <p>
              Each ring is one test server, and each box is half an hour. Noon is at the top, and the
              white hand shows the time now. Silver is taken, and gold is yours.
            </p>
            <Choice legend="Server to look at" options={SERVER_NAMES} value={server} onChange={setServer} />
            <p className="chosen" role="status">{SERVER_NAMES[server]}: {statusText(server, bookings)}</p>
            <p>If two people book the same half hour at the same moment, the database refuses the second one.</p>
          </div>
        </section>

        <section id="finder" tabIndex={-1}>
          {still(`times-${work + 1}`)}
          <div className="words">
            <h2>Find the <br />best time</h2>
            <p>
              Say what you want to do. The slot finder gives each free time a score: how soon it starts,
              how well the server suits the work, how much it is used, and how long it stays free.
            </p>
            <Choice legend="Work" options={WORK.map(({ name }) => name)} value={work} onChange={setWork} />
            <ol className="times" aria-live="polite">
              {times.map((time) => (
                <li key={time.server}>
                  <strong>{time.score}</strong> {SERVER_NAMES[time.server]}, {rangeText(time)}
                </li>
              ))}
            </ol>
            <a
              className="action gold"
              href="#key"
              onClick={(event) => {
                const { server: bestServer, start, length } = times[0];
                setPlan({ server: bestServer, start, length });
                goTo('key')(event);
              }}
            >
              Make a key for the best time
            </a>
          </div>
        </section>

        <section id="guard" tabIndex={-1}>
          {still(isAllowed ? 'allowed' : 'stopped')}
          <div className="words">
            <h2>Guard your <br />deployments</h2>
            <p>
              Before new code goes to a server, the pipeline asks Envault who has booked it. It stops
              everybody else.
            </p>
            <Choice legend="Who deploys to Staging" options={DEPLOYMENTS} value={person} onChange={setPerson} />
            <p className={isAllowed ? 'output' : 'output refused'} role="status">
              {isAllowed ? `ALLOWED: ${inUseUntil}.` : `STOPPED: ${inUseUntil} for "${inUse.what}".`}
            </p>
          </div>
        </section>

        <section id="usage" tabIndex={-1}>
          {still('usage')}
          <div className="words">
            <h2>See the <br />busy hours</h2>
            <p>The usage page adds up every booking. A long ray means that the servers were busy at that time of the day.</p>
            <input
              type="range"
              className="slider"
              min="0"
              max="23"
              value={hour}
              onChange={(event) => setHour(Number(event.target.value))}
              aria-label="Hour of the day"
              aria-valuetext={hourText(hour * 2)}
            />
            <p className="chosen" role="status">
              {hourText(hour * 2)} to {hourText(hour * 2 + 2)}: {HOURS_USED[hour]} hours booked in 28 days
              {HOURS_USED[hour] === BUSIEST && ', more than at any other time'}
            </p>
          </div>
        </section>

        <section id="log" tabIndex={-1}>
          {still(changed !== undefined && check === 'done' ? 'broken' : 'log')}
          <div className="words">
            <h2>Check <br />the log</h2>
            <p>
              Each bolt around the door is one entry in the activity log. It carries the fingerprint of
              the entry before it, so the check notices when somebody changes an old one.
            </p>
            <div className="actions">
              <button type="button" className="action gold" onClick={checkLog}>Check the log</button>
              {changed === undefined ? (
                <button type="button" className="action" onClick={() => changeEntry(EXAMPLE_ENTRY - 1)}>Change an entry</button>
              ) : (
                <button type="button" className="action" onClick={() => changeEntry(undefined)}>Change it back</button>
              )}
            </div>
            <LogResult check={check} changed={changed} />
          </div>
        </section>

        <section id="end" tabIndex={-1}>
          {still('free')}
          <div className="words">
            <h2>Come in</h2>
            <p>
              {IS_DEMO
                ? 'See the board of a made-up team, and book your own time. You need no account.'
                : 'Log in to see the board of your team and to book your own time.'}
            </p>
            <Link to={ENTRANCE.to} className="action gold">{ENTRANCE.text}</Link>
            {!IS_DEMO && <p>New here? An admin of your team can send you an invite link.</p>}
            <p className="hint">All bookings and numbers on this page are examples.</p>
          </div>
        </section>
      </main>
    </div>
  );
}

function LogResult({ check, changed }) {
  const isBroken = check === 'done' && changed !== undefined;
  return (
    <p className={isBroken ? 'chosen refused' : 'chosen'} role="status">
      {check === 'none' && (changed === undefined
        ? `${ENTRIES} entries`
        : `Somebody has changed entry ${changed + 1}. Will the check find it?`)}
      {check === 'running' && 'Checking every entry…'}
      {check === 'done' && (changed === undefined
        ? `All ${ENTRIES} entries are exactly as they were written.`
        : `The log is broken at entry ${changed + 1}. That entry was changed, or one is missing there.`)}
    </p>
  );
}
