// Camino de la sección Palabras: etapas, puntos, racha, cofres y logros. Funciones puras sobre el documento «camino».
import { horaDe, claveDe, dominada, registrar, sumarDias, toca } from './vocabulario.js';

export const TEMAS = { food: 'Food', people: 'People and family', city: 'City and travel', health: 'Health and body', nature: 'Nature and countryside', work: 'Work and study',
  money: 'Money and shopping', tech: 'Technology', society: 'Society and culture', feelings: 'Character and ideas', actions: 'Actions', describing: 'Describing and linking' };
/** Las palabras que llegan después de armar el camino van en su propio tramo, siempre abierto. */
export const TRAMOS = { N: 'Your new words', A2: 'Basic', B1: 'Intermediate', B2: 'Upper intermediate' };
export const POR_LECCION = 5, POR_ETAPA = 15, META = 40;
export const PRECIO_PROTECTOR = 60, MAX_PROTECTORES = 2;
export const COFRE_CADA = 3;                 // etapas superadas por cofre
const GEMAS_COFRE = 40, GEMAS_MISION = 10;

export const tramoDe = (nivel) => (nivel === 'A1' || nivel === 'A2' ? 'A2' : nivel === 'B1' ? 'B1' : 'B2');
export const vacio = () => ({ etapas: [], sesiones: [], compras: [], protegidos: [], logros: {} });
export const conBase = (doc) => { for (const [k, v] of Object.entries(vacio())) doc[k] ??= v; return doc; };

/** Une tus palabras con ficha y el paquete. Lo que no tiene ficha útil queda fuera del camino. */
export function reunir(palabras, fichas, paquete) {
  const salida = new Map(), extra = new Map(paquete.map((x) => [claveDe(x.texto), x.ficha]));
  for (const p of palabras) {
    const ficha = (Object.hasOwn(fichas, claveDe(p.texto)) ? fichas[claveDe(p.texto)] : null) ?? extra.get(claveDe(p.texto));
    if (ficha?.apta && ficha.ejemplos?.length) salida.set(claveDe(p.texto), { ...p, clave: claveDe(p.texto), ficha, mia: p.preply !== 'paquete' });
  }
  for (const { texto, ficha } of paquete) {
    const clave = claveDe(texto);
    if (!salida.has(clave)) salida.set(clave, { texto, clave, ficha, nivel: 0, proxima: '', usos: 0, ultima: '', mia: false });
  }
  return salida;
}

/** El id de una etapa sale de sus palabras: dos dispositivos que arman la misma etapa le ponen el mismo nombre. */
function firma(t) { let x = 2166136261; for (const l of t) x = Math.imul(x ^ l.codePointAt(0), 16777619) >>> 0; return x.toString(36); }
const trozos = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));

