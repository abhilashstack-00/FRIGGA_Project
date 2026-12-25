# Envault methodology

This page explains how Envault was designed and tested, and why these methods were chosen. The results are in [RESEARCH_SUMMARY.md](RESEARCH_SUMMARY.md). The steps to repeat the tests are in [PROTOCOL.md](PROTOCOL.md).

## What can go wrong

Envault has to handle these cases. Each one has at least one automated test. Most are in `backend/test`, and the last one needs the practice server of the [login guard](login-guard/README.md#try-it-on-your-own-computer).

| Case | What Envault does | Tested in |
|---|---|---|
| Two people book overlapping times at the same moment | The database accepts one booking and refuses the other | `bookings.test.js` |
| An admin removes a server while someone books it | Both write first and look afterwards, so no booking stays on a removed server | `servers.test.js` |
| Someone deploys to a server that another person has | The deploy check ends with an error, and that stops the pipeline | `deployChecks.test.js` |
| Someone deploys shortly before their own booking ends | The pipeline says how long the deployment takes, and it is stopped if the booking is shorter | `deployChecks.test.js` |
| Envault doesn't answer during a deployment | The deployment is stopped, because nobody can say who has the server | `deployChecks.test.js` |
| Someone edits or removes an old log entry | The check finds the first entry that doesn't fit | `log.test.js` |
| Someone rewrites the whole log | A fingerprint that was written down earlier can't be found any more | `log.test.js` |
| An entry can't be saved in the log | A booking stays, and the check says that its entry is missing. A deployment is stopped | `log.test.js`, `deployChecks.test.js` |
| Someone gives a server back and books it again in the same half hour | The usage page counts that half hour once | `usage.test.js` |
| The slot finder suggests a time that the booking rules don't allow | It uses the same limits as a booking. If someone else takes the slot first, the booking is refused as usual | `suggestions.test.js` |
| Someone guesses a password | The account is locked for 15 minutes after 10 wrong tries | `auth.test.js` |
| Someone tries to sign up as an admin | The role in the request is ignored | `auth.test.js` |
| Several people use one invite link at the same moment | The database accepts one account and refuses the others | `invites.test.js` |
| Someone logs in to a server that another person has | Envault gives the server only the key of the person with the booking | `serverAccess.test.js` |
| Someone plans a job on a server for a time when another person has it | The server refuses planned jobs of every account under the login guard | `login-guard/practice/test.mjs` |

Some cases stay open. Someone with full control of a server can remove the login guard, for example. The README lists the [known limitations](README.md#known-limitations).

## How the methods were chosen

The last row of each table is what Envault uses. [How it works](docs/HOW_IT_WORKS.md) explains each method with the code.

### Stopping overlaps

| Option | What speaks for or against it |
|---|---|
| Look whether the server is free, then save | Two requests can both look before either one saves. Then both bookings are accepted |
| Do the same inside a database transaction | Two transactions that add different bookings don't conflict in MongoDB, so both can still be saved |
| Let PostgreSQL forbid [overlapping time ranges](https://www.postgresql.org/docs/current/rangetypes.html) | This works, and bookings could start at any minute. It needs a different database |
| **A unique index on half-hour slots** | Checking and saving are one step in the database, so only one request can win. The price is that bookings start and end on the hour or half hour |

### Checking before a deployment

| Option | What speaks for or against it |
|---|---|
| Trust people to look at the board | Nothing stops a person who forgets |
| Let someone approve each deployment | GitHub can do this, but a person has to be there and has to know who is using the server |
| Lock the server by hand | GitHub's [branch-deploy](https://github.com/github/branch-deploy/blob/main/docs/locks.md) can do this. The lock has no end time, so someone has to remember to remove it |
| **Check the booking** | The pipeline asks Envault, and a booking ends by itself. It only works in a pipeline that runs the check |

### Ranking the free slots

| Option | What speaks for or against it |
|---|---|
| Take the first free slot | It ignores whether the server suits the work |
| Train a model | It would need many real bookings to learn from, and there are none yet |
| TOPSIS as in the textbook | It compares the servers only with each other, so adding one can [change the order of the others](https://agris.fao.org/search/en/records/65df69900f3e94b9e5d84971) |
| **TOPSIS with fixed limits** | A server's score depends only on that server, and anyone can work it out by hand |

The finder looks at four things. The wait and how well the server suits the work count for 35% each, because they matter most to someone who needs a server. How busy the server is and the free time after the booking count for 15% each. These weights are a choice. They were not measured.

### Showing changes in the log

| Option | What speaks for or against it |
|---|---|
| An ordinary log | Someone with access to the database can edit it, and nobody would see that |
| A blockchain | Many computers keep copies and agree on them, which is a lot to run for one team |
| **Entries linked by hashes** | An edit breaks the chain at that entry. It doesn't prevent the edit, and only a saved fingerprint shows that the whole log was rewritten |

## How it was tested

- The tests of the API send it real requests, and it uses a real MongoDB that runs in memory. A fake database can't refuse a booking, so it couldn't test the most important rule.
- The tests of the website use it in a hidden browser, with the mouse and the keyboard, and look for the words a person would see. Behind it are the real API and the same kind of database.
- Every test starts with an empty database or with the demo data, and every test file has a database of its own.
- For the most important rule, 20 people send their bookings together. All 20 have different start and end times and share one half hour.
- The formula of the slot finder is compared with scores worked out by hand.
- Eight rules were broken on purpose, one at a time, in a copy of the project. A test had to fail each time. Otherwise the tests would be missing something. The same was done later with twelve newer rules and thirteen parts of the website. One of these, a page that is too wide for a phone, went unnoticed until its test was corrected.
- A booking and the removal of its server were sent at the same moment 600 times. Before both sides looked a second time, 215 bookings stayed on a removed server. Now none does.

## Limits of this method

- The tests show that the code follows its rules. They can't show that Envault saves a team any time. That needs real users, and PROTOCOL.md has [a plan for such a trial](PROTOCOL.md#part-2-a-trial-with-a-real-team).
- The code and its tests come from the same hands, so both could contain the same wrong idea.
- The background research was reading. Nobody was interviewed.
