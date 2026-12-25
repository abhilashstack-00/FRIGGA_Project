# Envault architecture

Envault is a website where a team books its shared test servers. This page shows its parts, the data it stores and the requests it answers. To follow the code file by file, read [How it works](docs/HOW_IT_WORKS.md).

## The parts

```mermaid
flowchart LR
  person(["Person"]) --> website["Website<br/>React"]
  website -->|"login token"| api["API<br/>Node.js and Express"]
  pipeline(["Deployment pipeline"]) --> script["deploy-check.mjs"]
  script -->|"deploy key"| api
  testserver(["Test server"]) --> guard["envault-guard"]
  guard -->|"server key"| api
  api --> database[("MongoDB")]
```

| Part | Where | What it does |
|---|---|---|
| Website | `frontend/src` | Shows the home page, the board, the forms, the usage charts and the activity log |
| API | `backend/src` | Checks who is asking, applies the rules, and reads and writes the data |
| Database | MongoDB | Stores the data and refuses bookings that overlap |
| Deploy check | `deploy-check.mjs` | Runs in a team's pipeline and asks the API whether a person may deploy |
| Login guard | `login-guard` | Runs on a test server and asks the API who may log in |

Envault never connects to the test servers. To Envault, a server is a name with a timetable. The deploy check works because the pipeline asks before it deploys, and the login guard because the server asks at every login.

## Inside the API

A request passes through these layers from top to bottom.

| Layer | Its job | Example |
|---|---|---|
| Routes | Say which address runs what, and who is allowed to use it | `bookingRoutes.js` asks for a login |
| Controllers | Check the input and send the reply | `bookingController.js` refuses a start that isn't a date and time |
| Services | Hold the rules | `bookingService.js` allows bookings of up to 12 hours |
| Models | Describe the data and its indexes | `Booking.js` has the index that stops overlaps |

## What it stores

```mermaid
erDiagram
  USER ||--o{ BOOKING : makes
  SERVER ||--o{ BOOKING : has
  INVITE ||--o| USER : "lets in"
  USER {
    string name
    string email
    string passwordHash
    string role
    string githubUsername
    string serverAccount
    string sshKey
    ObjectId invite
  }
  SERVER {
    string name
    string description
    boolean isActive
    string accessKeyHash
    number unlogged
  }
  INVITE {
    string name
    string tokenHash
    Date expiresAt
  }
  BOOKING {
    ObjectId server
    ObjectId user
    string purpose
    Date start
    Date end
    Date[] slots
    string status
    Date releasedAt
    number unlogged
  }
  LOG_ENTRY {
    number number
    Date at
    string action
    string person
    string server
    Date start
    Date end
    string purpose
    string otherPerson
    string previousHash
    string hash
  }
```

A booking stores the start of every half hour it covers. 2:00 to 3:30 becomes `[2:00, 2:30, 3:00]`. The made-up bookings of the demo are also marked with `isSample`.

`unlogged` is 1 while a change waits for its entry in the log, and 0 after that. If it stays above 0, the entry was lost, and the log check says so.

A log entry isn't linked to the user or the server. It copies their names, so it still says the same thing after a server has been removed.

MongoDB gives every collection an index on `_id`. Envault adds twelve more:

| Collection | Index | What it is for |
|---|---|---|
| `bookings` | `server` and `slots`, unique for active bookings | Stops double bookings |
| `bookings` | `status` and `end` | Loads the board quickly |
| `bookings` | `start` | Finds the last 28 days |
| `users` | `email`, unique | One account per email |
| `users` | `githubUsername`, unique if there is one | Two people can't use the same GitHub username |
| `users` | `invite`, unique if there is one | An invite link makes one account, even if two people use it at the same moment |
| `users` | `serverAccount`, unique if there is one | Two people can't share an account on the servers |
| `invites` | `tokenHash`, unique | Finds the invite that belongs to a link |
| `invites` | `expiresAt` | MongoDB deletes invites once they have expired |
| `testservers` | `name`, unique for servers that aren't removed | Two servers can't have the same name. "Staging" and "staging" count as the same |
| `logentries` | `number`, unique | Two entries can't take the same place in the log |
| `logentries` | `action` and `at` | Counts clashes without reading the whole log |

## API

Every route except health, register, login and the demo needs an `Authorization: Bearer <token>` header. The deploy check takes the deploy key in place of the token, and the login guard takes the server's login key.

