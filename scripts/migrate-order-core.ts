// منطق خالص انتقال داده: استخراج مدل‌ها و وابستگی کلید خارجی از schema.prisma و ترتیب‌دهی (والد قبل از فرزند).
export type ModelInfo = { name: string; idField: string | null; deps: string[]; selfRef: boolean; selfFkFields: string[] };

export function parseSchema(text: string): ModelInfo[] {
  const out: ModelInfo[] = [];
  const re = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const name = m[1];
    const deps = new Set<string>();
    let idField: string | null = null;
    let selfRef = false;
    const selfFkFields: string[] = [];
    for (const raw of m[2].split('\n')) {
      const line = raw.replace(/\/\/.*$/, '').trim();
      if (!line || line.startsWith('@@')) continue;
      const f = /^(\w+)\s+(\w+)(\?|\[\])?\s*(.*)$/.exec(line);
      if (!f) continue;
      const [, field, type, , attrs] = f;
      if (/@id\b/.test(attrs)) idField = field;
      if (/@relation\(/.test(attrs) && /fields\s*:\s*\[/.test(attrs)) {
        if (type === name) {
          selfRef = true;
          const ff = /fields\s*:\s*\[([^\]]*)\]/.exec(attrs);
          if (ff) selfFkFields.push(...ff[1].split(',').map(x => x.trim()).filter(Boolean));
        }
        else deps.add(type);
      }
    }
    out.push({ name, idField, deps: [...deps], selfRef, selfFkFields });
  }
  return out;
}

export function orderModels(models: ModelInfo[]): { order: string[]; cyclic: string[] } {
  const names = new Set(models.map(x => x.name));
  const remaining = new Map(models.map(x => [x.name, new Set(x.deps.filter(d => names.has(d)))]));
  const order: string[] = [];
  while (remaining.size) {
    const ready = [...remaining].filter(([, d]) => d.size === 0).map(([n]) => n).sort();
    if (!ready.length) return { order, cyclic: [...remaining.keys()].sort() };
    for (const n of ready) {
      order.push(n);
      remaining.delete(n);
    }
    for (const d of remaining.values()) for (const n of ready) d.delete(n);
  }
  return { order, cyclic: [] };
}
