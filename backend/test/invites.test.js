import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { Invite } from '../src/models/Invite.js';
import { User } from '../src/models/User.js';
import { api, clearDatabase, createInviteToken, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

const signUp = (name, inviteToken) =>
  api
    .post('/api/auth/register')
    .send({ name, email: `${name.toLowerCase()}@example.com`, password: 'test-password', inviteToken });

test('an admin invites someone, and the link works once', async () => {
  const admin = await createUser('Asha', 'admin');
  const created = await api.post('/api/invites').set(admin.headers).send({ name: 'Priya' });
  assert.equal(created.status, 201);

  const open = await api.get('/api/invites').set(admin.headers);
  assert.deepEqual(open.body.invites.map(({ name }) => name), ['Priya']);
  assert.equal(open.body.invites[0].token, undefined); // the token is shown once, not listed

  assert.equal((await signUp('Priya', created.body.invite.token)).status, 201);
  assert.equal((await signUp('Rahul', created.body.invite.token)).status, 403);
  assert.deepEqual((await api.get('/api/invites').set(admin.headers)).body.invites, []);
});

test('20 people using one link at the same moment make exactly one account', async () => {
  const token = await createInviteToken();
  const replies = await Promise.all(Array.from({ length: 20 }, (_, index) => signUp(`Person${index}`, token)));
  assert.equal(replies.filter(({ status }) => status === 201).length, 1);
  assert.equal(replies.filter(({ status }) => status === 403).length, 19);
  assert.equal(await User.countDocuments(), 1);
});

test('nobody can sign up without a working invite', async () => {
  for (const token of [undefined, '', 'nonsense', { $ne: null }]) {
    assert.equal((await signUp('Priya', token)).status, 403);
  }
  const expired = await createInviteToken();
  await Invite.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
  assert.equal((await signUp('Priya', expired)).status, 403);
  assert.equal(await User.countDocuments(), 0);
});

test('a refused email does not use up the invite', async () => {
  await createUser('Priya');
  const token = await createInviteToken();
  assert.equal((await signUp('Priya', token)).status, 409);
  assert.equal((await signUp('Rahul', token)).status, 201);
});

test('a cancelled invite stops working', async () => {
  const admin = await createUser('Asha', 'admin');
  const { invite } = (await api.post('/api/invites').set(admin.headers).send({ name: 'Priya' })).body;
  assert.equal((await api.delete(`/api/invites/${invite.id}`).set(admin.headers)).status, 204);
  assert.equal((await api.delete(`/api/invites/${invite.id}`).set(admin.headers)).status, 404);
  assert.equal((await signUp('Priya', invite.token)).status, 403);
});

test('a developer cannot see, create or cancel invites', async () => {
  const developer = await createUser('Rahul');
  await createInviteToken();
  const { id } = await Invite.findOne();
  assert.equal((await api.get('/api/invites').set(developer.headers)).status, 403);
  assert.equal((await api.post('/api/invites').set(developer.headers).send({ name: 'Friend' })).status, 403);
  assert.equal((await api.delete(`/api/invites/${id}`).set(developer.headers)).status, 403);
});
