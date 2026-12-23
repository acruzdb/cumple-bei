// ============================================================
// CASILLEROS DE BEI
// ============================================================
// Aquí solo está la ESTRUCTURA del buzón (un casillero por año, de los 22
// a los 100). Las cartas, los textos y las fotos NO están en el repositorio:
// viven en el servidor y se escriben desde el panel de administración
// (dirección del servidor + /admin).
// ============================================================

const BIRTH_YEAR = 2004;
const BIRTHDAY_DAY = 28;
const BIRTHDAY_MONTH = 8; // agosto

const LETTERS = [];
for (let age = 22; age <= 100; age++) {
  LETTERS.push({
    year: BIRTH_YEAR + age,
    age,
    unlocked: false,
    orientation: "horizontal",
    body: []
  });
}
