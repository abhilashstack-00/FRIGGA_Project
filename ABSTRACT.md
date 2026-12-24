# EnvBook: Smart Test Server Booking and Deployment Protection System

## Abstract

Software teams often share a small number of test servers to try new code before release. When two developers use the same server at the same time, one person's code replaces the other's, the test results become unreliable, and both lose time finding the cause. Many teams manage this with chat messages or shared sheets, which cannot stop a conflict. The existing tools reviewed for this project mostly handle either booking or deployment locking, not both.

This project presents EnvBook, a web application that combines time-based booking with a check before deployment. Developers book a server in 30-minute slots, and a unique index in the database rejects any overlapping booking, even when requests arrive together. A deployment guard, run as a step in the team's pipeline, stops a deployment unless the person has the server booked at that moment. A slot finder ranks servers using TOPSIS, a multi-criteria decision method, based on waiting time, suitability, past usage and free time afterwards. A usage dashboard shows server hours, busy periods and prevented clashes. An activity log links its records with SHA-256 hashes, so changes to old records can be detected.

The system is built with MongoDB, Express, React and Node.js. All 70 automated tests pass, including one where only one of 20 overlapping requests sent together is accepted. EnvBook has so far been tested with sample data, and a trial with a real team is the next step.

**Keywords:** test server booking, deployment guard, double-booking prevention, race condition, TOPSIS, hash chain, MERN stack
