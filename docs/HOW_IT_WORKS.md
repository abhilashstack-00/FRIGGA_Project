# How Envault works

Read this with the code open next to it. It takes the files in the order that makes them easiest to follow.

## The app in one paragraph

A team shares a few test servers. Envault shows who has each one and lets people book time on them. The React frontend asks the Express API for the board every 30 seconds. The API reads and writes MongoDB, and MongoDB itself refuses any booking that overlaps another. On top of that, Envault suggests slots, stops deployments by people who don't have the server, and keeps a log of everything that happens.

## What happens when you click "Book"

Follow this path once and you understand most of the app.

| Step | File | What it does |
|---|---|---|
| 1 | `frontend/src/components/BookingForm.jsx` | `submit` collects the server, start, end and purpose |
| 2 | `frontend/src/api.js` | Sends `POST /api/bookings` with the login token |
| 3 | `backend/src/app.js` | Sends `/api/bookings` requests to the booking routes |
| 4 | `backend/src/routes/bookingRoutes.js` | Runs `requireLogin`, then the controller |
| 5 | `backend/src/middleware/auth.js` | Checks the token and puts the user on `req.user` |
| 6 | `backend/src/controllers/bookingController.js` | Checks the shape of the input: is the id an id, is the time a time? |
| 7 | `backend/src/services/bookingService.js` | Applies the booking rules and saves |
| 8 | `backend/src/models/Booking.js` | Its unique index makes MongoDB accept or refuse the booking |

The reply goes back the same way, and the form shows either "Booked" or who already has the server.

**Why so many files?** Each has one job. Controllers deal with requests and responses, services hold the rules, and models describe the data. If a rule changes, you change one service.

## The main idea: how overlaps are stopped

Open `backend/src/models/Booking.js`.

A booking from 2:00 to 3:30 is saved with a list of the 30-minute slots it covers:

```
slots: [2:00, 2:30, 3:00]
```

There is a unique index on `server` + `slots`. MongoDB makes one index entry for each slot in the list, and no two active bookings can have the same entry. So if someone asks for 3:00 to 4:00 on the same server, the 3:00 entry already exists and MongoDB refuses to save it, with error code `11000`. The service catches that error, looks up who has the server, and replies with status 409.

**Why not check first whether the server is free, then save?** Because two requests can arrive together. Both check, both see it is free, and both save. That is called a race condition. With the index, checking and saving are one step inside MongoDB, so only one can win.

**Why 30 minutes and not an hour?** India is 5 hours 30 minutes ahead of UTC. 2:00 pm in Hyderabad is 8:30 in UTC, so hourly slots in UTC would not line up with Indian clock times. Half-hour slots do.

**Why `partialFilterExpression`?** It limits the index to bookings with status `active`. When a booking is marked `released`, its slots leave the index and other people can book them.

## Releasing and extending a booking

Both are in `bookingService.js`, and both change the booking with a single `findOneAndUpdate`. Its filter says what must still be true at that moment.

**Releasing** only matches a booking that is still active and not over. If two release requests arrive together, the first changes the status, so the second matches nothing. Only then does the code look the booking up, to choose the right message: 404 if it doesn't exist, 403 if it belongs to someone else, 409 if it is already released or over.

**Extending** moves the end by 30 minutes and adds one slot. The filter also includes the end time that was just read. If two requests both read 4:00, the first changes it to 4:30 and the second no longer matches, so it gets a 409 instead of overwriting the first. If someone else has the next slot, the unique index refuses the change, exactly as it does for a new booking.

**Why not read the booking, change it and save it?** Someone could release it between the read and the save, and the app would still say it was extended.

## Removing a server

A server that still has bookings can't be removed. But what if someone books it while an admin removes it? The unique index can't help, because a server and a booking are two different documents.

So both sides write first and look afterwards. `serverService.js` hides the server and then looks for bookings. `bookingService.js` saves the booking and then looks whether the server is still there. Whoever comes second sees what the other one did, and takes their own step back. In the worst case both do, and then the server stays and the booking has to be made again.

