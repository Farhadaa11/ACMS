import test from "node:test";
import assert from "node:assert/strict";
import {isValidTimeZone, offsetMinutesAt, zonedToUtc, zonedDayRange} from "../lib/tz-core";

test("منطقه‌های معتبر/نامعتبر", () => {
  assert.ok(isValidTimeZone("Asia/Tehran")); assert.ok(isValidTimeZone("Asia/Kabul"));
  assert.ok(!isValidTimeZone("Mars/Base")); assert.ok(!isValidTimeZone(""));
});
test("تهران ۲۱۰ و کابل ۲۷۰ دقیقه (مقدار از Intl، نه ثابت در کد)", () => {
  const t = new Date("2026-11-17T12:00:00Z");
  assert.equal(offsetMinutesAt("Asia/Tehran", t), 210);
  assert.equal(offsetMinutesAt("Asia/Kabul", t), 270);
});
test("روز محلی تهران: ۰۰:۰۰ محلی = ۲۰:۳۰ UTC روز قبل", () => {
  const r = zonedDayRange("2026-11-17", "Asia/Tehran")!;
  assert.equal(r.startsAt.toISOString(), "2026-11-16T20:30:00.000Z");
  assert.equal(r.endsAt.getTime() - r.startsAt.getTime(), 86_400_000);
});
test("تهران و کابل برای یک تاریخ بازهٔ متفاوت می‌دهند", () => {
  assert.notEqual(zonedDayRange("2026-11-17", "Asia/Tehran")!.startsAt.getTime(), zonedDayRange("2026-11-17", "Asia/Kabul")!.startsAt.getTime());
});
test("مرز DST: روز بهار نیویورک ۲۳ ساعت است (اثبات اینکه offset ثابت فرض نمی‌شود)", () => {
  const r = zonedDayRange("2026-03-08", "America/New_York")!;
  assert.equal((r.endsAt.getTime() - r.startsAt.getTime()) / 3_600_000, 23);
});
test("ورودی نامعتبر → null", () => {
  assert.equal(zonedDayRange("2026-02-31", "Asia/Tehran"), null);
  assert.equal(zonedDayRange("2026-11-17", "Nope/Zone"), null);
  assert.equal(zonedToUtc("2026-11-17", 2000, "Asia/Tehran"), null);
});
test("ساعت ۰۹:۰۰ محلی مشهد = ۰۵:۳۰ UTC", () => {
  assert.equal(zonedToUtc("2026-11-17", 540, "Asia/Tehran")!.toISOString(), "2026-11-17T05:30:00.000Z");
});