/** Agrega etapas para las palabras que aún no tienen. Nunca mueve ni borra las existentes. Devuelve si hubo cambios. */
export function planear(c, vocab) {
  const puestas = new Set(c.etapas.flatMap((e) => e.claves));
  const libres = [...vocab.values()].filter((p) => !puestas.has(p.clave) && p.preply !== 'learned');
  if (!libres.length) return false;
  const nuevas = [];
  if (c.etapas.length) {
    const claves = libres.map((p) => p.clave), abierta = c.etapas.findLast((e) => e.tramo === 'N');
    if (abierta && abierta.claves.length < POR_ETAPA && !c.sesiones.some((s) => s.etapa === abierta.id)) abierta.claves.push(...claves.splice(0, POR_ETAPA - abierta.claves.length));
    for (const g of trozos(claves, POR_ETAPA)) nuevas.push({ id: '', tramo: 'N', tema: 'mezcla', claves: g });
  } else for (const tramo of ['A2', 'B1', 'B2']) {
    const del = libres.filter((p) => tramoDe(p.ficha.nivel) === tramo).sort((a, b) => b.mia - a.mia);
    const sobras = [];
    const grupos = [];
    for (const tema of Object.keys(TEMAS)) {
      for (const g of trozos(del.filter((p) => p.ficha.tema === tema), POR_ETAPA)) {
        if (g.length >= 8) grupos.push({ tema, claves: g }); else sobras.push(...g);
      }
    }
    for (const g of trozos(sobras, POR_ETAPA)) grupos.push({ tema: 'mezcla', claves: g });
    // Alterna temas para que no salgan tres etapas seguidas de lo mismo.
    const veces = {};
    grupos.map((g) => ({ ...g, vuelta: (veces[g.tema] = (veces[g.tema] ?? 0) + 1) })).sort((a, b) => a.vuelta - b.vuelta)
      .forEach((g) => nuevas.push({ id: '', tramo, tema: g.tema, claves: g.claves.map((p) => p.clave) }));
  }
  let n = c.etapas.reduce((m, e) => Math.max(m, parseInt(e.id.slice(1), 10)), 0);
  for (const e of nuevas) c.etapas.push({ ...e, id: `e${++n}.${firma(e.tramo === 'N' ? e.claves[0] : e.claves.join('|'))}` });
  return true;
}
export const tituloDe = (e, etapas) => {
  const iguales = etapas.filter((x) => x.tema === e.tema && x.tramo === e.tramo);
  return (e.tramo === 'N' ? 'New words' : e.tema === 'mezcla' ? 'Mixed' : TEMAS[e.tema]) + (iguales.length > 1 ? ` ${iguales.indexOf(e) + 1}` : '');
};
/** Reparte las palabras en lecciones parejas de hasta cinco (11 palabras: 4, 4 y 3). */
export function leccionesDe(e) {
  const n = Math.ceil(e.claves.length / POR_LECCION), salida = [];
  for (let i = 0, desde = 0; i < n; i++) { const hasta = Math.round(((i + 1) * e.claves.length) / n); salida.push(e.claves.slice(desde, hasta)); desde = hasta; }
  return salida;
}

/** Estado de cada etapa, leído de las sesiones: rondas por lección (0 a 3), si está superada y si está abierta. Con `vocab`, marca lo que quedó vacío porque quitaste sus palabras. */
export function estado(c, vocab = null) {
  const rondas = new Map(), pasadas = new Set();
  for (const s of c.sesiones) {
    if (s.tipo === 'leccion') { const k = `${s.etapa}/${s.leccion}`; rondas.set(k, Math.max(rondas.get(k) ?? 0, s.ronda)); }
    if (s.tipo === 'prueba' && s.superada) pasadas.add(s.etapa);
  }
  const abierto = {}, vacias = (claves) => !!vocab && !claves.some((k) => vocab.has(k));
  return c.etapas.map((e) => {
    const lecciones = leccionesDe(e).map((claves, i) => ({ claves, rondas: rondas.get(`${e.id}/${i}`) ?? 0, vacia: vacias(claves) }));
    const vacia = vacias(e.claves), superada = pasadas.has(e.id);
    const libre = superada || e.tramo === 'N' || !abierto[e.tramo] || lecciones.some((l) => l.rondas);
    if (!superada && !vacia) abierto[e.tramo] = true;        // la primera sin superar de cada nivel queda abierta; las siguientes esperan
    return { ...e, titulo: tituloDe(e, c.etapas), lecciones, superada, vacia, abierta: libre, estrellas: lecciones.reduce((s, l) => s + (l.vacia ? 0 : l.rondas), 0) };
  });
}
const POCAS = 3;
/** Por dónde seguir: la última etapa tocada si no está superada; luego tus palabras nuevas, si ya son varias; luego la primera abierta de tu nivel. */
export function siguiente(c, nivel, vocab = null) {
  const es = estado(c, vocab).filter((e) => !e.vacia), orden = ['A2', 'B1', 'B2'];
  const ultima = [...c.sesiones].reverse().find((s) => s.etapa)?.etapa;
  const actual = es.find((e) => e.id === ultima);
  // El nivel por el que vas sale de tu última etapa del camino: las de palabras nuevas no tienen nivel.
  const nivelDe = new Map(c.etapas.map((e) => [e.id, e.tramo])), venia = c.sesiones.findLast((s) => s.etapa && (nivelDe.get(s.etapa) ?? 'N') !== 'N');
  const desde = Math.max(0, orden.indexOf(venia ? nivelDe.get(venia.etapa) : nivel === 'B2' ? 'B2' : 'B1')), subida = [...orden.slice(desde), ...orden.slice(0, desde).reverse()];      // al terminar un nivel se sube; lo más fácil queda para el final
  const etapa = (actual && !actual.superada && actual) || es.find((e) => !e.superada && e.tramo === 'N' && e.lecciones.flatMap((l) => l.claves).filter((k) => !vocab || vocab.has(k)).length >= POCAS)
    || subida.map((t) => es.find((e) => !e.superada && e.tramo === t)).find(Boolean) || es.find((e) => !e.superada);
  if (!etapa) return null;
  const i = etapa.lecciones.findIndex((l) => !l.rondas && !l.vacia);
  return { etapa, leccion: i < 0 ? null : i };
}

