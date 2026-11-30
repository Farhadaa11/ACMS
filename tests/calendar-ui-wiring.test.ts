// ایستا: UI تقویم به API واقعی وصل است و در پنل مدیریت ثبت شده. اجرای مرورگر انجام نشده است.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, existsSync} from "node:fs";

const panel = readFileSync("components/super/CalendarPanel.tsx", "utf8");
const page = readFileSync("app/super/page.tsx", "utf8");

test("پنل تقویم به چهار endpoint موجود وصل است و همه وجود دارند", () => {
  for (const [needle, file] of [["/api/admin/holidays\"", "app/api/admin/holidays/route.ts"], ["/api/admin/holidays/\"", "app/api/admin/holidays/[id]/route.ts"], ["/api/admin/appointments?", "app/api/admin/appointments/route.ts"], ["/api/admin/appointments/\"", "app/api/admin/appointments/[id]/route.ts"]] as const) {
    assert.ok(panel.includes(needle) || panel.includes(needle.replace(/"$/, "`")), needle);
    assert.ok(existsSync(file), file);
  }
});
test("پنل در super/page با مجوز case.review ثبت و با props درست رندر می‌شود", () => {
  assert.match(page, /id:'calendar'[^}]*perm:'case\.review'/);
  assert.match(page, /<CalendarPanel role=\{me\.role\}/);
});
test("پنل اختلاف ساعت از کلاینت نمی‌فرستد", () => {
  assert.ok(!/tzOffset/.test(panel));
});
test("اصلاح عدم مراجعه فقط برای دارندهٔ case.approve نشان داده می‌شود", () => {
  assert.match(panel, /NO_SHOW" && canApprove/);
});
