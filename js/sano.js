// Descarta lo que no tiene la forma esperada. Un archivo dañado o de otra versión no debe bloquear la app ni la sincronización.
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const txt = (x) => typeof x === 'string';
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const lista = (x, vale) => (Array.isArray(x) ? x.filter(vale) : []);
const textos = (x) => lista(x, txt);
const mapa = (x, vale) => (obj(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => vale(v))) : {});
/** Copia d con cada campo presente pasado por su regla; si la regla da undefined, el campo se quita. */
function campos(d, reglas) {
  const s = { ...d };
  for (const [k, f] of Object.entries(reglas)) if (k in s) { const v = f(s[k]); if (v === undefined) delete s[k]; else s[k] = v; }
  return s;
}
const o = (vale, si) => (x) => (vale(x) ? x : si);
const FECHA = /^\d{4}-\d\d-\d\d$/, dia = (x) => txt(x) && FECHA.test(x);
const conId = (x) => obj(x) && txt(x.id);

const palabra = (p) => campos({ nivel: 0, usos: 0, ultima: '', proxima: '', preply: 'ready', ...p }, { nivel: o(num, 0), usos: o(num, 0), ultima: o(dia, ''), proxima: o(dia, ''), preply: o(txt, 'ready'), agregada: o(num), es: o(txt) });
const error = (e) => obj(e) && txt(e.said) && txt(e.better) && (e.tipo === undefined || txt(e.tipo));
const enlace = (x) => (txt(x) && /^https?:\/\//i.test(x) ? x : undefined);        // nunca javascript:
const pregunta = (q) => obj(q) && txt(q.question) && Array.isArray(q.options) && q.options.every(txt) && num(q.answer);
const avance = (a) => campos(a, { nota: o(num, null), ultima: o(num), hecha: o(dia), veces: o(num), repasada: o(num) });
const creadas = (vale, reglas, defecto) => (d) => campos(d, { lista: (x) => lista(x, (y) => conId(y) && txt(y.title) && vale(y)).map((y) => avance(campos({ nota: null, ...defecto, ...y }, { ...reglas, url: enlace, fecha: o(txt) }))), fijas: (x) => Object.fromEntries(Object.entries(mapa(x, obj)).map(([k, v]) => [k, avance(v)])), borradas: textos });

const REGLAS = {
  palabras: (d) => campos({ palabras: [], ...d }, { palabras: (x) => lista(x, (p) => obj(p) && txt(p.texto) && p.texto.trim()).map(palabra), borradas: (x) => mapa(x, num) }),
  fichas: (d) => campos(d, { fichas: (x) => mapa(x, (f) => obj(f) && Array.isArray(f.es) && f.es.length > 0 && f.es.every(txt) && Array.isArray(f.ejemplos) && f.ejemplos.every((e) => obj(e) && txt(e.en))) }),
  lecciones: creadas((l) => Array.isArray(l.exercises), { explanation: textos, examples: (x) => lista(x, (e) => obj(e) && txt(e.en)), exercises: (x) => lista(x, pregunta), challenge: o(txt, ''), review: (x) => lista(x, pregunta) }, { explanation: [], examples: [] }),
  historias: creadas((l) => txt(l.text), { questions: (x) => lista(x, pregunta), words: (x) => lista(x, (w) => obj(w) && txt(w.word)) }, { questions: [], words: [] }),
  temas: (d) => campos(d, { usados: textos, hoy: (t) => (obj(t) && dia(t.fecha) && txt(t.title) && Array.isArray(t.questions) ? { ...campos(t, { url: enlace }), questions: textos(t.questions), words: Array.isArray(t.words) ? t.words : [] } : undefined) }),
  noticias: (d) => campos(d, { lista: (x) => lista(x, (n) => conId(n) && dia(n.fecha) && txt(n.title) && txt(n.text) && Array.isArray(n.questions)).map((n) => campos({ nota: null, words: [], ...n }, { nota: o(num, null), questions: (q) => lista(q, pregunta), words: (w) => lista(w, (y) => obj(y) && txt(y.word) && txt(y.meaning)), url: enlace, v: o(num, 1), summary: o(txt, ''), highlights: (h) => lista(h, (y) => obj(y) && txt(y.phrase) && y.phrase.trim() && txt(y.meaning)), imagen: enlace, fuente: o(txt, ''), categoria: o(txt, ''), fechaNota: o(dia, '') })) }),
  ajustes: (d) => campos(d, { nivel: o(txt), silencioMs: o(num), acento: o(txt), metaMin: o(num), metaPuntos: o(num), sonido: o((x) => typeof x === 'boolean'), dictado: o(txt), motor: o(txt), temas: (x) => (Array.isArray(x) ? textos(x) : undefined), sinReglas: textos, cuando: o(num), horas: (x) => mapa(x, num) }),
  clases: (d) => campos(d, { informes: (x) => lista(x, (i) => conId(i)).map((i) => campos({ errores: [], palabras: [], ...i }, { errores: (e) => lista(e, error).map((x) => campos(x, { nota: o(txt, '') })), palabras: (p) => lista(p, (y) => obj(y) && txt(y.texto)).map((x) => campos(x, { nivel: o(txt, '') })), fecha: o(txt, ''), titulo: o(txt, 'Clase'), dia: o(dia, ''), hora: o(txt, ''), sinonimos: (e) => lista(e, error), sonidos: (e) => lista(e, (y) => obj(y) && txt(y.palabra) && y.palabra.trim() !== '' && txt(y.frase)) })), canvas: (c) => (obj(c) ? { ...c, contrastes: textos(c.contrastes) } : undefined) }),
  camino: (d) => campos(d, { etapas: (x) => lista(x, (e) => conId(e) && txt(e.tramo) && Array.isArray(e.claves) && e.claves.length > 0 && e.claves.every(txt)), sesiones: (x) => lista(x, (s) => conId(s) && dia(s.fecha) && txt(s.tipo)).map((s) => campos(s, { puntos: o(num, 0), palabras: textos, frases: o((x) => Array.isArray(x) && x.every((f) => txt(f?.k))), mejor: o(num, 0) })), compras: (x) => lista(x, (c) => conId(c) && txt(c.que)).map((c) => campos(c, { fecha: o(txt) })), protegidos: (x) => lista(x, dia), logros: (x) => mapa(x, (v) => v !== null && v !== undefined) }),
};
export const sanear = (nombre, doc) => REGLAS[nombre](obj(doc) ? doc : {});

const EVENTO = { yo: (e) => txt(e.texto), coach: (e) => txt(e.texto), error, repite: (e) => txt(e.frase), palabra: (e) => txt(e.texto) };
/** Eventos válidos de una charla, o null si no se puede usar. */
export function charlaSana(eventos) {
  const s = lista(eventos, (e) => obj(e) && txt(e.t) && num(e.ms ?? 0) && (!Object.hasOwn(EVENTO, e.t) || EVENTO[e.t](e))).map((e) => campos(e, { hablaMs: o(num, 0), pausas: (x) => lista(x, num), texto: o(txt, ''), titulo: o(txt, 'Charla'), reglas: textos, nota: o(txt, ''), foco: o(txt) }));
  return s[0]?.t === 'inicio' ? s : null;
}
