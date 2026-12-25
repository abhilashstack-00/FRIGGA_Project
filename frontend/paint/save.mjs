// Saves the painted light into public/light, and then the still pictures for phones into
// public/stills. Run "npm run paint" after changing a colour, a shape or a view. The light needs
// the internet for the Poly Haven pictures. "npm run paint stills" only makes the still pictures.
// It draws in a hidden Edge or Chrome on Windows.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];
const JOBS = {
  light: { page: 'paint/', tasks: ["paint('front')", "paint('lock')", "paint('open')", "paint('door')", "paint('inside')", 'paintStudio()'] },
  stills: { page: 'paint/stills.html', tasks: ['drawStills()'] },
};
const wanted = process.argv[2] ? [process.argv[2]] : Object.keys(JOBS);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Opens a page in the hidden browser, and returns a function that runs code in it. */
async function openPage(port, address) {
  const page = await (await fetch(`http://127.0.0.1:${port}/json/new?${address}`, { method: 'PUT' })).json();
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));

  let count = 0;
  const run = (expression) => new Promise((done, fail) => {
    const id = (count += 1);
    const listen = ({ data }) => {
      const answer = JSON.parse(data);
      if (answer.id !== id) return;
      socket.removeEventListener('message', listen);
      const problem = answer.result?.exceptionDetails;
      if (problem) fail(new Error(problem.exception?.description ?? problem.text));
      else done(answer.result.result.value);
    };
    socket.addEventListener('message', listen);
    socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  for (let i = 0; i < 200 && !(await run('window.ready === true')); i += 1) await wait(200);
  return run;
}

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({
  root,
  cacheDir: 'node_modules/.vite-paint', // so that a website that is running keeps its own
  server: { port: 5190, strictPort: false, watch: null },
  logLevel: 'error',
});
await server.listen();

const profile = await mkdtemp(join(tmpdir(), 'envault-paint-'));
const browser = spawn(BROWSERS.find(existsSync), [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

try {
  let port;
  for (let i = 0; i < 100 && !port; i += 1) {
    await wait(100);
    port = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').then((text) => text.split('\n')[0], () => undefined);
  }
  for (const job of wanted) {
    const { page, tasks } = JOBS[job];
    const run = await openPage(port, server.resolvedUrls.local[0] + page);
    const folder = new URL(`../public/${job}/`, import.meta.url);
    await mkdir(folder, { recursive: true });
    for (const task of tasks) {
      for (const [name, picture] of Object.entries(await run(task))) {
        const file = Buffer.from(picture.split(',')[1], 'base64');
        await writeFile(new URL(name, folder), file);
        console.log(`${job}/${name}: ${Math.round(file.length / 1024)} KB`);
      }
    }
  }
} finally {
  browser.kill();
  await server.close();
  await wait(500);
  await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
}
