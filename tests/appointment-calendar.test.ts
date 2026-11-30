import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'fs';
import path from 'path';
import {dayRange, isHoliday, outcomeError, isCorrection, noShowRate, OUTCOME_RULES} from '../lib/appointment-calendar-core';
import {generateSlots} from '../lib/appointments-core';

const read = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8');
const T = (iso: string) => new Date(iso);

test('dayRange: روز محلی با اختلاف ساعت، ۲۴ ساعته و سازگار با تولید بازه‌ها', () => {
  const r = dayRange('2026-11-20', 270)!;
  assert.equal(r.startsAt.toISOString(), '2026-11-19T19:30:00.000Z');
  assert.equal(r.endsAt.getTime() - r.startsAt.getTime(), 86_400_000);
  const slots = generateSlots({date: '2026-11-20', start: '08:00', end: '12:00', durationMinutes: 30, capacity: 1, tzOffsetMinutes: 270});
  assert.ok(slots.length > 0 && slots.every((s) => s.startsAt >= r.startsAt && s.startsAt < r.endsAt));
  assert.equal(dayRange('2026-11-20', 210)!.startsAt.toISOString(), '2026-11-19T20:30:00.000Z');
});

test('dayRange: تاریخ و اختلاف ساعت نامعتبر رد می‌شود', () => {
  for (const d of ['2026-02-30', '2026-13-01', '2026-1-1', '', 'abc', '2026-04-31']) assert.equal(dayRange(d), null, d);
  assert.equal(dayRange('2026-11-20', 99999), null);
  assert.equal(dayRange('2026-11-20', 1.5), null);
  assert.ok(dayRange('2028-02-29'), 'سال کبیسه');
});

test('تعطیلی: فقط همان شعبه یا سراسری؛ مرز بازه نیم‌باز', () => {
  const r = dayRange('2026-11-20')!;
  const local = {consulateId: 'A', ...r};
  const global = {consulateId: null, ...r};
  const inside = new Date(r.startsAt.getTime() + 3_600_000);
  assert.ok(isHoliday(inside, 'A', [local]));
  assert.ok(!isHoliday(inside, 'B', [local]), 'شعبهٔ دیگر');
  assert.ok(isHoliday(inside, 'B', [global]), 'سراسری');
  assert.ok(isHoliday(r.startsAt, 'A', [local]), 'شروع شامل');
  assert.ok(!isHoliday(r.endsAt, 'A', [local]), 'پایان شامل نیست');
  assert.ok(!isHoliday(inside, 'A', []));
});

const ap = (over: Record<string, unknown> = {}) => ({status: 'BOOKED', startsAt: T('2026-11-20T10:00:00Z'), endsAt: T('2026-11-20T10:30:00Z'), outcomeAt: null, ...over}) as any;

test('نتیجه: حضور از یک ساعت قبل مجاز است نه زودتر', () => {
  assert.equal(outcomeError(ap(), 'ATTENDED', T('2026-11-20T09:00:00Z')), null);
  assert.equal(outcomeError(ap(), 'ATTENDED', T('2026-11-20T08:59:59Z')), 'TOO_EARLY');
});

test('نتیجه: عدم مراجعه فقط پس از پایان نوبت + مهلت', () => {
  assert.equal(outcomeError(ap(), 'NO_SHOW', T('2026-11-20T10:00:00Z')), 'TOO_EARLY', 'وسط نوبت');
  assert.equal(outcomeError(ap(), 'NO_SHOW', T('2026-11-20T10:44:59Z')), 'TOO_EARLY', 'در مهلت');
  assert.equal(outcomeError(ap(), 'NO_SHOW', T('2026-11-20T10:45:00Z')), null);
});

