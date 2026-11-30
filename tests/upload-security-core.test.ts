import test from 'node:test';
import assert from 'node:assert/strict';
import { requiresAntivirus, canApproveScannedFile } from '../lib/upload-policy-core.ts';

test('Production always requires antivirus, even if REQUIRE_AV is unset or set to 0', () => {
  assert.equal(requiresAntivirus('production', undefined), true);
  assert.equal(requiresAntivirus('production', '0'), true);
  assert.equal(requiresAntivirus('development', '1'), true);
  assert.equal(requiresAntivirus('development', '0'), false);
  assert.equal(requiresAntivirus('test', undefined), false);
  assert.equal(canApproveScannedFile('CLEAN','production',undefined), true);
  assert.equal(canApproveScannedFile('NOT_SCANNED','production',undefined), false);
  assert.equal(canApproveScannedFile('ERROR','development',undefined), false);
  assert.equal(canApproveScannedFile('NOT_SCANNED','development',undefined), true);
});
