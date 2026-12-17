# EnvBook

Book time on your team's shared test servers.

Teams often share a few test servers. Two people deploy to the same one, overwrite each other's work, and nobody knows who is using what. EnvBook shows who has each server and until when, and makes sure two people can't book the same time.

## Features

- **Live board:** every server on a timeline, with who has it and when it's free. It refreshes every 30 seconds.
- **Booking by time:** pick a slot on the board or in the form, from 30 minutes to 12 hours, up to 14 days ahead.
- **No double bookings:** overlaps are refused by the database, even when two requests arrive at the same moment. The message says who has the server.
- **Automatic release:** a server is free again as soon as its booking ends.
- **Roles:** developers book servers, and admins also add and remove them.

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

### Use a real MongoDB

1. In `backend`, copy `.env.example` to `.env`.
2. Set `MONGO_URI`, for example to a free MongoDB Atlas database, and set `JWT_SECRET` to a long random value.
3. Fill in the three `ADMIN_` values and run `npm run create-admin`.

### Run the tests

```bash
cd backend
npm test
```

## API

Every route except health, register and login needs an `Authorization: Bearer <token>` header.

| Method and path | Who | What it does |
|---|---|---|
| `GET /api/health` | Anyone | Shows the API is running |
| `POST /api/auth/register` | Anyone | Creates a developer account |
| `POST /api/auth/login` | Anyone | Returns a token |
| `GET /api/auth/me` | Logged in | The current user |
| `GET /api/board?from=&to=` | Logged in | Every server's status and bookings |
| `POST /api/bookings` | Logged in | Books a server |
| `GET /api/bookings/mine` | Logged in | Your upcoming bookings |
| `POST /api/servers` | Admin | Adds a server |
| `DELETE /api/servers/:id` | Admin | Removes a server with no upcoming bookings |

Errors look like `{ "message": "..." }` with a matching status: 400 for bad input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict, 429 too many failed logins.

## Known limitations

- EnvBook records who has a server. It doesn't connect to the servers or block deployments.
- The board can be up to 30 seconds behind.
- Bookings start and end on the hour or half hour. Timezones with a 15 or 45 minute offset, such as Nepal's, don't line up with this.
- Anyone with the link can sign up and book, and there is no cap on bookings per person. A real team would need an invite code or single sign-on.
- There is no password reset.
- An account is locked for 15 minutes after 10 failed logins. This stops password guessing, but someone could also lock another person out on purpose. The count is kept in memory, so a restart clears it.
- The login token is kept in `localStorage`, so a script injected into the page could read it.
- If an admin removes a server at the exact moment someone books it, the booking can be saved on the removed server.

## AI tools

The base of this app was built with Claude Code: the project setup, models, login, booking rules, board, the first tests and these docs. Claude Code also wrote the task list and starting prompts for the Code0 work.