test('نتیجه: فقط از BOOKED؛ لغوشده/تکراری رد؛ اصلاح در مهلت ۷ روزه', () => {
  const late = T('2026-11-21T00:00:00Z');
  assert.equal(outcomeError(ap({status: 'CANCELLED'}), 'NO_SHOW', late), 'NOT_BOOKED');
  assert.equal(outcomeError(ap({status: 'ATTENDED'}), 'NO_SHOW', late), 'NOT_BOOKED');
  assert.equal(outcomeError(ap({status: 'NO_SHOW'}), 'NO_SHOW', late), 'SAME');
  const marked = T('2026-11-20T11:00:00Z');
  assert.equal(outcomeError(ap({status: 'NO_SHOW', outcomeAt: marked}), 'ATTENDED', late), null);
  const after = new Date(marked.getTime() + OUTCOME_RULES.correctionWindowMs + 1);
  assert.equal(outcomeError(ap({status: 'NO_SHOW', outcomeAt: marked}), 'ATTENDED', after), 'TOO_LATE_TO_CORRECT');
  assert.equal(outcomeError(ap({status: 'NO_SHOW', outcomeAt: null}), 'ATTENDED', late), 'TOO_LATE_TO_CORRECT', 'بدون زمان ثبت = بسته');
  assert.ok(isCorrection('NO_SHOW', 'ATTENDED') && !isCorrection('BOOKED', 'ATTENDED'));
});

test('نرخ عدم مراجعه: لغو و نوبت‌های بدون نتیجه حساب نمی‌شوند', () => {
  assert.deepEqual(noShowRate([]), {attended: 0, noShow: 0, rate: null});
  assert.deepEqual(noShowRate(['ATTENDED', 'ATTENDED', 'ATTENDED', 'NO_SHOW', 'CANCELLED', 'BOOKED']), {attended: 3, noShow: 1, rate: 0.25});
});

// ---- سیم‌کشی ایستا ----
test('سیم‌کشی: هر چهار مسیر رزرو/جابه‌جایی/فهرست/ساخت بازه تعطیلی را اعمال می‌کنند', () => {
  assert.ok(read('lib/appointments-book.ts').includes('isHolidayAt('));
  assert.ok(read('app/api/appointments/[id]/route.ts').includes('isHolidayAt('));
  assert.ok(read('app/api/appointments/slots/route.ts').includes('isHoliday('));
  assert.ok(read('app/api/admin/appointment-slots/route.ts').includes('isHolidayAt('));
});

test('سیم‌کشی: ثبت نتیجه در دامنهٔ شعبه، با شرط وضعیت قبلی و Audit؛ اصلاح فقط با case.approve', () => {
  const s = read('app/api/admin/appointments/[id]/route.ts');
  assert.ok(s.includes('ap.consulateId !== a.consulateId'));
  assert.ok(s.includes('where: {id, status: ap.status}'));
  assert.ok(s.includes("'APPOINTMENT_' + p.data.outcome"));
  assert.ok(s.includes("isCorrection(ap.status, p.data.outcome) && !a.permissions.includes('case.approve')"));
});

test('سیم‌کشی: تعطیلی سراسری فقط مدیر کل و مدیر شعبه فقط شعبهٔ خود', () => {
  const post = read('app/api/admin/holidays/route.ts');
  assert.ok(post.includes("a.role !== 'SUPER_ADMIN' && a.consulateId !== d.consulateId"));
  assert.ok(post.includes('affectedBookings'));
  const del = read('app/api/admin/holidays/[id]/route.ts');
  assert.ok(del.includes("h.consulateId !== null && h.consulateId === a.consulateId"));
});

test('سیم‌کشی: schema ستون‌های نتیجه و مدل تعطیلی را دارد (دو schema اصلی)', () => {
  for (const f of ['prisma/schema.prisma', 'prisma/schema.postgres.prisma']) {
    const s = read(f);
    for (const c of ['outcomeById String?', 'outcomeAt DateTime?', 'model ConsulateHoliday', 'holidayEntries ConsulateHoliday[]']) assert.ok(s.includes(c), `${f}: ${c}`);
  }
  const source = read('prisma/schema.sqlite-source.prisma');
  assert.ok(source.includes('model ConsulateHoliday'), 'generated source schema must include holiday data for complete migration');
  assert.ok(source.includes('holidayEntries ConsulateHoliday[]'));
  assert.ok(source.includes('outcomeById String?') && source.includes('outcomeAt DateTime?'));
});
