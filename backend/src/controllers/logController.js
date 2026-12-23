import * as logService from '../services/logService.js';
import { ApiError } from '../utils/ApiError.js';
import { readNumber } from '../utils/validate.js';

export async function list(req, res) {
  const { before } = req.query;
  res.json({
    entries: await logService.listEntries({
      before: before === undefined ? undefined : readNumber(before, 'Before', { min: 1 }),
    }),
  });
}

export async function check(req, res) {
  const { fingerprint } = req.query;
  if (fingerprint !== undefined && !/^[0-9a-f]{16}$/i.test(fingerprint)) {
    throw new ApiError(400, 'A fingerprint has 16 characters: digits and the letters a to f.');
  }
  res.json(await logService.checkLog({ savedFingerprint: fingerprint?.toLowerCase() }));
}
