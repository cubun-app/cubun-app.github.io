// Único punto por el que la app lee y guarda. En el PC habla con servidor.py; en la web usa el propio navegador (local.js).
import { charlaSana, sanear } from './sano.js';
const EN_CASA = ['127.0.0.1', 'localhost'].includes(location.hostname);
const SIN_SERVIDOR = 'El servidor local no responde. Abre «Iniciar.cmd» en el PC.';
let modo;

/** 'pc' si hay servidor.py detrás; 'web' si son solo archivos. Con el servidor caído nunca pasa a 'web': serían otros datos. */
export function modoActual() {
  if (!EN_CASA) return Promise.resolve('web');
  return modo ??= fetch('api/estado').then((r) => (r.headers.get('Content-Type')?.includes('json') ? 'pc' : 'web')).catch(() => { modo = null; throw new Error(SIN_SERVIDOR); });
}

async function crudo(ruta, cuerpo, opciones = {}) {
  if (await modoActual() === 'web') return (await import('./local.js')).atender(ruta, cuerpo);
  let r;
  try {
    r = await fetch(ruta.replace(/^\//, ''), cuerpo && { method: 'POST', signal: opciones.signal, headers: { 'Content-Type': cuerpo instanceof Blob ? 'audio/wav' : 'application/json', ...opciones.headers }, body: cuerpo instanceof Blob ? cuerpo : JSON.stringify(cuerpo) });
  } catch (e) {
    throw e.name === 'AbortError' ? e : new Error(SIN_SERVIDOR);
  }
  if (r.ok) return r;
  const d = await r.json().catch(() => ({}));
  const e = new Error(d.error === 'No existe' ? 'El servidor es de una versión anterior. Cierra su ventana y abre «Iniciar.cmd» otra vez.' : d.error ?? `Error ${r.status}`);
  e.estado = r.status;
  throw e;
}
export async function pedir(ruta, cuerpo, opciones) { const r = await crudo(ruta, cuerpo, opciones); return r instanceof Response ? r.json() : r; }
export async function pedirAudio(ruta) { const r = await crudo(ruta); return r instanceof Response ? r.blob() : r; }

/** Respuesta de texto que va llegando por trozos. */
export async function* pedirTexto(ruta, cuerpo, opciones) {
  const r = await crudo(ruta, cuerpo, opciones);
  if (!(r instanceof Response)) return;
  const lector = r.body.pipeThrough(new TextDecoderStream()).getReader();
  try { for (;;) { const { done, value } = await lector.read(); if (done) return; if (value) yield value; } } finally { lector.cancel().catch(() => {}); }
}

export const leer = async (nombre) => sanear(nombre, await pedir(`/api/doc/${nombre}`));

/** Lee, cambia y guarda. Si otra ventana guardó antes, repite el cambio sobre los datos nuevos. */
let cola = Promise.resolve();
export function actualizar(nombre, cambio, { avisar = true } = {}) {
  const tarea = cola.then(async () => {
    for (let i = 0; i < 3; i++) {
      const doc = await leer(nombre);
      const resultado = cambio(doc);
      try {
        await pedir(`/api/doc/${nombre}`, doc);
        if (avisar) dispatchEvent(new CustomEvent('guardado', { detail: nombre }));
        return resultado;
      } catch (e) {
        if (e.estado !== 409) throw e;
      }
    }
    throw new Error('No se pudo guardar: hay otra ventana cambiando los mismos datos.');
  });
  cola = tarea.catch(() => {});
  return tarea;
}

export const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
export async function charlas(dias = 90) {
  const d = new Date(Date.now() - dias * 864e5);
  return (await pedir(`/api/charlas?desde=${d.toISOString().slice(0, 10).replaceAll('-', '')}`)).charlas.map((c) => ({ ...c, eventos: charlaSana(c.eventos) })).filter((c) => c.eventos);
}

export const AJUSTES = { nivel: 'B1-B2', silencioMs: 2500, acento: 'en-US', metaMin: 10, sonido: true, metaPuntos: 40, dictado: 'local', temas: ['technology', 'science', 'sports', 'travel', 'culture', 'work', 'dilemmas', 'health'] };
export const ajustes = async () => ({ ...AJUSTES, ...(await leer('ajustes')) });
/** Cada ajuste lleva su hora: al sincronizar gana el más reciente, aunque un dispositivo tenga el reloj adelantado. */
export const ajustar = (clave, valor) => actualizar('ajustes', (d) => {
  const antes = d.horas?.[clave] ?? d.cuando ?? 0;
  d[clave] = valor;
  d.horas = { ...d.horas, [clave]: Math.max(Date.now(), antes + 1) };
  d.cuando = Math.max(d.cuando ?? 0, d.horas[clave]);
});
/** ¿Se puede usar Gemini? Es opcional: solo lo necesitan la charla libre y crear contenido a medida. */
export const hayGemini = async () => { try { return (await pedir('/api/estado')).clave; } catch { return false; } };
