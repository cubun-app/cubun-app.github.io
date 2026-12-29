// Toca una palabra en inglés para ver qué significa en esa frase. Si forma parte de un verbo compuesto, se explica el verbo entero.
import { h } from './dom.js';
import { ajustes, pedir } from './almacen.js';
import { icono } from './iconos.js';
import { decir } from './voz.js';

const PALABRA = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const NO_TOCAR = 'button, a, input, textarea, select, summary, label, [draggable="true"], .practica, .preguntas, .globo';          // en un quiz, tocar regalaría la respuesta
const BLOQUE = 'p, li, dd, dt, h1, h2, h3, blockquote, strong, b, s, small, td, div';
const sabidas = new Map();
let globo, turno = 0;

/** La frase que rodea a la posición dentro de un texto: sus límites. */
export function frase(texto, pos) {
  const cortes = [0, ...[...texto.matchAll(/[.!?…]["”’)]*\s+|\n+/g)].map((m) => m.index + m[0].length), texto.length];
  const i = cortes.findIndex((c) => c > pos);
  return [cortes[i - 1], cortes[i]];
}
export const palabras = (texto) => [...texto.matchAll(PALABRA)].map((m) => ({ texto: m[0], de: m.index, a: m.index + m[0].length }));

function punto(x, y) {
  if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && [p.offsetNode, p.offset]; }
  const r = document.caretRangeFromPoint?.(x, y);
  return r && [r.startContainer, r.startOffset];
}
// El texto del bloque. Entre dos elementos se separan las palabras que en la pantalla se ven aparte («W» y su fecha, un título y su detalle).
function nodos(bloque) {
  const w = document.createTreeWalker(bloque, NodeFilter.SHOW_TEXT), lista = [];
  let texto = '', padre;
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.parentElement !== padre && /[\p{L}\p{N}]$/u.test(texto) && /^[\p{L}\p{N}]/u.test(n.data)) texto += ' ';
    padre = n.parentElement;
    lista.push([n, texto.length]);
    texto += n.data;
  }
  return [lista, texto];
}
function rango(lista, de, a) {
  const r = document.createRange(), donde = (pos, fin) => lista.find(([n, ini]) => pos < ini + n.length + (fin ? 1 : 0));
  const x = donde(de), y = donde(a, true);
  r.setStart(x[0], de - x[1]); r.setEnd(y[0], a - y[1]);
  return r;
}
const marcar = (rangos) => { if (globalThis.Highlight) CSS.highlights.set('palabra', new Highlight(...rangos)); };
export function cerrar() {
  turno++;
  globo?.remove();
  globo = null;
  globalThis.CSS?.highlights?.delete('palabra');
}
function mostrar(...hijos) {
  if (!globo) document.body.append(globo = h('aside', { class: 'globo', role: 'status' }));
  globo.replaceChildren(h('button', { class: 'cerrar-globo', 'aria-label': 'Close', onclick: cerrar }, '×'), ...hijos);
}

// El acento se lee antes del toque: el iPhone no deja sonar la voz si hay una espera en medio.
let acento;
const escuchar = (texto) => globalThis.speechSynthesis && h('button', { class: 'oir-globo', onclick: () => { dispatchEvent(new Event('escuchar-palabra')); decir(texto, { acento }); } }, icono('altavoz'), 'Listen');

async function buscar(e) {
  // Las expresiones resaltadas de las noticias ya traen su significado: responden al instante y sin Gemini.
  const marca = e.target.closest?.('mark.resaltado');
  if (marca && !String(getSelection()).trim()) {
    cerrar();
    const { frase: termino, tipo, sentido } = marca.dataset;
    ajustes().then((a) => { acento = a.acento; }).catch(() => {});
    return mostrar(h('p', { class: 'termino', lang: 'en' }, termino, h('small', {}, tipo)), h('p', { lang: 'en' }, sentido), escuchar(termino));
  }
  const zona = e.target.closest?.('[lang]');          // manda el idioma más cercano: lo marcado en español no se consulta
  if (!zona || zona.lang !== 'en' || zona === document.documentElement || e.target.closest(NO_TOCAR) || String(getSelection()).trim()) return;
  const [nodo, pos] = punto(e.clientX, e.clientY) ?? [];
  if (nodo?.nodeType !== Node.TEXT_NODE || !zona.contains(nodo)) return cerrar();
  const elemento = nodo.parentElement.closest(BLOQUE), bloque = elemento && zona.contains(elemento) ? elemento : zona;
  const [lista, entero] = nodos(bloque), en = lista.find(([n]) => n === nodo)[1] + pos;
  const [de, a] = frase(entero, Math.min(en, entero.length - 1)), oracion = entero.slice(de, a), fichas = palabras(oracion);
  const i = fichas.findIndex((p) => en - de >= p.de && en - de <= p.a);
  if (i < 0) return cerrar();
  const caja = rango(lista, de + fichas[i].de, de + fichas[i].a).getBoundingClientRect();
  if (e.clientX < caja.left - 4 || e.clientX > caja.right + 4 || e.clientY < caja.top - 4 || e.clientY > caja.bottom + 4) return cerrar();

  cerrar();
  ajustes().then((a) => { acento = a.acento; }).catch(() => {});
  const mio = turno, resaltar = (cuales) => marcar(cuales.map((k) => rango(lista, de + fichas[k].de, de + fichas[k].a)));
  resaltar([i]);
  mostrar(h('p', { class: 'termino', lang: 'en' }, fichas[i].texto), h('p', { class: 'cargando' }, 'Looking it up…'), escuchar(fichas[i].texto));
  try {
    let r = sabidas.get(`${oracion}|${i}`);
    if (!r) {
      r = await pedir('/api/definir', { palabras: fichas.map((p) => p.texto), frase: oracion.trim(), tocada: i });
      for (const k of r.indexes) sabidas.set(`${oracion}|${k}`, r);       // todo el verbo compuesto responde igual
    }
    if (mio !== turno) return;
    resaltar(r.indexes);
    mostrar(h('p', { class: 'termino', lang: 'en' }, r.term, h('small', {}, r.type)), h('p', { lang: 'en' }, r.meaning), escuchar(r.term));
  } catch (error) {
    if (mio === turno) mostrar(h('p', { class: 'termino', lang: 'en' }, fichas[i].texto), h('p', { class: 'error' }, error.message), escuchar(fichas[i].texto));
  }
}

export function activar() {
  // En <main> y no en document: Safari del iPhone no avisa a document de los toques sobre texto corriente.
  document.querySelector('main').addEventListener('click', buscar);
  addEventListener('hashchange', cerrar);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
}
