// Pasa voz a texto dentro del navegador con Whisper base en inglés. Corre aparte para no congelar la pantalla. El audio no sale del dispositivo.
// Usa el motor de solo procesador y un hilo: en iPhone la variante con tarjeta gráfica agota la memoria.
import * as ort from '../dictado/motor.js';

const CACHE = 'dictado-1', BASE = new URL('../dictado/', import.meta.url).href;
const PESOS = { 'motor.wasm': 14846, 'oido.onnx': 20129, 'texto.onnx': 53693, 'vocabulario.json': 999 };          // KB, para mostrar el avance de la descarga
const TOTAL = Object.values(PESOS).reduce((a, b) => a + b);
const CAPAS = 6, CABEZAS = 8, ANCHO = 64, MAXIMO = 1500, SALTO = 160, VENTANA = 400, MELES = 80;
const INICIO = 50257, SIN_TIEMPOS = 50362, FIN = 50256;
let listo, bajado = 0;

/** Lee un archivo de la copia guardada o lo descarga una sola vez. */
async function archivo(nombre) {
  const url = BASE + nombre, c = await caches.open(CACHE).catch(() => null);
  const ya = await c?.match(url);
  if (ya) { bajado += PESOS[nombre] * 1000; return ya.arrayBuffer(); }
  const r = await fetch(url);
  if (!r.ok) throw new Error('descarga');
  const partes = [], lector = r.body.getReader();
  for (let x; !(x = await lector.read()).done;) { partes.push(x.value); bajado += x.value.length; postMessage({ avance: Math.min(99, Math.round(bajado / (TOTAL * 10))) }); }
  const b = new Blob(partes);
  await c?.put(url, new Response(b)).catch(() => {});          // sin espacio, funciona igual y la próxima vez se descarga otra vez
  return b.arrayBuffer();
}
async function preparar() {
  bajado = 0;
  ort.env.logLevel = 'error';
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = await archivo('motor.wasm');
  const opciones = { executionProviders: ['wasm'], enableMemPattern: false, logSeverityLevel: 3 };
  const crear = async (n) => ort.InferenceSession.create(new Uint8Array(await archivo(n)), opciones);
  // De a uno: así nunca hay dos copias grandes en memoria a la vez.
  const oido = await crear('oido.onnx'), texto = await crear('texto.onnx');
  const vocab = JSON.parse(new TextDecoder().decode(await archivo('vocabulario.json')));
  return { oido, texto, piezas: Object.entries(vocab).reduce((a, [t, i]) => { a[i] = t; return a; }, []) };
}

// Espectrograma igual al que espera Whisper: ventana de Hann, 80 bandas de mel y escala logarítmica.
const aMel = (f) => (f < 1000 ? f / (200 / 3) : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27));
const aHz = (m) => (m < 15 ? m * (200 / 3) : 1000 * Math.exp((m - 15) * (Math.log(6.4) / 27)));
const MITAD = VENTANA / 2 + 1;
const HANN = Float32Array.from({ length: VENTANA }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / VENTANA));
const COS = Float32Array.from({ length: VENTANA }, (_, i) => Math.cos((2 * Math.PI * i) / VENTANA)), SEN = Float32Array.from({ length: VENTANA }, (_, i) => Math.sin((2 * Math.PI * i) / VENTANA));
const FILTROS = (() => {
  const p = Array.from({ length: MELES + 2 }, (_, i) => aHz((aMel(8000) * i) / (MELES + 1)));
  return Array.from({ length: MELES }, (_, m) => {
    const f = [];
    for (let k = 0; k < MITAD; k++) { const hz = k * 40, v = Math.max(0, Math.min((hz - p[m]) / (p[m + 1] - p[m]), (p[m + 2] - hz) / (p[m + 2] - p[m + 1]))) * (2 / (p[m + 2] - p[m])); if (v) f.push([k, v]); }
    return f;
  });
})();
export function espectro(pcm, CUADROS) {
  const n = Math.min(pcm.length, CUADROS * SALTO), hay = Math.min(CUADROS, Math.ceil((n + VENTANA) / SALTO)), salida = new Float32Array(MELES * CUADROS).fill(-10);
  const x = new Float32Array(VENTANA), pot = new Float32Array(MITAD);
  let alto = -10;
  for (let t = 0; t < hay; t++) {
    for (let i = 0; i < VENTANA; i++) { const j = Math.abs(t * SALTO + i - VENTANA / 2); x[i] = (j < n ? pcm[j] : 0) * HANN[i]; }
    for (let k = 0; k < MITAD; k++) {
      let re = 0, im = 0;
      for (let i = 0, a = 0; i < VENTANA; i++) { re += x[i] * COS[a]; im += x[i] * SEN[a]; a += k; if (a >= VENTANA) a -= VENTANA; }
      pot[k] = re * re + im * im;
    }
    for (let m = 0; m < MELES; m++) { let s = 0; for (const [k, v] of FILTROS[m]) s += pot[k] * v; const l = Math.log10(Math.max(1e-10, s)); salida[m * CUADROS + t] = l; if (l > alto) alto = l; }
  }
  for (let i = 0; i < salida.length; i++) salida[i] = (Math.max(salida[i], alto - 8) + 4) / 4;
  return salida;
}

