// Walking through the vault: the place on the page is the place of the visitor. This file also
// moves the key, tries it in the lock, and follows the mouse.
import 'lenis/dist/lenis.css';
import gsap from 'gsap';
import Lenis from 'lenis';
import { bookingAt, bookingText, COUNT, findConflicts, FIRST, SERVERS, timeText } from './day.js';
import { createDoor } from './door.js';
import { BOLT_COUNT, BOLT_TIME } from './shapes.js';
import { mixStops, STOPS, UNLOCKED } from './stops.js';

const teethFor = (from, length) =>
  Array.from({ length: COUNT }, (_, box) => (box >= from && box < from + length ? 1 : 0));

/**
 * Prepares the vault. The first call of show() then starts the walk.
 *
 * page:     the element that holds one <section> for every stop
 * stage:    the element behind them, where the vault is drawn
 * signal:   ends the walk when the visitor leaves the page
 * onPlan:   the key now has another time
 * onAnswer: the lock has answered: 'taken', or 'opening' and then 'free', or null when the key is out again
 * onServer, onHour, onEntry: the visitor chose a ring, a ray or a bolt on the vault itself
 */
export async function prepareWalk({ page, stage, signal, onPlan, onAnswer, onServer, onHour, onEntry }) {
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  await Promise.all(['700 28px', '450 22px'].map((size) => document.fonts.load(`${size} "Archivo Variable"`)));
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const door = await createDoor(canvas).catch((error) => {
    canvas.remove();
    throw error;
  });
  if (signal.aborted) {
    door.remove();
    return undefined;
  }
  const { pose } = door;
  let choices; // what the visitor has chosen in the text

  // ---- Drawing: only when something has changed ------------------------------------------------

  let shown = STOPS.door; // what the vault looks like right now
  let needsDrawing = true;
  const redraw = () => (needsDrawing = true);
  const seconds = (duration) => (isCalm ? 0 : duration);
  function move(target, options) {
    gsap.to(target, { overwrite: 'auto', onUpdate: redraw, ...options, duration: seconds(options.duration) });
    redraw();
  }
  function tell() {
    const story = gsap.timeline({ onUpdate: redraw });
    redraw();
    return story;
  }
  // When everything stands still, one finer picture follows.
  const stillPicture = gsap.delayedCall(0.15, () => door.draw(shown, true)).pause();

  // ---- The stops on the page --------------------------------------------------------------------

  const lenis = isCalm ? undefined : new Lenis({
    autoRaf: false,
    lerp: 0.09,
    // The wheel waits while the visitor is on the way to a stop further away.
    virtualScroll: ({ event }) => {
      if (trip && event.cancelable) event.preventDefault();
      return !trip;
    },
  });
  const scrolled = () => (lenis ? lenis.scroll : window.scrollY);
  function scrollTo(top, options) {
    if (lenis) lenis.scrollTo(top, options);
    else window.scrollTo(0, top);
  }

  let stops = [];
  let lastStop; // the id of the stop where the visitor rests, or is going to
  let trip; // a walk to a stop further away: { start: what was visible, to: id, part }
  const indexOf = (id) => stops.findIndex((stop) => stop.id === id);

  function measure() {
    const before = stops[indexOf(lastStop)]?.top;
    // A stop with more text than fits in the window is taller. Then there is more than one
    // place to rest: from its top to where its bottom reaches the bottom of the window.
    stops = [...page.querySelectorAll('section')].map(({ id, offsetTop: top, offsetHeight: height }) =>
      ({ id, top, bottom: top + Math.max(0, height - window.innerHeight) }));
    lenis?.resize();
    const after = stops[indexOf(lastStop)]?.top;
    if (before === undefined || after === undefined || before === after) return;
    // The stop has moved, and the visitor moves along. A visitor on the way there is taken to it.
    if (lenis?.isScrolling === 'smooth') travel(lastStop);
    else scrollTo(scrolled() + after - before, { immediate: true, force: true });
  }

  /** Between which two stops a place on the page is, and how far from the first one. */
  function placeAt(scroll) {
    const index = Math.max(0, stops.findLastIndex(({ top }) => top <= scroll + 0.5));
    const here = stops[index];
    const next = stops[index + 1] ?? here;
    const isOnTheWay = next !== here && scroll > here.bottom + 0.5;
    return {
      from: here.id,
      to: next.id,
      part: isOnTheWay ? Math.min(1, (scroll - here.bottom) / (next.top - here.bottom)) : 0,
      index,
    };
  }

  function goTo(id) {
    const distance = Math.abs(indexOf(id) - indexOf(lastStop));
    lastStop = id;
    page.querySelector(`#${id}`).focus({ preventScroll: true }); // so that the Tab key goes on from there
    if (isCalm || (distance <= 1 && !trip)) {
      const duration = id === 'board' ? 2.2 : 1.5; // it is a longer way into the room
      scrollTo(stops[indexOf(id)].top, { duration, easing: gsap.parseEase('power2.inOut') });
    } else {
      travel(id);
    }
  }

  /**
   * The page goes to a stop at once, and the vault follows in one movement. That is for stops
   * further away, because walking past every stop in between would be too much.
   */
  function travel(id) {
    if (trip) gsap.killTweensOf(trip);
    trip = { start: shown, to: id, part: 0 };
    scrollTo(stops[indexOf(id)].top, { immediate: true, force: true });
    const { children } = page.querySelector(`#${id}`); // the lock has no text before it answers
    if (children.length) gsap.from(children, { opacity: 0, duration: 0.7, delay: 0.7, clearProps: 'opacity' });
    gsap.to(trip, {
      part: 1,
      duration: 2,
      ease: 'none',
      onUpdate: redraw,
      onComplete() {
        trip = undefined;
        settle.restart(true); // the keyboard may have moved the page in the meantime
      },
    });
  }

  // Between two stops there is nothing to read. So one turn of the wheel is one step, also while
  // the page is still moving, and the page always comes to rest at a stop.
  let isPressed = false;
  let began; // where the page was when the wheel began to turn, counted in stops
  const settle = gsap.delayedCall(0.12, () => {
    if (isPressed) {
      settle.restart(true);
      return;
    }
    const { from, part, index } = placeAt(lenis.targetScroll);
    const moved = index + part - (began ?? indexOf(lastStop));
    began = undefined;
    if (part === 0) {
      lastStop = from;
      return;
    }
    const steps = Math.abs(moved) < 0.02 ? 0 : Math.sign(moved) * Math.max(1, Math.round(Math.abs(moved)));
    const { id, top, bottom } = stops[gsap.utils.clamp(0, stops.length - 1, indexOf(lastStop) + steps)];
    // The door is heavy, so walking in before it is open takes longer.
    const [duration, ease] = id === 'board' && pose.open < 1 ? [2.2, 'power2.inOut'] : [1.2, 'power2.out'];
    scrollTo(steps < 0 ? bottom : top, { duration, easing: gsap.parseEase(ease) });
    lastStop = id;
  }).pause();
  lenis?.on('virtual-scroll', () => {
    const { index, part } = placeAt(lenis.scroll);
    began ??= index + part;
    settle.restart(true);
  });
  lenis?.on('scroll', () => {
    if (lenis.isScrolling === 'native' && !trip) settle.restart(true);
  });

  // ---- The key in the lock --------------------------------------------------------------------------

  let answer = 'none'; // 'none', 'waiting', 'taken' or 'free'
  let lockStory = tell();

  function tryKey() {
    const { plan } = choices;
    const conflicts = findConflicts(plan);
    answer = conflicts.length ? 'taken' : 'free';
    lockStory.kill();
    lockStory = tell();
    if (conflicts.length) {
      // The key goes in with its tip first, so the latest half hour that is taken stops it.
      let lastTaken = plan.start + plan.length - 1;
      while (!bookingAt(plan.server, lastTaken)) lastTaken -= 1;
      lockStory
        .to(pose, { insert: door.stopsAt(lastTaken - FIRST), duration: 0.75, ease: 'power2.in' })
        .to(pose, { red: 1, duration: 0.2 })
        .to(pose, { turn: 0.09, duration: 0.07, repeat: 5, yoyo: true, ease: 'sine.inOut' }, '<')
        .call(onAnswer, ['taken'], '<0.2');
    } else {
      door.showBoard({ ...plan, who: 'You', what: 'Your new time' });
      onAnswer('opening');
      lockStory
        .to(pose, { insert: 1, duration: 0.95, ease: 'power2.inOut' })
        .to(pose, { turn: 1, duration: 0.75, ease: 'back.out(1.6)' })
        .to(pose, { booked: 1, duration: 0.7, ease: 'power1.inOut' }, '<0.15')
        .to(pose, { open: BOLT_TIME, duration: 0.3, ease: 'power2.in' }, '<0.45')
        .to(pose, { open: 1, duration: 2.5, ease: 'power2.inOut' })
        .call(onAnswer, ['free'], '<1.5');
    }
    if (isCalm) lockStory.progress(1);
  }

  /** Back to a shut door with the key in front of it. */
  function takeKeyOut(then) {
    lockStory.kill();
    lockStory = tell();
    lockStory.to(pose, { open: 0, duration: pose.open, ease: 'power2.inOut' });
    if (answer === 'free') lockStory.call(door.showBoard); // without the visitor's time
    lockStory
      .to(pose, { booked: 0, red: 0, turn: 0, duration: 0.25 })
      .to(pose, { insert: 0, duration: 0.45, ease: 'power2.out' }, '<');
    if (then) lockStory.call(then);
    answer = 'none';
    onAnswer(null);
    if (isCalm) lockStory.progress(1);
  }

  /** Takes the key out, cuts it for another time and tries it again. */
  function tryAgain(plan) {
    takeKeyOut(() => {
      show({ ...choices, plan });
      onPlan(plan);
      gsap.delayedCall(seconds(0.5), () => {
        if (answer !== 'waiting') return; // the visitor has walked back
        if (lastStop === 'lock') tryKey();
        else answer = 'none'; // they have walked on, so the key waits until they come back
      });
    });
    answer = 'waiting';
  }

  // ---- The stops that explain the project ----------------------------------------------------------------

  /** The best times slide to their places on the rings. */
  function slideTimes() {
    pose.found = 0;
    move(pose, { found: 1, duration: 1.3, ease: 'power3.out' });
  }

  // A deployment is a key too. The key of somebody without a booking has no teeth.
  let guardStory = tell();
  function deploy() {
    guardStory.kill();
    guardStory = tell();
    guardStory
      .to(pose.guard, { insert: 0, turn: 0, red: 0, duration: 0.3 })
      .to(pose.guard.teeth, { endArray: teethFor(0, choices.isAllowed ? 5 : 0), duration: 0.2 }, '<');
    if (choices.isAllowed) {
      guardStory
        .to(pose.guard, { insert: 1, duration: 0.9, ease: 'power2.inOut' })
        .to(pose.guard, { turn: 1, duration: 0.7, ease: 'back.out(1.6)' });
    } else {
      guardStory
        .to(pose.guard, { insert: 0.2, duration: 0.4, ease: 'power2.in' })
        .to(pose.guard, { red: 1, duration: 0.2 })
        .to(pose.guard, { turn: 0.09, duration: 0.07, repeat: 5, yoyo: true, ease: 'sine.inOut' }, '<');
    }
    if (isCalm) guardStory.progress(1);
  }

  /** A light runs from entry to entry and stops at one that was changed. Resolves at the end. */
  function checkLog() {
    const { changed } = choices;
    const count = changed === undefined ? BOLT_COUNT : changed + 1;
    return new Promise((done) => {
      move(pose, { rest: 0.15, duration: 0.3 });
      pose.checked = 0;
      move(pose, { checked: count, duration: count * 0.08, ease: 'none', onComplete: done });
    });
  }

  // ---- What the visitor chooses in the text --------------------------------------------------------------

  /** choices: { plan, bookings, server, times, isAllowed, hour, changed } */
  function show(newChoices) {
    const before = choices ?? {};
    const isNew = (name) => newChoices[name] !== before[name];
    if (!choices) gsap.ticker.add(tick);
    choices = newChoices;
    const { plan, server, times, hour, changed } = choices;
    if (isNew('plan')) {
      door.setPlan(plan, findConflicts(plan));
      move(pose.teeth, { endArray: teethFor(plan.start - FIRST, plan.length), duration: 0.4, ease: 'back.out(2)' });
    }
    if (isNew('server')) move(pose, { ring: SERVERS[server].radius, duration: 0.6, ease: 'power2.inOut' });
    if (isNew('times')) {
      door.setTimes(times);
      if (at === 'finder') slideTimes();
    }
    if (isNew('isAllowed') && at === 'guard') deploy();
    if (isNew('hour') || isNew('changed')) {
      Object.assign(door.chosen, { hour, changed });
      if (isNew('changed')) move(pose, { checked: 0, rest: 0.35, duration: 0.3 });
      redraw();
    }
  }

  // ---- The mouse ---------------------------------------------------------------------------------------

  const lookX = gsap.quickTo(pose, 'lookX', { duration: 0.9, ease: 'power3', onUpdate: redraw });
  const lookY = gsap.quickTo(pose, 'lookY', { duration: 0.9, ease: 'power3', onUpdate: redraw });
  const tip = Object.assign(document.createElement('div'), { className: 'tip', hidden: true });
  page.append(tip);
  let at; // the id of the stop where the visitor is, or undefined on the way
  let drag;

  function showTip(text, x, y) {
    tip.hidden = !text;
    if (!text) return;
    tip.textContent = text;
    tip.style.left = `${Math.min(x + 18, window.innerWidth - tip.offsetWidth - 12)}px`;
    tip.style.top = `${Math.min(y + 18, window.innerHeight - tip.offsetHeight - 12)}px`;
  }

  function slotText({ server, halfHour }) {
    const booking = bookingAt(server, halfHour, choices.bookings);
    return booking ? bookingText(booking) : `${SERVERS[server].name} is free at ${timeText(halfHour)}`;
  }

  /** What is under the mouse on the door, and whether a click does something there. */
  function pointAt(x, y) {
    if (['door', 'how', 'finder'].includes(at)) {
      const slot = door.slotUnder(x, y);
      if (slot) return { text: slotText(slot), pick: at === 'how' ? () => onServer(slot.server) : undefined };
    }
    if (at === 'log') {
      const entry = door.entryUnder(x, y);
      if (entry !== undefined) return { text: `Entry ${entry + 1}`, pick: () => onEntry(entry) };
    }
    return {};
  }

  const listen = (target, type, listener) => target.addEventListener(type, listener, { signal });

  listen(window, 'pointermove', (event) => {
    const { clientX: x, clientY: y, target } = event;
    if (drag) {
      const place = door.placeUnder(x, y, drag.z);
      const lock = door.lockOnScreen();
      const distance = Math.hypot(x - lock.x, y - lock.y) / window.innerHeight;
      move(pose, {
        carryX: place.x - drag.x,
        carryY: place.y - drag.y,
        carried: drag.hasMoved ? gsap.utils.clamp(0, 1, 1 - (distance - 0.08) / 0.14) : 0,
        duration: 0.18,
      });
      drag.hasMoved ||= Math.hypot(x - drag.startX, y - drag.startY) > 6;
      return;
    }
    if (event.pointerType === 'mouse' && !isCalm) {
      lookX((x / window.innerWidth) * 2 - 1);
      lookY(1 - (y / window.innerHeight) * 2);
    }
    const { x: torchX, y: torchY } = door.placeUnder(x, y, 0.6);
    move(door.torch, { x: torchX, y: torchY, z: 0.4, duration: 0.25 });

    const isOnDoor = target === canvas;
    const { text, pick } = isOnDoor ? pointAt(x, y) : {};
    showTip(text, x, y);
    canvas.style.cursor = at === 'key' && isOnDoor && door.isOnKey(x, y) ? 'grab' : pick ? 'pointer' : '';
    if (at === 'usage' && isOnDoor) {
      const hour = door.hourUnder(x, y);
      if (hour !== undefined && hour !== choices.hour) onHour(hour);
    }
  });
  listen(document.documentElement, 'pointerleave', () => {
    showTip();
    move(door.torch, { z: 0, duration: 0.5 });
  });

  listen(window, 'pointerdown', () => (isPressed = true));
  for (const end of ['pointerup', 'pointercancel']) listen(window, end, () => (isPressed = false));

  listen(canvas, 'pointerdown', (event) => {
    const { clientX: x, clientY: y } = event;
    pointAt(x, y).pick?.();
    if (at !== 'key' || !door.isOnKey(x, y)) return;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
    const z = 7.2;
    const { x: placeX, y: placeY } = door.placeUnder(x, y, z);
    drag = { x: placeX, y: placeY, z, startX: x, startY: y, hasMoved: false };
  });
  for (const end of ['pointerup', 'pointercancel']) {
    listen(canvas, end, () => {
      if (!drag) return;
      const isAtLock = !drag.hasMoved || pose.carried > 0.5;
      drag = undefined;
      canvas.style.cursor = '';
      if (isAtLock && end === 'pointerup') {
        goTo('lock');
        move(pose, { carryX: 0, carryY: 0, carried: 0, duration: 1.4 });
      } else {
        move(pose, { carryX: 0, carryY: 0, carried: 0, duration: 0.7, ease: 'back.out(1.4)' });
      }
    });
  }

  // ---- Every frame -----------------------------------------------------------------------------------------

  /** What the vault looks like at a stop. At the lock this depends on the key. */
  function stopOf(id) {
    if (id !== 'lock' || pose.open === 0) return STOPS[id];
    return { ...mixStops(STOPS.lock, UNLOCKED, pose.open), open: pose.open };
  }

  function arrive(id) {
    at = id;
    if (isCalm) lastStop = id;
    showTip();
    if (id === 'lock' && answer === 'none') tryKey();
    if (id === 'finder') slideTimes();
    if (id === 'guard') deploy();
  }

  let lastPlace = {};
  function tick(time) {
    lenis?.raf(time * 1000);
    const place = trip ? { from: 'trip', to: trip.to, part: trip.part } : placeAt(scrolled());
    if (isCalm) place.part = Math.round(place.part);
    const { from, to, part } = place;
    if (from !== lastPlace.from || to !== lastPlace.to || part !== lastPlace.part) redraw();
    lastPlace = place;

    const stop = part < 0.01 ? from : part > 0.99 ? to : undefined;
    if (stop !== at) arrive(stop);
    // Walking back from the lock takes the key along.
    const nearest = part < 0.6 ? from : to;
    if (answer !== 'none' && ['door', 'key'].includes(nearest)) takeKeyOut();

    if (!needsDrawing) return;
    needsDrawing = false;
    shown = mixStops(trip ? trip.start : stopOf(from), stopOf(to), part);
    door.draw(shown);
    stillPicture.restart(true);
  }

  // ---- Start -----------------------------------------------------------------------------------------------

  function resize() {
    door.resize();
    measure();
    redraw();
  }
  listen(window, 'resize', resize);
  const resizer = new ResizeObserver(measure); // a stop can appear, and texts can change their height
  resizer.observe(page.querySelector('main'));
  // A laptop that wakes up may have lost everything the graphics chip had prepared.
  listen(canvas, 'webglcontextrestored', () => window.location.reload());
  window.history.scrollRestoration = 'manual';

  resize();
  // The visitor may have scrolled while the door was still loading.
  const start = placeAt(window.scrollY);
  lastStop = start.part < 0.5 ? start.from : start.to;
  scrollTo(stops[indexOf(lastStop)].top, { immediate: true, force: true });
  door.showBoard();
  door.warmUp();
  gsap.ticker.lagSmoothing(0);

  // Without "signal" as an option here, or this listener would be removed before it is called.
  signal.addEventListener('abort', () => {
    gsap.ticker.remove(tick);
    gsap.globalTimeline.getChildren().forEach((animation) => animation.kill());
    resizer.disconnect();
    lenis?.destroy();
    window.history.scrollRestoration = 'auto';
    tip.remove();
    door.remove();
  });

  return { show, goTo, tryAgain, checkLog };
}
