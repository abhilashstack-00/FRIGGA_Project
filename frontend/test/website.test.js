import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { Booking } from '../../backend/src/models/Booking.js';
import { LogEntry } from '../../backend/src/models/LogEntry.js';
import { DEMO_PASSWORD } from '../../backend/src/seed/demoData.js';
import { getUsage } from '../../backend/src/services/usageService.js';
import {
  closePages, logIn, openPage, PHONE_WIDTH, startWebsite, startWithDemoData, stopWebsite,
} from './helpers.js';

// In the demo data, Priya has Staging now, and QA 2 is free all day.
before(startWebsite);
after(stopWebsite);
beforeEach(startWithDemoData);
afterEach(closePages);

test('visitors come in from the home page, but not with a wrong password', async () => {
  const page = await openPage('/');
  await page.see('A team shares a few test servers.');
  await page.click('Log in');
  await page.fill('Email', 'priya@example.com');
  await page.fill('Password', 'not-her-password');
  await page.click('Log in');
  await page.see('Email or password is incorrect.');
  await page.fill('Password', DEMO_PASSWORD);
  await page.click('Log in');
  await page.see('2 of 4 servers are free right now');
  await page.click('Log out');
  await page.see('A team shares a few test servers.');
});

test('a booking shows up on the board, can be made longer and is given back', async () => {
  const page = await logIn('rahul@example.com');
  await page.choose('Server', 'QA 2');
  await page.choose('Length', '30 min');
  await page.fill('What is it for?', 'Trying the cart page');
  await page.click('Book QA 2');
  await page.see('Booked. QA 2 is yours from');
  await page.see('Only QA 1 is free right now');

  const saved = () => Booking.findOne({ purpose: 'Trying the cart page' }).lean();
  assert.equal((await saved()).slots.length, 1);
  await page.click('Add 30 minutes', 'Trying the cart page');
  await page.until(async () => (await saved()).slots.length === 2, 'The booking is not longer');
  await page.click('Release', 'Trying the cart page');
  await page.notSee('Trying the cart page');
  assert.equal((await saved()).status, 'released');
  await page.see('2 of 4 servers are free right now');
});

test('a taken time is refused, and the page says who has it', async () => {
  const page = await logIn('rahul@example.com');
  await page.choose('Server', 'Staging');
  await page.fill('What is it for?', 'Login bug fix');
  await page.click('Book Staging');
  await page.see('Priya has Staging from');
  await page.see('Pick another time or server.');
  assert.equal(await page.read('What is it for?'), 'Login bug fix'); // nothing has to be typed again
});

test('a suggested slot fills in the form', async () => {
  const page = await logIn('rahul@example.com');
  // The next day, because the finder only looks until midnight.
  const heading = () => page.run("document.querySelector('.booking-form h2').innerText");
  const today = await heading();
  await page.click('Next day');
  await page.until(async () => (await heading()) !== today, 'The form is still about today');

  await page.fill('What is it for?', 'Payment page release check');
  await page.click('Suggest a slot');
  const best = await page.until(() => page.run("document.querySelector('.suggestions li')?.innerText"), 'There is no suggestion');
  assert.match(best, /Staging/);
  assert.match(best, /Known for "payment", "page", "release", "check"/);
  await page.click('Choose Staging');
  await page.until(async () => (await page.read('Server')) === 'Staging', 'The form has another server');
});

test('the log check finds an entry that was changed and one that is missing', async () => {
  const page = await logIn('priya@example.com');
  await page.click('Activity');
  await page.see('Priya booked Staging');
  await page.click('Check the log');
  await page.see('All 8 entries are exactly as they were written.');

  await LogEntry.updateOne({ number: 5 }, { person: 'Rahul' });
  await page.click('Check the log');
  await page.see('The log is broken at entry 5.');
  const marked = "document.querySelector('.log-broken')?.innerText.includes('Rahul booked Staging')";
  await page.until(() => page.run(marked), 'The changed entry is not marked');

  await LogEntry.updateOne({ number: 5 }, { person: 'Priya' });
  const minuteAgo = new Date(Date.now() - 60 * 1000);
  await Booking.updateOne({ purpose: 'Checkout load run', status: 'active' }, { unlogged: 1, updatedAt: minuteAgo }, { timestamps: false });
  await page.click('Check the log');
  await page.see('but some are missing. They could not be saved at the time: Load test,');
});

test('an admin invites someone, and the link works once', async () => {
  const admin = await logIn('admin@example.com');
  await admin.click('People');
  await admin.fill('Who do you want to invite?', 'Meera');
  await admin.click('Create invite link');
  const link = await admin.read('Send this link to Meera');

  const join = async (email) => {
    const page = await openPage(link);
    await page.fill('Name', 'Meera');
    await page.fill('Email', email);
    await page.fill('Password', DEMO_PASSWORD);
    await page.click('Create account');
    return page;
  };
  const meera = await join('meera@example.com');
  await meera.see('2 of 4 servers are free right now');
  assert.doesNotMatch(await meera.text(), /People|Servers/); // these pages are for admins
  await (await join('someone@example.com')).see("This invite link doesn't work any more.");
});

test('an admin adds and removes a server, but not one that is booked', async () => {
  const page = await logIn('admin@example.com');
  await page.click('Servers');
  await page.fill('Name', 'Docs');
  await page.click('Add server');
  await page.see('Added Docs.');
  await page.click('Remove', 'Docs');
  await page.see('Removed Docs.');
  await page.click('Remove', 'QA 1');
  await page.see('QA 1 still has bookings.');
});

test('the usage page shows the numbers of the API', async () => {
  const { totals, servers } = await getUsage();
  const page = await logIn('priya@example.com');
  await page.click('Usage');
  await page.see(`${servers[0].name} is the busiest server`);
  const shown = await page.run("[...document.querySelectorAll('.totals dd:first-of-type')].map((number) => number.innerText)");
  assert.deepEqual(shown, [totals.bookings, totals.hours, totals.hoursGivenBack, 0].map(String));
});

test('every page fits on a phone', async () => {
  const page = await logIn('admin@example.com', '/login', { isPhone: true });
  for (const [link, words] of [
    ['Board', 'Your bookings'], ['Usage', 'When the servers are busy'], ['Activity', 'Asha Admin added'],
    ['Servers', 'Load test'], ['People', 'priya@example.com'], ['Account', 'Public SSH key'],
  ]) {
    await page.click(link);
    await page.see(words);
    // Not innerWidth, because a phone zooms out until everything fits, and that grows with it.
    const width = await page.run('document.documentElement.scrollWidth');
    assert.ok(width <= PHONE_WIDTH, `${link} is ${width} wide on a phone of ${PHONE_WIDTH}`);
  }
});
