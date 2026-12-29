// El avance de un vistazo: anillo de la meta del día, racha con los últimos siete días y gemas. Lo usan Hoy, Palabras y el final de una práctica.
import { h, cuantos, num, fechaCorta } from '../dom.js';
import { icono } from '../iconos.js';
import { delDia, puntosDia, racha, semana } from '../camino.js';

/** Círculo que se llena según `parte` (0 a 1) con un número grande dentro. */
export function anillo(parte, grande, chico, etiqueta) {
  const e = h('div', { class: `anillo${parte >= 1 ? ' lleno' : ''}`, role: 'img', 'aria-label': etiqueta }, h('b', {}, grande), h('small', {}, chico));
  e.style.setProperty('--p', Math.round(Math.max(0, Math.min(1, parte)) * 100));
  return e;
}

export function tablero(c, hoy, meta, { gemas = null, compacto = false } = {}) {
  const puntos = puntosDia(c, hoy), dias = racha(c, hoy), hizoHoy = delDia(c, hoy).length > 0, falta = meta - puntos;
  const protegidos = new Set(c.protegidos);
  const frase = falta > 0 ? `${cuantos(falta, 'point', 'points')} to go` : falta < 0 ? `Goal reached, ${num(-falta)} extra` : 'Goal reached';
  const casilla = (d) => {
    const hecho = delDia(c, d.fecha).length > 0, guardado = !hecho && protegidos.has(d.fecha);
    const que = hecho ? cuantos(d.puntos, 'point', 'points') : guardado ? 'saved by a streak freeze' : d.fecha === hoy ? 'no practice yet' : 'no practice';
    return h('li', { class: [hecho && 'hecho', guardado && 'protegido', d.fecha === hoy && 'hoy'].filter(Boolean).join(' '), title: `${fechaCorta(d.fecha)}: ${que}` },
      h('span', { 'aria-hidden': 'true' }, new Date(`${d.fecha}T12:00:00`).toLocaleDateString('en-US', { weekday: 'narrow' }).toUpperCase()),
      h('i', { 'aria-hidden': 'true' }, hecho ? icono('hecho') : guardado ? '◆' : ''), h('span', { class: 'oculto' }, `${fechaCorta(d.fecha)}: ${que}`));
  };
  return h('section', { class: `bloque tablero${compacto ? ' compacto' : ''}` },
    h('div', { class: 'meta-dia' }, anillo(puntos / meta, num(puntos), `of ${num(meta)}`, `${num(puntos)} of ${num(meta)} points today`),
      h('div', {}, h('b', {}, frase), h('small', {}, 'Today’s point goal'),
        gemas !== null && h('span', { class: 'gemas' }, icono('gema'), cuantos(gemas, 'gem', 'gems')))),
    h('div', { class: `racha${dias ? '' : ' apagada'}` }, icono('fuego'),
      h('div', {}, h('b', {}, dias ? `${num(dias)}-day streak` : 'No streak yet'),
        h('small', {}, hizoHoy ? 'Today already counts' : dias ? 'Practice today to keep it' : 'Practice today to start one'))),
    h('ul', { class: 'semana', 'aria-label': 'Last seven days' }, semana(c, hoy).map(casilla)));
}
