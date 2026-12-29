import { h, accion, barras, cuantos, num } from '../dom.js';
import { espiral, icono } from '../iconos.js';
import { actualizar, ajustar, ajustes, leer, nuevoId } from '../almacen.js';
import { primeraVez } from '../sync.js';
import { hoyLocal } from '../vocabulario.js';
import { erroresTodos } from '../lecciones.js';
import * as C from '../camino.js';
import { tablero } from './tablero.js';
import { frasesDeHoy, pendientesFrases } from '../practica.js';

let paquete;
/** Lee todo lo que necesita el camino. Agrega etapas si hay palabras nuevas y usa un protector si faltaste. */
export async function cargar() {
  await primeraVez();
  paquete ??= fetch('js/paquete.json').then((r) => r.json());
  const [doc, f, guardado, aj, extra] = await Promise.all([leer('palabras'), leer('fichas'), leer('camino'), ajustes(), paquete.catch(() => { paquete = null; return []; })]);
  const vocab = C.reunir(doc.palabras, f.fichas ?? {}, extra), hoy = hoyLocal();
  let c = C.conBase(guardado);
  const poner = (d) => { C.conBase(d); const a = extra.length > 0 && C.planear(d, vocab), b = C.proteger(d, hoy); return a || b; };
  if (poner(structuredClone(c))) c = await actualizar('camino', (d) => { poner(d); return d; });
  return { vocab, c, aj, hoy };
}

export const pestanas = (actual) => h('div', { class: 'pestanas' }, [['', 'Path'], ['logros', 'Achievements'], ['lista', 'My words']].map(([r, t]) => h('a', { href: `#palabras${r && `/${r}`}`, 'aria-current': r === actual ? 'page' : null }, t)));
const estrellas = (e) => `${e.estrellas} of ${e.lecciones.filter((l) => !l.vacia).length * 3} stars`;

export default async function vista(caja) {
  const { vocab, c, aj, hoy } = await cargar();
  const etapas = C.estado(c, vocab).filter((e) => !e.vacia), sigue = C.siguiente(c, aj.nivel, vocab), meta = aj.metaPuntos;
  const repasar = C.porRepasar(vocab, hoy).length, vistas = [...vocab.values()].filter((p) => p.usos > 0).length, cofre = C.cofres(c);
  const errores = await erroresTodos().catch(() => []), tocan = pendientesFrases(errores, c.sesiones, hoy), hayFrases = frasesDeHoy(errores, c.sesiones, hoy).length > 0;

  const nodo = (e, i, l) => {
    const puede = e.abierta && (l.rondas > 0 || e.lecciones.slice(0, i).every((x) => x.rondas || x.vacia));
    const toca = sigue?.etapa.id === e.id && sigue.leccion === i;
    const dentro = [h('b', {}, l.rondas === 3 ? '✓' : String(i + 1)), h('span', { class: 'estrellas', 'aria-hidden': 'true' }, [1, 2, 3].map((n) => h('i', { class: n <= l.rondas ? 'llena' : '' }, '★')))];
    const texto = `Lesson ${i + 1}, ${l.rondas} of 3 stars`;
    return puede ? h('a', { class: `nodo${toca ? ' toca' : ''}${l.rondas === 3 ? ' completa' : ''}`, href: `#palabras/leccion/${e.id}/${i}`, 'aria-label': texto }, dentro) : h('span', { class: 'nodo cerrado', role: 'img', 'aria-label': `${texto}, locked` }, dentro);
  };
  const etapa = (e) => {
    const lista = e.claves.map((k) => vocab.get(k)).filter(Boolean);
    const actual = sigue?.etapa.id === e.id;
    return h('details', { class: `etapa${e.superada ? ' superada' : ''}${e.abierta ? '' : ' cerrada'}`, open: actual },
      h('summary', {}, h('strong', {}, e.titulo), h('small', {}, e.superada ? `Passed, ${estrellas(e)}` : `${cuantos(lista.length, 'word', 'words')}, ${e.abierta ? estrellas(e) : 'locked'}`)),
      h('div', { class: 'sendero' }, e.lecciones.map((l, i) => !l.vacia && nodo(e, i, l)),
        h('a', { class: `nodo final${actual && sigue.leccion === null ? ' toca' : ''}${e.superada ? ' completa' : ''}`, href: `#palabras/prueba/${e.id}` }, h('b', {}, e.superada ? 'Take the test again' : 'Final test'))),
      !e.superada && h('p', { class: 'nota' }, e.lecciones.every((l) => l.rondas || l.vacia) ? 'Pass the test with 80% to open the next stage.' : 'Do you know them already? Take the test now and skip the stage.'),
      h('p', { class: 'nota', lang: 'en' }, lista.map((p) => p.texto).join(', ')));
  };

  const atajo = (dibujo, titulo, texto, href, vale) => (vale ? h('a', { class: 'paso', href }, icono(dibujo), h('strong', {}, titulo), h('span', {}, texto)) : h('div', { class: 'paso apagado' }, icono(dibujo), h('strong', {}, titulo), h('span', {}, texto)));
  const tramos = Object.entries(C.TRAMOS).map(([t, nombre]) => [t, nombre, etapas.filter((e) => e.tramo === t)]).filter((x) => x[2].length);
  caja.replaceChildren(...[
    h('h1', {}, 'Words'), pestanas(''),
    h('div', { class: 'columnas' }, h('div', {},
    sigue ? h('section', { class: 'tema portada' }, espiral(), h('h2', {}, sigue.leccion === null ? 'Final test' : `Lesson ${sigue.leccion + 1}`), h('p', { class: 'titulo' }, sigue.etapa.titulo),
      h('p', {}, C.TRAMOS[sigue.etapa.tramo]), h('a', { class: 'boton principal', href: `#palabras/${sigue.leccion === null ? `prueba/${sigue.etapa.id}` : `leccion/${sigue.etapa.id}/${sigue.leccion}`}` }, C.delDia(c, hoy).length ? 'Continue' : 'Start'))
      : h('section', { class: 'tema' }, h('p', { class: 'titulo' }, etapas.length ? 'You passed every stage' : 'Your path is not ready yet'), h('p', {}, etapas.length ? 'Keep reviewing or bring new words from Preply.' : 'Prepare your word cards in My words.')),
    cofre.porAbrir > 0 && h('section', { class: 'cierre' }, h('p', { class: 'titulo' }, 'You have a chest'), accion('Open chest: 40 gems', 'Opening…', async () => { const id = nuevoId(); await actualizar('camino', (d) => C.comprar(C.conBase(d), 'cofre', id, hoy)); await vista(caja); }, 'principal')),
    ), h('div', { class: 'lado' }, tablero(c, hoy, meta, { gemas: C.gemas(c) }), h('section', { class: 'bloque' }, h('h2', {}, 'Daily practice'),
      atajo('repetir', 'Review', repasar ? `${cuantos(repasar, 'word', 'words')} due today` : 'Nothing to review today', '#palabras/repaso', repasar > 0),
      atajo('reloj', 'One minute', vistas >= 8 ? 'As many as you can in 60 seconds' : 'Opens after you practice 8 words', '#palabras/rapida', vistas >= 8),
      atajo('frase', 'My sentences', hayFrases ? (tocan ? `${cuantos(tocan, 'sentence', 'sentences')} due today` : 'All done. You can repeat them') : 'They appear when the app corrects you in a talk or you add a class report', '#palabras/frases', hayFrases)),
    h('section', { class: 'bloque' }, h('h2', {}, 'Today’s missions'), h('ul', { class: 'lista' }, C.misiones(c, hoy).map((m) => h('li', { class: m.lista ? 'hecha' : '' }, h('div', {}, m.texto, h('progress', { max: m.meta, value: m.va, 'aria-label': m.texto })), h('small', {}, m.lista ? '+10 gems' : `${m.va} of ${m.meta}`))))),
    ), h('div', {}, tramos.map(([t, nombre, es]) => h('section', { class: 'bloque' }, h('h2', {}, `${nombre}${t === 'N' ? '' : ` (${t})`}`), h('p', { class: 'nota' }, `${es.filter((e) => e.superada).length} of ${cuantos(es.length, 'stage', 'stages')} passed`), es.map(etapa))))),
    h('p', { class: 'nota' }, 'Lessons, stories and talks also count for points and streak. The level of each word is an estimate.'),
  ].filter(Boolean));
}

