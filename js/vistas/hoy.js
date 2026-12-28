import { h, cuantos, num } from '../dom.js';
import { espiral, icono } from '../iconos.js';
import { temaDeHoy } from '../temas.js';
import { planDeHoy } from '../plan.js';

const ICONOS = { Palabras: 'palabras', Lección: 'lecciones', Listening: 'listening', Hablar: 'hablar' };

export default async function vista(caja) {
  const { aj, puntos, dias, pasos, falta, listos } = await planDeHoy();
  const tema = h('section', { class: 'tema' }, h('p', {}, 'Preparando el tema de hoy…'));
  caja.replaceChildren(
    h('header', { class: 'saludo' }, h('h1', {}, new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })),
      h('p', {}, `${num(puntos)} de ${aj.metaPuntos} puntos${dias ? `, racha de ${cuantos(dias, 'día', 'días')}` : ''}`),
      h('progress', { max: aj.metaPuntos, value: Math.min(puntos, aj.metaPuntos), 'aria-label': 'Meta de puntos de hoy' })),
    h('div', { class: 'columnas' }, h('section', { class: 'plan' },
      h('div', { class: 'portada' }, espiral(), h('h2', {}, falta ? `Tu plan de hoy, ${listos} de ${pasos.length}` : 'Completaste el plan de hoy'),
        h('p', { class: 'titulo' }, falta ? falta.titulo : 'Lo demás es extra'), h('p', { lang: falta?.idioma || null }, falta ? falta.texto : 'Si te quedaron ganas, conversa un rato más.'),
        h('a', { class: 'boton principal', href: falta ? falta.href : '#hablar/libre' }, falta ? `${listos ? 'Seguir' : 'Empezar'}: ${falta.titulo}` : 'Charla libre')),
      h('div', { class: 'pasos' }, pasos.map((p) => h('a', { class: `paso${p.hecho ? ' hecho' : ''}`, href: p.href }, icono(p.hecho ? 'hecho' : ICONOS[p.titulo]), h('strong', {}, p.titulo, p.hecho && h('span', { class: 'oculto' }, ', hecho')), h('span', { lang: !p.hecho && p.idioma || null }, p.hecho && p.titulo !== 'Hablar' && !p.alDia ? 'Hecho hoy' : p.texto))))),
    tema));
  temaDeHoy().then((t) => tema.replaceChildren(h('h2', {}, 'Tema de hoy'), h('p', { class: 'titulo', lang: 'en' }, t.title), h('p', { lang: 'en' }, t.context),
    t.url ? h('p', { class: 'nota' }, h('a', { href: t.url, target: '_blank', rel: 'noopener noreferrer' }, `Leer en ${t.source}`)) : '',
    h('a', { class: 'boton', href: '#hablar/tema' }, 'Hablar de esto'))).catch((e) => tema.replaceChildren(h('p', { class: 'error' }, e.message)));
}
