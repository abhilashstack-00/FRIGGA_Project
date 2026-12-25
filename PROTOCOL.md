# Envault test protocol

Follow these steps to repeat the results in [RESEARCH_SUMMARY.md](RESEARCH_SUMMARY.md). Part 1 takes about 20 minutes on a laptop. Part 2 is a plan for a trial with a real team, which nobody has done yet.

## Rules

- Do the tests in order, and write down every result, even if it isn't the expected one.
- A test passes only if you see exactly what is described here.
- Undo each change before you go on. `git status` should then show no changed files.

## Part 1. Tests on a laptop

### Set up

You need Git and Node.js 22 or newer. You don't need MongoDB, because the project downloads a temporary one the first time.

```bash
git clone https://github.com/abhilashstack-00/FRIGGA_Project.git
cd FRIGGA_Project/backend
npm ci
```

`npm ci` installs exactly the versions that were tested. If PowerShell refuses to run `npm`, type `npm.cmd` in its place.

### Test 1. All automated tests

1. In `backend`, run `npm test`.
2. Go to the website with `cd ../frontend`. Run `npm ci`, and then `npm test`. These tests need Edge or Chrome, because they click through the website in a hidden browser window.
3. Go back with `cd ../backend`.

**Expected:** step 1 ends with `tests 78`, `pass 78` and `fail 0`. This takes about 15 seconds, and longer the first time. Step 2 ends with `tests 9`, `pass 9` and `fail 0` after about half a minute.

### Test 2. Twenty people book at the same moment

This shows what stops double bookings.

1. In `backend`, run `node --test test/bookings.test.js`. One of its tests sends 20 overlapping bookings together.
2. Open `src/models/Booking.js`, change `unique: true` to `unique: false` and save the file.
3. Run the same command again.
4. Undo the change with `git restore src/models/Booking.js`, and run the command a third time.

**Expected:** all 17 tests pass in steps 1 and 4. In step 3, three of them fail. The one with 20 people says `20 !== 1`, because all 20 bookings were accepted.

### Test 3. An edited log entry

1. In `backend`, run `npm start` and wait for `API running on http://localhost:5000`.
2. Open a second terminal in the `frontend` folder and run `npm run dev`.
3. Open http://localhost:5173 and log in as `priya@example.com`. The password is in `backend/src/seed/demoData.js`.
4. Open **Activity** and click **Check the log**.
5. Open a third terminal in `backend` and run `npm run demo-tamper`. This changes a name in an old entry, directly in the demo database.
6. Click **Check the log** again.
7. Run `npm run demo-tamper` once more to put the name back, and check the log a third time.

**Expected:** steps 4 and 7 say that all 8 entries are exactly as they were written. Step 6 says that the log is broken at entry 5, and that entry is marked in red.

### Test 4. The best free slot

Do this and test 5 within an hour of `npm start`, because Priya's booking in the demo data ends soon after that. Don't do it after 10:30 pm, because the finder only looks until midnight.

1. Log out, and log in as `rahul@example.com` with the same password.
2. In the booking form, leave **Start** and **Length** as they are, and write `Payment page release check` under **What is it for?**
3. Click **Suggest a slot**.

**Expected:** Staging comes first with a score between 64 and 71, although it isn't free yet. QA 2 comes second with 57.

### Test 5. The deploy check

1. In the third terminal, go to the main folder with `cd ..` and run these commands one by one:

   ```bash
   node deploy-check.mjs Staging priya@example.com
   node deploy-check.mjs Staging priya@example.com --minutes 120
   node deploy-check.mjs Staging rahul@example.com
   node deploy-check.mjs "QA 2" priya@example.com
   ```

2. After each command, print its exit code with `echo $?`, or with `$LASTEXITCODE` in PowerShell.
3. Stop the backend with Ctrl+C, and run the first command again.

**Expected:**

| Who and where | Answer | Exit code |
|---|---|---|
| Priya, Staging | `ALLOWED`, because Priya has it now | 0 |
| Priya, Staging, for 120 minutes | `STOPPED`, because the booking ends before that | 1 |
| Rahul, Staging | `STOPPED`, with Priya's name and the end of the booking | 1 |
| Priya, QA 2 | `STOPPED`, because nobody has booked it | 1 |
| Priya, Staging, without the backend | `STOPPED`, because Envault didn't answer | 1 |

A pipeline goes on only if the exit code is 0.

## Part 2. A trial with a real team

Part 1 shows that the rules work. It can't show whether Envault helps a team. This is a draft of a trial that could show it.

| | Plan |
|---|---|
| Question | Does a team lose less work on shared test servers when it uses Envault? |
| Who takes part | One team of at least five people who share at least two servers |
| How long | Four weeks without Envault, then four weeks with it |
| What is counted | Every time a person's work on a test server is overwritten or disturbed by someone else. The team writes this down in the same way in all eight weeks |
| What else is noted | The usage page: bookings, hours used, hours given back and clashes stopped |
| What counts as success | The number of cases falls by at least half. The team can choose another limit, but only before the first week |

Before the first week, everyone agrees to take part. They also need to know that the log stores names, times and purposes.

Before the fifth week, an admin adds the servers, and the deploy check goes into every pipeline that deploys to them. After that, the rules and the weights stay as they are until the end.

Afterwards, report the number for each of the eight weeks, even if it didn't fall. Add what else changed in that time, such as holidays or new people. A team that writes down its clashes may also become more careful because of that, and one team is a small group. The result would be a first sign that needs more teams to confirm it.
