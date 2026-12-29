import { h } from './dom.js';
import { espiral, icono } from './iconos.js';
import { modoActual, pedir } from './almacen.js';
import { buscarClases } from './auto.js';
import { iniciar } from './sync.js';
import { hoyLocal } from './vocabulario.js';
import { despertar } from './voz.js';
import hoy from './vistas/hoy.js';
import hablar from './vistas/hablar.js';
import clases from './vistas/clases.js';
import lecciones from './vistas/lecciones.js';
import listening from './vistas/listening.js';
import palabras from './vistas/palabras.js';
import progreso from './vistas/progreso.js';
import ajustes from './vistas/ajustes.js';

const VISTAS = { hoy, hablar, lecciones, clases, listening, palabras, progreso, ajustes };
const NOMBRES = { hoy: 'Hoy', hablar: 'Hablar', lecciones: 'Lecciones', clases: 'Tus clases', listening: 'Listening', palabras: 'Palabras', progreso: 'Progreso', ajustes: 'Ajustes' };
const nav = document.querySelector('nav'), main = document.querySelector('main'), general = document.querySelector('#general');
let salir, turno = 0;

nav.append(h('div', { class: 'marca-app' }, espiral(), 'Cubun'), ...Object.entries(NOMBRES).filter(([r]) => r !== 'ajustes' && r !== 'clases').map(([r, n]) => h('a', { href: `#${r}` }, icono(r), n)));

async function mostrar() {
  const [ruta, ...resto] = location.hash.slice(1).split('/');
  const nombre = VISTAS[ruta] ? ruta : 'hoy';
  const mio = ++turno;
  salir?.();
  salir = null;
  document.body.classList.remove('en-charla', 'en-practica');
  for (const a of nav.querySelectorAll('a')) a.hash === `#${{ ajustes: 'progreso', clases: 'lecciones' }[nombre] ?? nombre}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.title = `${NOMBRES[nombre]} · Cubun`;
  const activa = nav.querySelector('[aria-current]');
  if (activa && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = activa.offsetLeft - (nav.clientWidth - activa.offsetWidth) / 2;
  const caja = h('div', { class: `vista ${nombre}${!resto.length && nombre !== 'ajustes' || /^palabras\/(logros|lista)$/.test(`${nombre}/${resto[0]}`) ? ' amplia' : ''}` }, h('p', { class: 'cargando' }, 'Cargando…'));
  main.replaceChildren(caja);
  window.scrollTo(0, 0);
  try {
    const cerrar = await VISTAS[nombre](caja, resto.map(decodeURIComponent));
    if (mio === turno) salir = cerrar; else return cerrar?.();
  } catch (e) {
    if (mio === turno) caja.replaceChildren(h('h1', {}, NOMBRES[nombre]), h('p', { class: 'error', role: 'alert' }, e.message));
  }
}
/** Al cambiar de sección, el teclado y el lector de pantalla empiezan en su título. */
async function ir() {
  await mostrar();
  const t = main.querySelector('h1');
  if (t && (document.activeElement === document.body || nav.contains(document.activeElement))) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
let dia = hoyLocal();
const enMedio = () => /^#(hablar\/|palabras\/(leccion|prueba|repaso|rapida|frases|clase)|lecciones\/|clases\/|listening\/|ajustes)/.test(location.hash) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
addEventListener('click', despertar, { once: true, capture: true });      // el celular solo deja sonar la voz después de un toque
addEventListener('hashchange', ir);
document.addEventListener('visibilitychange', () => { if (!document.hidden && dia !== hoyLocal() && !enMedio()) { dia = hoyLocal(); mostrar(); } });
mostrar();

const avisar = (...hijos) => { const p = h('p', { class: 'aviso-general', role: 'status' }, ...hijos); general.append(p); return p; };
// Llegó avance de otro dispositivo: se vuelve a pintar, salvo que estés en medio de algo.
addEventListener('sincronizado', ({ detail: { cambios } }) => {
  if (!cambios.length || enMedio()) return;
  mostrar();
});
iniciar().catch(() => {});

// Con la extensión de Chrome, las clases nuevas de Preply llegan solas. Espera un poco para no frenar el arranque ni una charla.
const traer = () => {
  if (document.body.classList.contains('en-charla')) { setTimeout(traer, 60e3); return; }
  buscarClases().then((r) => { if (r.estado === 'traidas') avisar(`${r.texto} `, h('a', { href: r.informes.length === 1 ? `#clases/${r.informes[0].id}` : '#clases' }, 'Verlas')); }).catch(() => {});
};
setTimeout(traer, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(traer, 5000); });

modoActual().then(async (modo) => {
  if (modo === 'pc') {
    if ((await pedir('/api/estado')).reiniciar) avisar('La app se actualizó. Cierra la ventana negra del servidor y abre «Iniciar.cmd» otra vez.');
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('sw.js');
  let pedida = false, avisada = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (pedida) location.reload(); });
  const revisar = () => {
    if (avisada || !reg.waiting || !navigator.serviceWorker.controller) return;
    avisada = true;
    avisar('Hay una versión nueva. ', h('button', { onclick: () => { pedida = true; if (reg.waiting) reg.waiting.postMessage('actualizar'); else location.reload(); } }, 'Actualizar'));
  };
  revisar();
  reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', revisar));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}).catch(() => {});
