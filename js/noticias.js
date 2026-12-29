// Seis noticias al día, de temas distintos. Las crea el PC una sola vez y llegan al celular por la sincronización.
import { actualizar, ajustes, leer, modoActual, pedir } from './almacen.js';
import { hoyLocal, sumarDias } from './vocabulario.js';

export const CATEGORIAS = { tecnologia: 'Technology', ciencia: 'Science', salud: 'Health', mundo: 'The world', cultura: 'Culture', planeta: 'Planet', espacio: 'Space', animales: 'Nature' };
const PAUSA = globalThis.cubunPausa ?? 25e3;          // las pruebas la acortan
export const POR_DIA = 6, DIAS = 7, FORMATO = 3;
/** Las de un formato anterior sin leer se vuelven a hacer; las leídas se quedan como están. */
const alDia = (x) => x.nota !== null || (x.v ?? 1) >= FORMATO;

const REPUESTO = ['espacio', 'animales'];          // solo entran si alguno de los seis temas principales no da
/** El orden en que se intentan hoy: los principales empiezan en un punto distinto cada día; los de repuesto, al final. */
export function orden(fecha) {
  const c = Object.keys(CATEGORIAS).filter((k) => !REPUESTO.includes(k)), i = Math.floor(Date.parse(`${fecha}T12:00:00Z`) / 864e5) % c.length;
  return [...c.slice(i), ...c.slice(0, i), ...REPUESTO];
}
export const todas = async () => (await leer('noticias')).lista ?? [];
/** Las del día; con las seis completas ya no se muestran las que quedaron en un formato anterior. */
export const deDia = (lista, fecha) => {
  const todas = lista.filter((x) => x.fecha === fecha), buenas = todas.filter(alDia);
  return buenas.length >= POR_DIA ? buenas : todas;
};

let enCurso = null;
export let fallo = '';
export const buscando = () => !!enCurso;
const avisar = () => dispatchEvent(new CustomEvent('noticias'));

/** Completa las de hoy. Se llama al abrir la app en el PC; en el celular no hace nada. */
export function asegurarHoy({ pedida = false } = {}) {
  return enCurso ??= (async () => {
    fallo = '';
    if (await modoActual() !== 'pc') return;
    if (!pedida && !(await pedir('/api/estado')).noticias) return;
    const hoy = hoyLocal(), aj = await ajustes();
    const temas = orden(hoy);
    // Google falla por momentos: si al terminar la vuelta faltan, se da hasta dos vueltas más tras una pausa.
    for (const [vuelta, categoria] of [0, 1, 2].flatMap((v) => temas.map((c) => [v, c]))) {
      if (vuelta && categoria === temas[0]) await new Promise((r) => setTimeout(r, PAUSA));
      const lista = await todas(), hechas = deDia(lista, hoy).filter(alDia);
      if (hechas.length >= POR_DIA) return;
      if (hechas.some((x) => x.categoria === categoria)) continue;
      avisar();
      let n;
      try { n = await pedir('/api/noticia', { categoria, nivel: aj.nivel, excluir: lista.map((x) => x.url) }); } catch (e) {
        fallo = e.message;
        if (e.estado === 502) continue;          // ese tema no dio; se prueba el siguiente
        return;                                  // sin clave, sin cupo o sin servidor: no insistir
      }
      await actualizar('noticias', (doc) => {
        const ya = doc.lista ?? [], id = `${hoy}-${categoria}`;
        if (!ya.some((x) => x.id === id && alDia(x))) doc.lista = [{ ...n, id, fecha: hoy, nota: null }, ...ya.filter((x) => x.id !== id)].filter((x) => x.fecha > sumarDias(hoy, -DIAS));
      });
      fallo = '';
      avisar();
    }
  })().catch((e) => { fallo = e.message; }).finally(() => { enCurso = null; avisar(); });
}
export const calificar = (id, nota) => actualizar('noticias', (doc) => { const x = doc.lista?.find((y) => y.id === id); if (x) x.nota = Math.max(nota, x.nota ?? 0); });
// Un punto no siempre termina la frase: «U.S.», «Dr.», iniciales.
const ABREVIATURA = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Sen|Rep|Gen|Gov|Lt|Sgt|Mt|vs|No|Inc|Ltd|Co|Jr|Sr)|\b[A-Z](?:\.[A-Z])*)\.$/;
function oraciones(texto) {
  const salida = [];
  for (const t of texto.split(/(?<=[.!?]["”’]?)\s+(?=["“‘]?[A-Z0-9])/)) {
    if (salida.length && ABREVIATURA.test(salida.at(-1))) salida[salida.length - 1] += ` ${t}`; else salida.push(t);
  }
  return salida;
}
/** Párrafos cortos para leer: los del texto y, si alguno es largo, partido entre frases (hasta 3 frases o unas 60 palabras). */
export function parrafos(texto) {
  return texto.split(/\n+/).filter((p) => p.trim()).flatMap((p) => {
    const grupos = [];
    let n = 0;
    for (const o of oraciones(p.trim())) {
      const largo = o.split(/\s+/).length, ultimo = grupos.at(-1);
      if (ultimo && ultimo.length < 3 && n + largo <= 60) { ultimo.push(o); n += largo; } else { grupos.push([o]); n = largo; }
    }
    // una frase suelta al final se junta con el párrafo anterior
    if (grupos.length > 1 && grupos.at(-1).length === 1 && grupos.at(-2).length < 3) grupos.at(-2).push(...grupos.pop());
    return grupos.map((g) => g.join(' '));
  });
}
/** El párrafo partido en trozos: texto suelto y las expresiones a resaltar (cada una, la primera vez que sale). */
export function trozos(parrafo, pendientes) {
  let partes = [parrafo];
  for (const r of [...pendientes]) {
    const patron = new RegExp(`(?<![\\p{L}\\p{N}'’-])${r.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}'’-])`, 'iu');
    for (let i = 0; i < partes.length; i++) {
      const m = typeof partes[i] === 'string' && patron.exec(partes[i]);
      if (!m) continue;
      partes.splice(i, 1, partes[i].slice(0, m.index), { ...r, texto: m[0] }, partes[i].slice(m.index + m[0].length));
      pendientes.delete(r);
      break;
    }
  }
  return partes.filter(Boolean);
}
export const minutos = (x) => Math.max(1, Math.round(x.text.split(/\s+/).length / 110));
