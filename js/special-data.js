// ============================================================
// FECHAS ESPECIALES — cartas que se abren en un día señalado
// ============================================================
// Se ven desde el icono del sobre (arriba a la derecha del buzón).
// Para añadir una:
//   1. Copia uno de los bloques de abajo y cámbiale los datos.
//   2. "date" va en formato AAAA-MM-DD (por ejemplo "2027-01-01").
//      Ese día el cajón se enciende y la carta se puede abrir.
//   3. Escribe el texto en "body" (cada línea entre comillas es un
//      párrafo). Mientras "body" esté vacío, el cajón se ve pero
//      la carta no se abre.
//   4. "heading" es el título de la carta, "icon" el dibujito del cajón.
//   5. "theme" cambia el papel y los colores: "ano-nuevo", "san-valentin",
//      "navidad", "aniversario" (o "cumple", el de siempre).
//      "seal" cambia el dibujo del sello de cera: "corazon", "estrella",
//      "lazo", "copo" o "anillo".
//   6. Opcional: la foto de la postal se busca en assets/photos/<id>.jpg
//      (si no existe, se muestra el aviso de foto pendiente).
// ============================================================

const SPECIAL = [
  {
    id: "ano-nuevo",
    icon: "🎆",
    name: "Año Nuevo",
    date: "2027-01-01",
    heading: "Feliz año nuevo",
    theme: "ano-nuevo",
    seal: "estrella",
    orientation: "horizontal", // "horizontal" o "vertical"
    body: []
  }
];
