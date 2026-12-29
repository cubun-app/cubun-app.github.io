// El dictado que corre dentro del teléfono (js/oido-worker.js). En iPhone el del navegador se queda mudo después de oír al asistente (bugs.webkit.org 321436).
export const MB_DICTADO = 90;
const ARCHIVOS = ['motor.wasm', 'oido.onnx', 'texto.onnx', 'vocabulario.json'], CACHE = 'dictado-1';
const MARCA = 'dictado-cargando', TASA = 16000, TOPE = 28 * TASA;          // el modelo oye 30 segundos por vez
let obrero, listo = false, cargando = null, n = 0, alAvance = () => {};
const pedidos = new Map();

// Si el teléfono se queda sin memoria, Safari recarga la página sin avisar. Esta marca sobrevive y evita repetirlo en cada charla.
const marcar = (si) => { try { if (si) localStorage.setItem(MARCA, '1'); else localStorage.removeItem(MARCA); } catch { /* sin almacenamiento, solo se pierde el aviso */ } };
let seCerro = false;
try { seCerro = !!localStorage.getItem(MARCA); } catch { /* igual que arriba */ }
marcar(false);
addEventListener('pagehide', () => marcar(false));
document.addEventListener('visibilitychange', () => { if (document.hidden) marcar(false); });

/** 'listo' si ya está guardado aquí, 'falta' si hay que descargarlo, 'fallo' si la última vez se cerró la app al usarlo. */
export async function estadoOido() {
  if (listo) return 'listo';
  if (seCerro) return 'fallo';
  try {
    const c = await caches.open(CACHE), hay = await Promise.all(ARCHIVOS.map((a) => c.match(new URL(`dictado/${a}`, document.baseURI).href)));
    return hay.every(Boolean) ? 'listo' : 'falta';
  } catch { return 'falta'; }
}
export const oidoCargado = () => listo;

function caer(mensaje) {
  obrero?.terminate();
  obrero = null;
  listo = false;
  marcar(false);
  for (const p of pedidos.values()) p.no(new Error(mensaje));
  pedidos.clear();
}
function pedir(datos, traspaso = []) {
  if (!obrero) {
    obrero = new Worker('js/oido-worker.js', { type: 'module' });
    obrero.onerror = () => caer('El dictado del teléfono se detuvo.');
    obrero.onmessage = ({ data }) => {
      if (data.avance) { alAvance(data.avance); return; }
      const p = pedidos.get(data.id);
      pedidos.delete(data.id);
      if (data.error) p?.no(new Error(data.error)); else p?.si(data);
    };
  }
  const id = ++n;
  return Object.assign(new Promise((si, no) => { pedidos.set(id, { si, no }); obrero.postMessage({ id, ...datos }, traspaso); }), { id });
}

/** Lo descarga la primera vez y lo deja cargado. avance recibe el porcentaje. */
export function cargarOido(avance) {
  if (avance) alAvance = avance;
  if (listo) return Promise.resolve();
  return cargando ??= (async () => {
    seCerro = false;
    navigator.storage?.persist?.().catch(() => {});
    marcar(true);
    try { await pedir({ preparar: true }); listo = true; } catch (e) {
      caer(e.message);
      throw new Error(e.message === 'descarga' || !navigator.onLine ? 'No se pudo descargar. Revisa tu conexión e inténtalo otra vez.' : 'El dictado no pudo arrancar en este teléfono.');
    } finally { cargando = null; alAvance = () => {}; }
  })();
}

/** Corta un audio largo en el momento más callado de los últimos seis segundos de cada tramo. */
export function trozos(pcm) {
  const salida = [];
  let i = 0;
  while (pcm.length - i > TOPE) {
    let corte = i + TOPE, menor = Infinity;
    for (let j = i + TOPE - 6 * TASA; j < i + TOPE; j += 1600) {
      let s = 0;
      for (let k = 0; k < 1600; k++) s += pcm[j + k] ** 2;
      if (s < menor) { menor = s; corte = j + 800; }
    }
    salida.push(pcm.slice(i, corte));
    i = corte;
  }
  salida.push(pcm.slice(i));
  return salida;
}
/** bloques: PCM de 16 bits a 16 kHz. Devuelve el texto de cada trozo, en orden. */
export async function transcribir(bloques, signal) {
  await cargarOido();
  const total = bloques.reduce((s, b) => s + b.byteLength / 2, 0), pcm = new Float32Array(total);
  let i = 0;
  for (const b of bloques) for (const x of new Int16Array(b)) pcm[i++] = x / 32768;
  signal?.throwIfAborted();
  const partes = trozos(pcm).map((x) => pedir({ pcm: x }, [x.buffer]));
  signal?.addEventListener('abort', () => { for (const p of partes) obrero?.postMessage({ anular: p.id }); }, { once: true });
  const r = await Promise.all(partes);
  marcar(false);
  return r.map((x) => x.texto);
}
