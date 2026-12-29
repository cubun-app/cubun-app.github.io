import { actualizar, ajustes, leer, nuevoId, pedir, pedirAudio } from './almacen.js';
import { cargarContenido } from './cerebros.js';
import { hoyLocal } from './vocabulario.js';

export const historias = async () => (await leer('historias')).lista ?? [];
/** Las incluidas en la app, con tu avance. Las lee la voz del dispositivo. */
export async function fijas() {
  const [lista, doc, { acento }] = await Promise.all([cargarContenido('historias'), leer('historias'), ajustes()]);
  return lista.map((x) => ({ ...x, acento, nota: null, veces: 0, ...doc.fijas?.[x.id] }));
}
export async function historia(id) {
  const x = (await (id.startsWith('fija-') ? fijas() : historias())).find((y) => y.id === id);
  if (!x) throw new Error('That story does not exist.');
  return x;
}
export async function crearHistoria({ material, largo, palabras = [] }) {
  const aj = await ajustes();
  const x = await pedir('/api/estudio/historia', { nivel: aj.nivel, largo, material: material + (palabras.length ? `\nTarget words: ${palabras.join('; ')}` : '') });
  const nueva = { ...x, id: nuevoId(), acento: aj.acento, fecha: hoyLocal(), nota: null, veces: 0 };
  await actualizar('historias', (doc) => { doc.lista = [nueva, ...(doc.lista ?? [])]; });
  return nueva;
}
export const cambiar = (id, datos) => actualizar('historias', (doc) => {
  const x = id.startsWith('fija-') ? ((doc.fijas ??= {})[id] ??= { nota: null, veces: 0 }) : doc.lista?.find((y) => y.id === id);
  if (x) Object.assign(x, datos(x));
});

/** Audio ya guardado, o null. */
export const audioGuardado = (x, acento) => pedirAudio(`/api/audio/${x.id}.${acento}`).catch((e) => { if (e.estado === 404) return null; throw e; });
/** Devuelve el audio de Gemini; si aún no existe, se crea una sola vez. */
export async function audioDe(x, acento) {
  const ya = await audioGuardado(x, acento);
  if (ya) return ya;
  await pedir('/api/voz', { id: x.id, acento, texto: x.text });
  return pedirAudio(`/api/audio/${x.id}.${acento}`);
}
