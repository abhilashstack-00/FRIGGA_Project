// Saves the painted light into public/light, and then the still pictures for phones into
// public/stills. Run "npm run paint" after changing a colour, a shape or a view. The light needs
// the internet for the Poly Haven pictures. "npm run paint stills" only makes the still pictures.
// It draws in a hidden Edge or Chrome.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { startBrowser, wait } from '../tools/browser.mjs';

const JOBS = {
  light: { page: 'paint/', tasks: ["paint('front')", "paint('lock')", "paint('open')", "paint('door')", "paint('inside')", 'paintStudio()'] },
  stills: { page: 'paint/stills.html', tasks: ['drawStills()'] },
};
const wanted = process.argv[2] ? [process.argv[2]] : Object.keys(JOBS);

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({
  root,
  cacheDir: 'node_modules/.vite-paint', // so that a website that is running keeps its own
  server: { port: 5190, strictPort: false, watch: null },
  logLevel: 'error',
});
await server.listen();

const browser = await startBrowser();
try {
  for (const job of wanted) {
    const { page, tasks } = JOBS[job];
    const { run } = await browser.open(server.resolvedUrls.local[0] + page);
    for (let i = 0; i < 200 && !(await run('window.ready === true')); i += 1) await wait(200);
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
  await browser.close();
  await server.close();
}
