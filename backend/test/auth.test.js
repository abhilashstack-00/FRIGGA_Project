import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { api, clearDatabase, createInviteToken, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

const newUser = { name: 'Priya', email: 'priya@example.com', password: 'test-password' };
const signUp = async (details) =>
  api.post('/api/auth/register').send({ ...newUser, inviteToken: await createInviteToken(), ...details });

test('only the demo lets people in without an account', async () => {
  assert.equal((await api.post('/api/demo')).status, 404);
});

test('a new user can sign up, log in and load their account', async () => {
  assert.equal((await signUp()).status, 201);

  const login = await api.post('/api/auth/login').send(newUser);
  assert.equal(login.status, 200);

  const me = await api.get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(me.body.user.email, newUser.email);
});

test('the password hash is never sent back', async () => {
  const response = await signUp();
  assert.doesNotMatch(JSON.stringify(response.body), /hash/i);
});

test('nobody can sign up as an admin', async () => {
  const response = await signUp({ role: 'admin' });
  assert.equal(response.body.user.role, 'developer');
});

test('an email can only be used once, whatever its capitals', async () => {
  await signUp();
  const second = await signUp({ email: 'PRIYA@example.com' });
  assert.equal(second.status, 409);
});

test('a wrong password and an unknown email get the same answer', async () => {
  await createUser('Priya');
  const wrongPassword = await api.post('/api/auth/login').send({ ...newUser, password: 'wrong-password' });
  const unknownEmail = await api.post('/api/auth/login').send({ ...newUser, email: 'nobody@example.com' });
  assert.equal(wrongPassword.status, 401);
  assert.deepEqual(wrongPassword.body, unknownEmail.body);
});

test('a query object in place of an email is refused', async () => {
  await createUser('Priya');
  const response = await api.post('/api/auth/login').send({ email: { $ne: null }, password: 'test-password' });
  assert.equal(response.status, 400);
});

test('requests without a valid token are refused', async () => {
  assert.equal((await api.get('/api/board')).status, 401);
  assert.equal((await api.get('/api/board').set('Authorization', 'Bearer nonsense')).status, 401);
});

test('requests Express cannot read get a 400, not a server error', async () => {
  const brokenJson = await api.post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
  const admin = await createUser('Asha', 'admin');
  const brokenUrl = await api.delete('/api/servers/%E0%A4%A').set(admin.headers);
  assert.equal(brokenJson.status, 400);
  assert.equal(brokenUrl.status, 400);
});

test('an account is locked after 10 failed logins, and other accounts are not', async () => {
  await createUser('Asha');
  await createUser('Rahul');
  const login = (email, password) => api.post('/api/auth/login').send({ email, password });

  assert.equal((await login('asha@example.com', 'test-password')).status, 200); // doesn't count
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    assert.equal((await login('asha@example.com', 'wrong-password')).status, 401);
  }
  assert.equal((await login('asha@example.com', 'test-password')).status, 429);
  assert.equal((await login(' ASHA@example.com', 'test-password')).status, 429);
  assert.equal((await login('rahul@example.com', 'test-password')).status, 200);
});
