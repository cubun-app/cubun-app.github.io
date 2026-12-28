import { h, barras, cifras, cuantos, fechaCorta, num } from '../dom.js';
import { icono } from '../iconos.js';
import { ajustes, charlas, leer } from '../almacen.js';
import { duracionMs, fechaDe, frecuentes, porDia, resumir } from '../metricas.js';
import { conBase, proteger, racha } from '../camino.js';
import { leccionPara, vale } from '../lecciones.js';
import { detalleCharla } from './hablar.js';
import { dominada, hoyLocal, sumarDias } from '../vocabulario.js';

const METRICAS = [
  ['ppm', 'Velocidad', 'palabras por minuto', 0, 1], ['porRespuesta', 'Fluidez', 'palabras por respuesta', 1, 1], ['conectores100', 'Cohesión', 'conectores cada 100 palabras', 1, 1],
  ['pausaSeg', 'Ritmo', 'segundos por pausa', 2, -1], ['completas', 'Respuestas completas', '% con seis palabras o más', 0, 1], ['errores100', 'Errores', 'cada 100 palabras', 1, -1],
  ['sinTexto', 'Comprensión', '% de frases que no tuviste que leer', 0, 1],
];

export default async function vista(caja, [id]) {
  const cada = await charlas(90), todas = cada.filter((c) => c.eventos.some((e) => e.t === 'yo'));
  if (id) {
    const c = todas.find((x) => x.id === id);
    caja.replaceChildren(h('a', { class: 'volver', href: '#progreso' }, 'Progreso'), h('h1', {}, c?.eventos[0].titulo ?? 'Charla'), ...(c ? detalleCharla(c.eventos) : [h('p', {}, 'Esa charla no existe.')]));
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
    if (Math.abs(d) < 10 ** -dec) return 'igual que la semana anterior';
    return `${d > 0 ? '+' : ''}${num(d, dec)}, ${d * sentido > 0 ? 'mejor' : 'más bajo'}`.replace('más bajo', 'por mejorar');
  };
  const top = errores.slice(0, 6), ayuda = await Promise.all(top.map((g) => leccionPara(g.lista)));
  caja.replaceChildren(h('div', { class: 'cabeza' }, h('h1', {}, 'Progreso'), h('a', { class: 'boton', href: '#ajustes' }, icono('ajustes'), 'Ajustes')),
    cifras([[num(Math.floor(dias.slice(-7).reduce((s, d) => s + d.min, 0))), 'Minutos hablando, 7 días'], [racha(camino, hoy), 'Días seguidos'], [de7('clase'), 'Lecciones, 7 días'], [de7('historia'), 'Historias, 7 días'], [new Set(c7.flatMap((s) => s.palabras ?? [])).size, 'Palabras practicadas, 7 días'], [vocab.palabras.filter(dominada).length, 'Palabras dominadas']]),
    h('section', { class: 'bloque' }, h('h2', {}, 'Minutos por día'),
      barras(dias.map((d) => ({ ...d, valor: d.min, meta: d.min >= aj.metaMin })), max, (d) => `${num(Math.floor(d.min))} min`)),
    h('section', { class: 'bloque' }, h('h2', {}, 'Tu inglés hablado, últimos 7 días'),
      ahora.turnos ? cifras(METRICAS.map((m) => [num(ahora[m[0]], m[3]), m[1], [m[2], cambio(m)].filter(Boolean).join('. ')])) : h('p', {}, 'Habla con el asistente y aquí verás tus métricas.'),
      h('p', { class: 'nota' }, 'Son estimaciones de la app: no equivalen a los puntajes de Preply ni miden pronunciación.')),
    h('div', { class: 'dobles' }, h('section', { class: 'bloque' }, h('h2', {}, 'Errores más frecuentes'), errores.length ? top.map((g, i) => h('details', {}, h('summary', {}, `${g.nombre} (${g.lista.length})`),
      h('ul', { class: 'correcciones', lang: 'en' }, g.lista.slice(-6).reverse().map((e) => h('li', {}, h('s', {}, e.said), h('b', {}, e.better), e.nota && h('small', {}, e.nota)))), ayuda[i] && h('p', {}, 'Lección: ', h('a', { href: `#lecciones/${ayuda[i].id}`, lang: 'en' }, ayuda[i].title)))) : h('p', {}, 'Aún no hay errores anotados.')),
    h('section', { class: 'bloque' }, h('h2', {}, 'Charlas'), todas.length ? h('ul', { class: 'lista' }, [...todas].reverse().slice(0, 30).map((c) => h('li', {}, h('a', { href: `#progreso/${c.id}` }, c.eventos[0].titulo ?? 'Charla'), h('small', {}, `${fechaCorta(fechaDe(c.id))}, ${duracionMs(c.eventos) < 60000 ? 'menos de 1 min' : `${num(duracionMs(c.eventos) / 60000)} min`}`)))) : h('p', {}, 'Todavía no hay charlas guardadas.'))));
}
