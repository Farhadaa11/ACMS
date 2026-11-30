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

test('schema parser caps fields and options and tolerates malformed JSON', () => {
  assert.deepEqual(parseServiceFormSchema('{bad json'), []);
  const fields = parseServiceFormSchema(Array.from({ length: 60 }, (_, i) => ({ key: `f${i}`, label: `Field ${i}` })));
  assert.equal(fields.length, 40);
  const select = parseServiceFormSchema([{ key: 's', label: 'Select', type: 'select', options: Array.from({ length: 45 }, (_, i) => `opt${i}`) }]);
  assert.equal(select[0].options.length, 30);
});
