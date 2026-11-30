import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {STAGES} from '../lib/face/challenge-session';
// رگرسیون: ثبت‌نام باید «تأیید زندهٔ کامل‌شده» را با تعداد واقعی مرحله‌ها بسنجد، نه عدد ثابت (پیش‌تر ۴ بود و هر ثبت‌نام را رد می‌کرد).
test('register: stage کامل‌شده برابر STAGES.length است و عدد ثابت ندارد',()=>{
 const src=fs.readFileSync(path.resolve(__dirname,'..','app/api/auth/register/route.ts'),'utf8');
 assert.equal(STAGES.length,3);
 assert.match(src,/ch\.stage!==STAGES\.length/);
 assert.doesNotMatch(src,/ch\.stage!==\d/);
});
