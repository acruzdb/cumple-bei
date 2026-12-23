// Genera worker/src/admin.js a partir de worker/admin/index.html.
// (El HTML se edita como un archivo normal; el Worker lo sirve desde un módulo JS.)
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync(new URL('../admin/index.html', import.meta.url), 'utf8');
const out = `// GENERADO por scripts/build-admin.mjs a partir de worker/admin/index.html. No editar a mano.
// Panel de administración (se sirve desde /admin; no está en la web pública).
const HTML = ${JSON.stringify(html)};
export function adminPage() { return HTML; }
`;
if (process.argv.includes('--check')) {
  const cur = readFileSync(new URL('../src/admin.js', import.meta.url), 'utf8');
  if (cur !== out) { console.error('worker/src/admin.js no está al día: ejecuta node worker/scripts/build-admin.mjs'); process.exit(1); }
  console.log('admin.js al día');
} else {
  writeFileSync(new URL('../src/admin.js', import.meta.url), out);
  console.log('admin.js generado (' + out.length + ' bytes)');
}
