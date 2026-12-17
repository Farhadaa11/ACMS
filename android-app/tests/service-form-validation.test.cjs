const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const sourcePath = path.join(__dirname, '..', 'src', 'lib', 'security', 'serviceFormValidation.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', compiled)(mod, mod.exports);
const { validateServiceForm, buildRequestDraft } = mod.exports;
const fields = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'agree', label: 'Consent', type: 'checkbox', required: true },
  { key: 'choice', label: 'Choice', type: 'select', required: false, options: ['A', 'B'] },
  { key: 'birth', label: 'Date', type: 'date', required: false },
  { key: 'age', label: 'Age', type: 'number', required: false },
];

test('required values are detected', () => assert.equal(validateServiceForm(fields, {}).name, 'تکمیل این فیلد ضروری است.'));
test('required checkbox must be true', () => assert.equal(validateServiceForm(fields, { name: 'x', agree: false }).agree, 'تکمیل این فیلد ضروری است.'));
test('select rejects values outside schema', () => assert.equal(validateServiceForm(fields, { name: 'x', agree: true, choice: 'Z' }).choice, 'یک گزینه معتبر انتخاب کنید.'));
test('valid form has no errors', () => assert.deepEqual(validateServiceForm(fields, { name: 'Farhad', agree: true, choice: 'A', birth: '2000-01-01', age: '30' }), {}));
test('calendar-invalid date is rejected', () => assert.ok(validateServiceForm(fields, { name: 'x', agree: true, birth: '2026-02-30' }).birth));
test('non-numeric rejected; negative allowed only generically, min bound rejects below-min', () => {
  assert.ok(validateServiceForm(fields, { name: 'x', agree: true, age: 'abc' }).age);
  assert.equal(validateServiceForm(fields, { name: 'x', agree: true, age: '-1' }).age, undefined, 'server cleanData permits signed numbers');
  const bounded = [{ key: 'age', label: 'Age', type: 'number', required: false, min: 0, max: 120 }];
  assert.ok(validateServiceForm(bounded, { age: '-1' }).age, 'below min rejected');
  assert.ok(validateServiceForm(bounded, { age: '130' }).age, 'above max rejected');
  assert.deepEqual(validateServiceForm(bounded, { age: '30' }), {});
});
test('draft allowlists schema keys and stringifies primitive values', () => assert.deepEqual(buildRequestDraft('service_12345', { name: 'A', agree: true, bad: { nested: true }, 'bad key': 'drop' }, fields), { serviceId: 'service_12345', formData: { name: 'A', agree: 'true' } }));
test('draft rejects unsafe service id', () => assert.throws(() => buildRequestDraft('../bad', {}), /شناسه خدمت معتبر نیست/));
test('draft rejects unknown schema keys when fields are supplied', () => assert.deepEqual(buildRequestDraft('service_12345', { name: 'A', injected: 'payload' }, fields), { serviceId: 'service_12345', formData: { name: 'A' } }));
test('duplicate or unsafe schema field keys fail validation', () => assert.ok(validateServiceForm([{ key: 'bad key', label: 'x', type: 'text', required: false }], {})['bad key']));

const idFields = [
  { key: 'fullName', label: 'Name', type: 'name', required: true },
  { key: 'phone', label: 'Phone', type: 'phone', required: true },
  { key: 'tazkiraNo', label: 'Tazkira', type: 'tazkira', required: false },
  { key: 'passportNo', label: 'Passport', type: 'passport', required: false },
  { key: 'birthYear', label: 'Year', type: 'year', required: false },
];
test('identity field types accept valid server-shaped values', () => assert.deepEqual(
  validateServiceForm(idFields, { fullName: 'احمد محمدی', phone: '+93 700-000-000', tazkiraNo: '12345-678', passportNo: 'p01234567', birthYear: '۱۳۷۵' }), {}));
test('identity field types reject invalid values', () => {
  const e = validateServiceForm(idFields, { fullName: 'احمد 123', phone: 'abc', tazkiraNo: 'ABC', passportNo: '12345', birthYear: '99' });
  for (const k of ['fullName', 'phone', 'tazkiraNo', 'passportNo', 'birthYear']) assert.ok(e[k], k);
});
test('requiredWhen makes field mandatory only for listed trigger values (server parity)', () => {
  const f = [
    { key: 'type', label: 'Type', type: 'select', required: true, options: ['new', 'renew'] },
    { key: 'oldNo', label: 'Old passport', type: 'passport', required: false, requiredWhen: { key: 'type', in: ['renew'] } },
  ];
  assert.ok(validateServiceForm(f, { type: 'renew' }).oldNo);
  assert.deepEqual(validateServiceForm(f, { type: 'new' }), {});
  assert.deepEqual(validateServiceForm(f, { type: 'renew', oldNo: 'P01234567' }), {});
});
test('date when=past rejects future dates', () => {
  const f = [{ key: 'birth', label: 'Birth', type: 'date', required: true, when: 'past' }];
  assert.ok(validateServiceForm(f, { birth: '2999-01-01' }).birth);
  assert.deepEqual(validateServiceForm(f, { birth: '2000-01-01' }), {});
});

const draftSourcePath = path.join(__dirname, '..', 'src', 'lib', 'security', 'serviceFormDraftStorage.ts');
const draftSource = fs.readFileSync(draftSourcePath, 'utf8');
const draftCompiled = ts.transpileModule(draftSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const draftMod = { exports: {} };
new Function('module', 'exports', 'require', draftCompiled)(draftMod, draftMod.exports, (name) => ({ setItemAsync: async () => {}, getItemAsync: async () => null, deleteItemAsync: async () => {} }));
const { serializeServiceDraft, parseServiceDraft } = draftMod.exports;

test('draft round-trips safe primitive values and matching service id', () => {
  const encoded = serializeServiceDraft('service_12345', { name: 'Test', agree: true, age: 25 });
  const parsed = parseServiceDraft(encoded, 'service_12345');
  assert.deepEqual(parsed.values, { name: 'Test', agree: true, age: 25 });
  assert.equal(parseServiceDraft(encoded, 'service_other'), null);
});
test('draft serialization rejects unsafe keys and object values', () => {
  assert.throws(() => serializeServiceDraft('service_12345', { 'bad key': 'x' }));
  assert.throws(() => serializeServiceDraft('service_12345', { injected: { value: 1 } }));
});
test('draft parsing rejects malformed JSON, oversized and invalid payloads', () => {
  assert.equal(parseServiceDraft('{', 'service_12345'), null);
  assert.equal(parseServiceDraft('x'.repeat(13 * 1024), 'service_12345'), null);
  assert.equal(parseServiceDraft(JSON.stringify({ serviceId: 'service_12345', savedAt: 'x', values: { bad: {} } }), 'service_12345'), null);
});
