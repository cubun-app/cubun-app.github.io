import { ajustes } from './almacen.js';
import { sonar } from './voz.js';
/** h('button', { class: 'x', onclick }, 'texto', nodo…): crea elementos sin interpretar HTML. */
export function h(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
export const num = (x, dec = 0) => (x === null || x === undefined || Number.isNaN(x) ? '–' : x.toLocaleString('en-US', { maximumFractionDigits: dec, minimumFractionDigits: dec }));
export const reloj = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export const fechaCorta = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

/** Botón que muestra que está trabajando y enseña el error a su lado. */
export function accion(texto, ocupado, f, clase = '') {
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const b = h('button', { class: clase, onclick: async () => {
    b.disabled = true; b.textContent = ocupado; error.hidden = true;
    try { await f(); } catch (e) { error.textContent = e.message; error.hidden = false; }
    b.disabled = false; b.textContent = texto;
  } }, texto);
  return h('div', { class: 'accion' }, b, error);
}
export const cifras = (lista) => h('dl', { class: 'cifras' }, lista.map(([v, t, nota]) => h('div', {}, h('dt', {}, t), h('dd', {}, v), nota && h('small', {}, nota))));

/** 1 palabra, 3 palabras. */
/** iPhone o iPad: Safari maneja distinto el dictado y las descargas. */
export const esIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const cuantos = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;
export const barras = (dias, max, texto) => h('div', { class: 'barras', role: 'img', 'aria-label': dias.map((d) => `${fechaCorta(d.fecha)}: ${texto(d)}`).join(', ') },
  dias.map((d) => h('div', { title: `${fechaCorta(d.fecha)}: ${texto(d)}` }, h('span', {}, h('i', { class: d.meta ? 'meta' : '', style: `height:${Math.min(100, (d.valor / max) * 100)}%` })), h('small', {}, d.fecha.slice(8)))));

/** Preguntas de opción múltiple con respuesta inmediata. alTerminar(aciertos, total, preguntas falladas)
 *  Una tarjeta por pregunta, con el avance arriba y un sonido al acertar (se apaga en Ajustes). */
export function cuestionario(preguntas, alTerminar) {
  let hechas = 0, sonido = true;
  const falladas = [];
  ajustes().then((a) => { sonido = a.sonido; }).catch(() => {});      // se lee antes del toque: el iPhone no deja sonar tras una espera
  const puntos = preguntas.map(() => h('i'));
  const cuenta = h('span', {}, `0 of ${preguntas.length} answered`);
  const avance = h('div', { class: 'avance-quiz' }, h('div', { 'aria-hidden': 'true' }, puntos), cuenta);
  const tarjetas = preguntas.map((p, n) => {
    let lista = false;
    const nota = h('div', { class: 'porque', role: 'status' });
    const botones = p.options.map((o, i) => h('button', { onclick: () => {
      if (lista) return;
      lista = true;
      const acierto = i === p.answer;
      // aria-disabled y no disabled: así el teclado no pierde el lugar
      botones.forEach((b, j) => { b.setAttribute('aria-disabled', 'true'); if (j === p.answer) b.classList.add('bien'); });
      if (!acierto) { botones[i].classList.add('mal'); falladas.push(p); }
      else if (sonido) sonar('bien');
      item.classList.add(acierto ? 'acertada' : 'fallada');
      nota.replaceChildren(h('strong', {}, acierto ? 'Correct!' : 'Not quite.'), acierto ? '' : ` The answer is “${p.options[p.answer]}”.`, p.why ? h('span', { class: 'cita' }, p.why) : '');
      puntos[hechas].className = acierto ? 'bien' : 'mal';
      cuenta.textContent = `${++hechas} of ${preguntas.length} answered`;
      if (hechas === preguntas.length) alTerminar(preguntas.length - falladas.length, preguntas.length, falladas);
    } }, h('span', { class: 'letra', 'aria-hidden': 'true', 'data-letra': 'ABCDEF'[i] }), h('span', {}, o)));
    const item = h('li', {}, h('small', { 'aria-hidden': 'true' }, `Question ${n + 1}`), h('p', { lang: 'en' }, p.question), h('div', { class: 'opciones', lang: 'en' }, botones), nota);
    return item;
  });
  return h('div', { class: 'quiz' }, avance, h('ol', { class: 'preguntas' }, tarjetas));
}
