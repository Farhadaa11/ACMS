import { spawnSync } from 'node:child_process';

/**
 * Trusted actual-media-duration probe for uploaded verification videos.
 *
 * Order of trust:
 *  1. `ffprobe` when the binary is available (env `ACMS_FFPROBE_BIN` or PATH) — authoritative.
 *  2. MP4 `moov/mvhd` duration/timescale (track-header level metadata written by the encoder).
 *  3. WebM/Matroska EBML: `Info/Duration` cross-checked against `Cluster/Timestamp`
 *     values actually present in the file; a header claiming far more than the last cluster
 *     timestamp is treated as forged and the cluster-based value wins.
 *
 * Client-declared durations are never consulted here. When nothing can be determined the
 * result is a failure (callers must fail closed), never a guessed success.
 */
export type ProbeResult =
  | { ok: true; durationSec: number; source: 'ffprobe' | 'mp4-mvhd' | 'webm-ebml' }
  | { ok: false; reason: 'UNAVAILABLE' | 'UNSUPPORTED' };

const MAX_SANE_SEC = 86_400;

function sane(sec: number): boolean {
  return Number.isFinite(sec) && sec > 0 && sec <= MAX_SANE_SEC;
}

function probeWithFfprobe(bytes: Buffer): ProbeResult | null {
  const bin = process.env.ACMS_FFPROBE_BIN || 'ffprobe';
  let r: ReturnType<typeof spawnSync>;
  try {
    r = spawnSync(bin, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'pipe:0'], {
      input: bytes,
      timeout: 20_000,
      maxBuffer: 1024 * 1024,
    });
  } catch {
    return null;
  }
  if ((r as { error?: NodeJS.ErrnoException }).error) return null; // ENOENT etc → try fallbacks
  if (r.status !== 0) return { ok: false, reason: 'UNSUPPORTED' };
  const out = Buffer.isBuffer(r.stdout) ? r.stdout.toString('utf8') : String(r.stdout ?? '');
  const sec = Number.parseFloat(out.trim().split(/\s+/)[0] ?? '');
  if (!sane(sec)) return { ok: false, reason: 'UNSUPPORTED' };
  return { ok: true, durationSec: sec, source: 'ffprobe' };
}

/* ---------------- MP4 (mvhd) ---------------- */

function mp4Duration(b: Buffer): number | null {
  const findBox = (start: number, end: number, type: string): { start: number; content: number; size: number } | null => {
    let pos = start;
    while (pos + 8 <= end && pos + 8 <= b.length) {
      const size32 = b.readUInt32BE(pos);
      const t = b.toString('latin1', pos + 4, pos + 8);
      let header = 8;
      let size = size32;
      if (size32 === 1) {
        if (pos + 16 > b.length) return null;
        size = Number(b.readBigUInt64BE(pos + 8));
        header = 16;
      } else if (size32 === 0) {
        size = end - pos;
      }
      if (!Number.isFinite(size) || size < header) return null;
      const boxEnd = Math.min(pos + size, b.length);
      if (t === type) return { start: pos, content: pos + header, size: boxEnd - pos };
      if (size === 0) break;
      pos += size;
    }
    return null;
  };

  const moov = findBox(0, b.length, 'moov');
  if (!moov) return null;
  const mvhd = findBox(moov.content, moov.start + moov.size, 'mvhd');
  if (!mvhd) return null;
  const c = mvhd.content;
  if (c + 4 > b.length) return null;
  const version = b[c];
  let timescale: number;
  let duration: number;
  if (version === 1) {
    // fullbox(4) + creation(8) + modification(8) + timescale(4) + duration(8)
    if (c + 32 > b.length) return null;
    timescale = b.readUInt32BE(c + 20);
    duration = Number(b.readBigUInt64BE(c + 24));
  } else {
    // fullbox(4) + creation(4) + modification(4) + timescale(4) + duration(4)
    if (c + 20 > b.length) return null;
    timescale = b.readUInt32BE(c + 12);
    duration = b.readUInt32BE(c + 16);
  }
  if (!timescale || !duration) return null;
  const sec = duration / timescale;
  return sane(sec) ? sec : null;
}

/* ---------------- WebM / Matroska (EBML) ---------------- */

function readVarintId(b: Buffer, pos: number): { value: number; len: number } | null {
  if (pos >= b.length) return null;
  const first = b[pos];
  if (first === 0) return null;
  let len = 1;
  let mask = 0x80;
  while (len <= 4 && (first & mask) === 0) { len++; mask >>= 1; }
  if (len > 4 || pos + len > b.length) return null;
  let value = 0;
  for (let i = 0; i < len; i++) value = value * 256 + b[pos + i];
  return { value, len };
}

function readEbmlSize(b: Buffer, pos: number): { value: number; len: number } | null {
  if (pos >= b.length) return null;
  const first = b[pos];
  if (first === 0) return null;
  let len = 1;
  let mask = 0x80;
  while (len <= 8 && (first & mask) === 0) { len++; mask >>= 1; }
  if (len > 8 || pos + len > b.length) return null;
  let value = first & (0xff >>> len);
  for (let i = 1; i < len; i++) value = value * 256 + b[pos + i];
  const unknownLimit = (1n << BigInt(7 * len)) - 1n;
  if (BigInt(value) === unknownLimit) return { value: -1, len };
  return { value, len };
}

