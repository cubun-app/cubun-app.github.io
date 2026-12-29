// Guarda la app para abrirla sin internet. Subir VERSION en cada publicación. En el PC no se usa: allí sirve servidor.py.
const VERSION = '9d07fbc059';
const CACHE = `cubun-${VERSION}`;
const ARCHIVOS = ['./', 'index.html', 'manifest.webmanifest', 'css/cubun.css', 'iconos/icono-180.png', 'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/icono-mascara-512.png',
  'js/guias.json', 'js/paquete.json', 'js/temas-banco.json', 'js/contenido/lecciones.json', 'js/contenido/historias.json', 'js/contenido/dialogos.json', 'js/captura-worklet.js', 'js/oido-worker.js', 'dictado/motor.js', 'js/preply-copiar.js', 'extension/leer.js',
  ...['almacen', 'app', 'audio', 'auto', 'avance', 'base', 'camino', 'cerebros', 'charla', 'charla-base', 'charla-dispositivo', 'clases', 'corrector', 'dictado', 'dom', 'fusion', 'gemini', 'grabadora', 'historias', 'iconos', 'lecciones', 'live', 'local', 'medidor', 'metricas', 'noticias', 'numeros', 'significado', 'oido', 'plan', 'practica', 'preply', 'repo', 'sano', 'sync', 'temas', 'tutor', 'vocabulario', 'voz',
    'vistas/ajustes', 'vistas/camino', 'vistas/clases', 'vistas/hablar', 'vistas/hoy', 'vistas/lecciones', 'vistas/lista', 'vistas/listening', 'vistas/noticias', 'vistas/palabras', 'vistas/practica', 'vistas/progreso', 'vistas/repetir', 'vistas/tablero'].map((f) => `js/${f}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' }))))));
// La versión nueva espera a que lo pidas: así una ventana abierta nunca mezcla archivos de dos versiones.
self.addEventListener('message', (e) => { if (e.data === 'actualizar') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('cubun-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true, cacheName: CACHE }).then((r) => r || fetch(e.request)));
});
