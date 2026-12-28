import * as almacen from './almacen.js';

export const DIAS = [1, 3, 7, 14, 30];     // espera tras cada acierto
export const DOMINADA = DIAS.length;

export const hoyLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function sumarDias(fecha, n) {
  const [a, m, d] = fecha.split('-').map(Number);
  return hoyLocal(new Date(a, m - 1, d + n));
}

export const limpiar = (t) => String(t).replace(/[\u2018\u2019]/g, "'").replace(/["\u201c\u201d<>{}`]/g, '').replace(/\s+/g, ' ').trim();
export const claveDe = (t) => limpiar(t).toLowerCase();

const DE_LA_PAGINA = /^(my vocabulary|ready to practice.*|up next.*|learned.*|keep your progress going|choose an exercise.*|flashcards|quizzes|crosswords|words practiced|add new words|mark as learned|added from .*|noun|verb|adjective|adverb|phrase|phrasal verb|idiom|expression|[abc][12]|\d+)$/i;

/** Acepta lo que copia el marcador, una lista (una palabra por línea) o la página de Preply copiada entera. */
export function interpretar(texto) {
  const lineas = String(texto).split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const marcador = lineas[0]?.startsWith('ENGLISH-COACH');
  const vistas = new Map();
  for (const l of marcador ? lineas.slice(1) : lineas) {
    let [preply, t] = marcador ? l.split('\t') : ['ready', l];
    t = limpiar(t ?? '');
    if (!t || t.length > 80 || !/[a-z]/i.test(t) || (!marcador && (DE_LA_PAGINA.test(t) || /[a-z]\.$/.test(t)))) continue;
    const [en, es] = marcador ? [t] : t.split(/\s+[=:]\s+|\s+[–—-]\s+/).map((x) => x.trim());       // «house = casa»
    if (!vistas.has(claveDe(en))) vistas.set(claveDe(en), { texto: en, preply, ...(es && { es }) });
  }
  return [...vistas.values()];
}

/** Hora en que se agrega una palabra: siempre después de la última vez que la quitaste. */
export const horaDe = (borradas, k) => Math.max(Date.now(), borradas && Object.hasOwn(borradas, k) ? borradas[k] + 1 : 0);
/** Agrega las nuevas y conserva el progreso de las que ya estaban. */
export function combinar(actuales, nuevas, borradas = {}) {
  const mapa = new Map(actuales.map((p) => [claveDe(p.texto), p]));
  let agregadas = 0;
  for (const { texto, preply, es } of nuevas) {
    const ya = mapa.get(claveDe(texto));
    if (ya) { if (['ready', 'next', 'learned'].includes(preply)) ya.preply = preply; }   // el canvas no pisa el estado de Preply
    else { mapa.set(claveDe(texto), { texto, preply, nivel: 0, proxima: '', usos: 0, ultima: '', ...(es && { es }), agregada: horaDe(borradas, claveDe(texto)) }); agregadas++; }
  }
  return { palabras: [...mapa.values()], agregadas, repetidas: nuevas.length - agregadas };
}

export const dominada = (p) => p.preply === 'learned' || p.nivel >= DOMINADA;
export const toca = (p, hoy) => !dominada(p) && p.proxima && p.proxima <= hoy;

const mezclar = (xs, azar) => xs.map((x) => [azar(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** Primero las que toca repasar (hasta 5) y luego nuevas; evita parejas como filter / filters. */
export function elegir(palabras, hoy, n = 8, azar = Math.random) {
  const repaso = mezclar(palabras.filter((p) => toca(p, hoy)), azar).sort((a, b) => a.proxima.localeCompare(b.proxima));
  const nuevas = mezclar(palabras.filter((p) => !dominada(p) && !p.proxima), azar);
  const salida = [];
  for (const p of [...repaso.slice(0, 5), ...nuevas, ...repaso.slice(5)]) {
    if (salida.length === n) break;
    const c = claveDe(p.texto);
    if (!salida.some((q) => { const d = claveDe(q.texto); return c.startsWith(d) || d.startsWith(c); })) salida.push(p);
  }
  return salida;
}

/** Acierto: sube un nivel, máximo una vez al día. Fallo: vuelve al inicio y se repasa mañana. */
export function registrar(p, bien, hoy) {
  p.usos++;
  if (!bien) { p.nivel = 0; p.proxima = sumarDias(hoy, 1); }
  else if (p.ultima !== hoy) { p.proxima = sumarDias(hoy, DIAS[Math.min(p.nivel, DIAS.length - 1)]); p.nivel++; }
  p.ultima = hoy;
  return p;
}

export const leer = () => almacen.leer('palabras');
export const actualizar = (cambio) => almacen.actualizar('palabras', cambio);
