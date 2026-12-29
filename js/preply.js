// Interpreta lo que copia el marcador (o la página copiada a mano). No habla con Preply.
import { claveDe, interpretar, limpiar } from './vocabulario.js';
import { tipoDe } from './metricas.js';
import { diaDe } from './clases.js';

/** Lo que el marcador le envía a esta ventana, mientras cambia de pantalla. */
export const buzon = { texto: '' };

const lineasDe = (t) => String(t).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

export function interpretarCanvas(texto) {
  const vistas = new Set();
  const salida = { palabras: [], contrastes: [], otros: [] };
  for (const cruda of lineasDe(texto)) {
    const l = limpiar(cruda);
    if (l.length < 2 || l.length > 160 || !/[a-z]/i.test(l) || vistas.has(l.toLowerCase())) continue;
    vistas.add(l.toLowerCase());
    if (/\bvs\.?\s|\s\/\s|\bor\b.*\(.*\)|,.*,/.test(l)) { salida.contrastes.push(l); continue; }
    const sola = limpiar(l.replace(/\([^)]*\)/g, ' ')).replace(/[.…]+$/, '');
    const mayusculas = sola.split(' ').filter((w) => /^[A-ZÀ-Ý]/.test(w)).length;
    if (/[^.][.?!]$/.test(l) && sola.split(' ').length > 3) salida.otros.push(l);
    else if (mayusculas && (mayusculas > 1 || sola.split(' ').length === 1)) salida.otros.push(l);      // lugares y nombres
    else if (sola && sola.split(' ').length <= 6) salida.palabras.push(sola);
    else salida.otros.push(l);
  }
  return salida;
}

/** El marcador dice qué palabra estaba resaltada. En la página copiada a mano no se ve: se toma la del medio cuando el trozo tiene tres. */
function sonidosDe(marcados, l) {
  const vistas = new Set();
  const lineas = lineasDe(marcados).map((x) => x.split('\t')).filter((x) => x.length === 2);
  if (!lineas.length) for (let i = 0; i < l.length; i++) {          // el título de la sección cambia en cada clase: se reconoce por sus botones
    if (l[i + 1] !== 'You' || l[i + 2] !== 'Example') continue;
    const w = l[i].replace(/\.{3}|…/g, ' ').trim().split(/\s+/);
    if (w.length === 3) lineas.push([w[1], l[i]]);
  }
  return lineas.map(([p, f]) => ({ palabra: limpiar(p).replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ''), frase: limpiar(f.replace(/\.{3}|…/g, ' ')) })).filter((s) => /[a-z]/i.test(s.palabra) && s.palabra.length < 40 && s.frase.length < 160 && !vistas.has(claveDe(s.palabra)) && vistas.add(claveDe(s.palabra)));
}

export function interpretarInforme(texto) {
  const [cuerpo, marcados = ''] = String(texto).split(/^ENGLISH-COACH sonidos$/m);
  const l = lineasDe(cuerpo).filter((x) => !x.startsWith('ENGLISH-COACH'));
  const id = String(texto).match(/^ENGLISH-COACH informe (\d+)/)?.[1] ?? '';
  const errores = [];
  for (let i = 0; i < l.length; i++) {
    if (l[i] !== 'You said' || l[i + 2] !== 'Correction') continue;
    const [said, better, tipo] = [l[i + 1], l[i + 3], l[i + 4] ?? ''].map((x) => limpiar(x.replace(/^[.…\s]+/, '')));
    let j = i + 5;
    while (/^(Tutor feedback|Recurring|Comprehension)$/.test(l[j])) j++;
    const nota = l[j] && l[j] !== 'You said' && l[j].length < 300 && !/^(Was this|\d+$|See all|Show less)/.test(l[j]) ? l[j].replace(/\s+/g, ' ') : '';          // con sus comillas: en la explicación importan
    if (claveDe(said) !== claveDe(better)) errores.push({ said, better, tipo: tipoDe(tipo), nota });
  }
  const palabras = [];
  const desde = l.indexOf('Key vocabulary');
  for (let i = desde + 1; desde >= 0 && i < l.length - 1; i++) {
    const nivel = l[i + 1].match(/^([ABC][12]) • /)?.[1];
    if (!nivel) { if (palabras.length) break; continue; }
    palabras.push({ texto: limpiar(l[i]), nivel });
    i++;
  }
  const sinonimos = [];
  for (let i = 0; i < l.length; i++) if (l[i] === 'You said' && l[i + 2] === 'Synonym') { const [said, better] = [l[i + 1], l[i + 3] ?? ''].map((x) => limpiar(x.replace(/^[.…\s]+/, ''))); if (better && claveDe(said) !== claveDe(better)) sinonimos.push({ said, better }); }
  const fecha = l.find((x) => /^[A-Z][a-z]{2} \d{1,2}, \d{2}:\d{2}/.test(x)) ?? '';
  const pos = l.indexOf(fecha);
  return { id: id || claveDe(`${(pos >= 0 && l[pos + 1]) || l[0]} ${fecha}`).replace(/[^\p{L}\d]+/gu, '-'), titulo: limpiar((pos >= 0 && l[pos + 1]) || l[0] || 'Clase'), fecha: fecha.split(',')[0], dia: diaDe(fecha), hora: fecha.match(/\d{2}:\d{2}/)?.[0] ?? '', errores, palabras, sinonimos, sonidos: sonidosDe(marcados, l) };
}

/** Reconoce qué se pegó. */
export function reconocer(texto) {
  const t = String(texto).trim();
  if (t.startsWith('ENGLISH-COACH canvas')) return { tipo: 'canvas', ...interpretarCanvas(t.split('\n').slice(1).join('\n')) };
  if (t.startsWith('ENGLISH-COACH informe') || /\bYou said\b[\s\S]*\b(?:Correction|Synonym)\b/.test(t) || /^Key vocabulary$/m.test(t)) {
    const partes = t.split(/^(?=ENGLISH-COACH informe )/m).filter((x) => x.trim());
    return { tipo: 'informe', informes: partes.map(interpretarInforme).filter((i) => i.errores.length || i.palabras.length || i.sonidos.length) };
  }
  return { tipo: 'palabras', palabras: interpretar(t) };
}
