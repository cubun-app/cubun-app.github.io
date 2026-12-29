// Une dos copias del mismo documento (este dispositivo y el repositorio). Funciones puras.
// Da igual el orden y cuántas veces se repita: el resultado es el mismo y no se pierde lo hecho en ningún lado.
import { sanear } from './sano.js';
import { claveDe, hoyLocal, sumarDias } from './vocabulario.js';

const orden = (v) => (Array.isArray(v) ? v.map(orden) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, orden(v[k])])) : v);
const texto = (v) => JSON.stringify(orden(v));
const mayor = (a, b) => (texto(a) >= texto(b) ? a : b);          // desempate fijo cuando nada más distingue
const maximo = (a, b) => (a === undefined || a === null ? b : b === undefined || b === null ? a : a > b ? a : b);
const lista = (x) => (Array.isArray(x) ? x : []);
const union = (a, b) => [...new Set([...lista(a), ...lista(b)])];

function porClave(a, b, clave, unir) {
  const m = new Map(lista(a).map((x) => [clave(x), x]));
  for (const y of lista(b)) { const k = clave(y); m.set(k, m.has(k) ? unir(m.get(k), y) : y); }
  return [...m.values()];
}
const objetos = (a = {}, b = {}, unir) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, !Object.hasOwn(a, k) ? b[k] : !Object.hasOwn(b, k) ? a[k] : unir(a[k], b[k])]));
function avance(a, b) {
  const x = { ...mayor(a, b), nota: maximo(a.nota, b.nota) ?? null };
  for (const k of ['hecha', 'veces', 'repasada']) { const v = maximo(a[k], b[k]); if (v !== undefined) x[k] = v; }
  const u = a.hecha === b.hecha ? maximo(a.ultima, b.ultima) : ((a.hecha ?? '') > (b.hecha ?? '') ? a : b).ultima;       // la nota más reciente decide cuándo vuelve
  if (u !== undefined) x.ultima = u; else delete x.ultima;
  return x;
}

/** Gana la práctica más reciente; el mismo día, la que más se usó. «Aprendida en Preply» no se pierde. */
function palabra(a, b) {
  const tope = sumarDias(hoyLocal(), 1);             // una fecha futura viene de un reloj mal puesto: no gana
  const nota = (p) => [(p.ultima ?? '') > tope ? '' : p.ultima ?? '', p.usos ?? 0, p.nivel ?? 0];
  const [x, y] = [nota(a), nota(b)], i = x.findIndex((v, k) => v !== y[k]);
  const g = i < 0 ? mayor(a, b) : x[i] > y[i] ? a : b;
  const agregada = Math.max(a.agregada ?? 0, b.agregada ?? 0);
  return { ...g, ...(agregada && { agregada }), usos: Math.max(a.usos ?? 0, b.usos ?? 0), preply: [a, b].some((p) => p.preply === 'learned') ? 'learned' : g.preply };
}
function creadas(a, b) {
  const borradas = union(a.borradas, b.borradas).sort();
  return { ...a, ...b, lista: porClave(a.lista, b.lista, (x) => x.id, avance).filter((x) => !borradas.includes(x.id)).sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? '') || y.id.localeCompare(x.id)), fijas: objetos(a.fijas, b.fijas, avance), borradas };
}

const numero = (e) => parseInt(e.id.slice(1), 10) || 0;
function etapas(a, b) {
  const base = (c) => lista(c.etapas).filter((e) => e.tramo !== 'N');
  const peso = (c) => [lista(c.sesiones).length, base(c).flatMap((e) => e.claves).length];
  let gana = a;
  if (texto(base(a)) !== texto(base(b))) {
    // Cada dispositivo armó su camino antes de conectarse: queda el más usado. Puntos y palabras se conservan de ambos.
    const [x, y] = [peso(a), peso(b)], i = !base(a).length ? 0 : !base(b).length ? 0 : x.findIndex((v, k) => v !== y[k]);
    gana = !base(a).length ? b : !base(b).length ? a : i < 0 ? (texto(base(a)) >= texto(base(b)) ? a : b) : x[i] > y[i] ? a : b;
  }
  const vistas = new Set(base(gana).flatMap((e) => e.claves));
  const nuevas = porClave(lista(a.etapas).filter((e) => e.tramo === 'N'), lista(b.etapas).filter((e) => e.tramo === 'N'), (e) => e.id, (x, y) => (x.claves.length === y.claves.length ? mayor(x, y) : x.claves.length > y.claves.length ? x : y))
    .sort((x, y) => numero(x) - numero(y) || x.id.localeCompare(y.id))
    .map((e) => ({ ...e, claves: e.claves.filter((k) => !vistas.has(k) && vistas.add(k)) })).filter((e) => e.claves.length);
  return [...base(gana), ...nuevas];
}
const cronologico = (x, y) => (x.dia || x.fecha || '').localeCompare(y.dia || y.fecha || '') || x.id.localeCompare(y.id);

