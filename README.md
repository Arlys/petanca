# Petanca

Petanca 3D 1 contra 1 para navegador (Three.js, Rapier, PeerJS).

Jugar: https://arlys.github.io/petanca/

- `npm install` y `npm run dev`: desarrollo.
- `npm run build`: genera `dist/index.html`, un único archivo que contiene todo el juego.
- `npm test`: reglas y física. Tras compilar, `node test/online.mjs` prueba dos navegadores conectados y `node test/local.mjs <carpeta>` juega una mano y guarda capturas.

`src/rules.js` son las reglas, `src/physics.js` la simulación, `src/scene.js` la plaza, `src/net.js` la conexión y `src/main.js` el resto.

Quien lanza simula la tirada y envía la grabación; el otro la reproduce. Así ambos ven exactamente lo mismo.

Simplificaciones: siempre se lanza desde el mismo lado, y un boliche no válido se coloca a 8 metros. Las bolas son algo mayores que las reales para que se vean bien.