**Why not look first and then write?** Both could look before either one writes. That is the same race condition as with two bookings.

## How the deploy check works

A pipeline is a list of steps that a tool such as GitHub Actions runs to put new code on a server. If a step ends with an error, the steps after it don't run. Envault uses that.

1. The pipeline runs `deploy-check.mjs` with the name of the server, before the step that deploys.
2. The script sends `POST /api/deploy-checks` with the server, the person and the deploy key. On GitHub, the person is whoever started the pipeline.
3. `deployService.js` looks for a booking on that server that is running now. If it belongs to that person and lasts until the deployment is done, the answer is 200. If someone else has the server, nobody booked it or the time is too short, the answer is 409.
4. For anything but a 200, the script prints the reason and ends with exit code 1. That stops the pipeline.

**Why a key and not a login?** A pipeline isn't a person, so it has no password. It sends a secret key that only Envault and the pipeline know. The key opens nothing except this one check.

**How does it know how long a deployment takes?** The pipeline says it, for example with `--minutes 10`. Without that, Envault asks for 5 minutes. If the next booking belongs to the same person, both count together.

**What if Envault is down?** Then the script stops the deployment. It can't know who has the server, and letting everyone through would be a guess.

## How the login guard works

The deploy check only covers pipelines. The login guard covers people who log in to a test server with SSH. It runs on that server, and [its own page](../login-guard/README.md) shows how to install it.

1. SSH has a setting, `AuthorizedKeysCommand`, for a program that says which key may open an account. The guard is that program.
2. The guard sends `GET /api/server-access` with the server's login key. `requireServerKey` finds out from the key which server is asking.
3. `serverAccessService.js` looks for the booking that is running now, and answers with that person's account name and public SSH key, or with `nobody`.
4. If the account is a different one, the guard prints no key, and SSH refuses the login.

**Why does each server have its own key?** If one is stolen, it only shows who has that one server. Only its hash is stored, so the database doesn't give any key away.

**Why does the guard also run every minute?** SSH only asks at the login. Someone who is already in would otherwise stay after their booking ends.

**What about jobs that are planned for later?** Programs such as `cron` start them without a login, so SSH never asks the guard. `install.sh` adds a line to the settings of `cron` and `at` in `/etc/pam.d`, and with it they refuse every account under the guard.

**Why the word `nobody`, and not an empty answer?** An empty page could also be a mistake somewhere on the way. The guard only ends sessions when Envault clearly said who may stay.

## How a slot is suggested

Open `backend/src/services/suggestionService.js`. For each server it takes the first free time that is long enough, up to the end of the day on the board. Then it looks at four things:

| What | Weight | As good as it gets | As bad as it gets |
|---|---|---|---|
| Wait until it is free | 0.35 | None | 4 hours or more |
| Fit: how often its past bookings use the words of your purpose | 0.35 | Half of them or more | None |
| Hours it was used in the last 28 days | 0.15 | 0 | 160 or more |
| Free time after you | 0.15 | 4 hours or more | None |

`utils/topsis.js` turns the four into one score with a method called TOPSIS. It imagines a perfect server and a hopeless one, and measures how far the real server is from each:

```
score = distance to the hopeless one / (distance to the perfect one + distance to the hopeless one)
```

This is what the demo data gives for "Payment page release check", 1 hour, when Priya has Staging for another 90 minutes:

| Server | Wait | Fit | Hours used | Free after | Score |
|---|---|---|---|---|---|
| Staging | 90 min | 0.53 | 117.5 | 0 | 65 |
| QA 2 | 0 | 0.09 | 68 | 4 hours or more | 57 |
| QA 1 | 0 | 0.08 | 104 | 0 | 51 |
| Load test | 150 min | 0 | 43 | 4 hours or more | 35 |

Staging wins although it isn't free yet, because release checks are what people use it for.

