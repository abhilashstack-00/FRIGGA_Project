# EnvBook

Book time on your team's shared test servers.

**Website:** [envbook.onrender.com](https://envbook.onrender.com). It needs about a minute to start if nobody has used it for a while.

Teams often share a few test servers. Two people deploy to the same one, overwrite each other's work, and nobody knows who is using what. EnvBook shows who has each server and until when, and makes sure two people can't book the same time.

![The board, with each server's bookings on a timeline, the booking form and the user's own bookings](docs/screenshots/board.png)

## Features

- **Live board:** every server on a timeline, with who has it and when it's free. It refreshes every 30 seconds.
- **Booking by time:** pick a slot on the board or in the form, from 30 minutes to 12 hours, up to 14 days ahead.
- **No double bookings:** overlaps are refused by the database, even when two requests arrive at the same moment. The message says who has the server.
- **Automatic release:** a server is free again as soon as its booking ends.
- **Release early:** finished sooner? Give the server back, and someone else can book the rest of the time.
- **Extend:** add 30 minutes to a booking, as long as nobody has the server next and it stays within 12 hours.
- **Slot suggestions:** say what you need a server for, and EnvBook suggests up to three servers, each with a score and the reasons for it.
- **Deploy check:** one command in your pipeline stops a deployment unless the person who started it has the server booked.
- **Usage page:** the last 28 days in numbers: hours used per server, busy hours, hours given back early and clashes stopped.
- **Activity log:** every booking, refusal, change and deploy check is recorded, and one button shows whether an old entry was edited or removed.
- **Roles:** developers book servers, and admins also add and remove them.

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
| Tests | Node's built-in test runner, Supertest, in-memory MongoDB |

## Architecture

```
React (frontend/src)
   |  JSON over HTTP, with a login token
Routes        which URL runs what, and who is allowed
Controllers   check the input, send the reply
Services      the rules
Models        the data and its indexes
   |
MongoDB
```

Each booking stores the 30-minute slots it covers. A unique index on server + slot means MongoDB refuses a second active booking for any of them, so there is no gap between checking and saving. [How it works](docs/HOW_IT_WORKS.md) explains this in more detail.

The idea grew out of my [restaurant reservation project](https://github.com/abhilashstack-00/Project-Restaurant_Reservation_System), which stops double bookings for fixed time slots. EnvBook is new code and handles bookings of any length.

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

Open http://localhost:5173. The demo accounts are in `backend/src/seed/demoData.js`, or you can create your own.

### Try the deploy check

With the backend running, open a third terminal in the main folder. In the demo data Priya has Staging right now, so the first command is allowed and the second is stopped:

```bash
node deploy-check.mjs Staging priya@example.com
node deploy-check.mjs Staging rahul@example.com
```

[docs/deploy-example.yml](docs/deploy-example.yml) shows it in a GitHub pipeline. For that, EnvBook has to be online with a `DEPLOY_KEY`, and people add their GitHub username on the Account page.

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

[render.yaml](render.yaml) tells [Render](https://render.com) how to run EnvBook on its free plan. One service builds the website and serves it together with the API, so both have the same address.

1. In MongoDB Atlas, create a database user for EnvBook and copy the connection string. Add the database name `envbook` after the `/`.
2. In Render, choose **New**, then **Blueprint**, and pick this repository. Paste the connection string as `MONGO_URI`. Render makes up `JWT_SECRET` and `DEPLOY_KEY` itself.
3. Sign up on the site. Every new account is a developer, so change your `role` to `admin` in the `users` collection. Then add your servers.

The free plan stops the service after 15 minutes without visitors. The next visit starts it again, which takes about a minute.

### Run the tests

```bash
cd backend
npm test
```

## API

Every route except health, register and login needs an `Authorization: Bearer <token>` header. The deploy check takes the deploy key in place of the token.

| Method and path | Who | What it does |
|---|---|---|
| `GET /api/health` | Anyone | Shows the API is running |
| `POST /api/auth/register` | Anyone | Creates a developer account |
| `POST /api/auth/login` | Anyone | Returns a token |
| `GET /api/auth/me` | Logged in | The current user |
| `PATCH /api/auth/me` | Logged in | Saves your GitHub username |
| `GET /api/board?from=&to=` | Logged in | Every server's status and bookings |
| `POST /api/bookings` | Logged in | Books a server |
| `GET /api/bookings/mine` | Logged in | Your upcoming bookings |
| `POST /api/bookings/:id/release` | Owner or admin | Ends a booking early |
| `POST /api/bookings/:id/extend` | Owner or admin | Adds 30 minutes to a booking |
| `GET /api/suggestions?purpose=&minutes=&from=&to=` | Logged in | The best free slots for a purpose |
| `POST /api/deploy-checks` | Deploy key | Says whether a person may deploy to a server now |
| `GET /api/reports/usage` | Logged in | The numbers on the usage page |
| `GET /api/log?before=` | Logged in | The activity log, newest first |
| `GET /api/log/check?fingerprint=` | Logged in | Checks that no log entry was changed or removed |
| `POST /api/servers` | Admin | Adds a server |
| `DELETE /api/servers/:id` | Admin | Removes a server with no upcoming bookings |

Errors look like `{ "message": "..." }` with a matching status: 400 for bad input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict, 429 too many failed logins.

## Known limitations

- The deploy check only works in a pipeline that runs it. Someone can still copy files to the server by hand, or take the check out of the pipeline.
- All pipelines share one deploy key, and EnvBook doesn't check that a GitHub username is really yours.
- The slot finder compares words, not meaning. "Load run" and "stress test" are different work to it. The weights are our own choice. It only looks at the day shown on the board.
- Someone who can write to the database could rewrite the whole log. Only a fingerprint that was saved somewhere else shows this.
- The board can be up to 30 seconds behind.
- Bookings start and end on the hour or half hour. Timezones with a 15 or 45 minute offset, such as Nepal's, don't line up with this.
- Anyone with the link can sign up and book, and there is no cap on bookings per person. A real team would need an invite code or single sign-on.
- There is no password reset.
- An account is locked for 15 minutes after 10 failed logins. This stops password guessing, but someone could also lock another person out on purpose. The count is kept in memory, so a restart clears it.
- The login token is kept in `localStorage`, so a script injected into the page could read it.
- If an admin removes a server at the exact moment someone books it, the booking can be saved on the removed server.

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
