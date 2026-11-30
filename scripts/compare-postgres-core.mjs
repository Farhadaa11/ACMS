export function compareModelCounts(sourceCounts, targetCounts) {
  const source = new Map(sourceCounts.map((item) => [item.model, item.count]));
  const target = new Map(targetCounts.map((item) => [item.model, item.count]));
  const names = [...new Set([...source.keys(), ...target.keys()])].sort();
  return names.map((model) => ({
    model,
    source: source.get(model) ?? null,
    target: target.get(model) ?? null,
    equal: source.has(model) && target.has(model) && source.get(model) === target.get(model),
  }));
}

export function compareForeignKeyConstraints(sourceRows, targetRows) {
  const key = (row) => `${row.table_name}|${row.name}|${row.definition}`;
  const source = new Map(sourceRows.map((row) => [key(row), Boolean(row.validated)]));
  const target = new Map(targetRows.map((row) => [key(row), Boolean(row.validated)]));
  const keys = [...new Set([...source.keys(), ...target.keys()])].sort();
  return keys.map((constraint) => ({
    constraint,
    sourceValidated: source.get(constraint) ?? null,
    targetValidated: target.get(constraint) ?? null,
    equal: source.has(constraint) && target.has(constraint) && source.get(constraint) === target.get(constraint) && Boolean(source.get(constraint)) && Boolean(target.get(constraint)),
  }));
}
