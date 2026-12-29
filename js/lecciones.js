import { actualizar, ajustes, charlas, leer, nuevoId, pedir } from './almacen.js';
import { cargarContenido } from './cerebros.js';
import { clases as misClases } from './clases.js';
import { frecuentes, palabrasDe, TIPOS_ERROR, tipoDe } from './metricas.js';
import { elegir, hoyLocal, leer as leerPalabras, sumarDias } from './vocabulario.js';

export const lecciones = async () => (await leer('lecciones')).lista ?? [];
/** Las incluidas en la app, con tu avance en cada una. No usan Gemini. */
export async function fijas() {
  const [lista, doc] = await Promise.all([cargarContenido('lecciones'), leer('lecciones')]);
  return lista.map((l) => ({ ...l, nota: null, ...doc.fijas?.[l.id] }));
}
export async function leccion(id) {
  const l = (await (id.startsWith('fija-') ? fijas() : lecciones())).find((x) => x.id === id);
  if (!l) throw new Error('That lesson does not exist.');
  return l;
}
export async function crearLeccion({ origen, titulo, material, clave }) {
  const aj = await ajustes();
  const l = await pedir('/api/estudio/leccion', { material, nivel: aj.nivel });
  const nueva = { ...l, id: nuevoId(), origen, fuente: titulo, clave: clave ?? titulo, fecha: hoyLocal(), nota: null };
  await actualizar('lecciones', (doc) => { doc.lista = [nueva, ...(doc.lista ?? [])]; });
  return nueva;
}
export const calificar = (id, bien, total) => actualizar('lecciones', (doc) => {
  const l = id.startsWith('fija-') ? ((doc.fijas ??= {})[id] ??= { nota: null }) : doc.lista?.find((x) => x.id === id);
  if (!l) return;
  const ahora = Math.round((bien * 100) / total), antes = l.ultima ?? l.nota ?? 0;
  l.nota = Math.max(l.nota ?? 0, ahora);
  // La espera solo crece cuando sale bien; si el mismo día la mejoras, vale la mejor.
  if (l.hecha !== hoyLocal() || (antes < 80 && ahora >= 80)) { if (ahora >= 80) l.veces = (l.veces ?? 0) + 1; l.ultima = ahora; } else l.ultima = Math.max(antes, ahora);
  l.hecha = hoyLocal();
});
export const borrarLeccion = (id) => actualizar('lecciones', (doc) => { doc.lista = (doc.lista ?? []).filter((x) => x.id !== id); doc.borradas = [...(doc.borradas ?? []), id]; });

/** false si marcaste «No era un error» en todas las reglas que lo señalaron. */
export const vale = (e, sinReglas) => !e.reglas?.length || !e.reglas.every((r) => sinReglas.includes(r));
/** Errores de tus charlas y de los informes de Preply, juntos. */
export async function erroresTodos() {
  const [ch, clases, { sinReglas = [] }] = await Promise.all([charlas(60), leer('clases'), ajustes()]);
  return [...ch.flatMap((c) => c.eventos.filter((e) => e.t === 'error' && vale(e, sinReglas))), ...(clases.informes ?? []).flatMap((i) => i.errores)];
}

