// Crea (o borra) una carta de prueba para ver cómo se abre en la web real.
// Uso: node carta-prueba.mjs <url> crear|borrar   (necesita ADMIN_PASSWORD)
import { readFileSync } from 'node:fs';
const [,, API, action = 'crear'] = process.argv;
const H = { Authorization: 'Bearer ' + process.env.ADMIN_PASSWORD };
const ID = 'prueba';
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
const ok = async (r, what) => { if (!r.ok) throw new Error(what + ': ' + r.status + ' ' + await r.text()); };

if (action === 'borrar') {
  await ok(await fetch(`${API}/api/admin/letters/${ID}`, { method: 'DELETE', headers: H }), 'borrar');
  console.log('✓ carta de prueba borrada');
} else {
  const body = {
    kind: 'special', name: 'Carta de prueba', icon: '🎄', occasion: 'navidad', theme: 'navidad', seal: 'copo',
    status: 'published', date: today,
    pieces: [
      { pid: 'post0001', type: 'postal', orientation: 'horizontal', text: 'Esto es una postal de prueba.\nPara ver cómo se da la vuelta. 💛' },
      { pid: 'cart0001', type: 'carta', title: 'Carta de prueba', body: [
        'Esta es una carta de prueba, solo para comprobar cómo se ve al abrirla.',
        'Si la estás leyendo, el sello se ha roto bien y el papel se ha desenrollado sin problemas.',
        'Cuando la hayas visto, se puede borrar desde el panel de administración.',
        'Un abrazo enorme.'] },
    ],
  };
  await ok(await fetch(`${API}/api/admin/letters/${ID}`, { method: 'PUT', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), 'crear');
  await ok(await fetch(`${API}/api/admin/photo/${ID}/post0001`, { method: 'PUT', headers: { ...H, 'Content-Type': 'image/jpeg' }, body: readFileSync(new URL('./prueba.jpg', import.meta.url)) }), 'foto');
  console.log('✓ carta de prueba creada para el', today);
}
