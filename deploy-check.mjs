// Asks Envault whether a person may deploy to a test server right now.
//
//   node deploy-check.mjs Staging priya@example.com
//   node deploy-check.mjs Staging priya@example.com --minutes 20
//
// Run it in a pipeline before the step that deploys. If the server isn't theirs, it ends with
// exit code 1, and that stops the pipeline. The person can be an Envault email or a GitHub
// username. On GitHub you can leave it out, because GitHub says who started the pipeline.
//
// The booking has to last until the deployment is done. Say with --minutes how long yours takes.
// Without it, Envault asks for 5 minutes.
import { parseArgs } from 'node:util';

// Without these two settings it asks the Envault on your own computer.
const address = process.env.ENVAULT_URL || 'http://localhost:5000';
const key = process.env.ENVAULT_DEPLOY_KEY || 'demo-deploy-key';
const { values: { minutes }, positionals } = readCommand();
const [server, person = process.env.GITHUB_ACTOR] = positionals;

function readCommand() {
  try {
    return parseArgs({ allowPositionals: true, options: { minutes: { type: 'string' } } });
  } catch (error) {
    console.error(`STOPPED: ${error.message}`); // such as a misspelled --minutes
    process.exit(1);
  }
}

const formatTime = (time) =>
  new Date(time).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

async function askEnvault() {
  if (!server || !person) {
    return { problem: 'Say which server and who is deploying, such as: node deploy-check.mjs Staging priya@example.com' };
  }
  try {
    const response = await fetch(new URL('/api/deploy-checks', address), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ server, person, minutes }),
      signal: AbortSignal.timeout(90_000), // a free host can need a minute to wake up
    });
    const { booking, message, details } = await response.json();
    if (response.ok) return { booking };
    const conflict = details?.conflict;
    return {
      problem: conflict
        ? `${conflict.user.name} has ${server} until ${formatTime(conflict.end)} for "${conflict.purpose}".`
        : message,
    };
  } catch {
    // No answer is no permission. Letting it through would be a guess.
    return { problem: `Envault at ${address} didn't answer, so there is no way to know who has ${server}.` };
  }
}

const { booking, problem } = await askEnvault();
if (booking) {
  console.log(`ALLOWED: ${booking.user.name} has ${server} until ${formatTime(booking.end)}.`);
} else {
  console.error(`STOPPED: ${problem}`);
  process.exitCode = 1;
}
