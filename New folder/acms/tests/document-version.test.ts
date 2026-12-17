import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'fs';
import path from 'path';
import {createVersionedDocument, MAX_DOCS_PER_REQUEST, type DocClient, type DocTx, type NewDocument} from '../lib/document-version';

// ⚠️ این آزمون‌ها «مدل» هم‌زمانی را می‌سنجند، نه PostgreSQL واقعی. FakeDb تعارض را خوش‌بینانه (مثل Serializable)
// تشخیص می‌دهد: اگر تراکنشی بنویسد و پس از شروعش تراکنش دیگری روی همان requestId کامیت کرده باشد → P2034.
// اثبات نهایی نیاز به آزمون چنداتصالی روی PostgreSQL staging دارد (docs/STAGE-26-DISCOVERY-STATUS.md).
const read = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8');
const tick = () => new Promise<void>(r => setImmediate(r));
type Row = {id: string; requestId: string; category: string; version: number};

class FakeDb {
  rows: Row[] = [];
  seq = new Map<string, number>();
  private n = 0;
  failNextWith: string | null = null;
  seed(requestId: string, count: number) {
    for (let i = 0; i < count; i++) this.rows.push({id: 'seed' + i, requestId, category: 'OTHER', version: i + 1});
  }
  // الگوی قدیمی مسیر: خواندن، سپس درج، بدون تراکنش و بدون قید یکتا.
  async naive(data: NewDocument) {
    if (this.rows.filter(r => r.requestId === data.requestId).length >= MAX_DOCS_PER_REQUEST) return {ok: false as const};
    const last = this.rows.filter(r => r.requestId === data.requestId && r.category === data.category).reduce((m, r) => Math.max(m, r.version), 0);
    await tick();
    const row = {id: 'n' + this.n++, requestId: data.requestId, category: data.category, version: last + 1};
    this.rows.push(row);
    return {ok: true as const, version: row.version};
  }
  client(): DocClient {
    return {
      $transaction: async <T,>(fn: (tx: DocTx) => Promise<T>, opts: {isolationLevel: 'Serializable'}) => {
        assert.equal(opts.isolationLevel, 'Serializable');
        if (this.failNextWith) {const code = this.failNextWith; this.failNextWith = null; throw Object.assign(new Error('boom'), {code});}
        const snapshot = this.rows.map(r => ({...r}));
        const startSeq = new Map(this.seq);
        const writes: Row[] = [];
        const touched = new Set<string>();
        const tx: DocTx = {
          document: {
            count: async a => {await tick(); touched.add(a.where.requestId); return snapshot.concat(writes).filter(r => r.requestId === a.where.requestId).length;},
            findFirst: async a => {
              await tick(); touched.add(a.where.requestId);
              const m = snapshot.concat(writes).filter(r => r.requestId === a.where.requestId && r.category === a.where.category);
              return m.length ? {version: Math.max(...m.map(r => r.version))} : null;
            },
            create: async a => {
              await tick();
              const row = {id: 'd' + this.n++, requestId: a.data.requestId, category: a.data.category, version: a.data.version};
              writes.push(row); touched.add(row.requestId);
              return {id: row.id, version: row.version};
            },
          },
        };
        const out = await fn(tx);
        for (const id of touched) {
          if (writes.length && (this.seq.get(id) ?? 0) !== (startSeq.get(id) ?? 0)) throw Object.assign(new Error('serialization failure'), {code: 'P2034'});
        }
        this.rows.push(...writes);
        for (const id of touched) if (writes.length) this.seq.set(id, (this.seq.get(id) ?? 0) + 1);
        return out;
      },
    };
  }
}

const doc = (requestId: string, category = 'PASSPORT'): NewDocument => ({requestId, category, originalName: 'a.pdf', storedName: 'x', mimeType: 'application/pdf', size: 1, sha256: 'h', scan: 'CLEAN', uploadedById: 'u1'});

test('مدل: الگوی قدیمی (بدون تراکنش) تحت هم‌زمانی نسخهٔ تکراری می‌سازد', async () => {
  const db = new FakeDb();
  await Promise.all(Array.from({length: 5}, () => db.naive(doc('r1'))));
  const versions = db.rows.map(r => r.version);
  assert.ok(new Set(versions).size < versions.length, 'مدل باید باگ قدیمی را نشان دهد؛ وگرنه این آزمون‌ها بی‌ارزش‌اند');
});

test('تراکنش: ۳ بارگذاری هم‌زمان → نسخه‌های ۱..۳ یکتا و بدون گم‌شدن', async () => {
  const db = new FakeDb();
  const res = await Promise.all(Array.from({length: 3}, () => createVersionedDocument(db.client(), doc('r1'))));
  assert.ok(res.every(r => r.ok));
  assert.deepEqual(db.rows.map(r => r.version).sort(), [1, 2, 3]);
});

