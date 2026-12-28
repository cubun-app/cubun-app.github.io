import { actualizar, ajustes, leer, pedir } from './almacen.js';
import { hoyLocal, sumarDias } from './vocabulario.js';

export const CATEGORIAS = { technology: 'Tecnología', science: 'Ciencia', sports: 'Deporte', travel: 'Viajes', culture: 'Cultura', work: 'Trabajo', dilemmas: 'Dilemas', health: 'Salud' };
const CON_NOTICIAS = ['technology', 'science', 'sports', 'culture', 'health'];
export const bancoDeTemas = async () => (await fetch('js/temas-banco.json')).json();
const claveTema = (t) => t.url ?? t.title;

/** Elige del banco algo que no haya salido; si ya salió todo, empieza de nuevo. */
export function delBanco(lista, usados, gustos, azar = Math.random) {
  const validos = lista.filter((t) => !gustos.length || gustos.includes(t.cat));
  const base = validos.length ? validos : lista;
  const nuevos = base.filter((t) => !usados.includes(t.title));
  const de = nuevos.length ? nuevos : base;
  return de[Math.floor(azar() * de.length)];
}

const diaDelAno = (f) => Math.floor((Date.parse(f) - Date.parse(`${f.slice(0, 4)}-01-01`)) / 864e5);

const PREGUNTAS = {
  technology: ['Would you use something like this? Why?', 'Who could have a problem with it?', 'How could it change daily life in your country?'],
  science: ['What surprises you about this?', 'How could this be useful for ordinary people?', 'What would you ask the people who studied it?'],
  sports: ['Do you follow this sport? Why or why not?', 'What makes an athlete special for you?', 'What can people learn from this story?'],
  culture: ['Does this interest you? Why?', 'Is there something similar in your country?', 'What do you usually read, watch or listen to?'],
  health: ['Do you think this is important? Why?', 'What do you do to stay healthy?', 'What would you change in your daily habits?'],
};
async function deNoticias(usados, gustos, hoy) {
  const cats = CON_NOTICIAS.filter((c) => gustos.includes(c));
  if (!cats.length) return null;
  const cat = cats[diaDelAno(hoy) % cats.length];
  const { items } = await pedir(`/api/noticias?tema=${cat}`);
  const n = items.find((x) => !usados.includes(x.url));
  if (!n) return null;
  return { cat, title: n.title, context: n.summary, questions: ['What is this news about, in your own words?', ...PREGUNTAS[cat]], words: [], url: n.url, source: n.source };
}

/** El tema de hoy se prepara una sola vez y se guarda. Un día noticia, otro día banco; sin red ni cupo, banco. */
let enCurso;
export function temaDeHoy() {
  return enCurso ??= (async () => {
    const [doc, aj] = await Promise.all([leer('temas'), ajustes()]);
    const hoy = hoyLocal();
    if (doc.hoy?.fecha >= hoy && doc.hoy.fecha <= sumarDias(hoy, 1)) return doc.hoy;        // otro dispositivo puede ir un día adelante: se respeta el suyo
    const usados = doc.usados ?? [];
    let t = null;
    if (diaDelAno(hoy) % 2 === 0) t = await deNoticias(usados, aj.temas, hoy).catch(() => null);
    return poner(t ?? delBanco(await bancoDeTemas(), usados, aj.temas), hoy);
  })().finally(() => { enCurso = null; });
}
const poner = (t, fecha) => actualizar('temas', (doc) => {
  doc.usados = [...new Set([...(doc.usados ?? []), claveTema(t)])];
  return (doc.hoy = { ...t, fecha, cuando: Date.now() });
});
export async function otroTema() {
  const [doc, aj, b] = await Promise.all([leer('temas'), ajustes(), bancoDeTemas()]);
  return poner(delBanco(b, doc.usados ?? [], aj.temas), hoyLocal());
}
