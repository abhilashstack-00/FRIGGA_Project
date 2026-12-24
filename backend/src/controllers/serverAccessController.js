import { findAllowedLogin } from '../services/serverAccessService.js';

// Plain text, because a shell script on the server reads it: "priya ssh-ed25519 AAAA..." or
// "nobody". The script ends sessions on the word "nobody", never on an empty answer.
export async function show(req, res) {
  const login = await findAllowedLogin(req.testServer);
  res.type('text/plain').send(login ? `${login.serverAccount} ${login.sshKey}\n` : 'nobody\n');
}
