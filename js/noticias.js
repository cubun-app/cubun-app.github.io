// Cuatro noticias al día, de temas distintos. Las crea el PC una sola vez y llegan al celular por la sincronización.
import { actualizar, ajustes, leer, modoActual, pedir } from './almacen.js';
import { hoyLocal, sumarDias } from './vocabulario.js';

export const CATEGORIAS = { tecnologia: 'Technology', ciencia: 'Science', salud: 'Health', mundo: 'The world', cultura: 'Culture', planeta: 'Planet' };
export const POR_DIA = 4, DIAS = 7;

/** El orden en que se intentan hoy: empieza en un punto distinto cada día; las dos últimas son de repuesto. */
export function orden(fecha) {
  const c = Object.keys(CATEGORIAS), i = Math.floor(Date.parse(`${fecha}T12:00:00Z`) / 864e5) % c.length;
  return [...c.slice(i), ...c.slice(0, i)];
}
export const todas = async () => (await leer('noticias')).lista ?? [];
export const deDia = (lista, fecha) => lista.filter((x) => x.fecha === fecha);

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
    for (const categoria of orden(hoy)) {
      const lista = await todas(), hechas = deDia(lista, hoy);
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
        if (!ya.some((x) => x.id === id)) doc.lista = [{ ...n, id, fecha: hoy, nota: null }, ...ya].filter((x) => x.fecha > sumarDias(hoy, -DIAS));
      });
      fallo = '';
      avisar();
    }
  })().catch((e) => { fallo = e.message; }).finally(() => { enCurso = null; avisar(); });
}
export const calificar = (id, nota) => actualizar('noticias', (doc) => { const x = doc.lista?.find((y) => y.id === id); if (x) x.nota = Math.max(nota, x.nota ?? 0); });
export const minutos = (x) => Math.max(1, Math.round(x.text.split(/\s+/).length / 110));
