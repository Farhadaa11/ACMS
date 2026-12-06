import {findMissing} from './i18n-audit.ts';
import path from 'path';

const root = path.resolve('..');
const files = [
  'app/api/auth/login/route.ts',
  'app/api/auth/register/route.ts',
  'app/api/auth/otp/verify/route.ts',
  'app/api/auth/face/verify/route.ts',
  'app/api/auth/face/challenge/route.ts',
  'app/api/auth/face/step/route.ts',
  'lib/face/http.ts',
  'lib/login-flow.ts',
  'lib/validation/profile.ts',
  'app/api/account/password/route.ts',
  'app/api/account/route.ts',
  'app/api/requests/route.ts',
  'app/api/track/route.ts',
  'app/api/pay/route.ts',
  'app/api/complaints/route.ts',
  'app/api/transfers/route.ts',
  'lib/transfer-core.ts',
  'lib/face/store.ts',
  'lib/face/client.ts',
  'app/api/documents/route.ts',
  'app/api/messenger/link/route.ts',
  'app/api/admin/requests/route.ts',
  'app/api/admin/requests/approvals/route.ts',
  'app/api/appointments/route.ts',
  'app/api/appointments/[id]/route.ts',
  'app/api/appointments/slots/route.ts',
  'app/api/admin/appointment-slots/route.ts'
].map(f => path.join(root, f));

const res = findMissing(files);
const IGNORE = new Set([
  'ی','ک','تهران','افغانی','دلار',
  'در انتظار رفع موانع: ',
  'تطابق احتمالی با فهرست پایش: «',
  'شریک اجرایی تعیین نشده است.',
  'شریک غیرفعال است.',
  'تأیید حقوقی/تطبیق شریک ثبت نشده است.',
  'مجوز شریک منقضی شده است.',
  'مدرک اقامت منقضی است.'
]);

let total = 0;
for (const [f, v] of Object.entries(res)) {
  const m = v.filter(x => !IGNORE.has(x));
  if (m.length) {
    console.log(path.relative(root, f) + ':');
    for (const x of m) {
      console.log('  MISSING:', x);
      total++;
    }
  }
}
console.log('TOTAL MISSING:', total);
