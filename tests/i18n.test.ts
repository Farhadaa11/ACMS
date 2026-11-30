import test from 'node:test';import assert from 'node:assert/strict';
import {translate} from '../lib/i18n/translate';import {DICT} from '../lib/i18n/dict';import {normLang,LANGS,LANG_META,DEFAULT_LANG} from '../lib/i18n/config';
test('دری پیش‌فرض است و متن را دست‌نخورده برمی‌گرداند',()=>{assert.equal(DEFAULT_LANG,'fa');assert.equal(translate('fa','ورود'),'ورود');assert.equal(normLang(undefined),'fa');assert.equal(normLang('xx'),'fa')});
test('پشتو و انگلیسی ترجمه می‌شوند',()=>{assert.equal(translate('en','ورود'),'Login');assert.equal(translate('ps','ورود'),'ننوتل')});
test('متن بدون ترجمه به دری برمی‌گردد',()=>{assert.equal(translate('en','متن ناشناخته'),'متن ناشناخته')});
test('متغیرها و الگوی پیام‌های اعتبارسنجی',()=>{assert.equal(translate('en','{n} تلاش باقی‌مانده',{n:2}),'2 attempts remaining');assert.equal(translate('en','«نام پدر» الزامی است.'),'“Father’s name” is required.');assert.match(translate('ps','«نام پدر» الزامی است.'),/اړین/)});
test('هر ورودی قاموس هر دو زبان را دارد و خالی نیست',()=>{for(const [k,v] of Object.entries(DICT)){assert.ok(v.ps&&v.en,k)}});
test('جهت: دری و پشتو راست‌به‌چپ، انگلیسی چپ‌به‌راست',()=>{assert.deepEqual(LANGS.map(l=>LANG_META[l].dir),['rtl','rtl','ltr'])});
