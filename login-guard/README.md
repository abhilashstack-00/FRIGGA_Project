# Login guard

A booking in Envault doesn't lock the server itself. The login guard does: while it is installed on a Linux test server, a developer can only log in with SSH while they have that server booked.

## How it works

1. Rahul tries to log in to Staging. SSH runs `envault-guard login rahul` to ask which key may open that account.
2. The guard asks Envault who has Staging now. It proves that it is Staging with the server's own login key.
3. Envault answers `priya` with her public SSH key, or `nobody`.
4. The answer isn't `rahul`, so SSH gets no key for him and refuses the login.

Every minute, `envault-guard close-sessions` ends the sessions of everyone who doesn't have the server any more, with all the programs they left running. Save your work before your booking ends. An app that should keep running needs its own account.

Jobs that are planned with `cron` or `at` start without a login, so they would never ask the guard. The server refuses them for every account under the guard, even during a booking. A job that has to run every night needs its own account too.

If Envault doesn't answer, nobody new gets in, and open sessions stay open.

Only accounts in the group `envault` are affected. An admin and a deployment pipeline log in as before. The pipeline has the [deploy check](../README.md#try-the-deploy-check).

## Install it on a server

You need a Linux server with systemd, OpenSSH, `curl` and `pkill`.

1. In Envault, open **Servers** and click **Login key** next to the server.
2. Copy this folder to the server and run `sudo ./install.sh`. It asks for the address of Envault and the login key. If you install `cron` or `at` later, run it again.
3. Give each developer an account on the server, and put it under the guard: `sudo usermod -aG envault priya`. Don't give these accounts `sudo` or the group `docker`, or they can switch the guard off.
4. In Envault, open **People** and enter each person's account name.
5. Each developer pastes their public SSH key on the **Account** page.

## Try it on your own computer

You need Docker. In this folder, build a small practice server:

```bash
docker build -t envault-practice -f practice/Dockerfile .
```

Start a fresh backend with `npm run dev` in `backend`. Then run the test, which takes about a minute:

```bash
node practice/test.mjs
```

It logs in with real SSH as Priya, Rahul and an admin, releases and books Staging in between, plans jobs with `cron`, and removes the practice server at the end.

To try it by hand, make a login key for Staging, put it in this command and paste your own public key on Priya's account page:

```bash
docker run --rm -p 127.0.0.1:2222:22 -e ENVAULT_URL=http://host.docker.internal:5000 -e ENVAULT_SERVER_KEY=your-key envault-practice
```

Then log in with `ssh -p 2222 priya@127.0.0.1`.

## What it doesn't do

- Anyone with full control of the server can remove the guard.
- It only guards SSH logins. Databases, web pages and a cloud provider's own console stay open.
- A session can last up to a minute longer than the booking.
- It knows `cron`, `at` and systemd. Another program that starts jobs by itself can still run them at any time.
- Logins and refusals are in the server's own SSH log, not on Envault's Activity page.
- It was tested on Debian 12 in Docker, where a loop does the job of the systemd timer. The timer was tried once in a container with systemd. It ended the programs of a person without a booking, and they didn't start again after a restart.
