import { test } from 'node:test';
import assert from 'node:assert';
import { getStorageProvider, resetStorageProvider, opaqueKey } from '../lib/storage';

test('local storage put/get/delete/head', async () => {
  process.env.ACMS_STORAGE_PROVIDER = 'local';
  resetStorageProvider();
  const s = getStorageProvider();
  const key = opaqueKey('t');
  await s.putObject(key, Buffer.from('hello'));
  const head = await s.headObject(key);
  assert.equal(head.exists, true);
  const data = await s.getObject(key);
  assert.equal(data.toString(), 'hello');
  await s.deleteObject(key);
  const head2 = await s.headObject(key);
  assert.equal(head2.exists, false);
});

test('missing s3 config fails closed', async () => {
  process.env.ACMS_STORAGE_PROVIDER = 's3';
  delete process.env.AWS_ENDPOINT_URL_S3;
  delete process.env.AWS_ACCESS_KEY_ID;
  delete process.env.AWS_SECRET_ACCESS_KEY;
  delete process.env.AWS_REGION;
  delete process.env.ACMS_S3_BUCKET;
  resetStorageProvider();
  assert.throws(() => getStorageProvider(), /Missing required environment variable/);
  process.env.ACMS_STORAGE_PROVIDER = 'local';
  resetStorageProvider();
});

test('opaque key contains no personal info', () => {
  const k = opaqueKey('doc');
  assert.ok(!/[A-Za-z]+[0-9]{5,}/.test(k));
  assert.ok(k.includes('/'));
});