// Whisper siempre mira 30 segundos. Con una respuesta corta se le recorta el silencio del final: tarda mucho menos.
const posiciones = (n) => { const p = new Float32Array(n * 512); for (let t = 0; t < n; t++) for (let k = 0; k < 256; k++) { const w = Math.exp((-Math.log(10000) / 255) * k); p[t * 512 + k] = Math.sin(t * w); p[t * 512 + 256 + k] = Math.cos(t * w); } return p; };

// Los modelos GPT-2 escriben cada byte con un carácter visible: esto lo deshace.
const BYTES = (() => {
  const m = new Map();
  let n = 0;
  for (let b = 0; b < 256; b++) m.set(String.fromCharCode((b >= 33 && b <= 126) || (b >= 161 && b <= 172) || b >= 174 ? b : 256 + n++), b);
  return m;
})();
const aTexto = (ids, piezas) => new TextDecoder().decode(Uint8Array.from(ids.flatMap((i) => [...(piezas[i] ?? '')].map((c) => BYTES.get(c) ?? 32)))).trim();

/** A veces el modelo repite la frase entera: «I ran. I ran.» queda en «I ran.». */
const sinEco = (t) => { const w = t.split(' '), m = w.length / 2; return m >= 4 && Number.isInteger(m) && w.slice(0, m).join(' ') === w.slice(m).join(' ') ? w.slice(0, m).join(' ') : t; };

const enteros = (xs) => new ort.Tensor('int64', BigInt64Array.from(xs, BigInt), [1, xs.length]);
// Entre pasos deja entrar mensajes: así un intento que ya no sirve se suelta a la mitad y no demora al siguiente.
const canal = new MessageChannel(), anulados = new Set();
let seguir;
canal.port1.onmessage = () => seguir();
async function respiro(id) { await new Promise((r) => { seguir = r; canal.port2.postMessage(0); }); if (anulados.has(id)) throw new Error('anulado'); }
async function transcribir(id, pcm) {
  const { oido, texto, piezas } = await (listo ??= preparar().catch((e) => { listo = null; throw e; }));
  const n = Math.min(MAXIMO, Math.max(600, Math.ceil(pcm.length / 320) + 100));
  const { last_hidden_state: voz } = await oido.run({ input_features: new ort.Tensor('float32', espectro(pcm, n * 2), [1, MELES, n * 2]), 'embed_positions.weight': new ort.Tensor('float32', posiciones(n), [n, 512]) });
  await respiro(id);
  const cache = {}, dichas = [], tope = Math.min(200, 12 + Math.ceil((pcm.length / 16000) * 7));          // nadie dice más de siete piezas por segundo: evita que se quede repitiendo
  for (let i = 0; i < CAPAS; i++) for (const a of ['decoder', 'encoder']) for (const b of ['key', 'value']) cache[`past_key_values.${i}.${a}.${b}`] = new ort.Tensor('float32', new Float32Array(0), [1, CABEZAS, 0, ANCHO]);
  let entrada = [INICIO, SIN_TIEMPOS];
  while (dichas.length < tope) {
    const primera = !dichas.length;
    const r = await texto.run({ input_ids: enteros(entrada), encoder_hidden_states: voz, use_cache_branch: new ort.Tensor('bool', [!primera], [1]), ...cache });
    const [, largo, ancho] = r.logits.dims, d = r.logits.data, desde = (largo - 1) * ancho;
    let mejor = FIN, v = -Infinity;
    for (let i = 0; i <= FIN; i++) if (d[desde + i] > v && !(primera && (i === 220 || i === FIN))) { v = d[desde + i]; mejor = i; }
    r.logits.dispose?.();
    if (mejor === FIN) { for (const [k, t] of Object.entries(r)) if (k !== 'logits') t.dispose?.(); break; }
    for (const k of Object.keys(cache)) {
      const nuevo = r[k.replace('past_key_values', 'present')];
      if (!primera && k.includes('encoder')) { nuevo.dispose?.(); continue; }          // lo que oyó no cambia entre palabras
      cache[k].dispose?.();
      cache[k] = nuevo;
    }
    dichas.push(mejor);
    if (dichas.length % 4 === 0) await respiro(id);
    entrada = [mejor];
  }
  for (const t of Object.values(cache)) t.dispose?.();
  voz.dispose?.();
  return sinEco(aTexto(dichas, piezas).replace(/[[(][^\])]*[\])]/g, '').replace(/\s+/g, ' ').trim());          // «[BLANK_AUDIO]», «(music)»
}

let fila = Promise.resolve();          // de a uno: el procesador del teléfono no da para dos
onmessage = ({ data: { id, pcm, preparar: solo, anular } }) => {
  if (anular) { anulados.add(anular); return; }
  fila = fila.then(async () => {
    if (anulados.delete(id)) { postMessage({ id, error: 'anulado' }); return; }
    const desde = performance.now();
    try {
      if (solo) { await (listo ??= preparar().catch((e) => { listo = null; throw e; })); postMessage({ id, ok: true }); } else postMessage({ id, texto: await transcribir(id, pcm), ms: Math.round(performance.now() - desde) });
    } catch (e) { postMessage({ id, error: e.message }); } finally { anulados.delete(id); }
  });
};
