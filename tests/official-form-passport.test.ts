import test from 'node:test';import assert from 'node:assert/strict';
import {renderFormHtml,escapeHtml,safeImageSrc,fitSize,PAGE_W,PAGE_H} from '../lib/official-forms/overlay-core';
import {PASSPORT_FORM,PASSPORT_LANG_PAGES} from '../lib/official-forms/passport';

test('escape: مقدار کاربر هرگز HTML اجرا نمی‌کند',()=>{
 const h=renderFormHtml(PASSPORT_FORM,{surname:'<script>alert(1)</script>"x'},{pages:[...PASSPORT_LANG_PAGES.english]});
 assert.ok(!h.includes('<script>alert'));assert.ok(h.includes('&lt;script&gt;'));assert.equal(escapeHtml(`<&>"'`),'&lt;&amp;&gt;&quot;&#39;')});
test('تصویر: فقط data:image png/jpeg یا مسیر داخلی؛ URL خارجی و svg رد می‌شود',()=>{
 assert.equal(safeImageSrc('https://evil.example/x.png'),null);assert.equal(safeImageSrc('data:image/svg+xml;base64,AAAA'),null);assert.equal(safeImageSrc('javascript:alert(1)'),null);
 assert.ok(safeImageSrc('data:image/png;base64,iVBORw0KGgo='));assert.ok(safeImageSrc('/official-forms/passport/p-1.png'));
 const h=renderFormHtml(PASSPORT_FORM,{photo:'https://evil.example/x.png'},{pages:[4]});assert.ok(!h.includes('evil.example'))});
test('کادر انتخاب فقط برای مقدار منطبق علامت می‌خورد',()=>{
 const one=(g:string)=>(renderFormHtml(PASSPORT_FORM,{gender:g},{pages:[4]}).match(/class="ck"/g)||[]).length;
 assert.equal(one('male'),1);assert.equal(one('female'),1);assert.equal(one('other'),0);assert.equal(one(''),0)});
test('فیلد خالی چیزی درج نمی‌کند؛ فرم رسمی (پس‌زمینه) حفظ می‌شود',()=>{
 const h=renderFormHtml(PASSPORT_FORM,{},{pages:[4,5]});assert.ok(!h.includes('class="tx"'));assert.equal((h.match(/class="bg"/g)||[]).length,2)});
test('متن راست‌چین/چپ‌چین: دری راست‌تراز، انگلیسی چپ‌تراز، و متن فارسی dir=rtl',()=>{
 const fa=renderFormHtml(PASSPORT_FORM,{surname:'علیزهی',tazkiraNo:'1399-123'},{pages:[0]});
 assert.ok(/dir="rtl"[^>]*text-align:right[^>]*>علیزهی/.test(fa));assert.ok(/dir="ltr"[^>]*text-align:right[^>]*>1399-123/.test(fa));
 const en=renderFormHtml(PASSPORT_FORM,{surname:'Alizahi'},{pages:[4]});assert.ok(/dir="ltr"[^>]*text-align:left[^>]*>Alizahi/.test(en))});
test('متن بلند کوچک می‌شود ولی از ۶pt پایین‌تر نمی‌رود',()=>{assert.equal(fitSize('abc',100),9.5);const s=fitSize('x'.repeat(200),50);assert.ok(s<9.5&&s>=6)});
test('همهٔ مختصات داخل صفحهٔ A4 و ناحیهٔ «برای استفادهٔ رسمی» بدون فیلد است',()=>{
 for(const [i,p] of PASSPORT_FORM.pages.entries())for(const f of p.fields){
  const xs=f.kind==='text'?[f.x1,f.x2]:f.kind==='check'?[f.x]:[f.x,f.x+f.w],ys=f.kind==='text'?[f.y,f.multiline?.y2??f.y]:f.kind==='check'?[f.y]:[f.y,f.y+f.h];
  assert.ok(xs.every(x=>x>=0&&x<=PAGE_W)&&ys.every(y=>y>=0&&y<=PAGE_H),`p${i} ${f.key}`);
  if(f.kind==='text')assert.ok(f.x2>f.x1,`${f.key} عرض مثبت`)}
 for(const i of [1,5])assert.ok(PASSPORT_FORM.pages[i].fields.every(f=>('y' in f)&&f.y<175),'فقط نام/تاریخ/امضا/اثر انگشت؛ بخش رسمی خالی')});
