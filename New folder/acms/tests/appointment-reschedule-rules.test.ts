import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {rescheduleViolation} from "../lib/appointments-core";

test("بازهٔ مقصدِ دارای نوبت دیگرِ همین شهروند → DUPLICATE_SLOT", () => {
  assert.equal(rescheduleViolation({slotServiceId: null, requestServiceId: "s1", hasOtherBookingInTargetSlot: true}), "DUPLICATE_SLOT");
});
test("بازهٔ مخصوص خدمتِ دیگر → WRONG_SERVICE", () => {
  assert.equal(rescheduleViolation({slotServiceId: "s2", requestServiceId: "s1", hasOtherBookingInTargetSlot: false}), "WRONG_SERVICE");
});
test("بازهٔ عمومی (بدون خدمت) یا هم‌خدمت مجاز است", () => {
  assert.equal(rescheduleViolation({slotServiceId: null, requestServiceId: "s1", hasOtherBookingInTargetSlot: false}), null);
  assert.equal(rescheduleViolation({slotServiceId: "s1", requestServiceId: "s1", hasOtherBookingInTargetSlot: false}), null);
});
test("نوبت بدون پرونده: محدودیت خدمت اعمال نمی‌شود", () => {
  assert.equal(rescheduleViolation({slotServiceId: "s2", requestServiceId: undefined, hasOtherBookingInTargetSlot: false}), null);
  assert.equal(rescheduleViolation({slotServiceId: "s2", requestServiceId: null, hasOtherBookingInTargetSlot: false}), null);
});
test("سیم‌کشی: مسیر PATCH جابه‌جایی از قاعده استفاده می‌کند و نوبت خود را از شمارش تکراری مستثنی می‌کند", () => {
  const s = readFileSync("app/api/appointments/[id]/route.ts", "utf8");
  assert.match(s, /rescheduleViolation\(/);
  assert.match(s, /id:\{not:ap\.id\}/);
  assert.match(s, /userId:s\.id,slotId:slot\.id,status:'BOOKED'/);
});