// Puntos, racha y gemas: siempre se calculan desde las sesiones, para poder unir dos dispositivos sin perder nada.
export const puntosDe = (s) => s.puntos ?? 0;
export const total = (c) => c.sesiones.reduce((s, x) => s + puntosDe(x), 0);
export const delDia = (c, fecha) => c.sesiones.filter((s) => s.fecha === fecha);
export const puntosDia = (c, fecha) => delDia(c, fecha).reduce((s, x) => s + puntosDe(x), 0);
export function semana(c, hoy) { return Array.from({ length: 7 }, (_, i) => { const f = sumarDias(hoy, i - 6); return { fecha: f, puntos: puntosDia(c, f) }; }); }

export function racha(c, hoy) {
  const activos = new Set(c.sesiones.map((s) => s.fecha)), protegidos = new Set(c.protegidos);
  let f = activos.has(hoy) ? hoy : sumarDias(hoy, -1), n = 0;
  while (activos.has(f) || protegidos.has(f)) { n += activos.has(f); f = sumarDias(f, -1); }
  return n;
}
/** Un día protegido en un dispositivo que sí practicaste en otro no gasta el protector. */
export const protectores = (c) => { const con = new Set(c.sesiones.map((s) => s.fecha)); return c.compras.filter((x) => x.que === 'protector').length - new Set(c.protegidos.filter((f) => !con.has(f))).size; };
/** Si faltaste uno o dos días y tienes protectores, cubren el hueco. Devuelve si cambió algo. */
export function proteger(c, hoy) {
  const dias = [...c.sesiones.map((s) => s.fecha), ...c.protegidos].sort();
  if (!dias.length) return false;
  const huecos = [];
  for (let f = sumarDias(dias.at(-1), 1); f < hoy && huecos.length <= MAX_PROTECTORES; f = sumarDias(f, 1)) huecos.push(f);
  if (!huecos.length || huecos.length > protectores(c)) return false;
  c.protegidos.push(...huecos);
  return true;
}

export function misiones(c, fecha) {
  const de = delDia(c, fecha), n = [...fecha.replaceAll('-', '')].reduce((s, x) => s * 7 + +x, 0);
  const todas = [
    ['Finish 2 word lessons', de.filter((s) => s.tipo === 'leccion').length, 2], ['Get 60 points', puntosDia(c, fecha), 60],
    ['Get 8 right in a row', Math.max(0, ...de.map((s) => s.mejor ?? 0)), 8], ['Finish a practice with no mistakes', de.filter((s) => s.perfecta).length, 1],
    ['Finish 3 activities', de.length, 3], ['Practice 12 words', new Set(de.flatMap((s) => s.palabras ?? [])).size, 12],
  ];
  return [0, 1, 2].map((i) => todas[(n + i * (n % 2 ? 1 : 5)) % 6]).map(([texto, va, meta]) => ({ texto, va: Math.min(va, meta), meta, lista: va >= meta }));
}
export const cofres = (c) => {
  const ganados = Math.floor(new Set(c.sesiones.filter((s) => s.tipo === 'prueba' && s.superada).map((s) => s.etapa)).size / COFRE_CADA);
  return { ganados, porAbrir: ganados - c.compras.filter((x) => x.que === 'cofre').length };
};
export function gemas(c) {
  const dias = [...new Set(c.sesiones.map((s) => s.fecha))];
  const porMision = dias.reduce((s, f) => s + misiones(c, f).filter((m) => m.lista).length, 0) * GEMAS_MISION;
  return porMision + c.compras.reduce((s, x) => s + (x.que === 'cofre' ? GEMAS_COFRE : -PRECIO_PROTECTOR), 0);
}
export function comprar(c, que, id, fecha) {
  if (c.compras.some((x) => x.id === id)) return;
  if (que === 'protector' && (gemas(c) < PRECIO_PROTECTOR || protectores(c) >= MAX_PROTECTORES)) throw new Error(protectores(c) >= MAX_PROTECTORES ? 'You already have two streak freezes.' : `You need ${PRECIO_PROTECTOR - gemas(c)} more gems.`);
  if (que === 'cofre' && cofres(c).porAbrir < 1) throw new Error('There are no chests to open.');
  // El cofre lleva su número: abrirlo en dos dispositivos cuenta una sola vez.
  c.compras.push({ id: que === 'cofre' ? `cofre-${c.compras.filter((x) => x.que === 'cofre').length + 1}` : id, que, fecha });
}

