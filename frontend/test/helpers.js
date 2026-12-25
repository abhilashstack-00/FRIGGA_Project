// Builds the website, starts it with the real API on a temporary database, and uses it in a hidden
// browser: with the mouse and the keyboard, and finding things by the words a person sees.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';
import { app } from '../../backend/src/app.js';
import { addDemoData, DEMO_PASSWORD } from '../../backend/src/seed/demoData.js';
import { clearDatabase, startDatabase, stopDatabase } from '../../backend/test/helpers.js';
import { startBrowser, wait } from '../tools/browser.mjs';

export const PHONE_WIDTH = 390;

process.env.NODE_ENV = 'development'; // with this, React reports mistakes in the browser's console

const website = {
  root: fileURLToPath(new URL('..', import.meta.url)),
  // Not "dist", because the backend would serve that. The demo is a different website, and both are tested at once.
  build: { outDir: `node_modules/.website-to-test${process.env.DEMO_MODE ? '-demo' : ''}` },
  logLevel: 'error',
};

let api;
let websiteServer;
let browser;
let openPages = [];

export async function startWebsite() {
  await startDatabase();
  api = app.listen(0);
  await once(api, 'listening');
  await build(website);
  websiteServer = await preview({
    ...website,
    preview: { port: 5195, strictPort: false, proxy: { '/api': `http://localhost:${api.address().port}` } },
  });
  browser = await startBrowser();
}

export async function stopWebsite() {
  await browser?.close();
  await websiteServer?.close();
  api?.close();
  await stopDatabase();
}

export async function startWithDemoData() {
  await clearDatabase();
  await addDemoData();
}

// No page may show an error in the browser's console, even if a person wouldn't see it.
export async function closePages() {
  const problems = openPages.flatMap((page) => page.problems);
  await Promise.all(openPages.map((page) => page.close()));
  openPages = [];
  assert.deepEqual(problems, []);
}

// These two run inside the page. A field is found by its label, and a button or a link by its text.
// "inside" is a text in the list item to look in, for buttons that every item has.
async function findPlace(name, inside) {
  const isMeant = (element) => [element.innerText, element.ariaLabel].some((text) => text?.trim().startsWith(name));
  const area = inside ? [...document.querySelectorAll('li')].find((item) => item.innerText.includes(inside)) : document;
  const field = [...(area?.querySelectorAll('label') ?? [])].find(isMeant)?.querySelector('input, select, textarea');
  const element = field ?? [...(area?.querySelectorAll('button, a') ?? [])].find(isMeant);
  if (!element || element.disabled) return null;
  element.scrollIntoView({ block: 'center' });
  const before = element.getBoundingClientRect();
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const { left, top, width, height } = element.getBoundingClientRect();
  if (left !== before.left || top !== before.top) return null; // it is still moving
  const place = { x: left + width / 2, y: top + height / 2 };
  return element.contains(document.elementFromPoint(place.x, place.y)) ? place : null; // not if something covers it
}
function useField(name, option) {
  const field = [...document.querySelectorAll('label')]
    .find((label) => label.innerText.trim().startsWith(name))?.querySelector('input, select, textarea');
  if (option === undefined) return field?.selectedOptions?.[0].text ?? field?.value;
  const { value } = [...(field?.options ?? [])].find(({ text }) => text === option) ?? {};
  if (value === undefined) return false;
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

export async function openPage(address, { isPhone = false } = {}) {
  const problems = [];
  const requests = new Set(); // those that have no answer yet
  const window = await browser.open('about:blank', (event, details) => {
    if (event === 'Network.requestWillBeSent') requests.add(details.requestId);
    if (event === 'Network.loadingFinished' || event === 'Network.loadingFailed') requests.delete(details.requestId);
    if (event === 'Runtime.exceptionThrown') problems.push(details.exceptionDetails.exception?.description);
    if (event === 'Runtime.consoleAPICalled' && details.type === 'error') {
      problems.push(details.args.map(({ value, description }) => value ?? description).join(' '));
    }
    // The answer to every "Are you sure?" is yes.
    if (event === 'Page.javascriptDialogOpening') window.send('Page.handleJavaScriptDialog', { accept: true });
  });
  const inPage = (action, ...details) => window.run(`(${action})(...${JSON.stringify(details)})`);
  const text = () => window.run('document.body?.innerText ?? ""');

  // Pages need a moment, so everything is tried again for up to 10 seconds. An error only means
  // "not yet", because a page can be on its way to the next one.
  async function until(attempt, what) {
    for (const end = Date.now() + 10_000; Date.now() < end; await wait(50)) {
      const answer = await attempt().catch(() => null);
      if (answer) return answer;
    }
    throw new Error(`${what}. The page shows:\n${await text()}`);
  }
  async function click(name, inside) {
    // Not while something is loading, because a list with new data can move the button away. It looks
    // twice, because loading can also start while it searches.
    const place = await until(async () => {
      const found = requests.size === 0 && await inPage(findPlace, name, inside);
      return requests.size === 0 && found;
    }, `"${name}" can't be clicked`);
    await Promise.all(['mousePressed', 'mouseReleased'].map((type) =>
      window.send('Input.dispatchMouseEvent', { type, ...place, button: 'left', clickCount: 1 })));
  }

  await window.send('Runtime.enable');
  await window.send('Page.enable');
  await window.send('Network.enable');
  await window.send('Emulation.setDeviceMetricsOverride', {
    width: isPhone ? PHONE_WIDTH : 1280, height: 900, deviceScaleFactor: 1, mobile: isPhone,
  });
  if (isPhone) await window.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await window.send('Page.navigate', { url: new URL(address, websiteServer.resolvedUrls.local[0]).href });

  const page = {
    ...window,
    problems,
    text,
    until,
    click,
    see: (words) => until(async () => (await text()).includes(words), `"${words}" is missing`),
    notSee: (words) => until(async () => !(await text()).includes(words), `"${words}" is still there`),
    read: (field) => until(() => inPage(useField, field), `The field "${field}" is empty or missing`),
    choose: (field, option) => until(() => inPage(useField, field, option), `"${field}" has no option "${option}"`),
    async fill(field, words) {
      await click(field);
      await window.run('document.activeElement.select()');
      await window.send('Input.insertText', { text: words });
    },
  };
  openPages.push(page);
  return page;
}

export async function logIn(email, address = '/login', options) {
  const page = await openPage(address, options);
  await page.fill('Email', email);
  await page.fill('Password', DEMO_PASSWORD);
  await page.click('Log in');
  await page.see('Your bookings'); // the board has loaded
  return page;
}
