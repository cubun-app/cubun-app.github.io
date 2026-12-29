import { h } from '../dom.js';
import { espiral, icono } from '../iconos.js';
import { temaDeHoy } from '../temas.js';
import { planDeHoy } from '../plan.js';
import { tablero } from './tablero.js';
import { deDia, todas } from '../noticias.js';

const ICONOS = { Words: 'palabras', Lesson: 'lecciones', Listening: 'listening', Talk: 'hablar' };

export default async function vista(caja) {
  const { aj, hoy, c, pasos, falta, listos } = await planDeHoy();
  const deHoy = deDia(await todas(), hoy), leidas = deHoy.filter((x) => x.nota !== null).length;
  const tema = h('section', { class: 'tema' }, h('p', {}, 'Getting today’s topic…'));
  caja.replaceChildren(
    h('header', { class: 'saludo' }, h('h1', {}, new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }))),
    h('div', { class: 'columnas' }, h('section', { class: 'plan' },
      h('div', { class: 'portada' }, espiral(), h('h2', {}, falta ? `Today’s plan, ${listos} of ${pasos.length}` : 'You finished today’s plan'),
        h('div', { class: 'tramos', 'aria-hidden': 'true' }, pasos.map((p) => h('i', { class: p.hecho ? 'hecho' : p === falta ? 'toca' : '' }))),
        h('p', { class: 'titulo' }, falta ? falta.titulo : 'The rest is extra'), h('p', { lang: falta?.idioma || null }, falta ? falta.texto : 'If you want more, talk a little longer.'),
        h('a', { class: 'boton principal', href: falta ? falta.href : '#hablar/libre' }, falta ? `${listos ? 'Continue' : 'Start'}: ${falta.titulo}` : 'Free talk')),
      h('div', { class: 'pasos' }, pasos.map((p) => h('a', { class: `paso${p.hecho ? ' hecho' : ''}`, href: p.href }, icono(p.hecho ? 'hecho' : ICONOS[p.titulo]), h('strong', {}, p.titulo, p.hecho && h('span', { class: 'oculto' }, ', done')), h('span', { lang: !p.hecho && p.idioma || null }, p.hecho && p.titulo !== 'Talk' && !p.alDia ? 'Done today' : p.texto))))),
    h('div', { class: 'lado' }, tablero(c, hoy, aj.metaPuntos),
      h('div', { class: 'bloque' }, h('a', { class: 'paso', href: '#noticias' }, icono('noticias'), h('strong', {}, 'Today’s news'), h('span', {}, deHoy.length ? `${leidas} of ${deHoy.length} read` : 'Four, each with a quiz'))),
      tema)));
  temaDeHoy().then((t) => tema.replaceChildren(h('h2', {}, 'Today’s topic'), h('p', { class: 'titulo', lang: 'en' }, t.title), h('p', { lang: 'en' }, t.context),
    t.url ? h('p', { class: 'nota' }, h('a', { href: t.url, target: '_blank', rel: 'noopener noreferrer' }, `Read on ${t.source}`)) : '',
    h('a', { class: 'boton', href: '#hablar/tema' }, 'Talk about this'))).catch((e) => tema.replaceChildren(h('p', { class: 'error' }, e.message)));
}