// Qué lección incluida trata cada error, según su explicación y su corrección.
const TRATA = [[/needs a subject/i, 'sujeto-obligatorio'], [/bored is how/i, 'ed-ing'], [/\bage\b|use be\b|years old/i, 'edad-tener'], [/takes -s|has no -s|doesn't|third person/i, 'tercera-persona'], [/since|\bfor with a period|\bago\b/i, 'for-since'], [/present perfect|past participle/i, 'presente-perfecto'],
  [/did or didn't|past simple|finished time/i, 'pasado-simple'], [/told|\btell\b/i, 'say-tell'], [/make a|use do\b|do exercise/i, 'do-make'], [/want \+|to me\b/i, 'querer-que'], [/followed by -ing|use -ing|like going|to go\b/i, 'gerundio-infinitivo'],
  [/\bbetter\b|(?<!rather )\bthan\b|\bbest\b/i, 'comparativos'], [/no plural|plural and no a/i, 'incontables'], [/many\b|a lot of/i, 'muy-mucho'], [/if I|after if/i, 'condicional-2'], [/there is|there are/i, 'hay-there-is'], [/on Monday|at night|months take|next week/i, 'preposiciones-tiempo'],
  [/depend|listen|married|think about|arrive|discuss|home/i, 'preposiciones-verbos'], [/after can|modal/i, 'modales-consejo'], [/\ba or an\b|\bthe\b.*article/i, 'articulos'], [/state verb/i, 'simple-continuo'], [/attend|called?\b|actually/i, 'false-friends']];
const temaDeError = (e) => TRATA.find(([re]) => re.test(e.nota ?? ''))?.[1];
/** La lección incluida que más ayuda con estos errores, o null. Prefiere las que aún no dominas. */
export async function leccionPara(errores) {
  const lista = await fijas(), puntos = new Map();
  for (const e of errores) {
    const id = temaDeError(e), tipo = TIPOS_ERROR[e.tipo] ? e.tipo : tipoDe(e.tipo);
    for (const l of lista) { const p = (l.id === `fija-${id}` ? 3 : 0) + (tipo !== 'other' && l.tipo === tipo ? 1 : 0); if (p) puntos.set(l, (puntos.get(l) ?? 0) + p); }
  }
  return [...puntos].map(([l, p]) => [l, p * (l.nota === null ? 1 : l.nota < 80 ? 0.6 : 0.3)]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const ESPERA = [3, 10, 30];        // días hasta volver a proponerla
export const tocaRepasar = (l, hoy = hoyLocal()) => {
  if (!l.hecha) return false;
  if ((l.ultima ?? l.nota) < 80) return sumarDias(l.hecha, 1) <= hoy;
  const n = Math.max(1, l.veces ?? 1);
  return n <= ESPERA.length && sumarDias(l.hecha, ESPERA[n - 1]) <= hoy;
};
/** Tres lecciones incluidas para seguir: por tus errores, por los contrastes de tus clases y por orden. Con `nuevas`, solo las que no has hecho. */
export async function recomendadas(n = 3, nuevas = false) {
  const [lista, errores, clases, aj] = await Promise.all([fijas(), erroresTodos(), leer('clases'), ajustes()]);
  const salida = [], poner = (l, porque) => { if (l && (l.nota === null || (!nuevas && tocaRepasar(l))) && salida.length < n && !salida.some((x) => x.l.id === l.id)) salida.push({ l, porque }); };
  poner(lista.filter((l) => tocaRepasar(l)).sort((a, b) => a.hecha.localeCompare(b.hecha))[0], 'Time to review it');
  for (const g of frecuentes(errores)) { const l = await leccionPara(g.lista); poner(l, g.lista.length === 1 ? 'From one of your mistakes' : `From ${g.lista.length} of your mistakes`); if (salida.length >= n - 1) break; }
  for (const c of clases.canvas?.contrastes ?? []) {
    const ps = palabrasDe(c).filter((w) => w.length > 2 && w !== 'the');
    poner(lista.find((l) => ps.length > 1 && ps.filter((w) => palabrasDe(l.title).includes(w)).length > 1), 'You saw it in class');
  }
  const deNivel = (l) => (aj.nivel === 'B2' ? l.nivel === 'B2' : l.nivel === 'B1' || aj.nivel === 'B1-B2');
  for (const l of [...lista.filter((l) => l.nota === null && deNivel(l)), ...lista.filter((l) => l.nota === null)]) poner(l, 'Next on the list');
  return salida;
}

/** Ideas para crear con Gemini, de lo más útil a lo menos, sin las que ya creaste. Pedirlas no lo llama. */
export async function sugerencias() {
  const [errores, clases, doc, hechas] = await Promise.all([erroresTodos(), leer('clases'), leerPalabras(), lecciones()]);
  const ya = new Set(hechas.map((l) => l.clave));
  const salida = [];
  const lista = (es) => es.slice(-12).map((e) => `- "${e.said}" should be "${e.better}" (${e.nota ?? ''})`).join('\n');
  for (const i of (await misClases()).filter((x) => x.errores.length).slice(0, 3)) {
    salida.push({ origen: 'clase', titulo: `Class review: ${i.titulo}`, detalle: `${i.errores.length} mistakes from your class`, clave: `informe-${i.id}`,
      material: `Review of a class called "${i.titulo}". Mistakes the learner made:\n${lista(i.errores)}\nClass vocabulary: ${i.palabras.slice(0, 20).map((p) => p.texto).join(', ')}` });
  }
  for (const g of frecuentes(errores).filter((x) => x.lista.length >= 2 && x.tipo !== 'other').slice(0, 3)) {
    salida.push({ origen: 'errores', titulo: g.nombre, detalle: `${g.lista.length} of your mistakes`, clave: `tipo-${g.tipo}-${Math.floor(g.lista.length / 5)}`,
      material: `Grammar area: ${g.tipo}. Real mistakes from this learner:\n${lista(g.lista)}` });
  }
  for (const c of clases.canvas?.contrastes ?? []) salida.push({ origen: 'canvas', titulo: c, detalle: 'From your class notes', clave: `canvas-${c}`, material: `Teach the difference and use of: ${c}` });
  const ps = elegir(doc.palabras, hoyLocal(), 6);
  if (ps.length >= 4) salida.push({ origen: 'palabras', titulo: 'Six of your words', detalle: ps.map((p) => p.texto).join(', '), clave: `palabras-${ps.map((p) => p.texto).join()}`,
    material: `Vocabulary lesson about these words saved by the learner: ${ps.map((p) => p.texto).join('; ')}. Test meaning and natural use of every word.` });
  return salida.filter((s) => !ya.has(s.clave));
}
