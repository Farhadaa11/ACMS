const test = require('node:test');
const assert = require('node:assert/strict');
const { parseServiceFormSchema } = require('../src/lib/api/serviceFormSchema.mjs');

test('schema parser accepts valid fields and normalizes options', () => {
  const fields = parseServiceFormSchema([{ key: 'name', label: ' Name ', type: 'text', required: true }, { key: 'country', label: 'Country', type: 'select', options: [' A ', 'A', '', 'B'] }]);
  assert.equal(fields.length, 2);
  assert.deepEqual(fields[0], { key: 'name', label: 'Name', type: 'text', required: true });
  assert.deepEqual(fields[1].options, ['A', 'B']);
});

test('schema parser rejects duplicate keys, malformed keys and empty select options', () => {
  const fields = parseServiceFormSchema([{ key: 'x', label: 'First' }, { key: 'x', label: 'Duplicate' }, { key: 'bad key', label: 'Bad' }, { key: 'pick', label: 'Pick', type: 'select', options: [] }]);
  assert.deepEqual(fields.map(f => f.label), ['First']);
});

test('schema parser passes through server identity types and constraints safely', () => {
  const fields = parseServiceFormSchema([
    { key: 'phone', label: 'Phone', type: 'phone', required: true },
    { key: 'oldNo', label: 'Old', type: 'passport', requiredWhen: { key: 'mode', in: ['renew'] } },
    { key: 'birth', label: 'Birth', type: 'date', when: 'past', hint: '  exact  ' },
    { key: 'copies', label: 'Copies', type: 'number', min: 1, max: 10 },
    { key: 'evil', label: 'Evil', type: 'text', requiredWhen: { key: 'bad key', in: ['x'] }, when: 'whenever', min: '1' },
  ]);
  assert.deepEqual(fields.map(f => f.type), ['phone', 'passport', 'date', 'number', 'text']);
  assert.deepEqual(fields[1].requiredWhen, { key: 'mode', in: ['renew'] });
  assert.equal(fields[2].when, 'past'); assert.equal(fields[2].hint, 'exact');
  assert.equal(fields[3].min, 1); assert.equal(fields[3].max, 10);
  assert.equal(fields[4].requiredWhen, undefined); assert.equal(fields[4].when, undefined); assert.equal(fields[4].min, undefined);
});

test('schema parser caps fields and options and tolerates malformed JSON', () => {
  assert.deepEqual(parseServiceFormSchema('{bad json'), []);
  const fields = parseServiceFormSchema(Array.from({ length: 60 }, (_, i) => ({ key: `f${i}`, label: `Field ${i}` })));
  assert.equal(fields.length, 40);
  const select = parseServiceFormSchema([{ key: 's', label: 'Select', type: 'select', options: Array.from({ length: 45 }, (_, i) => `opt${i}`) }]);
  assert.equal(select[0].options.length, 30);
});
