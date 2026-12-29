import { h, barras, cifras, cuantos, fechaCorta, num } from '../dom.js';
import { icono } from '../iconos.js';
import { ajustes, charlas, leer } from '../almacen.js';
import { duracionMs, fechaDe, frecuentes, porDia, resumir } from '../metricas.js';
import { conBase, proteger, racha } from '../camino.js';
import { leccionPara, vale } from '../lecciones.js';
import { detalleCharla } from './hablar.js';
import { dominada, hoyLocal, sumarDias } from '../vocabulario.js';

const METRICAS = [
  ['ppm', 'Speed', 'words per minute', 0, 1], ['porRespuesta', 'Fluency', 'words per answer', 1, 1], ['conectores100', 'Cohesion', 'linking words per 100 words', 1, 1],
  ['pausaSeg', 'Rhythm', 'seconds per pause', 2, -1], ['completas', 'Full answers', '% with six words or more', 0, 1], ['errores100', 'Mistakes', 'per 100 words', 1, -1],
  ['sinTexto', 'Understanding', '% of sentences you did not need to read', 0, 1],
];

export default async function vista(caja, [id]) {
  const cada = await charlas(90), todas = cada.filter((c) => c.eventos.some((e) => e.t === 'yo'));
  if (id) {
    const c = todas.find((x) => x.id === id);
    caja.replaceChildren(h('a', { class: 'volver', href: '#progreso' }, 'Progress'), h('h1', {}, c?.eventos[0].titulo ?? 'Talk'), ...(c ? detalleCharla(c.eventos) : [h('p', {}, 'That talk does not exist.')]));
    return;
  }
  const [aj, clases, camino, vocab] = await Promise.all([ajustes(), leer('clases'), leer('camino'), leer('palabras')]);
  proteger(conBase(camino), hoyLocal());         // solo para mostrar: se guarda al practicar o al abrir Hoy
  const c7 = camino.sesiones.filter((s) => s.fecha > sumarDias(hoyLocal(), -7)), de7 = (t) => new Set(c7.filter((s) => s.tipo === t).map((s) => s.id.replace(/-\d{4}-\d\d-\d\d$/, ''))).size;
  const hoy = hoyLocal(), semana = sumarDias(hoy, -6), antes = sumarDias(hoy, -13);
  const de = (a, b) => todas.filter((c) => fechaDe(c.id) >= a && fechaDe(c.id) <= b).flatMap((c) => c.eventos);
  const ahora = resumir(de(semana, hoy)), previa = resumir(de(antes, sumarDias(hoy, -7)));
  const dias = porDia(cada, 14), max = Math.max(aj.metaMin, ...dias.map((d) => d.min));
  const errores = frecuentes([...todas.flatMap((c) => c.eventos.filter((e) => e.t === 'error' && vale(e, aj.sinReglas ?? []))), ...(clases.informes ?? []).flatMap((i) => i.errores)]);
  const cambio = ([clave, , , dec, sentido]) => {
    if (ahora[clave] === null || previa[clave] === null) return null;
    const d = ahora[clave] - previa[clave];
    if (Math.abs(d) < 10 ** -dec) return 'same as the week before';
    return `${d > 0 ? '+' : ''}${num(d, dec)}, ${d * sentido > 0 ? 'better' : 'needs work'}`;
  };
  const top = errores.slice(0, 6), ayuda = await Promise.all(top.map((g) => leccionPara(g.lista)));
  caja.replaceChildren(h('div', { class: 'cabeza' }, h('h1', {}, 'Progress'), h('a', { class: 'boton', href: '#ajustes' }, icono('ajustes'), 'Settings')),
    cifras([[num(Math.floor(dias.slice(-7).reduce((s, d) => s + d.min, 0))), 'Minutes talking, 7 days'], [racha(camino, hoy), 'Days in a row'], [de7('clase'), 'Lessons, 7 days'], [de7('historia'), 'Stories, 7 days'], [new Set(c7.flatMap((s) => s.palabras ?? [])).size, 'Words practiced, 7 days'], [vocab.palabras.filter(dominada).length, 'Words mastered']]),
    h('section', { class: 'bloque' }, h('h2', {}, 'Minutes per day'),
      barras(dias.map((d) => ({ ...d, valor: d.min, meta: d.min >= aj.metaMin })), max, (d) => `${num(Math.floor(d.min))} min`)),
    h('section', { class: 'bloque' }, h('h2', {}, 'Your spoken English, last 7 days'),
      ahora.turnos ? cifras(METRICAS.map((m) => [num(ahora[m[0]], m[3]), m[1], [m[2], cambio(m)].filter(Boolean).join('. ')])) : h('p', {}, 'Talk with the assistant and you will see your numbers here.'),
      h('p', { class: 'nota' }, 'These are estimates by the app: they are not Preply scores and they don’t measure pronunciation.')),
    h('div', { class: 'dobles' }, h('section', { class: 'bloque' }, h('h2', {}, 'Most common mistakes'), errores.length ? top.map((g, i) => h('details', {}, h('summary', {}, `${g.nombre} (${g.lista.length})`),
      h('ul', { class: 'correcciones', lang: 'en' }, g.lista.slice(-6).reverse().map((e) => h('li', {}, h('s', {}, e.said), h('b', {}, e.better), e.nota && h('small', {}, e.nota)))), ayuda[i] && h('p', {}, 'Lesson: ', h('a', { href: `#lecciones/${ayuda[i].id}`, lang: 'en' }, ayuda[i].title)))) : h('p', {}, 'No mistakes noted yet.')),
    h('section', { class: 'bloque' }, h('h2', {}, 'Talks'), todas.length ? h('ul', { class: 'lista' }, [...todas].reverse().slice(0, 30).map((c) => h('li', {}, h('a', { href: `#progreso/${c.id}` }, c.eventos[0].titulo ?? 'Talk'), h('small', {}, `${fechaCorta(fechaDe(c.id))}, ${duracionMs(c.eventos) < 60000 ? 'less than 1 min' : `${num(duracionMs(c.eventos) / 60000)} min`}`)))) : h('p', {}, 'No saved talks yet.'))));
}
