# How EnvBook works

Read this with the code open next to it. It takes the files in the order that makes them easiest to follow.

## The app in one paragraph

A team shares a few test servers. EnvBook shows who has each one and lets people book time on them. The React frontend asks the Express API for the board every 30 seconds. The API reads and writes MongoDB, and MongoDB itself refuses any booking that overlaps another.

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

## How a server becomes free by itself

Nothing runs in the background. `backend/src/services/boardService.js` compares each booking with the current time. If a booking's end has passed, it is no longer the current one, so the server shows as free.

## How login works

1. On sign-up, `authService.js` turns the password into a hash with bcrypt. Only the hash is saved, and it can't be turned back into the password.
2. On login, bcrypt checks the password against the hash. If it matches, the API returns a token (a JWT) signed with `JWT_SECRET`.
3. The frontend keeps the token in `localStorage` and sends it with every request.
4. `requireLogin` checks the signature and loads the user. `requireAdmin` then checks their role.

After 10 failed logins, an account is locked for 15 minutes (`middleware/limitLoginAttempts.js`). The limit is per account and not per IP address, because behind a hosting provider's proxy everyone can seem to come from the same address.

Sign-up ignores any `role` in the request, so nobody can make themselves an admin.

## How errors work

Code anywhere in the backend can `throw new ApiError(409, 'message')`. Express passes it to `handleError` in `middleware/errors.js`, which turns it into a JSON reply. Unexpected errors are logged and the user sees a general message, so no internal details leak out.

## The frontend

| File | Job |
|---|---|
| `context/AuthContext.jsx` | Who is logged in, shared with every component |
| `hooks/useBoard.js` | Loads the board, then reloads it every 30 seconds |
| `pages/BoardPage.jsx` | Holds the chosen server, time and length, and passes them down |
| `components/Timeline.jsx` | Draws the board. A card's position is its start time as a percentage of the day |
| `components/BookingForm.jsx` | The form |
| `components/MyBookings.jsx` | Your upcoming bookings, with the Release and Add 30 minutes buttons |
| `utils/time.js` | Converts between UTC and your own timezone |

The chosen server and time live in `BoardPage`, not in the form, because both the board (by clicking) and the form (by selecting) can change them. React calls this "lifting state up".
