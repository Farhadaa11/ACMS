import { test } from 'node:test';
import assert from 'node:assert';
// Force the ffprobe-missing path: synthetic fixtures must be probed by the
// built-in MP4/WebM parsers, and unsupported bytes must fail closed.
process.env.ACMS_FFPROBE_BIN = '/nonexistent/acms-ffprobe-test-missing';
import { probeMediaDuration } from '../lib/identity/media-probe';
import { durationInRange } from '../lib/identity/video-verification';

function box(type: string, content: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(8 + content.length);
  return Buffer.concat([len, Buffer.from(type, 'latin1'), content]);
}

/** Minimal MP4: ftyp + moov(mvhd v0, timescale 1000, duration = sec*1000). */
function mp4(sec: number): Buffer {
  const ftyp = box('ftyp', Buffer.from('isom\x00\x00\x02\x00isomiso2', 'latin1'));
  const mvhdContent = Buffer.alloc(20);
  mvhdContent.writeUInt32BE(1000, 12);
  mvhdContent.writeUInt32BE(Math.round(sec * 1000), 16);
  return Buffer.concat([ftyp, box('moov', box('mvhd', mvhdContent))]);
}

function ebml(id: number[], content: Buffer): Buffer {
  assert.ok(content.length < 126, 'test fixture element too large for 1-byte size');
  return Buffer.concat([Buffer.from(id), Buffer.from([0x80 | content.length]), content]);
}

function uintEl(id: number[], v: number, len: number): Buffer {
  const c = Buffer.alloc(len);
  let x = v;
  for (let i = len - 1; i >= 0; i--) { c[i] = x & 0xff; x = Math.floor(x / 256); }
  return ebml(id, c);
}

function float64El(id: number[], v: number): Buffer {
  const c = Buffer.alloc(8);
  c.writeDoubleBE(v);
  return ebml(id, c);
}

/** Minimal WebM: EBML header + unknown-size Segment + Info(TimestampScale=1ms[, Duration]) + Cluster(Timestamp). */
function webm(headerTicks: number | null, lastClusterTs: number): Buffer {
  const head = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80]);
  const segment = Buffer.from([0x18, 0x53, 0x80, 0x67, 0xff]);
  const infoChildren = [uintEl([0x2a, 0xd7, 0xb1], 1_000_000, 3)];
  if (headerTicks !== null) infoChildren.push(float64El([0x44, 0x89], headerTicks));
  const info = ebml([0x15, 0x49, 0xa9, 0x66], Buffer.concat(infoChildren));
  const cluster = ebml([0x1f, 0x43, 0xb6, 0x75], uintEl([0xe7], lastClusterTs, 3));
  return Buffer.concat([head, segment, info, cluster]);
}

test('mp4 mvhd duration is probed (ffprobe unavailable)', () => {
  const r = probeMediaDuration(mp4(22));
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.source, 'mp4-mvhd'); assert.equal(r.durationSec, 22); }
});

test('mp4 boundary durations: 20s and 25s in range, 19s and 26s out of range', () => {
  for (const [sec, inRange] of [[20, true], [25, true], [19, false], [26, false]] as const) {
    const r = probeMediaDuration(mp4(sec));
    assert.equal(r.ok, true, `${sec}s should probe`);
    if (r.ok) assert.equal(durationInRange(r.durationSec), inRange, `${sec}s range`);
  }
});

test('webm Info/Duration cross-checked with cluster timestamps', () => {
  const r = probeMediaDuration(webm(22_000, 21_500));
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.source, 'webm-ebml'); assert.equal(r.durationSec, 22); assert.equal(durationInRange(r.durationSec), true); }
});

test('webm forged header far beyond cluster media is not trusted', () => {
  const r = probeMediaDuration(webm(60_000, 10_000));
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.durationSec, 10); assert.equal(durationInRange(r.durationSec), false); }
});

test('webm without header duration falls back to last cluster timestamp', () => {
  const r = probeMediaDuration(webm(null, 21_000));
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.durationSec, 21.5);
});

test('webm header-only short video probes below the mandatory window', () => {
  const r = probeMediaDuration(webm(5_000, 4_500));
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(durationInRange(r.durationSec), false);
});

test('corrupted webm (header only) fails closed as unsupported', () => {
  const r = probeMediaDuration(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80]));
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'UNSUPPORTED');
});

test('corrupted mp4 (ftyp without moov) fails closed as unsupported', () => {
  const r = probeMediaDuration(box('ftyp', Buffer.from('isom', 'latin1')));
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'UNSUPPORTED');
});

test('unsupported plain bytes fail closed', () => {
  const r = probeMediaDuration(Buffer.from('this is definitely not a video file', 'utf8'));
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'UNSUPPORTED');
});

test('empty and tiny inputs fail closed', () => {
  assert.equal(probeMediaDuration(Buffer.alloc(0)).ok, false);
  assert.equal(probeMediaDuration(Buffer.from([0x1a, 0x45])).ok, false);
});