export function logros(c, vocab, hoy) {
  const sup = estado(c).filter((e) => e.superada).length, dom = [...vocab.values()].filter((p) => dominada(p) && p.usos > 0).length;
  const vistas = new Set(c.sesiones.flatMap((s) => s.palabras ?? [])).size, r = racha(c, hoy);
  const L = (id, nombre, texto, va, meta) => ({ id, nombre, texto, va: Math.min(va, meta), meta, listo: va >= meta || !!c.logros[id] });
  return [
    L('inicio', 'First step', 'Finish your first word lesson', c.sesiones.filter((s) => s.tipo === 'leccion').length, 1),
    L('racha3', 'Three days', 'Practice 3 days in a row', r, 3), L('racha7', 'Full week', 'Practice 7 days in a row', r, 7), L('racha30', 'One month', 'Practice 30 days in a row', r, 30),
    L('vistas50', 'Fifty', 'Practice 50 different words', vistas, 50), L('vistas200', 'Two hundred', 'Practice 200 different words', vistas, 200),
    L('perfecta5', 'No mistakes', 'Finish 5 practices with no mistakes', c.sesiones.filter((s) => s.perfecta).length, 5), L('seguidas15', 'On a roll', 'Get 15 right in a row', Math.max(0, ...c.sesiones.map((s) => s.mejor ?? 0)), 15),
    L('etapa1', 'First stage', 'Pass one test', sup, 1), L('etapa10', 'Ten stages', 'Pass 10 tests', sup, 10),
    L('dom25', 'Strong memory', 'Master 25 words', dom, 25), L('puntos1000', 'A thousand points', 'Get 1,000 points', total(c), 1000),
  ];
}

export function puntuar(tipo, { bien, calificados, mejor, superada, perfecta }) {
  const base = { leccion: 10, repaso: 10, frases: 10, vocabulario: 10, prueba: superada ? 20 : 0, rapida: 0 }[tipo];
  return base + bien + (perfecta && calificados >= 8 ? 5 : 0) + (mejor >= 10 ? 5 : 0);
}
/** Guarda una práctica terminada. Repetir la llamada con el mismo id no la duplica. */
export function anotar(c, sesion, vocab, hoy) {
  if (!c.sesiones.some((s) => s.id === sesion.id)) c.sesiones.push(sesion);
  for (const l of logros(c, vocab, hoy)) if (l.listo) c.logros[l.id] ??= hoy;
}
/** Avance de cada palabra. Un acierto solo cuenta si es nueva o si tocaba repasarla: repetir lecciones no la da por dominada. */
export function aplicar(doc, resultados, vocab, hoy, sesionId) {
  for (const { clave, bien } of resultados) {
    let p = doc.palabras.find((x) => claveDe(x.texto) === clave);
    if (p?.sesion === sesionId) continue;
    if (!p) {
      const v = vocab.get(clave);
      if (!v) continue;
      doc.palabras.push(p = { texto: v.texto, preply: 'paquete', nivel: 0, proxima: '', usos: 0, ultima: '', agregada: horaDe(doc.borradas, clave) });      // si la habías quitado, practicarla la recupera
    }
    if (!bien || !p.proxima || toca(p, hoy)) registrar(p, bien, hoy);
    p.sesion = sesionId;
  }
}
export const porRepasar = (vocab, hoy) => [...vocab.values()].filter((p) => toca(p, hoy)).sort((a, b) => a.proxima.localeCompare(b.proxima));
