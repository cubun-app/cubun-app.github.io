// Trae solas las clases nuevas de Preply cuando la extensión de Chrome está instalada. Sin ella no hace nada.
import { cuantos } from './dom.js';
import { hayGemini } from './almacen.js';
import { clases, guardarClases, prepararFichas } from './clases.js';
import { reconocer } from './preply.js';
import { actualizar as actualizarPalabras, claveDe, combinar, hoyLocal, sumarDias } from './vocabulario.js';

const CADA = 3 * 3600e3, SIN_AVANCE = 90e3, MARCA = 'cubun-preply-buscado';
const mandar = (m) => window.postMessage({ aExtension: m }, location.origin);
const oir = (f) => {
  const g = (e) => { if (e.source === window && e.origin === location.origin && e.data?.deExtension) f(e.data.deExtension); };
  addEventListener('message', g);
  return () => removeEventListener('message', g);
};
export const hayExtension = () => new Promise((listo) => {
  const fin = (si) => { dejar(); clearTimeout(reloj); listo(si); }, dejar = oir((m) => m.tipo === 'hola' && fin(true)), reloj = setTimeout(() => fin(false), 400);
  mandar({ tipo: 'hola' });
});

/** Las que no hace falta volver a leer. Una reciente sin alguna sección se lee otra vez: Preply la completa después. */
export const conocidas = (lista, hoy = hoyLocal()) => lista.filter((c) => c.hora && (c.dia < sumarDias(hoy, -3) || (c.errores.length && c.palabras.length && c.sonidos.length))).map((c) => `${c.titulo.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()}|${c.hora}`);

/** Guarda sin preguntar: clases completas y palabras desde B1. No devuelve palabras que quitaste ni las que ya dejaste fuera de esa clase. */
export async function guardarSolas(textos) {
  const r = reconocer(textos.join('\n')), informes = r.tipo === 'informe' ? r.informes : [];
  if (!informes.length) return null;
  const previas = new Map((await clases()).map((c) => [c.id, new Set(c.palabras.map((p) => claveDe(p.texto)))]));
  const posibles = informes.flatMap((i) => i.palabras.filter((p) => !/^A[12]$/.test(p.nivel) && !previas.get(i.id)?.has(claveDe(p.texto))));
  const agregadas = await actualizarPalabras((doc) => {
    const tengo = new Set(doc.palabras.map((p) => claveDe(p.texto))), nuevas = posibles.filter((p) => !tengo.has(claveDe(p.texto)) && !Object.hasOwn(doc.borradas ?? {}, claveDe(p.texto)));
    const c = combinar(doc.palabras, nuevas.map((p) => ({ texto: p.texto, preply: 'informe' })), doc.borradas), antes = tengo;
    doc.palabras = c.palabras;
    return c.palabras.map((p) => p.texto).filter((t) => !antes.has(claveDe(t)));
  });
  await guardarClases(informes);
  return { informes, agregadas };
}

let enCurso = null;
/** Busca clases nuevas. {estado: 'sin-extension'|'reciente'|'nada'|'traidas'|'error', texto, informes} */
export function buscarClases(opciones) { return (enCurso ??= buscar(opciones).finally(() => { enCurso = null; })); }
async function buscar({ forzar = false, alAvanzar = () => {} } = {}) {
  if (!(await hayExtension())) return { estado: 'sin-extension' };
  if (!forzar && Date.now() - (+localStorage.getItem(MARCA) || 0) < CADA) return { estado: 'reciente' };
  const lista = await clases(), ultima = lista.find((c) => /^\d+$/.test(c.id))?.id;
  if (!ultima) return { estado: 'error', texto: 'Add your first class with the bookmark. After that, the next ones arrive by themselves.' };
  const pedirla = (visible) => new Promise((listo) => {
    let reloj;
    const fin = (x) => { dejar(); clearTimeout(reloj); listo(x); }, armar = () => { clearTimeout(reloj); reloj = setTimeout(() => { mandar({ tipo: 'cancelar' }); fin({ error: 'carga' }); }, SIN_AVANCE); };
    const dejar = oir((x) => { if (x.tipo === 'fin') fin(x); else if (x.tipo === 'ocupada') fin({ error: 'ocupada' }); else if (x.tipo === 'avance') { armar(); alAvanzar(`Reading your new classes: ${x.va} of ${x.de}.`); } });
    armar();
    mandar({ tipo: 'buscar', ultima, visible, conocidas: conocidas(lista) });
  });
  let m = await pedirla(false);
  // Si pulsaste el botón y en segundo plano no se pudo, se intenta una vez a la vista: Chrome frena las pestañas ocultas.
  if (forzar && (m.error === 'carga' || m.error === 'sesion')) m = await pedirla(true);
  if (m.error) return { estado: 'error', texto: { sesion: 'I could not see your classes. Check that you are signed in to Preply in this Chrome.', ocupada: 'Another window is already looking for them.', extension: 'The extension changed. Reload Cubun.' }[m.error] ?? 'Preply did not load. Try later.' };
  const r = Array.isArray(m.textos) && m.textos.length ? await guardarSolas(m.textos.filter((t) => typeof t === 'string')) : null;
  if (!m.fallas) localStorage.setItem(MARCA, Date.now());
  if (!r) return { estado: 'nada', texto: m.fallas ? 'Some class reports are not ready yet. I will look again.' : 'There are no new classes.' };
  const suma = (k) => r.informes.reduce((s, i) => s + i[k].length, 0), una = r.informes.length === 1;
  dispatchEvent(new CustomEvent('sincronizado', { detail: { cambios: ['clases', 'palabras'] } }));
  if (r.agregadas.length && await hayGemini()) prepararFichas(r.agregadas).catch(() => {});       // si falla, quedan en Mis palabras para prepararlas
  return { estado: 'traidas', informes: r.informes, texto: `${una ? 'One class arrived' : `${r.informes.length} classes arrived`} from Preply: ${cuantos(suma('errores'), 'correction', 'corrections')}, ${cuantos(r.agregadas.length, 'new word', 'new words')} and ${cuantos(suma('sonidos'), 'pronunciation word', 'pronunciation words')}.` };
}