test('تراکنش: تحت رقابت شدید هیچ نسخهٔ تکراری ساخته نمی‌شود؛ شکست‌ها فقط تعارض صریح P2034 هستند', async () => {
  const db = new FakeDb();
  const res = await Promise.allSettled(Array.from({length: 10}, () => createVersionedDocument(db.client(), doc('r1'))));
  const versions = db.rows.map(r => r.version).sort((a, b) => a - b);
  assert.equal(new Set(versions).size, versions.length, 'نسخهٔ تکراری');
  assert.deepEqual(versions, versions.map((_, i) => i + 1), 'نسخه‌ها باید پیوسته باشند');
  const rejected = res.filter(r => r.status === 'rejected') as PromiseRejectedResult[];
  assert.ok(rejected.every(r => r.reason?.code === 'P2034'), 'شکست باید تعارض صریح باشد، نه خطای پنهان');
  assert.equal(versions.length + rejected.length, 10);
});

test('تراکنش: سقف دقیقاً رعایت می‌شود و سقف‌خورده‌ها ok:false/CAP می‌گیرند', async () => {
  const db = new FakeDb();
  db.seed('r1', MAX_DOCS_PER_REQUEST - 2);
  const cats = ['PASSPORT', 'TAZKIRA', 'PHOTO', 'DOCUMENT', 'OTHER'];
  const res = await Promise.allSettled(cats.map(c => createVersionedDocument(db.client(), doc('r1', c))));
  assert.equal(db.rows.filter(r => r.requestId === 'r1').length, MAX_DOCS_PER_REQUEST, 'نباید از سقف عبور کند');
  const caps = res.filter(r => r.status === 'fulfilled' && !(r.value as {ok: boolean}).ok);
  assert.ok(caps.length >= 1);
  assert.ok(caps.every(r => (r as PromiseFulfilledResult<{reason: string}>).value.reason === 'CAP'));
});

test('تراکنش: پرونده‌های مختلف مزاحم هم نمی‌شوند', async () => {
  const db = new FakeDb();
  const res = await Promise.all([createVersionedDocument(db.client(), doc('rA')), createVersionedDocument(db.client(), doc('rB'))]);
  assert.ok(res.every(r => r.ok));
  assert.deepEqual(db.rows.map(r => r.version), [1, 1]);
});

test('نقض قید یکتا (P2002) تکرار می‌شود و موفق می‌شود؛ خطای ناشناس بالا می‌آید', async () => {
  const a = new FakeDb(); a.failNextWith = 'P2002';
  const r = await createVersionedDocument(a.client(), doc('r1'));
  assert.ok(r.ok && r.version === 1);
  const b = new FakeDb(); b.failNextWith = 'P1001';
  await assert.rejects(() => createVersionedDocument(b.client(), doc('r1')), (e: any) => e.code === 'P1001');
  assert.equal(b.rows.length, 0);
});

test('سیم‌کشی مسیر: تراکنشی است و فایل یتیم در همهٔ مسیرهای شکست پاک می‌شود', () => {
  const s = read('app/api/documents/route.ts');
  const post = s.slice(s.indexOf('export async function POST'));
  assert.ok(post.includes('createVersionedDocument('));
  assert.ok(!post.includes('(last?.version||0)+1'), 'محاسبهٔ نسخه خارج از تراکنش برگشته است');
  assert.ok(!/db\.document\.create\(/.test(post), 'درج مستقیم خارج از تراکنش');
  assert.ok(post.includes('removeStored(stored)'), 'پاک‌سازی فایل در حالت سقف');
  assert.ok(/catch\(e\)\{if\(storedName\)await removeStored\(storedName\)/.test(post), 'پاک‌سازی فایل در catch');
  assert.ok(post.includes('isSerializationConflict(e)') && post.includes('409'), 'تعارض باید 409 بدهد، نه 400');
  assert.ok(post.indexOf('saveEncrypted(') < post.indexOf('createVersionedDocument('));
});

test('003: SQL تراکنشی، تکرارپذیر، با پیش‌بررسی تکراری و بدون حذف/بازنویسی داده', () => {
  const body = read('prisma/postgres-constraints/003_document_version_uniqueness.sql').replace(/--.*$/gm, '');
  assert.equal((body.match(/^BEGIN;/gm) || []).length, 1);
  assert.equal((body.match(/^COMMIT;/gm) || []).length, 1);
  assert.match(body, /GROUP BY "requestId", "category", "version" HAVING count\(\*\) > 1/);
  assert.match(body, /RAISE EXCEPTION/);
  assert.match(body, /CREATE UNIQUE INDEX IF NOT EXISTS "Document_requestId_category_version_key"\s+ON "Document" \("requestId", "category", "version"\)/);
  assert.doesNotMatch(body, /\b(DELETE\s+FROM|TRUNCATE|DROP\s+TABLE|DROP\s+COLUMN|UPDATE\s+"?\w+"?\s+SET)\b/i);
  assert.ok(body.indexOf('RAISE EXCEPTION') < body.indexOf('CREATE UNIQUE INDEX'), 'پیش‌بررسی باید قبل از ساخت ایندکس باشد');
});
