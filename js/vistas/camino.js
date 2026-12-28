import { h, accion, barras, cuantos, num } from '../dom.js';
import { espiral, icono } from '../iconos.js';
import { actualizar, ajustar, ajustes, leer, nuevoId } from '../almacen.js';
import { primeraVez } from '../sync.js';
import { hoyLocal } from '../vocabulario.js';
import { erroresTodos } from '../lecciones.js';
import * as C from '../camino.js';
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

export const pestanas = (actual) => h('div', { class: 'pestanas' }, [['', 'Camino'], ['logros', 'Logros'], ['lista', 'Mis palabras']].map(([r, t]) => h('a', { href: `#palabras${r && `/${r}`}`, 'aria-current': r === actual ? 'page' : null }, t)));
const dias = (n) => cuantos(n, 'día', 'días'), estrellas = (e) => `${e.estrellas} de ${e.lecciones.filter((l) => !l.vacia).length * 3} estrellas`;

export default async function vista(caja) {
  const { vocab, c, aj, hoy } = await cargar();
  const etapas = C.estado(c, vocab).filter((e) => !e.vacia), sigue = C.siguiente(c, aj.nivel, vocab), hechos = C.puntosDia(c, hoy), meta = aj.metaPuntos;
  const repasar = C.porRepasar(vocab, hoy).length, vistas = [...vocab.values()].filter((p) => p.usos > 0).length, cofre = C.cofres(c);
  const errores = await erroresTodos().catch(() => []), tocan = pendientesFrases(errores, c.sesiones, hoy), hayFrases = frasesDeHoy(errores, c.sesiones, hoy).length > 0;

  const nodo = (e, i, l) => {
    const puede = e.abierta && (l.rondas > 0 || e.lecciones.slice(0, i).every((x) => x.rondas || x.vacia));
    const toca = sigue?.etapa.id === e.id && sigue.leccion === i;
    const dentro = [h('b', {}, l.rondas === 3 ? '✓' : String(i + 1)), h('span', { class: 'estrellas', 'aria-hidden': 'true' }, [1, 2, 3].map((n) => h('i', { class: n <= l.rondas ? 'llena' : '' }, '★')))];
    const texto = `Lección ${i + 1}, ${l.rondas} de 3 estrellas`;
    return puede ? h('a', { class: `nodo${toca ? ' toca' : ''}${l.rondas === 3 ? ' completa' : ''}`, href: `#palabras/leccion/${e.id}/${i}`, 'aria-label': texto }, dentro) : h('span', { class: 'nodo cerrado', role: 'img', 'aria-label': `${texto}, cerrada` }, dentro);
  };
  const etapa = (e) => {
    const lista = e.claves.map((k) => vocab.get(k)).filter(Boolean);
    const actual = sigue?.etapa.id === e.id;
    return h('details', { class: `etapa${e.superada ? ' superada' : ''}${e.abierta ? '' : ' cerrada'}`, open: actual },
      h('summary', {}, h('strong', {}, e.titulo), h('small', {}, e.superada ? `Superada, ${estrellas(e)}` : `${cuantos(lista.length, 'palabra', 'palabras')}, ${e.abierta ? estrellas(e) : 'cerrada'}`)),
      h('div', { class: 'sendero' }, e.lecciones.map((l, i) => !l.vacia && nodo(e, i, l)),
        h('a', { class: `nodo final${actual && sigue.leccion === null ? ' toca' : ''}${e.superada ? ' completa' : ''}`, href: `#palabras/prueba/${e.id}` }, h('b', {}, e.superada ? 'Repetir prueba' : 'Prueba final'))),
      !e.superada && h('p', { class: 'nota' }, e.lecciones.every((l) => l.rondas || l.vacia) ? 'Supera la prueba con 80 % de aciertos para abrir la siguiente etapa.' : '¿Ya las sabes? Haz la prueba directamente y salta la etapa.'),
      h('p', { class: 'nota', lang: 'en' }, lista.map((p) => p.texto).join(', ')));
  };

  const atajo = (dibujo, titulo, texto, href, vale) => (vale ? h('a', { class: 'paso', href }, icono(dibujo), h('strong', {}, titulo), h('span', {}, texto)) : h('div', { class: 'paso apagado' }, icono(dibujo), h('strong', {}, titulo), h('span', {}, texto)));
  const tramos = Object.entries(C.TRAMOS).map(([t, nombre]) => [t, nombre, etapas.filter((e) => e.tramo === t)]).filter((x) => x[2].length);
  caja.replaceChildren(...[
    h('h1', {}, 'Palabras'), pestanas(''),
    h('div', { class: 'columnas' }, h('div', {}, h('div', { class: 'marcador-dia' },
      h('div', {}, h('b', {}, dias(C.racha(c, hoy))), h('small', {}, C.delDia(c, hoy).length ? 'Racha' : 'Racha, falta hoy')),
      h('div', {}, h('b', {}, `${hechos} de ${meta}`), h('small', {}, 'Puntos de hoy')),
      h('div', {}, h('b', {}, num(C.gemas(c))), h('small', {}, 'Gemas'))),
    h('progress', { class: 'meta', max: meta, value: Math.min(hechos, meta), 'aria-label': 'Meta de puntos de hoy' }),
    sigue ? h('section', { class: 'tema portada' }, espiral(), h('h2', {}, sigue.leccion === null ? 'Prueba final' : `Lección ${sigue.leccion + 1}`), h('p', { class: 'titulo' }, sigue.etapa.titulo),
      h('p', {}, C.TRAMOS[sigue.etapa.tramo]), h('a', { class: 'boton principal', href: `#palabras/${sigue.leccion === null ? `prueba/${sigue.etapa.id}` : `leccion/${sigue.etapa.id}/${sigue.leccion}`}` }, C.delDia(c, hoy).length ? 'Seguir' : 'Empezar'))
      : h('section', { class: 'tema' }, h('p', { class: 'titulo' }, etapas.length ? 'Superaste todas las etapas' : 'Tu camino aún no está listo'), h('p', {}, etapas.length ? 'Sigue con los repasos o trae palabras nuevas de Preply.' : 'Prepara las fichas en Mis palabras.')),
    cofre.porAbrir > 0 && h('section', { class: 'cierre' }, h('p', { class: 'titulo' }, 'Tienes un cofre'), accion('Abrir cofre: 40 gemas', 'Abriendo…', async () => { const id = nuevoId(); await actualizar('camino', (d) => C.comprar(C.conBase(d), 'cofre', id, hoy)); await vista(caja); }, 'principal')),
    ), h('div', { class: 'lado' }, h('section', { class: 'bloque' }, h('h2', {}, 'Práctica diaria'),
      atajo('repetir', 'Repaso', repasar ? `${cuantos(repasar, 'palabra toca', 'palabras tocan')} hoy` : 'Nada pendiente hoy', '#palabras/repaso', repasar > 0),
      atajo('reloj', 'Un minuto', vistas >= 8 ? 'Todas las que puedas en 60 segundos' : 'Se abre con 8 palabras practicadas', '#palabras/rapida', vistas >= 8),
      atajo('frase', 'Mis frases', hayFrases ? (tocan ? `${cuantos(tocan, 'frase tuya toca', 'frases tuyas tocan')} hoy` : 'Al día. Puedes repetirlas') : 'Aparecen cuando la app te corrige en una charla o traes un informe de clase', '#palabras/frases', hayFrases)),
    h('section', { class: 'bloque' }, h('h2', {}, 'Misiones de hoy'), h('ul', { class: 'lista' }, C.misiones(c, hoy).map((m) => h('li', { class: m.lista ? 'hecha' : '' }, h('div', {}, m.texto, h('progress', { max: m.meta, value: m.va, 'aria-label': m.texto })), h('small', {}, m.lista ? '+10 gemas' : `${m.va} de ${m.meta}`))))),
    ), h('div', {}, tramos.map(([t, nombre, es]) => h('section', { class: 'bloque' }, h('h2', {}, `${nombre}${t === 'N' ? '' : ` (${t})`}`), h('p', { class: 'nota' }, `${es.filter((e) => e.superada).length} de ${cuantos(es.length, 'etapa superada', 'etapas superadas')}`), es.map(etapa))))),
    h('p', { class: 'nota' }, 'Los puntos y la racha suman también lecciones, historias y charlas. El nivel de cada palabra es una estimación.'),
  ].filter(Boolean));
}

