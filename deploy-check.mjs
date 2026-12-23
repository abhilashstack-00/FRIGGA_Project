// Asks EnvBook whether a person may deploy to a test server right now.
//
//   node deploy-check.mjs Staging priya@example.com
//
// Run it in a pipeline before the step that deploys. If the server isn't theirs, it ends with
// exit code 1, and that stops the pipeline. The person can be an EnvBook email or a GitHub
// username. On GitHub you can leave it out, because GitHub says who started the pipeline.

// Without these two settings it asks the EnvBook on your own computer.
const address = process.env.ENVBOOK_URL || 'http://localhost:5000';
const key = process.env.ENVBOOK_DEPLOY_KEY || 'demo-deploy-key';
const [server, person = process.env.GITHUB_ACTOR] = process.argv.slice(2);

const formatTime = (time) =>
  new Date(time).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

async function askEnvBook() {
  if (!server || !person) {
    return { problem: 'Say which server and who is deploying, such as: node deploy-check.mjs Staging priya@example.com' };
  }
  try {
    const response = await fetch(new URL('/api/deploy-checks', address), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ server, person }),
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
    return { problem: `EnvBook at ${address} didn't answer, so there is no way to know who has ${server}.` };
  }
}

const { booking, problem } = await askEnvBook();
if (booking) {
  console.log(`ALLOWED: ${booking.user.name} has ${server} until ${formatTime(booking.end)}.`);
} else {
  console.error(`STOPPED: ${problem}`);
  process.exitCode = 1;
}
