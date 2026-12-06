import fs from 'fs';
const p = 'lib/i18n/dict-messages.ts';
let content = fs.readFileSync(p, 'utf8');
const entries = `
  "این ایمیل قبلاً ثبت شده است.":{ps:"دا ایمیل مخکې ثبت شوی دی.",en:"This email is already registered."},
  "«ایمیل» معتبر نیست.":{ps:"«ایمیل» معتبر نه دی.",en:"“Email” is not valid."},
  "تکرار رمز عبور باید با رمز عبور یکسان باشد.":{ps:"د پټنوم د تکرار په د پټنوم سره برابر وي.",en:"Password confirmation must match the password."}
`;
content = content.replace(/\n};\n?$/, entries + '\n};\n');
fs.writeFileSync(p, content, 'utf8');
console.log('Done');
