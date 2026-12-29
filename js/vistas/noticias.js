import { h, cuantos, cuestionario, fechaCorta, num } from '../dom.js';
import { icono } from '../iconos.js';
import { ajustes, modoActual } from '../almacen.js';
import { sumar } from '../avance.js';
import { asegurarHoy, buscando, calificar, CATEGORIAS, deDia, fallo, minutos, parrafos, POR_DIA, todas, trozos } from '../noticias.js';
import { hoyLocal } from '../vocabulario.js';
import { callar, decir, hayVoz, Lector } from '../voz.js';
import { anillo } from './tablero.js';

// Si la foto no carga (sin internet) o la noticia es antigua, queda el color del tema.
const foto = (x) => h('span', { class: 'foto' }, icono('noticias'), x.imagen && h('img', { src: x.imagen, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }));
const tarjeta = (x) => h('li', { class: `noticia ${x.categoria}${x.nota === null ? '' : ' leida'}` }, h('a', { href: `#noticias/${x.id}` },
  foto(x), h('span', { class: 'tema-noticia' }, CATEGORIAS[x.categoria] ?? 'News'), h('strong', { lang: 'en' }, x.title),
  h('span', { class: 'entradilla', lang: 'en' }, x.summary || x.text.replace(/\s+/g, ' ')),
  h('small', {}, x.nota === null ? `${x.fuente} · ${num(minutos(x))}-minute read` : `✓ Read · ${num(x.nota)} of ${x.questions.length} correct`)));

async function portada(caja) {
  const modo = await modoActual();
  const pintar = async () => {
    const lista = await todas(), hoy = hoyLocal(), deHoy = deDia(lista, hoy), antes = lista.filter((x) => x.fecha !== hoy);
    if (!caja.isConnected) return;
    const leidas = deHoy.filter((x) => x.nota !== null).length;
    const nada = modo === 'web' ? h('p', {}, 'The news is made on your PC and arrives here with sync. ', h('a', { href: '#ajustes' }, 'Set it up in Settings'), '.')
      : buscando() ? h('p', { class: 'cargando', role: 'status' }, deHoy.length ? 'Getting the rest ready…' : 'Getting today’s news ready. It takes a minute or two.')
        : deHoy.length < POR_DIA && h('div', {}, fallo && h('p', { class: 'error', role: 'alert' }, fallo), h('button', { class: 'principal', onclick: () => { asegurarHoy({ pedida: true }); pintar(); } }, deHoy.length ? 'Get the missing ones' : 'Get today’s news'));
    caja.replaceChildren(...[h('h1', {}, 'News'), h('p', { class: 'entrada' }, deHoy.length ? `${leidas} of ${deHoy.length} read today` : 'Six news stories in English, each with a quiz.'),
      deHoy.length > 0 && h('ul', { class: 'titulares' }, deHoy.map(tarjeta)), nada,
      antes.length > 0 && h('section', { class: 'bloque' }, h('h2', {}, 'Earlier days'), h('ul', { class: 'lista' }, antes.map((x) => h('li', {}, h('div', {}, h('a', { href: `#noticias/${x.id}`, lang: 'en' }, x.title), h('small', {}, `${fechaCorta(x.fecha)} · ${CATEGORIAS[x.categoria] ?? ''}`)), x.nota !== null && h('small', {}, `✓ ${x.nota} of ${x.questions.length}`))))),
    ].filter(Boolean));
  };
  addEventListener('noticias', pintar);
  await pintar();
  if (modo === 'pc') asegurarHoy();
  return () => removeEventListener('noticias', pintar);
}