export async function logros(caja) {
  const { vocab, c, aj, hoy } = await cargar();
  const semana = C.semana(c, hoy), max = Math.max(aj.metaPuntos, ...semana.map((d) => d.puntos)), tengo = C.protectores(c);
  const este = semana.reduce((s, d) => s + d.puntos, 0);
  const sel = h('select', { 'aria-label': 'Meta diaria de puntos', onchange: () => ajustar('metaPuntos', +sel.value) }, [[20, 'Suave, 20'], [40, 'Normal, 40'], [80, 'Intensa, 80']].map(([v, t]) => h('option', { value: String(v), selected: v === aj.metaPuntos }, t)));
  const son = h('input', { type: 'checkbox', checked: aj.sonido, onchange: () => ajustar('sonido', son.checked) });
  caja.replaceChildren(h('h1', {}, 'Palabras'), pestanas('logros'),
    h('div', { class: 'marcador-dia' }, h('div', {}, h('b', {}, num(C.total(c))), h('small', {}, 'Puntos en total')), h('div', {}, h('b', {}, num(este)), h('small', {}, 'Últimos 7 días')), h('div', {}, h('b', {}, num(C.gemas(c))), h('small', {}, 'Gemas'))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Puntos por día'), barras(semana.map((d) => ({ ...d, valor: d.puntos, meta: d.puntos >= aj.metaPuntos })), max, (d) => cuantos(d.puntos, 'punto', 'puntos'))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Protector de racha'), h('p', {}, `Cubre un día sin practicar. Tienes ${tengo} de ${C.MAX_PROTECTORES}.`),
      tengo < C.MAX_PROTECTORES && (C.gemas(c) < C.PRECIO_PROTECTOR ? h('p', { class: 'nota' }, `Cuesta ${C.PRECIO_PROTECTOR} gemas. ${C.PRECIO_PROTECTOR - C.gemas(c) === 1 ? 'Te falta 1.' : `Te faltan ${C.PRECIO_PROTECTOR - C.gemas(c)}.`}`) : accion(`Conseguir uno: ${C.PRECIO_PROTECTOR} gemas`, 'Guardando…', async () => { const id = nuevoId(); await actualizar('camino', (d) => C.comprar(C.conBase(d), 'protector', id, hoy)); await logros(caja); }))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Logros'), h('ul', { class: 'lista' }, C.logros(c, vocab, hoy).map((l) => h('li', { class: l.listo ? 'hecha' : '' }, h('div', {}, h('strong', {}, l.nombre), h('small', {}, l.texto)), h('small', {}, l.listo ? 'Conseguido' : `${num(l.va)} de ${num(l.meta)}`))))),
    h('section', { class: 'bloque ajustes' }, h('label', {}, 'Meta diaria de puntos', sel), h('label', {}, 'Sonidos de acierto y error', son)));
}