**Is this AI?** No. It is a formula with fixed weights. The same input always gives the same answer, and you can work it out by hand.

**Why fixed limits?** The textbook version of TOPSIS compares the options only with each other. Then a wait of 30 minutes can count as much as one of 8 hours, if it is the longest in the list. Adding a server can also change the order of the others, which is known as rank reversal. With fixed limits, a server's score depends only on that server.

**Does a suggestion reserve the slot?** No. Someone else can book it first, and then the unique index refuses you as usual.

## How the activity log notices a change

Open `backend/src/services/logService.js`. Every action adds one entry, such as "Priya booked Staging". Each entry also stores two hashes. A hash is a short code worked out from a text, and changing one letter gives a completely different code.

```
entry 4: text, previous hash, hash of all this  -> e004...
entry 5: text, e004...,       hash of all this  -> abb1...
entry 6: text, abb1...,       hash of all this  -> 2ba3...
```

If someone changes the text of entry 5, its hash no longer fits. If they also change that hash, it no longer matches the one stored in entry 6. `checkLog` works out every hash again and reports the first entry that doesn't fit. A missing number shows that an entry was removed.

**What if someone rewrites everything from entry 5 on?** Then all the hashes fit again. The same goes for removing only the newest entries. That is why the Activity page shows the newest fingerprint, which is the first 16 characters of the hash. If you wrote it down earlier, the check looks for it, and in a rewritten log it is gone.

**What if an entry can't be saved?** The change stays, because the server really is booked, but the log must not hide that something is missing. So every booking and every server has a number called `unlogged`. It goes up together with the change, and down again once the entry is saved. If it is still up after 10 seconds, `checkLog` reports the server and the time as missing. A refusal or a deploy check changes nothing that could carry this number. There the request fails, and a deployment is stopped.

**Is it a blockchain?** It uses the same idea of linking entries by their hashes. In a blockchain, many computers also keep copies and agree on them. Here one database holds the only copy.

**Why are entries written one at a time?** Each one needs the hash of the entry before it. If two copies of the API write at once, the unique index on `number` refuses one of them, and it tries again.

## Where the usage numbers come from

`backend/src/services/usageService.js` reads the bookings that started in the last 28 days and counts their half-hour slots. Slots after an early release don't count as used. They are the hours given back. If a server is given back and booked again in the same half hour, that half hour counts once.

Clashes come from the activity log: bookings and deployments that were refused because someone else had the server. If the same person tries the same thing five times, that is one clash.

The API adds up usage in UTC, and the browser turns it into your own time.

The demo creates four weeks of made-up bookings, marked with `isSample`. As long as there are any, the page says that it shows sample data. Clashes are never made up.

## How a server becomes free by itself

Nothing runs in the background. `backend/src/services/boardService.js` compares each booking with the current time. If a booking's end has passed, it is no longer the current one, so the server shows as free.

## How login works

1. On sign-up, `authService.js` turns the password into a hash with bcrypt. Only the hash is saved, and it can't be turned back into the password.
2. On login, bcrypt checks the password against the hash. If it matches, the API returns a token (a JWT) signed with `JWT_SECRET`.
3. The frontend keeps the token in `localStorage` and sends it with every request.
4. `requireLogin` checks the signature and loads the user. `requireAdmin` then checks their role.

After 10 failed logins, an account is locked for 15 minutes (`middleware/limitLoginAttempts.js`). The limit is per account and not per IP address, because behind a hosting provider's proxy everyone can seem to come from the same address.

Sign-up ignores any `role` in the request, so nobody can make themselves an admin.

**Why can't just anyone sign up?** An admin makes an invite link on the People page. Its token comes after a `#`, which browsers never send to a server, so it doesn't end up in any log on the way. The database only keeps the token's hash. Each account stores the invite it came from, and a unique index on that field makes a link work once, in the same way as the one that stops double bookings.

## How errors work

