# El correo de Bei

Una carta y una postal por cada cumpleaños de Bei (de los 22 a los 100), más
cartas para fechas especiales. La web es estática (HTML, CSS y JavaScript);
**las cartas y las fotos viven en un servidor privado** y nunca están en este
repositorio.

## Cómo está montado

```
cumple-bei/
├── index.html, css/, js/, sw.js     ← la web (pública, sin ningún texto privado)
├── js/config.js                     ← dirección del servidor (API_BASE)
├── js/letters-data.js               ← solo la estructura de casilleros (22–100)
└── worker/                          ← el servidor (Cloudflare Workers, plan gratuito)
    ├── src/index.js                 ← API: código de Bei, comprobación de fecha, fotos
    ├── admin/index.html             ← panel de administración (se edita aquí)
    ├── src/admin.js                 ← el mismo panel, generado (node worker/scripts/build-admin.mjs)
    ├── schema.sql                   ← base de datos D1
    ├── scripts/                     ← preparación en Cloudflare y migración
    └── test/                        ← pruebas del servidor
```

- **Bei entra con un código** (secreto `BEI_CODE`). Se guarda en su móvil y no
  vuelve a pedirse. Si cambias el código, todas las sesiones se cierran.
- **La fecha se comprueba en el servidor** (hora de Madrid): una carta futura no
  viaja al navegador, ni su texto ni su foto, aunque alguien toque el reloj del móvil.
- **Tú escribes las cartas en `https://<servidor>/admin`** (contraseña
  `ADMIN_PASSWORD`): cada cumpleaños o fecha especial es una lista de **piezas**
  (de 0 a varias postales con foto y una o más cartas), con su papel, su sello, su
  fecha y su estado (borrador o programada). Las fotos se reducen solas antes de subirlas.
- **Los borradores no existen para Bei**: ni se listan ni viajan al navegador.
- Datos: D1 (texto y fechas) y KV (fotos). Todo dentro del plan gratuito.

## Despliegue

Lo hace GitHub Actions (`.github/workflows/servidor.yml`) al subir cambios.
Secretos necesarios en *Settings → Secrets and variables → Actions*:

| Secreto | Para qué |
|---|---|
| `CLOUDFLARE_API_TOKEN` | permiso para desplegar (plantilla «Edit Cloudflare Workers» + D1 Edit) |
| `CLOUDFLARE_ACCOUNT_ID` | identificador de la cuenta |
| `ADMIN_PASSWORD` | contraseña del panel `/admin` |
| `BEI_CODE` | código de acceso de Bei |

El despliegue también publica una copia de la web en la misma dirección del
servidor (útil para probar sin tocar GitHub Pages).

## Pruebas

```bash
node --test worker/test/api.test.mjs      # el servidor, con D1/KV simulados
node worker/test/dev-server.mjs 8799      # web + servidor en local (datos de prueba)
```

## Novedades del rediseño

Carga con carta viajera, casilleros de madera con puerta, postal con muelle, sello
de cera partido, carta en pergamino que se desenrolla, fechas especiales (icono
💌), matasellos con la fecha, sonidos opcionales, cartas «leídas» y web instalable.