export default async function vista(caja, [id]) {
  if (!id) return portada(caja);
  const x = (await todas()).find((y) => y.id === id);
  if (!x) throw new Error('That story is not here anymore. Go back to News.');
  const [aj, voz] = await Promise.all([ajustes(), hayVoz()]);
  const oir = h('button', { onclick: () => (lector.sonando ? lector.pausar() : lector.tocar()) }, 'Listen');
  const lector = new Lector(x.text, { acento: aj.acento, alCambiar: () => { oir.textContent = lector.sonando ? 'Pause' : 'Listen'; } });
  const pendientes = new Set((x.highlights ?? []).slice(0, 4));
  const cuerpo = h('div', { class: 'texto lectura', lang: 'en' }, parrafos(x.text).map((p) => h('p', {}, trozos(p, pendientes).map((t) => (typeof t === 'string' ? t
    : h('mark', { class: 'resaltado', 'data-frase': t.phrase, 'data-tipo': t.type ?? '', 'data-sentido': t.meaning }, t.texto))))));
  // El tamaño de la letra es de este dispositivo.
  let talla = Number(localStorage.getItem('cubun-letra')) || 0;
  const tallar = (paso) => {
    talla = Math.max(-1, Math.min(3, talla + paso));
    localStorage.setItem('cubun-letra', talla);
    cuerpo.style.setProperty('--letra', `${1.12 + talla * 0.1}rem`);
  };
  tallar(0);
  const letras = h('div', { class: 'letras' }, h('button', { 'aria-label': 'Smaller text', onclick: () => tallar(-1) }, 'A−'), h('button', { 'aria-label': 'Larger text', onclick: () => tallar(1) }, 'A+'));
  const palabras = x.words?.length > 0 && h('section', { class: 'bloque' }, h('h2', {}, 'Useful words'), h('ul', { class: 'utiles', lang: 'en' }, x.words.map((w) => h('li', {},
    h('strong', {}, w.word), voz && h('button', { class: 'oir', 'aria-label': `Listen to ${w.word}`, onclick: () => { lector.pausar(); decir(w.word, { acento: aj.acento }); } }, icono('altavoz')),
    h('p', {}, w.meaning)))));
  const articulo = h('article', { class: 'bloque articulo' }, h('div', { class: 'herramientas' }, voz ? oir : h('span'), letras), cuerpo);
  const zona = h('div');
  const terminar = h('button', { class: 'principal', onclick: () => {
    lector.pausar();
    terminar.remove();
    palabras && palabras.remove();
    articulo.replaceWith(h('details', { class: 'bloque' }, h('summary', {}, 'Read it again'), cuerpo));
    zona.replaceChildren(h('section', { class: 'bloque' }, h('h2', {}, 'What did you understand?'), cuestionario(x.questions, alTerminar)));
    window.scrollTo(0, 0);
  } }, 'I finished reading: take the quiz');

  async function alTerminar(bien, total) {
    const final = h('section', { class: 'bloque resultado' }, anillo(bien / total, `${bien}/${total}`, 'correct', `${bien} of ${total} correct`),
      h('div', {}, h('p', { class: 'titulo' }, bien === total ? 'You understood everything' : bien >= total - 1 ? 'Very good' : 'It is worth reading again'), h('div', { class: 'fila' }, h('p', { class: 'cargando', role: 'status' }, 'Saving…'))));
    zona.append(final);
    final.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const fila = final.querySelector('.fila');
    try {
      await calificar(x.id, bien);
      await sumar('noticia', x.id, 4 + bien * 2, { de: total, bien });
      const otra = (await todas()).find((y) => y.fecha === x.fecha && y.nota === null);
      fila.replaceChildren(otra ? h('a', { class: 'boton principal', href: `#noticias/${otra.id}` }, 'Next story') : h('a', { class: 'boton principal', href: '#hoy' }, 'Back to Today'), h('a', { class: 'boton', href: '#noticias' }, 'See all'));
    } catch (e) { fila.replaceChildren(h('p', { class: 'error' }, `Not saved: ${e.message}`)); }
  }

  caja.replaceChildren(...[h('a', { class: 'volver', href: '#noticias' }, 'News'),
    h('p', { class: `tema-noticia ${x.categoria}` }, CATEGORIAS[x.categoria] ?? 'News'), h('h1', { lang: 'en' }, x.title),
    h('p', { class: 'nota' }, 'Summary made with Gemini from an article by ', h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.fuente), x.fechaNota ? ` (${fechaCorta(x.fechaNota)})` : '', `. It may have mistakes. ${num(minutos(x))}-minute read.`),
    x.imagen && h('div', { class: `portada-nota ${x.categoria}` }, foto(x)), articulo, palabras, h('div', { class: 'fila' }, terminar), zona].filter(Boolean));
  const soltar = () => lector.pausar();          // la palabra que se escucha desde el globo no debe pisar la lectura
  addEventListener('escuchar-palabra', soltar);
  return () => { removeEventListener('escuchar-palabra', soltar); lector.pausar(); callar(); };
}
