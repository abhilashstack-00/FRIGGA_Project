import { after, afterEach, before, test } from 'node:test';

process.env.DEMO_MODE = 'true'; // read when the API loads and the website is built
const { resetDemo } = await import('../../backend/src/services/demoService.js');
const { closePages, openPage, startWebsite, stopWebsite } = await import('./helpers.js');

before(async () => {
  await startWebsite();
  await resetDemo();
});
after(stopWebsite);
afterEach(closePages);

test('one click on the home page opens the board, and the refusal can be tried', async () => {
  const page = await openPage('/');
  await page.click('Try the demo');
  await page.see('This is a demo with made-up people and bookings.');
  await page.choose('Server', 'Staging');
  await page.fill('What is it for?', 'Trying the demo');
  await page.click('Book Staging');
  await page.see('Priya has Staging from');
  await page.click('Log out');
  await page.see('A team shares a few test servers.');
});

test('a link to /demo opens the board, also with the login of a guest who is gone', async () => {
  const page = await openPage('/demo');
  await page.see('Your bookings');
  const readName = () => page.run("document.querySelector('.header').innerText.match(/Guest \\d+/)[0]");
  const oldName = await readName();
  await resetDemo();
  await page.run("location.href = '/demo'"); // in the same window, so the old login is still saved
  await page.until(async () => (await readName()) !== oldName, 'There is no new guest');
  await page.see('Your bookings');
});
