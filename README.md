# Envault: Shared Development Environment Management System

[![Tests](https://github.com/abhilashstack-00/envault/actions/workflows/tests.yml/badge.svg)](https://github.com/abhilashstack-00/envault/actions/workflows/tests.yml)

Book time on your team's shared test servers.

**Try it:** [envault-demo.onrender.com/demo](https://envault-demo.onrender.com/demo). You need no account, and all people and bookings are made up.

**Website:** [envault-app.onrender.com](https://envault-app.onrender.com). This is the real one, and you need an account to book there.

Both need about a minute to start if nobody has used them for a while. The project was called EnvBook before, and one of the older pictures below still shows that name.

Teams often share a few test servers. Two people deploy to the same one, overwrite each other's work, and nobody knows who is using what. Envault shows who has each server and until when, and makes sure two people can't book the same time.

![The board, with each server's bookings on a timeline, the booking form and the user's own bookings](docs/screenshots/board.png)

## Features

- **Live board:** every server on a timeline, with who has it and when it's free. It refreshes every 30 seconds.
- **Booking by time:** pick a slot on the board or in the form, from 30 minutes to 12 hours, up to 14 days ahead.
- **No double bookings:** overlaps are refused by the database, even when two requests arrive at the same moment. The message says who has the server.
- **Automatic release:** a server is free again as soon as its booking ends.
- **Release early:** finished sooner? Give the server back, and someone else can book the rest of the time.
- **Extend:** add 30 minutes to a booking, as long as nobody has the server next and it stays within 12 hours.
- **Slot suggestions:** say what you need a server for, and Envault suggests up to three servers, each with a score and the reasons for it.
- **Deploy check:** one command in your pipeline stops a deployment unless the person who started it has the server booked for as long as it takes.
- **Login guard:** on a Linux test server, only the person who has it booked can log in with SSH. See [login-guard](login-guard/README.md).
- **Usage page:** the last 28 days in numbers: hours used per server, busy hours, hours given back early and clashes stopped.
- **Activity log:** every booking, refusal, change and deploy check is recorded, and one button shows whether an entry was edited, removed or never saved.
- **Invite links:** only people an admin has invited can create an account. Each link works once, for 7 days.
- **Roles:** developers book servers. Admins also add and remove them, and invite people.
- **Home page in 3D:** before the login, a vault door explains the project. Cut a key for a time and try it in the lock. Phones get still pictures.

When the time is taken, the app says who has the server and until when:

![The booking form refusing a time, with the message "Priya has Staging from 9:30 am to 12:00 pm. Pick another time or server."](docs/screenshots/conflict.png)

The slot finder weighs four things: how long you wait, how well the server suits the work, how much it is used and how long it stays free after you:

![Three suggestions for a release check. Staging comes first with a score of 65, although it is free only after 1 hour 30 minutes](docs/screenshots/suggestions.png)

If someone edits an old entry in the log, the check finds it. Here one was changed directly in the database:

![The activity page saying that the log is broken at entry 5, with that entry marked in red](docs/screenshots/activity.png)

![The usage page with sample data, a bar for each server and a column for each hour of the day](docs/screenshots/usage.png)

## Technologies

| Part | Built with |
|---|---|
| Database | MongoDB, Mongoose |
| API | Node.js, Express 5, JWT, bcrypt |
| Frontend | React 19, React Router, Vite |
| Home page in 3D | Three.js, GSAP, Lenis, and photos of real materials from [Poly Haven](https://polyhaven.com) |
| Tests | Node's built-in test runner, Supertest, in-memory MongoDB, and a hidden Edge or Chrome for the website |

## How it is built

The React website asks an Express API for its data, and the API keeps it in MongoDB. Each booking stores the 30-minute slots it covers. A unique index on server + slot means MongoDB refuses a second active booking for any of them, so there is no gap between checking and saving.

The idea grew out of my [restaurant reservation project](https://github.com/abhilashstack-00/Project-Restaurant_Reservation_System), which stops double bookings for fixed time slots. Envault is new code and handles bookings of any length.

## Documents

| File | What it answers |
|---|---|
| [ABSTRACT.md](ABSTRACT.md) | What is the project about, in short? |
| [ARCHITECTURE.md](ARCHITECTURE.md) | What are the parts, what is stored, and which requests does the API answer? |
| [METHODOLOGY.md](METHODOLOGY.md) | Why was it built this way, and how was it tested? |
| [PROTOCOL.md](PROTOCOL.md) | How can I repeat the tests? |
| [RESEARCH_SUMMARY.md](RESEARCH_SUMMARY.md) | What have others written, what did the tests show, and what is still unknown? |
| [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) | What does the code do, file by file? |
| [login-guard/README.md](login-guard/README.md) | How do I install the login guard, and what can't it do? |

## Test results

All 97 automated tests pass, 86 for the API and 11 for the website. In ten rounds, 20 people sent overlapping bookings at the same moment, and only one booking was accepted each time. Without the unique index, all 20 were.

No real team has used Envault yet. [RESEARCH_SUMMARY.md](RESEARCH_SUMMARY.md) has all the results and says what they can't show.

## Run it

You need Node.js 22 or newer. MongoDB is optional in development: without it, the API uses a temporary in-memory database with demo data. The first start downloads that database, so it takes longer.

In one terminal:

```bash
cd backend
npm install
npm run dev
```

In another:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The demo accounts are in `backend/src/seed/demoData.js`. To create another one, log in as the admin and make an invite link on the People page.

### Try the deploy check

With the backend running, open a third terminal in the main folder. In the demo data Priya has Staging right now, so the first command is allowed and the second is stopped:

```bash
node deploy-check.mjs Staging priya@example.com
node deploy-check.mjs Staging rahul@example.com
```

The booking also has to last until the deployment is done. Envault asks for 5 minutes. If yours takes longer, say so with `--minutes 20`, for example.

[docs/deploy-example.yml](docs/deploy-example.yml) shows it in a GitHub pipeline. For that, Envault has to be online with a `DEPLOY_KEY`, and people add their GitHub username on the Account page.

### Try to cheat the activity log

With the backend running on its demo data:

```bash
cd backend
npm run demo-tamper
```

This changes a name in an old entry, directly in the demo database. **Check the log** on the Activity page then finds it. Run the command again to put the name back.

### Use a real MongoDB

1. In `backend`, copy `.env.example` to `.env`.
2. Set `MONGO_URI`, for example to a free MongoDB Atlas database, and set `JWT_SECRET` to a long random value.
3. Fill in the three `ADMIN_` values and run `npm run create-admin`.
4. To use the deploy check, set `DEPLOY_KEY` to at least 32 random characters.

### Put it online

[render.yaml](render.yaml) tells [Render](https://render.com) how to run Envault on its free plan. One service builds the website and serves it together with the API, so both have the same address.

1. In MongoDB Atlas, create a database user for Envault and copy the connection string. Add the database name `envault` after the `/`.
2. In Render, choose **New**, then **Blueprint**, and pick this repository. Paste the connection string as `MONGO_URI`. Render makes up `JWT_SECRET` and `DEPLOY_KEY` itself.
3. Make the first admin from your own computer, as in step 3 [above](#use-a-real-mongodb), with the same connection string in `backend/.env`. Log in on the site, add your servers and invite your team from the People page.

The free plan stops the service after 15 minutes without visitors. The next visit starts it again, which takes about a minute.

### Put a demo online

With `DEMO_MODE=true`, Envault is a public demo: visitors open the board with one click and need no account. Use a second service for it, never the one your team works with.

1. Make another Render service from this repository, with the same settings as in [render.yaml](render.yaml).
2. Add `DEMO_MODE` with the value `true`, and `TZ` with your time zone, such as `Asia/Kolkata`, so that the made-up team works during your day.
3. Set `MONGO_URI`. The demo always uses the database `envault-demo`, whatever the address says, so it can be the same one.

Every visitor is a guest with their own account, and can't be an admin. All data is deleted and made again when the service starts, and when someone comes in after more than an hour. To go straight to the board, link to `/demo`.

### Run the tests

```bash
cd backend
npm test
```

The website has its own tests. They need Edge or Chrome, because they click through the website in a hidden browser window. They start the API themselves, so run `npm install` in both folders first:

```bash
cd frontend
npm test
```

## Known limitations

- The deploy check only works in a pipeline that runs it. Someone can take it out of the pipeline, and without the [login guard](login-guard/README.md) they can also copy files to the server by hand.
- The deploy check believes the number of minutes in the command. A deployment that takes longer can still run into someone else's booking.
- All pipelines share one deploy key, and Envault doesn't check that a GitHub username is really yours.
- The slot finder compares words, not meaning. "Load run" and "stress test" are different work to it. The weights are our own choice. It only looks at the day shown on the board.
- Someone who can write to the database could rewrite the whole log. Only a fingerprint that was saved somewhere else shows this.
- The board can be up to 30 seconds behind.
- Bookings start and end on the hour or half hour. Timezones with a 15 or 45 minute offset, such as Nepal's, don't line up with this.
- There is no cap on bookings per person.
- An account can't be closed in the app. When someone leaves the team, it has to be deleted from the database.
- Everyone on one Envault shares one board. Two teams that shouldn't see each other's bookings need one each.
- There is no password reset.
- In the demo, visitors see what other visitors write until the data is made again. All of them together can make 300 changes in 15 minutes, so one person could use these up.
- An account is locked for 15 minutes after 10 failed logins. This stops password guessing, but someone could also lock another person out on purpose. The count is kept in memory, so a restart clears it.
- The login token is kept in `localStorage`, so a script injected into the page could read it.

## AI development experience

Code0 built these features: releasing a booking, extending it, and the tests for both.

I used Code0 in Planned mode. It writes a plan first and can't change any code until I approve it. The plan also lists the only commands it may run, which here were the backend tests and the frontend build.

### Five tasks done with Code0

**1. Understanding the project**
- **How it helped:** it read the repository and summed up the stack, the roles and how overlapping bookings are stopped.
- **Checked:** its summary against the code. It was right apart from one detail: it said Node.js 22, but the project accepts 22 or newer.
- **Outcome:** Code0 had the right picture of the project before it changed anything.

![Code0's summary of the project](docs/screenshots/code0-explains-the-project.jpg)

**2. Releasing a booking early**
- **How it helped:** it added the endpoint, the Release button and four tests, following the existing structure.
- **Checked:** releasing in the app, releasing as another user, and several releases sent at the same moment. Only one ever succeeded.
- **Outcome:** it worked, but every failure gave the same vague message, "Active booking not found or cannot be released", and nothing tested two releases at once. That led to task 3.

**3. Clearer errors and a test for simultaneous releases**
- **How it helped:** it split the vague message into three clear ones (404, 403 and 409), moved the tests to their own file and added the missing ones.
- **Checked:** that the new test can fail. With the single database update replaced by "read, then save" in a temporary copy, it did.
- **Outcome:** people are told what went wrong, and the test guards against a real bug.

![Code0 after finishing the release improvements](docs/screenshots/code0-release-improvements.jpg)

**4. Extending a booking**
- **How it helped:** it added the endpoint, the button and six tests. The database decides whether the next half hour is free, just as it does for a new booking.
- **Checked:** five extend requests sent together, 25 times over, and extending into someone else's booking.
- **Outcome:** the rules were right and all 27 tests passed, but the Release and Add 30 minutes buttons touched and looked the same, because Code0 had used a style that didn't exist. Only looking at the page showed it.

**5. Fixing the buttons and testing the overlap rule**
- **How it helped:** it separated the buttons and added four tests, including 20 people booking overlapping times at the same moment.
- **Checked:** the layout on desktop and phone, and that the tests fail without the unique index. With it turned off, 3 of the 31 tests failed.
- **Outcome:** the most important rule in the app is now covered by tests.

![Code0's plan for the overlap tests, waiting for approval](docs/screenshots/code0-overlap-plan.jpg)

### What I verified myself

- **Using the app:** I tried it with its demo data. Booking worked, and it answered quickly when two people wanted the same slot a few seconds apart.
- **Two people at the same moment:** that made me ask what happens when nobody is first, so I had it tested. With the unique index turned off, 20 people booked overlapping times together, and all 20 got the slot. With the index back on, only one does, so it's the database that prevents double bookings, not a check in the code.