Code anywhere in the backend can `throw new ApiError(409, 'message')`. Express passes it to `handleError` in `middleware/errors.js`, which turns it into a JSON reply. Unexpected errors are logged and the user sees a general message, so no internal details leak out.

## How the home page works

Before the login, people see `frontend/src/pages/HomePage.jsx`: a vault door that is also a 24-hour clock. They cut a key for a time and try it in the lock. If the time is taken, the key doesn't turn. After that, the door explains the other parts of the project.

It is a normal page with one section of text for every stop. The 3D door lies behind the text and doesn't scroll. `walk.js` checks how far the page is scrolled, and shows the door the way it looks at that place.

| File in `frontend/src/home` | Job |
|---|---|
| `stops.js` | What the door looks like at each stop |
| `walk.js` | The way from stop to stop, the key in the lock, and the mouse |
| `door.js` | Puts the door, the key and the room together, and draws them |
| `painted.js` | Lays the painted light on the shapes |
| `shapes.js`, `key.js`, `board.js` | The parts of the vault |
| `lights.js` | Everything that lights up, such as a taken time in red |
| `views.js`, `colours.js` | Where the visitor stands, and the colours |
| `day.js`, `finder.js` | The example bookings, and the formula of the slot finder |

**How can a normal laptop draw this?** Lamps, shadows and glow are too much work to calculate 60 times a second. So `frontend/paint` calculates them once and saves the result as pictures in `public/light`. The page only lays these pictures on the shapes, and it only draws when something has changed. After changing a colour, a shape or a view, run `npm run paint` in `frontend` to make the pictures again. This needs Edge or Chrome, and has only been tried on Windows.

**Does it slow down the other pages?** No. The 3D part is a file of its own, and only the home page loads it.

**What do phones get?** Still pictures of the same door, from `public/stills`. Computers without a graphics chip get them too. People who have switched off animations in their system keep the 3D door, but it goes from stop to stop without moving in between.

**Are the bookings on the door real?** No. Nobody should see a team's bookings without a login, so the door shows an example day.

[Three.js](https://threejs.org) draws the door, [GSAP](https://gsap.com) moves its parts, and [Lenis](https://lenis.dev) makes the scrolling smooth. The concrete, the metal and the light of the studio are photos from [Poly Haven](https://polyhaven.com), which are free for any use.

## The frontend

| File | Job |
|---|---|
| `pages/HomePage.jsx` | What people see before they log in. The 3D door is in `home` |
| `context/AuthContext.jsx` | Who is logged in, shared with every component |
| `hooks/useBoard.js` | Loads the board, then reloads it every 30 seconds |
| `pages/BoardPage.jsx` | Holds the chosen server, time and length, and passes them down |
| `components/Timeline.jsx` | Draws the board. A card's position is its start time as a percentage of the day |
| `components/BookingForm.jsx` | The form, with the button that asks for suggestions |
| `components/SlotSuggestions.jsx` | The suggested servers, with a reason for each part of the score |
| `components/MyBookings.jsx` | Your upcoming bookings, with the Release and Add 30 minutes buttons |
| `pages/UsagePage.jsx` | The numbers and the two charts, which are plain HTML and CSS |
| `pages/ActivityPage.jsx` | The log and its check |
| `pages/AccountPage.jsx` | Your GitHub username for the deploy check, and your SSH key for the login guard |
| `pages/PeoplePage.jsx` | For admins: invite links, and each person's account name on the servers |
| `utils/time.js` | Converts between UTC and your own timezone |

The chosen server and time live in `BoardPage`, not in the form, because both the board (by clicking) and the form (by selecting) can change them. React calls this "lifting state up".

In development, Vite serves the website and passes every `/api` request on to the backend. Online, the backend serves the finished website itself (`app.js`), so both have one address and one service to run.

The tests in `frontend/test` build the website and use it in a hidden browser: they click, type and read what the page says. `tools/browser.mjs` controls that browser, for the tests and for `npm run paint`.