| Method and path | Who | What it does |
|---|---|---|
| `GET /api/health` | Anyone | Shows the API is running |
| `POST /api/auth/register` | Anyone with an invite link | Creates a developer account |
| `POST /api/auth/login` | Anyone | Returns a token |
| `POST /api/demo` | Anyone, only with `DEMO_MODE` | Makes a guest account and returns a token |
| `GET /api/auth/me` | Logged in | The current user |
| `PATCH /api/auth/me` | Logged in | Saves your GitHub username and SSH key |
| `GET /api/board?from=&to=` | Logged in | Every server's status and bookings |
| `POST /api/bookings` | Logged in | Books a server |
| `GET /api/bookings/mine` | Logged in | Your upcoming bookings |
| `POST /api/bookings/:id/release` | Owner or admin | Ends a booking early |
| `POST /api/bookings/:id/extend` | Owner or admin | Adds 30 minutes to a booking |
| `GET /api/suggestions?purpose=&minutes=&from=&to=` | Logged in | The best free slots for a purpose |
| `POST /api/deploy-checks` | Deploy key | Says whether a person has a server now, for as long as the deployment takes |
| `GET /api/reports/usage` | Logged in | The numbers on the usage page |
| `GET /api/log?before=` | Logged in | The activity log, newest first |
| `GET /api/log/check?fingerprint=` | Logged in | Checks that no log entry was changed, removed or lost |
| `POST /api/servers` | Admin | Adds a server |
| `DELETE /api/servers/:id` | Admin | Removes a server with no upcoming bookings |
| `POST /api/servers/:id/access-key` | Admin | Makes a new login key for the server and shows it once |
| `GET /api/server-access` | Server's login key | Says in plain text who may log in to that server now |
| `GET /api/users` | Admin | Everyone with an account |
| `PATCH /api/users/:id` | Admin | Sets a person's account name on the servers |
| `GET /api/invites` | Admin | The invites that still work |
| `POST /api/invites` | Admin | Makes an invite link and shows it once |
| `DELETE /api/invites/:id` | Admin | Cancels an invite |

Errors look like `{ "message": "..." }` with a matching status: 400 for bad input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict, 429 too many failed logins, 500 a problem on the server. If someone else has the server, `details.conflict` says who and until when.

## Where it runs

| | On a laptop | Online |
|---|---|---|
| Website | Vite, at `http://localhost:5173` | The API serves the finished website |
| API | `http://localhost:5000` | The same address as the website |
| Database | A temporary MongoDB in memory, filled with demo data | MongoDB Atlas |
| Settings | None needed | `MONGO_URI`, `JWT_SECRET` and `CLIENT_URL`, and `DEPLOY_KEY` for the deploy check |
| After a restart | The demo data starts again | The data is still there |

[render.yaml](render.yaml) describes the online version for Render, and the [README](README.md#put-it-online) has the steps.

## When something fails

| What fails | What happens |
|---|---|
| The database can't be reached at the start | The API prints the reason and stops |
| The database stops later | Requests fail after about 5 seconds with a general message. The details are only printed on the server |
| An entry can't be added to the log | A change that is already saved stays, and the log check says which booking or server has no entry. A refusal or a deploy check fails, so the deployment is stopped |
| Envault doesn't answer a pipeline | The deploy check stops the deployment |
| Envault doesn't answer a test server | The login guard refuses new logins. Open sessions stay open, and an admin can still log in |
| The API restarts | The count of failed logins starts again. On a laptop without a `JWT_SECRET`, everyone also has to log in again |
| Two copies of the API run for a moment, as they can during an update | The unique indexes still allow one booking per slot and one log entry per number |

## Decisions and their price

| Decision | Reason | Price |
|---|---|---|
| One service for the website and the API | There is one address and one thing to run | If it stops, both stop |
| The board asks for news every 30 seconds | This is enough for bookings of half an hour or more, and simpler than an open connection | Someone else's booking can show up 30 seconds late |
| A login token, and no stored sessions | The API doesn't have to remember who is logged in | A token works for 7 days, and one token can't be cancelled on its own |
| The log is in the same database as everything else | There is nothing extra to set up | Whoever controls the database controls the only copy |
| Released bookings and removed servers are kept | The usage page still adds up | The data only grows |

[METHODOLOGY.md](METHODOLOGY.md) compares the overlap rule, the deploy check, the slot finder and the log with other ways to do the same.