function readUint(b: Buffer, start: number, len: number): number | null {
  if (len < 1 || len > 8 || start + len > b.length) return null;
  let v = 0n;
  for (let i = 0; i < len; i++) v = (v << 8n) | BigInt(b[start + i]);
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : null;
}

function webmDuration(b: Buffer): number | null {
  const EBML = 0x1a45dfa3, SEGMENT = 0x18538067, INFO = 0x1549a966, CLUSTER = 0x1f43b675;
  const TIMESTAMP_SCALE = 0x2ad7b1, DURATION = 0x4489, TIMESTAMP = 0xe7;
  const BLOCKS = new Set([0xa3, 0xa0]); // SimpleBlock, BlockGroup

  // Returns end offset (exclusive) or -1 for unknown-size (to parent end).
  const elem = (pos: number) => {
    const id = readVarintId(b, pos);
    if (!id) return null;
    const sz = readEbmlSize(b, pos + id.len);
    if (!sz) return null;
    const content = pos + id.len + sz.len;
    const end = sz.value < 0 ? -1 : content + sz.value;
    return { id: id.value, content, end };
  };

  let pos = 0;
  const head = elem(pos);
  if (!head || head.id !== EBML) return null;
  pos = head.end < 0 ? b.length : head.end;
  const seg = elem(pos);
  if (!seg || seg.id !== SEGMENT) return null;
  const segEnd = seg.end < 0 ? b.length : Math.min(seg.end, b.length);

  let scale = 1_000_000; // TimestampScale default: nanoseconds per tick
  let headerDuration: number | null = null;
  let maxClusterTs = 0;
  let sawCluster = false;

  pos = seg.content;
  let guard = 0;
  while (pos < segEnd && guard++ < 100_000) {
    const cur = elem(pos);
    if (!cur) break;
    const end = cur.end < 0 ? segEnd : Math.min(cur.end, segEnd);
    if (cur.id === INFO) {
      let p = cur.content;
      let g2 = 0;
      while (p < end && g2++ < 10_000) {
        const child = elem(p);
        if (!child) break;
        const cEnd = child.end < 0 ? end : Math.min(child.end, end);
        if (child.id === TIMESTAMP_SCALE) {
          const v = readUint(b, child.content, cEnd - child.content);
          if (v && v > 0) scale = v;
        } else if (child.id === DURATION) {
          const len = cEnd - child.content;
          if (len === 4) headerDuration = b.readFloatBE(child.content);
          else if (len === 8) headerDuration = b.readDoubleBE(child.content);
        }
        p = cEnd;
      }
    } else if (cur.id === CLUSTER) {
      sawCluster = true;
      let p = cur.content;
      let g2 = 0;
      while (p < end && g2++ < 10_000) {
        const child = elem(p);
        if (!child) break;
        const cEnd = child.end < 0 ? end : Math.min(child.end, end);
        if (child.id === TIMESTAMP) {
          const v = readUint(b, child.content, cEnd - child.content);
          if (v !== null && v > maxClusterTs) maxClusterTs = v;
        } else if (BLOCKS.has(child.id)) {
          break; // frame data follows; timestamps later in this cluster are not expected before blocks
        }
        p = cEnd;
      }
    }
    if (cur.end < 0) break;
    pos = end;
  }

  const scaleSec = scale / 1e9;
  const clusterSec = sawCluster ? maxClusterTs * scaleSec : null;
  const headerSec = headerDuration !== null && Number.isFinite(headerDuration) && headerDuration > 0
    ? headerDuration * scaleSec
    : null;

  let sec: number | null = null;
  if (headerSec !== null && clusterSec !== null) {
    // Header claiming far more than the media present is forged — trust the clusters.
    sec = headerSec > clusterSec + 2.5 ? clusterSec : Math.max(headerSec, clusterSec);
  } else if (headerSec !== null) {
    sec = headerSec;
  } else if (clusterSec !== null) {
    sec = clusterSec + 0.5; // last block after final timestamp (timeslice granularity)
  }
  return sec !== null && sane(sec) ? sec : null;
}

/* ---------------- entry point ---------------- */

export function probeMediaDuration(bytes: Buffer): ProbeResult {
  if (!Buffer.isBuffer(bytes) || bytes.length < 8) return { ok: false, reason: 'UNSUPPORTED' };

  const ff = probeWithFfprobe(bytes);
  if (ff) return ff;

  const isMp4 = bytes.subarray(4, 8).toString('latin1') === 'ftyp';
  if (isMp4) {
    const sec = mp4Duration(bytes);
    return sec !== null ? { ok: true, durationSec: sec, source: 'mp4-mvhd' } : { ok: false, reason: 'UNSUPPORTED' };
  }
  const isWebm = bytes.length > 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (isWebm) {
    const sec = webmDuration(bytes);
    return sec !== null ? { ok: true, durationSec: sec, source: 'webm-ebml' } : { ok: false, reason: 'UNSUPPORTED' };
  }
  return { ok: false, reason: 'UNSUPPORTED' };
}
