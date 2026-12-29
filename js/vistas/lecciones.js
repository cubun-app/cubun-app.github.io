import { h, accion, cuestionario } from '../dom.js';
import { ajustes, hayGemini } from '../almacen.js';
import { clases } from '../clases.js';
import { callar, decir } from '../voz.js';
import { sumar } from '../avance.js';
import { agregarPlan } from '../plan.js';
import { borrarLeccion, calificar, crearLeccion, fijas, leccion, lecciones, recomendadas, sugerencias } from '../lecciones.js';

const GRUPOS = { 'verb tense': 'Tiempos verbales', agreement: 'Concordancia', preposition: 'Preposiciones', 'word choice': 'Elección de palabras', 'verb pattern': 'Verbo + to / -ing', 'word order': 'Orden de la frase', other: 'Expresarte mejor' };
const nota = (l) => h('small', { class: l.nota === null ? 'oculto' : 'sello' }, l.nota === null ? 'Sin hacer' : `${l.nota} %`);

export default async function vista(caja, [id]) {
  if (id) return una(caja, await leccion(id));
  const [hechas, todas, sigue, gemini, ideas, misClases] = await Promise.all([lecciones(), fijas(), recomendadas(), hayGemini(), sugerencias(), clases()]);
  const abrir = async (s) => { location.hash = `lecciones/${(await crearLeccion(s)).id}`; };
  const propio = h('input', { placeholder: 'Por ejemplo: reported speech', 'aria-label': 'Tema de la lección', maxlength: '200' });
  const fila = (s) => h('li', {}, h('div', {}, h('strong', { lang: s.origen === 'canvas' ? 'en' : 'es' }, s.titulo), h('small', {}, s.detalle)), accion('Crear', 'Creando…', () => abrir(s)));
  const grupos = new Map();
  for (const l of todas) { const g = GRUPOS[l.tipo] ?? 'Artículos, plurales y pronombres'; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(l); }
  const bien = todas.filter((l) => l.nota >= 80).length;
  caja.replaceChildren(...[
    h('h1', {}, 'Lecciones'),
    sigue.length > 0 && h('section', { class: 'bloque' }, h('h2', {}, 'Para ti'), h('ul', { class: 'lista rejilla tres' }, sigue.map(({ l, porque }) => h('li', {}, h('div', {}, h('a', { href: `#lecciones/${l.id}`, lang: 'en' }, l.title), h('small', {}, porque)), nota(l))))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Tus clases'), misClases.length ? h('ul', { class: 'lista rejilla tres' }, misClases.slice(0, 3).map((c) => h('li', {}, h('div', {}, h('a', { href: `#clases/${c.id}`, lang: 'en' }, c.titulo), h('small', {}, 'Gramática, vocabulario y pronunciación'))))) : h('p', {}, 'Practica la gramática, el vocabulario y la pronunciación de tus clases de Preply.'),
      h('div', { class: 'fila' }, misClases.length > 0 && h('a', { class: 'boton', href: '#clases' }, `Ver ${misClases.length === 1 ? 'tu clase' : `las ${misClases.length}`}`), h('a', { class: 'boton', href: '#clases/traer' }, 'Traer clases'))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Todas las lecciones'), h('p', { class: 'nota' }, `${bien} de ${todas.length} con 80 % o más`),
      [...grupos].map(([g, ls]) => h('details', {}, h('summary', {}, `${g} (${ls.length})`), h('ul', { class: 'lista rejilla' }, ls.map((l) => h('li', {}, h('div', {}, h('a', { href: `#lecciones/${l.id}`, lang: 'en' }, l.title), h('small', {}, l.nivel)), nota(l))))))),
    (hechas.length > 0 || gemini) && h('section', { class: 'bloque' }, h('h2', {}, 'A tu medida'),
      hechas.length > 0 && h('ul', { class: 'lista' }, hechas.map((l) => h('li', {}, h('a', { href: `#lecciones/${l.id}`, lang: 'en' }, l.title), nota(l)))),
      gemini && h('details', {}, h('summary', {}, 'Crear otra con Gemini'), h('p', { class: 'nota' }, 'Usa el cupo gratuito de tu clave una sola vez; después queda guardada.'),
        h('div', { class: 'fila' }, propio, accion('Crear', 'Creando…', async () => { const t = propio.value.trim(); if (!t) throw new Error('Escribe el tema.'); await abrir({ origen: 'propio', titulo: t, clave: `propio-${t}`, material: t }); })),
        h('ul', { class: 'lista' }, ideas.slice(0, 8).map(fila)))),
  ].filter(Boolean));
}

/** Al repasarla, cuatro preguntas nuevas y dos de las primeras; a la siguiente vuelta cambian esas dos. */
export function preguntasDe(l) {
  if (!l.review?.length || !l.hecha) return l.exercises;
  const n = l.exercises.length, i = ((l.veces ?? 0) * 2) % n;
  return [...l.review, l.exercises[i], l.exercises[(i + 1) % n]];
}
async function una(caja, l) {
  const fija = l.id.startsWith('fija-');
  const fin = h('div', { class: 'cierre', hidden: true });
  const alTerminar = async (bien, total, falladas) => {
    const otra = h('div');
    fin.replaceChildren(h('p', { class: 'titulo' }, `${bien} de ${total} correctas`), falladas.length ? h('button', { onclick: (e) => { e.target.remove(); otra.append(cuestionario(falladas, (b, t) => otra.append(h('p', { role: 'status' }, `Ahora acertaste ${b} de ${t}.`)))); otra.querySelector('button').focus(); } }, falladas.length === 1 ? 'Repetir la fallada' : 'Repetir las falladas') : '', otra, h('p', {}, 'Ahora úsalo hablando: es lo que hace que se quede.'), h('div', { class: 'fila' }, h('a', { class: 'boton principal', href: `#hablar/leccion/${l.id}` }, 'Practicar hablando'), h('a', { class: 'boton', href: '#lecciones' }, 'Otra lección')));
    fin.hidden = false;
    await sumar('clase', l.id, 10 + bien, { bien, de: total });
    await calificar(l.id, bien, total).catch((e) => fin.append(h('p', { class: 'error' }, `No se guardó la nota: ${e.message}`)));
    await agregarPlan(fin.querySelector('.boton.principal').parentElement);
  };
  let seguro = false;
  const borrar = h('button', { class: 'discreto', onclick: async () => {
    if (!seguro) { seguro = true; borrar.textContent = 'Toca otra vez para borrarla'; return; }
    await borrarLeccion(l.id);
    location.hash = 'lecciones';
  } }, 'Borrar lección');
  caja.replaceChildren(
    h('a', { class: 'volver', href: '#lecciones' }, 'Lecciones'), h('h1', { lang: 'en' }, l.title), h('p', { class: 'entrada', lang: 'en' }, l.goal),
    h('section', { class: 'bloque', lang: 'en' }, l.explanation.map((p) => h('p', {}, p))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Ejemplos'), h('ul', { class: 'ejemplos' }, l.examples.map((e) => h('li', {}, h('span', { lang: 'en' }, e.en), h('small', {}, e.es), h('button', { class: 'discreto', 'aria-label': `Escuchar: ${e.en}`, onclick: async () => { callar(); decir(e.en, { acento: (await ajustes()).acento }); } }, 'Escuchar'))))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Práctica'), cuestionario(preguntasDe(l), alTerminar)), fin,
    h('div', { class: 'fila' }, h('a', { class: 'boton', href: `#hablar/leccion/${l.id}` }, 'Ir directo a hablar'), fija ? '' : borrar),
  );
}