// Un tema con fecha de pasado mañana viene de un reloj mal puesto: se descarta.
const sinFuturo = ({ hoy, ...d }) => ({ ...d, ...(hoy && hoy.fecha <= sumarDias(hoyLocal(), 1) && { hoy }) });
// Un informe pegado otra vez reemplaza al anterior.
const masNuevo = (a, b) => ((a.cuando ?? 0) === (b.cuando ?? 0) ? mayor(a, b) : (a.cuando ?? 0) > (b.cuando ?? 0) ? a : b);
// Una versión anterior de la app guarda clases sin algunas secciones: lo que le falte a la más nueva se toma de la otra.
const SECCIONES = ['errores', 'palabras', 'sonidos', 'sinonimos'];
const informe = (a, b) => { const n = masNuevo(a, b), v = n === a ? b : a; return { ...n, ...Object.fromEntries(SECCIONES.filter((k) => !n[k]?.length && v[k]?.length).map((k) => [k, v[k]])) }; };
const UNIR = {
  palabras: (a, b) => {
    const borradas = objetos(a.borradas, b.borradas, Math.max);        // clave → hora; volver a agregarla después la recupera
    return { palabras: porClave(a.palabras, b.palabras, (p) => claveDe(p.texto), palabra).filter((p) => !(Object.hasOwn(borradas, claveDe(p.texto)) && borradas[claveDe(p.texto)] > (p.agregada ?? 0))), ...(Object.keys(borradas).length && { borradas }) };
  },
  fichas: (a, b) => ({ fichas: objetos(a.fichas, b.fichas, mayor) }),
  lecciones: creadas,
  historias: creadas,
  temas: (...dos) => { const [a, b] = dos.map(sinFuturo); return { usados: union(a.usados, b.usados), ...((a.hoy || b.hoy) && { hoy: !a.hoy ? b.hoy : !b.hoy ? a.hoy : [a.hoy, b.hoy].reduce((x, y) => { const k = (h) => `${h.fecha}|${String(h.cuando ?? 0).padStart(15, '0')}`; return k(x) === k(y) ? mayor(x, y) : k(x) > k(y) ? x : y; }) }) }; },
  noticias: (a, b) => {
    // Gana la que ya respondiste; si no, la de formato más nuevo. El tope de días se aplica aquí también, para que lo viejo no vuelva.
    const todas = porClave(a.lista, b.lista, (x) => x.id, (x, y) => ((x.nota ?? -1) !== (y.nota ?? -1) ? ((x.nota ?? -1) > (y.nota ?? -1) ? x : y) : (x.v ?? 1) === (y.v ?? 1) ? mayor(x, y) : (x.v ?? 1) > (y.v ?? 1) ? x : y)).sort((x, y) => y.id.localeCompare(x.id));
    const desde = todas.length ? sumarDias(todas[0].fecha, -7) : '';
    return { lista: todas.filter((x) => x.fecha > desde) };
  },
  ajustes: (a, b) => {
    const salida = {}, horas = {}, hora = (d, k) => (k in d ? d.horas?.[k] ?? d.cuando ?? 0 : -1);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === 'horas' || k === 'cuando') continue;
      const x = hora(a, k), y = hora(b, k);
      salida[k] = x === y ? mayor(a[k], b[k]) : x > y ? a[k] : b[k];
      horas[k] = Math.max(x, y);
    }
    return { ...salida, ...(Object.keys(horas).length && { horas, cuando: Math.max(...Object.values(horas)) }) };
  },
  clases: (a, b) => ({ informes: porClave(a.informes, b.informes, (x) => x.id, informe).sort(cronologico), ...((a.canvas || b.canvas) && { canvas: { fecha: maximo(a.canvas?.fecha, b.canvas?.fecha), contrastes: union(a.canvas?.contrastes, b.canvas?.contrastes) } }) }),
  camino: (a, b) => ({ etapas: etapas(a, b), sesiones: porClave(a.sesiones, b.sesiones, (x) => x.id, mayor).sort(cronologico), compras: porClave(a.compras, b.compras, (x) => x.id, mayor).sort(cronologico), protegidos: union(a.protegidos, b.protegidos).sort(), logros: objetos(a.logros, b.logros, (x, y) => (x < y ? x : y)) }),
};
export const DOCUMENTOS = Object.keys(UNIR);
const sinVersion = ({ version, ...d }) => d;       // la versión es de cada dispositivo: no viaja
const PROPIOS = { palabras: ['palabras', 'borradas'], fichas: ['fichas'], noticias: ['lista'], temas: ['usados', 'hoy'], clases: ['informes', 'canvas'], camino: ['etapas', 'sesiones', 'compras', 'protegidos', 'logros'] };
/** Los campos que esta versión no conoce se conservan: una app vieja no borra lo que guardó una más nueva. */
function ajenos(nombre, a, b) {
  const conocidos = PROPIOS[nombre];
  if (!conocidos) return {};               // esos documentos ya se copian enteros
  const resto = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => !conocidos.includes(k)));
  return objetos(resto(a), resto(b), mayor);
}
export function fusionar(nombre, a, b) {
  const x = sinVersion(sanear(nombre, a));
  if (!b) return x;
  const y = sinVersion(sanear(nombre, b));
  return { ...ajenos(nombre, x, y), ...UNIR[nombre](x, y) };
}

/** Compara el contenido sin fijarse en el orden de las listas. */
const canon = (v) => (Array.isArray(v) ? v.map(canon).map((x) => JSON.stringify(x)).sort() : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined && !(Array.isArray(v[k]) && !v[k].length) && !(v[k] && typeof v[k] === 'object' && !Object.keys(v[k]).length)).map((k) => [k, canon(v[k])])) : v);
export const iguales = (a, b) => JSON.stringify(canon(sinVersion(a ?? {}))) === JSON.stringify(canon(sinVersion(b ?? {})));
