import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { addDemoData } from '../src/seed/demoData.js';
import { checkLog } from '../src/services/logService.js';
import { getUsage } from '../src/services/usageService.js';
import { startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);

test('the demo data loads, is marked as a sample, and starts with an unbroken log', async () => {
  await addDemoData();
  const { hasSampleData, servers, totals } = await getUsage();
  assert.equal(hasSampleData, true);
  assert.equal(servers.length, 4);
  assert.ok(servers.every(({ hours }) => hours > 0));
  assert.deepEqual(totals.clashes, { bookings: 0, deployments: 0 }); // none are made up
  const { isIntact, count } = await checkLog({});
  assert.deepEqual([isIntact, count], [true, 8]);
});
