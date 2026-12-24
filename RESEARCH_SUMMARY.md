# EnvBook research summary

This page sums up what others have written about shared test servers, what the tests of EnvBook showed, and what is still unknown. [METHODOLOGY.md](METHODOLOGY.md) explains how the project was designed and tested, and [PROTOCOL.md](PROTOCOL.md) how to repeat the tests.

## The question

Can a small website stop people from overwriting each other's work on shared test servers? EnvBook tries it with two rules. The database refuses bookings that overlap, and a deployment only goes ahead if the person has the server booked at that moment.

## What others have written

| Source | What it says |
|---|---|
| [Slack Engineering](https://slack.engineering/development-environments-at-slack/), 2020 | In 2014 the whole company shared one development environment. If one person broke it, nobody else could test. By the end of 2019 there were 550 of them |
| Wikimedia, developer survey in [2025](https://www.mediawiki.org/wiki/Developer_Satisfaction_Survey/2025/Shared_test_environments) and [2026](https://www.mediawiki.org/wiki/Developer_Satisfaction_Survey/2026/Shared_test_environments) | 41% were dissatisfied with testing in a shared environment in 2025, and 24% in 2026. In 2025, 119 people chose to answer this part |
| [Thoughtworks Technology Radar](https://www.thoughtworks.com/en-in/radar/techniques/enterprise-wide-integration-test-environments), 2024 | Large shared test environments slow everyone down, because teams wait for each other |

None of them counts how often one person overwrites another person's work.

## Tools that already exist

| Tool | What it does | What it leaves open |
|---|---|---|
| A chat message or a shared sheet | People write down who is using the server | It is easy to miss, and nothing stops the second person |
| [Lockbot](https://github.com/connorads/lockbot) and [Dibs On Stuff](https://api.slack.com/marketplace/AT3N0PJUB-dibs-on-stuff) | People lock a server, or queue for it, inside Slack | You don't book a fixed time. Lockbot's page says that it can't stop someone who ignores a lock |
| GitHub Actions | It can [run one deployment at a time](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) or [wait for a person to approve it](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) | It doesn't know who is still testing after a deployment has finished |
| [branch-deploy](https://github.com/github/branch-deploy/blob/main/docs/locks.md), an add-on by GitHub | A comment locks an environment, and other people's deployments are stopped until it is unlocked | The lock has no end time, so someone has to remember to remove it |
| [Golive](https://marketplace.atlassian.com/apps/1212239/golive-environment-planning-deployment-tracking-for-jira), a paid add-on for Jira | It handles bookings, points out conflicts and tracks deployments | It needs Jira. Its page doesn't say that it can stop a deployment |

So booking tools exist, and so do locks for deployments. EnvBook joins the two. The check before a deployment looks at who has booked the server at that moment, and a booking ends by itself.

## Ideas from published work

| Source | Idea | Where EnvBook uses it |
|---|---|---|
| C.-L. Hwang and K. Yoon, [Multiple Attribute Decision Making](https://link.springer.com/book/10.1007/978-3-642-48318-9), 1981 | TOPSIS ranks options by how far they are from an ideal best and an ideal worst | The slot finder |
| M. S. García-Cascales and M. T. Lamata, [On rank reversal and TOPSIS method](https://agris.fao.org/search/en/records/65df69900f3e94b9e5d84971), 2012 | With TOPSIS, a new option can change the order of the others | The fixed limits in the slot finder |
| S. Haber and W. S. Stornetta, [How to time-stamp a digital document](https://link.springer.com/article/10.1007/BF00196791), 1991 | If records are linked by hashes, a later change can be seen | The activity log |

## Results

These were measured on 24 December 2026, on a laptop with an Intel Core i5-10200H processor, 16 GB of memory, Node.js 24.18 and MongoDB 8.3.16. The five tests in [PROTOCOL.md](PROTOCOL.md#part-1-tests-on-a-laptop) also gave the expected results that day, in a fresh copy of the project.

### Bookings at the same moment

20 people sent overlapping bookings for one server together. The only difference between the two rows is the unique index in the database.

| Unique index | Rounds | Bookings accepted in each round |
|---|---|---|
| On | 10 | 1 of 20 |
| Off | 5 | 20 of 20 |

### Do the tests notice a mistake?

The project had 59 automated tests when this was measured, and all passed. To see whether they would notice a mistake, eight rules were broken on purpose, one at a time. At least one test failed each time.

| Broken rule | Failed tests |
|---|---|
| The index on slots isn't unique | 6 |
| Slots stay taken after a booking is released | 1 |
| The deploy check doesn't look at who has the booking | 2 |
| The slot finder ignores the purpose | 1 |
| The log check doesn't work out the hashes again | 1 |
| A log entry is given up if another one takes its number | 1 |
| The usage page counts time that was given back | 1 |
| Accounts are never locked after wrong passwords | 1 |

For the first row all 59 tests were run, and for the others the test file of that part.

### Speed

The database held 50 servers, 8,400 bookings from four weeks and about 10,000 log entries. One person's requests were sent one after another, 10 of each kind and 5 for the log check.

| Request | Median | Slowest |
|---|---|---|
| Open the activity log | 7 ms | 9 ms |
| Check a deployment | 9 ms | 12 ms |
| Book a server | 11 ms | 30 ms |
| Open the usage page | 87 ms | 109 ms |
| Suggest a slot | 137 ms | 235 ms |
| Check the whole log | 181 ms | 204 ms |

The script that measured this used a temporary database and isn't in the repository.

## What is still unknown

- No team has used EnvBook in its daily work, so nobody knows yet how much lost work it prevents. The past bookings in the demo are made up.
- The deploy check was only run from a terminal. It hasn't run in a real GitHub pipeline.
- The weights of the slot finder are a choice. Real bookings could show that other weights suit people better.
- The speed was measured on one laptop with one request at a time. Nobody has tried it online with many people.

PROTOCOL.md has [a plan for a trial with a real team](PROTOCOL.md#part-2-a-trial-with-a-real-team).
