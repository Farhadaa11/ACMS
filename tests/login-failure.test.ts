import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {recordLoginFailure} from "../lib/login-failure";
import {afterFailure, MAX_FAILED_LOGINS, LOCK_MS} from "../lib/login-policy";

type U = {id: string; failedLogins: number; lockedUntil: Date | null};
// دیتابیس ساختگی با نوشتن‌های اتمیک (increment سمت «دیتابیس» اعمال می‌شود) و تأخیر ناهم‌زمان بین عملیات.
function fakeDb(u: U) {
  const tick = () => new Promise((r) => setImmediate(r));
  return {
    row: u,
    user: {
      async updateMany(a: any) { await tick(); const w = a.where; if (w.lockedUntil?.lte && u.lockedUntil && u.lockedUntil <= w.lockedUntil.lte) { Object.assign(u, a.data); return {count: 1}; } return {count: 0}; },
      async update(a: any) { await tick(); const d = a.data; if (d.failedLogins?.increment) u.failedLogins += d.failedLogins.increment; else Object.assign(u, d); return {failedLogins: u.failedLogins}; },
    },
  };
}

test("درخواست‌های موازی: هیچ شمارشی گم نمی‌شود و قفل فعال می‌شود", async () => {
  const db = fakeDb({id: "u1", failedLogins: 0, lockedUntil: null});
  await Promise.all(Array.from({length: 8}, () => recordLoginFailure(db as any, "u1")));
  assert.equal(db.row.failedLogins, 8);
  assert.ok(db.row.lockedUntil && db.row.lockedUntil.getTime() > Date.now());
});
test("زیر سقف قفل نمی‌شود و در سقف قفل می‌شود", async () => {
  const db = fakeDb({id: "u1", failedLogins: 0, lockedUntil: null});
  for (let i = 1; i < MAX_FAILED_LOGINS; i++) { const r = await recordLoginFailure(db as any, "u1"); assert.equal(r.locked, false); }
  assert.equal(db.row.lockedUntil, null);
  const r = await recordLoginFailure(db as any, "u1");
  assert.equal(r.locked, true);
  assert.ok(Math.abs(db.row.lockedUntil!.getTime() - (Date.now() + LOCK_MS)) < 5000);
});
test("قفل منقضی‌شده: شمارش از یک شروع می‌شود، نه بلافاصله قفل مجدد", async () => {
  const db = fakeDb({id: "u1", failedLogins: MAX_FAILED_LOGINS, lockedUntil: new Date(Date.now() - 1000)});
  const r = await recordLoginFailure(db as any, "u1");
  assert.equal(r.failedLogins, 1);
  assert.equal(r.locked, false);
  assert.equal(db.row.lockedUntil, null);
});
test("اثبات مشکل قبلی: خواندن←نوشتن موازی شمارش را گم می‌کند", async () => {
  const u: U = {id: "u1", failedLogins: 0, lockedUntil: null};
  const tick = () => new Promise((r) => setImmediate(r));
  await Promise.all(Array.from({length: 8}, async () => { const snap = {...u}; await tick(); Object.assign(u, afterFailure(snap)); }));
  assert.ok(u.failedLogins < 8, "الگوی قدیمی باید شمارش را گم کند");
});
test("سیم‌کشی: مسیرهای ورود و MFA از ثبت اتمیک استفاده می‌کنند و JWT به HS256 محدود است", () => {
  for (const f of ["app/api/auth/login/route.ts", "app/api/auth/mfa/verify/route.ts"]) {
    const s = readFileSync(f, "utf8");
    assert.match(s, /recordLoginFailure\(/, f);
    assert.ok(!/afterFailure\(/.test(s), f + " نباید afterFailure قدیمی را بخواند-بنویسد");
  }
  assert.match(readFileSync("lib/auth.ts", "utf8"), /jwtVerify\(token, getSecret\(\), \{ algorithms: \['HS256'\] \}\)/);
});
