// 检查各语言词典的 key 和 zh.ts 完全一致，并且没有空字符串。运行：node scripts/check-i18n.mjs
import { readdirSync, readFileSync } from 'node:fs';
const dir = new URL('../src/i18n/', import.meta.url);
const keysOf = (f) => {
  const src = readFileSync(new URL(f, dir), 'utf8');
  const m = [...src.matchAll(/^\s*'([^']+)':\s*(['"])(.*)\2,\s*$/gm)];
  return new Map(m.map((x) => [x[1], x[3]]));
};
const base = keysOf('zh.ts');
let bad = 0;
for (const f of readdirSync(dir).filter((f) => /^[a-z]{2}(-[A-Z]{2})?\.ts$/.test(f))) {
  const d = keysOf(f);
  for (const k of base.keys()) if (!d.has(k)) { console.error(`${f} 缺少 ${k}`); bad++; }
  for (const k of d.keys()) if (!base.has(k)) { console.error(`${f} 多出 ${k}（zh.ts 没有）`); bad++; }
  for (const [k, v] of d) if (!v.trim()) { console.error(`${f} ${k} 为空`); bad++; }
}
if (bad) { console.error(`i18n 检查失败：${bad} 处`); process.exit(1); }
console.log(`i18n OK：${base.size} 个 key`);
