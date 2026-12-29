// Versión web de estudio.py: la clave es de quien usa la app, vive solo en su navegador y va directo a Google.
import { aWav } from './audio.js';

const API = 'https://generativelanguage.googleapis.com/v1beta';
let guias;
const cargarGuias = () => guias ??= fetch('js/guias.json').then((r) => r.json()).catch((e) => { guias = null; throw e; });
const fallo = (estado, texto) => Object.assign(new Error(texto), { estado });
const SIN_CLAVE = 'This uses Gemini and there is no key on this device. You can add it in Progress, Settings. Everything else works without it.';

async function google(clave, ruta, cuerpo, espera) {
  if (!clave) throw fallo(409, SIN_CLAVE);
  let r;
  try {
    r = await fetch(`${API}/${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(espera * 1000), referrerPolicy: 'no-referrer' });
  } catch {
    throw fallo(502, 'Google took too long or there is no connection. Try again.');
  }
  if (r.ok) return r.json();
  if (r.status === 429) throw fallo(429, 'The free Gemini quota is used up for now. What you already made is still available.');
  if (r.status === 400 || r.status === 401 || r.status === 403) {
    const d = await r.json().catch(() => ({}));
    if (/api key|permission|credential/i.test(d.error?.message ?? '')) throw fallo(409, 'Google did not accept the Gemini key. Check it in Settings.');
  }
  throw fallo(502, `Google could not make the content (error ${r.status}). Try again.`);
}
let turno = Promise.resolve();        // una petición a la vez: cuida el cupo por minuto
const enFila = (f) => { const t = turno.then(f); turno = t.catch(() => {}); return t; };

async function partes(clave, modelo, cuerpo, espera) {
  const d = await google(clave, `models/${modelo}:generateContent`, cuerpo, espera);
  const p = d.candidates?.[0]?.content?.parts;
  if (!p) throw fallo(502, 'Google sent no content for that topic. Try another one.');
  return p.filter((x) => !x.thought);
}

export async function crearToken(clave) {
  const iso = (min) => new Date(Date.now() + min * 6e4).toISOString().replace(/\.\d+Z$/, 'Z');
  return (await google(clave, 'auth_tokens', { uses: 1, expireTime: iso(65), newSessionExpireTime: iso(2) }, 15)).name;
}
/** Comprueba una clave sin gastar cupo de texto. */
export const probarClave = (clave) => crearToken(clave);

const preguntaValida = (p) => p.options.length >= 2 && Number.isInteger(p.answer) && p.answer >= 0 && p.answer < p.options.length && new Set(p.options).size === p.options.length;
export function validar(tipo, d) {
  const lista = { leccion: 'exercises', historia: 'questions' }[tipo];
  if (lista) {
    d[lista] = d[lista].filter(preguntaValida);
    if (d[lista].length < 3) throw new Error('too few valid questions');
  }
  if (!d.title.trim() || (tipo === 'historia' && d.text.split(/\s+/).length < 50)) throw new Error('incomplete content');
  return d;
}

export async function generar(clave, tipo, datos) {
  const g = await cargarGuias();
  if (!g.tipos[tipo]) throw fallo(404, 'Not found');
  const material = String(datos.material ?? '').slice(0, 6000);
  if (!material.trim()) throw fallo(400, 'The topic is missing');
  const guia = g.tipos[tipo].guia.replaceAll('{nivel}', ['B1', 'B2'].includes(datos.nivel) ? datos.nivel : 'B1-B2').replaceAll('{largo}', datos.largo === 'media' ? '260' : '150');
  const cuerpo = { systemInstruction: { parts: [{ text: guia }] }, contents: [{ role: 'user', parts: [{ text: `<material>\n${material}\n</material>` }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: g.tipos[tipo].esquema } };
  return enFila(async () => {
    for (let i = 0; i < 2; i++) {
      const texto = (await partes(clave, g.modelos.texto, cuerpo, 45)).map((p) => p.text ?? '').join('');
      try { return validar(tipo, JSON.parse(texto)); } catch { /* un solo reintento */ }
    }
    throw fallo(502, 'The content came out incomplete. Try again.');
  });
}

export async function definir(clave, { palabras, frase, tocada }) {
  const g = await cargarGuias();
  const cuerpo = { systemInstruction: { parts: [{ text: g.definicion.guia }] }, contents: [{ role: 'user', parts: [{ text: `<sentence>${String(frase).slice(0, 900)}</sentence>\nWords: ${palabras.map((p, i) => `${i}:${p}`).join(' ')}\nTapped: ${tocada}` }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: g.definicion.esquema } };
  let ps;
  for (const [i, modelo] of [g.modelos.texto, ...g.modelos.fichas].entries()) {
    try { ps = await partes(clave, modelo, cuerpo, 20); break; } catch (e) { if (i === g.modelos.fichas.length || e.estado === 409) throw e; }
  }
  const texto = ps.map((p) => p.text ?? '').join('');
  try {
    const d = JSON.parse(texto), indexes = [...new Set(d.indexes.filter((i) => Number.isInteger(i) && i >= 0 && i < palabras.length))].sort((a, b) => a - b);
    if (indexes.includes(tocada) && d.meaning.trim()) return { indexes, term: d.term.trim() || palabras[tocada], meaning: d.meaning.trim(), type: String(d.type ?? '').trim() };
  } catch { /* respuesta incompleta */ }
  throw fallo(502, 'No definition came out. Tap the word again.');
}

const contiene = (frase, palabra) => new RegExp(`(?<![\\w'-])${palabra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i').test(frase);
export async function fichas(clave, datos) {
  const g = await cargarGuias();
  const palabras = (datos.palabras ?? []).map((p) => String(p).slice(0, 80)).filter((p) => p.trim()).slice(0, 30);
  if (!palabras.length) throw fallo(400, 'The words are missing');
  const cuerpo = { systemInstruction: { parts: [{ text: g.fichas.guia }] }, contents: [{ role: 'user', parts: [{ text: palabras.map((p, i) => `${i}. ${p}`).join('\n') }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: g.fichas.esquema, temperature: 0.3 } };
  return enFila(async () => {
    let ps;
    for (const [i, modelo] of g.modelos.fichas.entries()) {
      try { ps = await partes(clave, modelo, cuerpo, 170); break; } catch (e) { if (i === g.modelos.fichas.length - 1 || e.estado === 409) throw e; }
    }
    let crudas;
    try { crudas = JSON.parse(ps.map((p) => p.text ?? '').join('')); } catch { throw fallo(502, 'The word cards came out incomplete. Try again.'); }
    const salida = {};
    for (const f of crudas) {
      const palabra = palabras[f?.id];
      if (!palabra) continue;
      const ejemplos = f.examples.filter((e) => contiene(e.en, palabra) && e.es.trim()).map((e) => ({ en: e.en.trim(), es: e.es.trim() }));
      const es = f.es.map((x) => x.trim()).filter(Boolean).slice(0, 3);
      if (es.length && (ejemplos.length || !f.usable)) salida[palabra] = { es, def: f.definition.trim(), tipo: f.pos, nivel: f.level, tema: f.topic, base: f.base.trim().toLowerCase(), ejemplos, apta: f.usable };
    }
    return { fichas: salida, faltan: palabras.filter((p) => !salida[p]) };
  });
}

export async function crearAudio(clave, { acento = 'en-US', texto = '' }) {
  const g = await cargarGuias();
  if (!g.acentos[acento]) throw fallo(404, 'Not found');
  if (!texto.trim()) throw fallo(400, 'The text is missing');
  const cuerpo = { contents: [{ parts: [{ text: `Read aloud as a warm storyteller with a natural ${g.acentos[acento]} accent, clear and at a normal pace:\n\n${texto.slice(0, 4000)}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } };
  return enFila(async () => {
    for (const [i, modelo] of g.modelos.voz.entries()) {
      try {
        const p = (await partes(clave, modelo, cuerpo, 150)).find((x) => x.inlineData)?.inlineData;
        if (!p) throw fallo(502, 'Google sent no audio. Try again.');
        if (atob(p.data.slice(0, 8)).startsWith('RIFF')) return new Blob([Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0))], { type: 'audio/wav' });
        return aWav([p.data], +(p.mimeType?.match(/rate=(\d+)/)?.[1] ?? 24000));
      } catch (e) { if (i === g.modelos.voz.length - 1 || e.estado === 409) throw e; }
    }
    return null;
  });
}
