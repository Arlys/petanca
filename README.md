# Petanca

Petanca 3D 1 contra 1 para navegador (Three.js, Rapier, PeerJS, MQTT).

Jugar: https://arlys.github.io/petanca/

- `npm install` y `npm run dev`: desarrollo.
- `npm run build`: genera `dist/index.html`, un único archivo que contiene todo el juego.
- `npm test`: reglas y física. Tras compilar, `node test/online.mjs directa` y `node test/online.mjs servidor` prueban dos navegadores conectados, `node test/servers.mjs` comprueba los servidores reales y `node test/local.mjs <carpeta>` juega una mano y guarda capturas.

`src/rules.js` son las reglas, `src/physics.js` la simulación, `src/scene.js` la plaza, `src/net.js` y `src/relay.js` la conexión y `src/main.js` el resto.

Quien lanza simula la tirada y envía la grabación; el otro la reproduce. Así ambos ven exactamente lo mismo.

Se intentan dos caminos a la vez: conexión directa (WebRTC) y, si la red no la permite, servidores MQTT públicos. Por estos últimos pasan sin cifrar entre jugadores los nombres escritos en el menú y las tiradas.

Simplificaciones: siempre se lanza desde el mismo lado, y un boliche no válido se coloca a 8 metros. Las bolas son algo mayores que las reales para que se vean bien.
