import { h, accion, cuestionario } from '../dom.js';
import { ajustes, hayGemini } from '../almacen.js';
import { clases } from '../clases.js';
import { callar, decir } from '../voz.js';
import { sumar } from '../avance.js';
import { agregarPlan } from '../plan.js';
import { borrarLeccion, calificar, crearLeccion, fijas, leccion, lecciones, recomendadas, sugerencias } from '../lecciones.js';

const GRUPOS = { 'verb tense': 'Verb tenses', agreement: 'Agreement', preposition: 'Prepositions', 'word choice': 'Word choice', 'verb pattern': 'Verb + to / -ing', 'word order': 'Word order', other: 'Say it better' };
const nota = (l) => h('small', { class: l.nota === null ? 'oculto' : 'sello' }, l.nota === null ? 'Not done' : `${l.nota}%`);

export default async function vista(caja, [id]) {
  if (id) return una(caja, await leccion(id));
  const [hechas, todas, sigue, gemini, ideas, misClases] = await Promise.all([lecciones(), fijas(), recomendadas(), hayGemini(), sugerencias(), clases()]);
  const abrir = async (s) => { location.hash = `lecciones/${(await crearLeccion(s)).id}`; };
  const propio = h('input', { placeholder: 'For example: reported speech', 'aria-label': 'Lesson topic', maxlength: '200' });
  const fila = (s) => h('li', {}, h('div', {}, h('strong', {}, s.titulo), h('small', {}, s.detalle)), accion('Create', 'Creating…', () => abrir(s)));
  const grupos = new Map();
  for (const l of todas) { const g = GRUPOS[l.tipo] ?? 'Articles, plurals and pronouns'; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(l); }
  const bien = todas.filter((l) => l.nota >= 80).length;
  caja.replaceChildren(...[
    h('h1', {}, 'Lessons'),
    sigue.length > 0 && h('section', { class: 'bloque' }, h('h2', {}, 'For you'), h('ul', { class: 'lista rejilla tres' }, sigue.map(({ l, porque }) => h('li', {}, h('div', {}, h('a', { href: `#lecciones/${l.id}`, lang: 'en' }, l.title), h('small', {}, porque)), nota(l))))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Your classes'), misClases.length ? h('ul', { class: 'lista rejilla tres' }, misClases.slice(0, 3).map((c) => h('li', {}, h('div', {}, h('a', { href: `#clases/${c.id}`, lang: 'en' }, c.titulo), h('small', {}, 'Grammar, vocabulary and pronunciation'))))) : h('p', {}, 'Practice the grammar, vocabulary and pronunciation from your Preply classes.'),
      h('div', { class: 'fila' }, misClases.length > 0 && h('a', { class: 'boton', href: '#clases' }, misClases.length === 1 ? 'See your class' : `See all ${misClases.length}`), h('a', { class: 'boton', href: '#clases/traer' }, 'Add classes'))),
    h('section', { class: 'bloque' }, h('h2', {}, 'All lessons'), h('p', { class: 'nota' }, `${bien} of ${todas.length} with 80% or more`),
      [...grupos].map(([g, ls]) => h('details', {}, h('summary', {}, `${g} (${ls.length})`), h('ul', { class: 'lista rejilla' }, ls.map((l) => h('li', {}, h('div', {}, h('a', { href: `#lecciones/${l.id}`, lang: 'en' }, l.title), h('small', {}, l.nivel)), nota(l))))))),
    (hechas.length > 0 || gemini) && h('section', { class: 'bloque' }, h('h2', {}, 'Made for you'),
      hechas.length > 0 && h('ul', { class: 'lista' }, hechas.map((l) => h('li', {}, h('a', { href: `#lecciones/${l.id}`, lang: 'en' }, l.title), nota(l)))),
      gemini && h('details', {}, h('summary', {}, 'Create another with Gemini'), h('p', { class: 'nota' }, 'It uses the free quota of your key only once; then it stays saved.'),
        h('div', { class: 'fila' }, propio, accion('Create', 'Creating…', async () => { const t = propio.value.trim(); if (!t) throw new Error('Write the topic.'); await abrir({ origen: 'propio', titulo: t, clave: `propio-${t}`, material: t }); })),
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
    fin.replaceChildren(h('p', { class: 'titulo' }, `${bien} of ${total} correct`), falladas.length ? h('button', { onclick: (e) => { e.target.remove(); otra.append(cuestionario(falladas, (b, t) => otra.append(h('p', { role: 'status' }, `Now you got ${b} of ${t} right.`)))); otra.querySelector('button').focus(); } }, falladas.length === 1 ? 'Repeat the missed one' : 'Repeat the missed ones') : '', otra, h('p', {}, 'Now use it when you talk: that is how you remember it.'), h('div', { class: 'fila' }, h('a', { class: 'boton principal', href: `#hablar/leccion/${l.id}` }, 'Practice by talking'), h('a', { class: 'boton', href: '#lecciones' }, 'Another lesson')));
    fin.hidden = false;
    await sumar('clase', l.id, 10 + bien, { bien, de: total });
    await calificar(l.id, bien, total).catch((e) => fin.append(h('p', { class: 'error' }, `Your score was not saved: ${e.message}`)));
    await agregarPlan(fin.querySelector('.boton.principal').parentElement);
  };
  let seguro = false;
  const borrar = h('button', { class: 'discreto', onclick: async () => {
    if (!seguro) { seguro = true; borrar.textContent = 'Tap again to delete it'; return; }
    await borrarLeccion(l.id);
    location.hash = 'lecciones';
  } }, 'Delete lesson');
  caja.replaceChildren(
    h('a', { class: 'volver', href: '#lecciones' }, 'Lessons'), h('h1', { lang: 'en' }, l.title), h('p', { class: 'entrada', lang: 'en' }, l.goal),
    h('section', { class: 'bloque', lang: 'en' }, l.explanation.map((p) => h('p', {}, p))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Examples'), h('ul', { class: 'ejemplos' }, l.examples.map((e) => h('li', {}, h('span', { lang: 'en' }, e.en), h('small', { lang: 'es' }, e.es), h('button', { class: 'discreto', 'aria-label': `Listen: ${e.en}`, onclick: async () => { callar(); decir(e.en, { acento: (await ajustes()).acento }); } }, 'Listen'))))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Practice'), cuestionario(preguntasDe(l), alTerminar)), fin,
    h('div', { class: 'fila' }, h('a', { class: 'boton', href: `#hablar/leccion/${l.id}` }, 'Go straight to talking'), fija ? '' : borrar),
  );
}
