// Starts a hidden Chrome or Edge and controls it. The paint tool draws with it, and the tests use
// the website in it. The browser has its own way to be controlled, so this needs no package.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const END = '\0'; // comes after every message
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function startBrowser() {
  const path = BROWSERS.find(existsSync);
  if (!path) throw new Error('No Chrome or Edge was found. If yours is somewhere else, add it in tools/browser.mjs.');
  const profile = await mkdtemp(join(tmpdir(), 'envault-browser-'));
  // The commands go through two pipes. When these end, the browser closes by itself, so it can't
  // stay behind if this program is stopped halfway.
  const program = spawn(path, [
    '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const [toBrowser, fromBrowser] = program.stdio.slice(3);

  const waiting = new Map(); // for each command without an answer, what to do with it
  const listeners = new Map(); // for each page, who wants to know what happens there
  let count = 0;
  let received = '';

  function receive(message) {
    const { id, sessionId, result, error, method, params } = JSON.parse(message);
    if (!id) return listeners.get(sessionId)?.(method, params);
    const { done, fail } = waiting.get(id);
    waiting.delete(id);
    return error ? fail(new Error(error.message)) : done(result);
  }
  fromBrowser.setEncoding('utf8').on('data', (text) => {
    received += text;
    if (!text.includes(END)) return; // a picture comes in many parts
    const messages = received.split(END);
    received = messages.pop();
    messages.forEach(receive);
  });
  const closed = new Promise((done) => {
    program.once('close', () => {
      waiting.forEach(({ fail }) => fail(new Error('The browser has closed.')));
      done();
    });
  });
  toBrowser.on('error', () => {}); // it closed while a command was on its way, which "close" reports

  /** Sends one command, to a page or to the browser itself, and waits for the answer. */
  const send = (method, params, sessionId) => new Promise((done, fail) => {
    count += 1;
    waiting.set(count, { done, fail });
    toBrowser.write(JSON.stringify({ id: count, method, params, sessionId }) + END);
  });

  /** Opens an address in a window that shares nothing with the others, like a private window. */
  async function open(address, onEvent) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: address, browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    listeners.set(sessionId, onEvent);
    const sendToPage = (method, params) => send(method, params, sessionId);

    /** Runs code in the page and returns what it gives. */
    async function run(code) {
      const { result, exceptionDetails: problem } = await sendToPage('Runtime.evaluate', {
        expression: code, awaitPromise: true, returnByValue: true,
      });
      if (problem) throw new Error(problem.exception?.description ?? problem.text);
      return result.value;
    }
    return { send: sendToPage, run, close: () => send('Target.disposeBrowserContext', { browserContextId }) };
  }

  async function close() {
    toBrowser.end();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 10 }).catch(() => {});
  }
  return { open, close };
}