export async function logros(caja) {
  const { vocab, c, aj, hoy } = await cargar();
  const semana = C.semana(c, hoy), max = Math.max(aj.metaPuntos, ...semana.map((d) => d.puntos)), tengo = C.protectores(c);
  const este = semana.reduce((s, d) => s + d.puntos, 0);
  const sel = h('select', { 'aria-label': 'Daily point goal', onchange: () => ajustar('metaPuntos', +sel.value) }, [[20, 'Light, 20'], [40, 'Normal, 40'], [80, 'Hard, 80']].map(([v, t]) => h('option', { value: String(v), selected: v === aj.metaPuntos }, t)));
  const son = h('input', { type: 'checkbox', checked: aj.sonido, onchange: () => ajustar('sonido', son.checked) });
  caja.replaceChildren(h('h1', {}, 'Words'), pestanas('logros'),
    h('div', { class: 'marcador-dia' }, h('div', {}, h('b', {}, num(C.total(c))), h('small', {}, 'Total points')), h('div', {}, h('b', {}, num(este)), h('small', {}, 'Last 7 days')), h('div', {}, h('b', {}, num(C.gemas(c))), h('small', {}, 'Gems'))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Points per day'), barras(semana.map((d) => ({ ...d, valor: d.puntos, meta: d.puntos >= aj.metaPuntos })), max, (d) => cuantos(d.puntos, 'point', 'points'))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Streak freeze'), h('p', {}, `It saves one day without practice. You have ${tengo} of ${C.MAX_PROTECTORES}.`),
      tengo < C.MAX_PROTECTORES && (C.gemas(c) < C.PRECIO_PROTECTOR ? h('p', { class: 'nota' }, `It costs ${C.PRECIO_PROTECTOR} gems. You need ${C.PRECIO_PROTECTOR - C.gemas(c)} more.`) : accion(`Get one: ${C.PRECIO_PROTECTOR} gems`, 'Saving…', async () => { const id = nuevoId(); await actualizar('camino', (d) => C.comprar(C.conBase(d), 'protector', id, hoy)); await logros(caja); }))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Achievements'), h('ul', { class: 'lista' }, C.logros(c, vocab, hoy).map((l) => h('li', { class: l.listo ? 'hecha' : '' }, h('div', {}, h('strong', {}, l.nombre), h('small', {}, l.texto)), h('small', {}, l.listo ? 'Done' : `${num(l.va)} of ${num(l.meta)}`))))),
    h('section', { class: 'bloque ajustes' }, h('label', {}, 'Daily point goal', sel), h('label', {}, 'Sounds for right and wrong', son)));
}
