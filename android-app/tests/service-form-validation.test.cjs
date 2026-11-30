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
test('non-numeric and negative values are rejected', () => assert.ok(validateServiceForm(fields, { name: 'x', agree: true, age: '-1' }).age));
test('draft allowlists schema keys and stringifies primitive values', () => assert.deepEqual(buildRequestDraft('service_12345', { name: 'A', agree: true, bad: { nested: true }, 'bad key': 'drop' }, fields), { serviceId: 'service_12345', formData: { name: 'A', agree: 'true' } }));
test('draft rejects unsafe service id', () => assert.throws(() => buildRequestDraft('../bad', {}), /شناسه خدمت معتبر نیست/));
test('draft rejects unknown schema keys when fields are supplied', () => assert.deepEqual(buildRequestDraft('service_12345', { name: 'A', injected: 'payload' }, fields), { serviceId: 'service_12345', formData: { name: 'A' } }));
test('duplicate or unsafe schema field keys fail validation', () => assert.ok(validateServiceForm([{ key: 'bad key', label: 'x', type: 'text', required: false }], {})['bad key']));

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
