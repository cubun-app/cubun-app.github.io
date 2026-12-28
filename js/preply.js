// Interpreta lo que copia el marcador (o la página copiada a mano). No habla con Preply.
import { claveDe, interpretar, limpiar } from './vocabulario.js';
import { tipoDe } from './metricas.js';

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

export function interpretarInforme(texto) {
  const l = lineasDe(texto).filter((x) => !x.startsWith('ENGLISH-COACH'));
  const id = String(texto).match(/^ENGLISH-COACH informe (\d+)/)?.[1] ?? '';
  const errores = [];
  for (let i = 0; i < l.length; i++) {
    if (l[i] !== 'You said' || l[i + 2] !== 'Correction') continue;
    const [said, better, tipo] = [l[i + 1], l[i + 3], l[i + 4] ?? ''].map((x) => limpiar(x.replace(/^[.…\s]+/, '')));
    let j = i + 5;
    while (l[j] === 'Tutor feedback' || l[j] === 'Recurring') j++;
    const nota = l[j] && l[j] !== 'You said' && l[j].length < 300 && !/^(Was this|\d+$|See all|Show less)/.test(l[j]) ? limpiar(l[j]) : '';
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
  const fecha = l.find((x) => /^[A-Z][a-z]{2} \d{1,2}, \d{2}:\d{2}/.test(x)) ?? '';
  const pos = l.indexOf(fecha);
  return { id: id || claveDe(`${l[0]} ${fecha}`), titulo: limpiar((pos >= 0 && l[pos + 1]) || l[0] || 'Clase'), fecha: fecha.split(',')[0], errores, palabras };
}

/** Reconoce qué se pegó. */
export function reconocer(texto) {
  const t = String(texto).trim();
  if (t.startsWith('ENGLISH-COACH canvas')) return { tipo: 'canvas', ...interpretarCanvas(t.split('\n').slice(1).join('\n')) };
  if (t.startsWith('ENGLISH-COACH informe') || (/\bYou said\b/.test(t) && /\bCorrection\b/.test(t))) return { tipo: 'informe', informe: interpretarInforme(t) };
  return { tipo: 'palabras', palabras: interpretar(t) };
}
