// Repetir en voz alta: oyes una frase, la dices y ves qué palabras se entendieron. Donde el dictado no es fiable, te grabas y te comparas. Sin Gemini.
import { h, esIOS } from '../dom.js';
import { ajustes, leer } from '../almacen.js';
import { cargarContenido } from '../cerebros.js';
import { clases, fraseCon, sonidos } from '../clases.js';
import { hueco } from '../practica.js';
import { CharlaBase } from '../charla-base.js';
import { escuchar, hayDictado, prepararDictado, soltarMicrofono } from '../dictado.js';
import { grabar, puedeGrabar } from '../grabadora.js';
import { canon } from '../numeros.js';
import { seguirPlan } from '../plan.js';
import { callar, decir, despertar, hayVoz } from '../voz.js';

const POR_VEZ = 10;
const mezclar = (xs) => xs.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** Marca qué palabras de la frase aparecen, en orden, en lo que se oyó (subsecuencia común más larga). */
export function comparar(frase, oido) {
  const piezas = frase.split(/\s+/).filter(Boolean), b = canon(oido);
  const a = piezas.flatMap((p, k) => canon(p).map((w) => ({ w, k })));            // «I'm» son dos palabras de la misma pieza
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i].w === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const mal = new Set();
  for (let i = 0, j = 0; i < a.length;) {
    if (j < b.length && a[i].w === b[j]) { i++; j++; } else if (j >= b.length || t[i + 1][j] >= t[i][j + 1]) mal.add(a[i++].k); else j++;
  }
  const salida = piezas.map((texto, k) => ({ texto, bien: !mal.has(k) || /\d{3}|\d:/.test(texto) }));       // horas y cifras largas se escriben de muchas formas: no se juzgan
  return { palabras: salida, acierto: Math.round((salida.filter((x) => x.bien).length * 100) / (salida.length || 1)) };
}

/** Con `clase`, solo lo que te costó pronunciar en ella ('clases' = en todas); si no, hasta cuatro de esas palabras entre las diez. */
async function frases(clase) {
  const cs = await clases(), una = cs.find((c) => c.id === clase), sons = await sonidos(una ? [una] : cs);
  const deClase = await Promise.all(sons.slice(0, clase ? POR_VEZ : 4).map((s) => fraseCon(s)));
  if (clase) return deClase;
  const [doc, f, lecciones] = await Promise.all([leer('palabras'), leer('fichas'), cargarContenido('lecciones')]);
  const mias = mezclar(Object.values(f.fichas ?? {}).filter((x) => x.apta && x.ejemplos.length)).slice(0, 6).map((x) => mezclar(x.ejemplos)[0]);
  const fijas = mezclar(lecciones.flatMap((l) => l.examples));
  return mezclar([...deClase, ...(doc.palabras.length ? mias : []).slice(0, POR_VEZ - deClase.length - 2), ...fijas].slice(0, POR_VEZ));
}

export default async function vista(caja, clase) {
  const [aj, lista] = await Promise.all([ajustes(), frases(clase), prepararDictado()]);
  // En el iPhone el dictado se corta solo, sobre todo en la app instalada (bugs.webkit.org 321436 y 326069): allí se graba.
  let conDictado = hayDictado() && !(esIOS && puedeGrabar());
  const puede = conDictado || puedeGrabar();
  const registro = new CharlaBase({ modo: { tipo: 'repetir', titulo: 'Repetir en voz alta' }, ajustes: aj });
  const notas = [];
  let i = 0, oido, vivo = true, sinOir = 0, mia = null;
  const grabadas = new Set();               // frases que grabaste
  const olvidar = () => { if (mia) { mia.pause(); URL.revokeObjectURL(mia.src); mia = null; } };
  if (!(await hayVoz())) { caja.replaceChildren(h('a', { class: 'volver', href: '#hablar' }, 'Hablar'), h('h1', {}, 'Repetir en voz alta'), h('p', { class: 'error' }, 'No encontré una voz en inglés. En Chrome necesitas internet.')); return undefined; }
  if (!lista.length) { caja.replaceChildren(h('a', { class: 'volver', href: '#clases' }, 'Tus clases'), h('h1', {}, 'Repetir en voz alta'), h('p', {}, 'Aún no hay palabras de pronunciación en tus clases.')); return undefined; }
  const salida = !clase ? 'hablar' : clase === 'clases' ? 'clases' : `clases/${clase}`;
  const cerrar = () => { vivo = false; oido?.cancelar(); olvidar(); callar(); soltarMicrofono(); if (registro.inicio && !registro.terminada) { registro.terminada = true; registro.anotar({ t: 'fin' }); registro.sumarPuntos(); } };

  function una() {
    if (!vivo) return;
    if (i >= lista.length) return fin();
    const { en, es, foco } = lista[i], parte = foco && hueco(en, foco);
    olvidar();
    const texto = h('p', { class: 'grande', lang: 'en' }, parte ? [parte.antes, h('mark', {}, parte.palabra), parte.despues] : en), estado = h('p', { class: 'nota', role: 'status' }, '');
    const guia = () => { estado.textContent = !puede ? 'Escúchala y repítela en voz alta.' : conDictado ? 'Escúchala, toca «Decirla» y léela en voz alta.' : 'Escúchala, toca «Grabarme» y léela en voz alta. Después oyes cómo te quedó.'; };
    const sonar = (lento) => { oido?.cancelar(); mia?.pause(); return decir(en, { acento: aj.acento, lento }); };
    const calificar = (r) => {
      const c = comparar(en, r.texto), focoBien = foco && comparar(foco, c.palabras.filter((p) => p.bien).map((p) => p.texto).join(' ')).acierto === 100;
      notas[i] = Math.max(notas[i] ?? 0, c.acierto); registro.anotar({ t: 'repite', frase: en, oido: r.texto, acierto: c.acierto, hablaMs: r.hablaMs, ...(foco && { foco, focoBien }) });
      texto.replaceChildren(...c.palabras.flatMap((p) => [h('span', { class: p.bien ? 'oida' : 'no-oida' }, p.texto), ' ']));
      estado.textContent = c.acierto === 100 ? 'Se entendió todo.' : `Se entendió el ${c.acierto} %. Se oyó: «${r.texto}»`;
      seguir.textContent = 'Siguiente';
    };
    const seguir = h('button', { onclick: () => { oido?.cancelar(); oido = null; callar(); soltarMicrofono(); i++; una(); } }, puede ? 'Saltar' : 'Siguiente');
    const nombre = () => (conDictado ? 'Decirla' : mia ? 'Grabar otra vez' : 'Grabarme');
    const oirme = h('button', { hidden: true, onclick: () => { oido?.cancelar(); callar(); if (mia) { mia.currentTime = 0; mia.play().catch(() => {}); } } }, 'Escucharme');
    async function dictar() {
      estado.textContent = 'Te escucho';
      const este = oido = escuchar({ acento: aj.acento, silencioMs: 1400, esperaMs: 8000, alParcial: (t) => { estado.textContent = t; } });
      let r;
      try { r = await este.promesa; } catch (e) { r = { error: e.message }; }
      if (oido !== este || !vivo) return;
      soltarMicrofono();
      if (r.cancelado) guia();
      else if (r.texto) { sinOir = 0; calificar(r); }
      else if (r.error || ++sinOir > 1) {                    // el dictado no sirve aquí: el resto se practica grabándote
        if (puedeGrabar()) conDictado = false;
        estado.textContent = puedeGrabar() ? 'El dictado no funcionó. Sigue grabándote: toca «Grabarme», lee la frase y oye cómo te quedó.' : r.error ?? 'No te oigo. Repítela en voz alta y sigue.';
      } else estado.textContent = 'No te oí. Inténtalo otra vez.';
    }
    async function grabarme() {
      estado.textContent = 'Abriendo el micrófono…';
      olvidar();
      oirme.hidden = true;
      const este = oido = grabar({ alEmpezar: () => { if (oido === este) estado.textContent = 'Grabando. Lee la frase y toca «Terminé».'; } });
      let r;
      try { r = await este.promesa; } catch (e) { r = { error: e.message }; }
      if (oido !== este || !vivo) return;
      if (r.cancelado) { guia(); return; }
      if (r.error || r.silencio) { estado.textContent = r.error ?? 'La grabación quedó en silencio. Inténtalo otra vez, más cerca del micrófono.'; return; }
      mia = new Audio(URL.createObjectURL(r.blob));
      grabadas.add(i);
      registro.anotar({ t: 'repite', frase: en, ...(foco && { foco }) });
      oirme.hidden = false;
      seguir.textContent = 'Siguiente';
      estado.textContent = 'Así te quedó. Compárala: «Escuchar» es la original y «Escucharme» es la tuya.';
      mia.play().catch(() => {});                            // si el teléfono no la deja sonar sola, queda el botón
    }
    const boton = h('button', { class: 'principal', hidden: !puede, onclick: async () => {
      if (oido) { oido.terminar(); return; }
      callar();
      boton.textContent = 'Terminé';
      const mio = conDictado ? dictar() : grabarme(), este = oido;
      await mio;
      if (oido === este) { oido = null; boton.textContent = nombre(); }
    } }, nombre());
    guia();
    caja.replaceChildren(h('div', { class: 'practica' },
      h('header', {}, h('button', { class: 'discreto', 'aria-label': 'Salir', onclick: () => { location.hash = salida; } }, '✕'), h('progress', { max: lista.length, value: i, 'aria-label': 'Avance' }), h('span', { class: 'marca' }, `${i + 1} de ${lista.length}`)),
      h('div', { class: 'ejercicio' }, h('h1', {}, 'Repetir en voz alta'), texto, es && h('p', { class: 'nota' }, es), foco && h('p', { class: 'nota' }, 'De tu clase: cuida cómo suena «', h('span', { lang: 'en' }, foco), '».'),
        h('div', { class: 'escucha' }, h('button', { onclick: () => sonar(false) }, 'Escuchar'), h('button', { onclick: () => sonar(true) }, 'Más despacio'), foco && foco !== en && h('button', { onclick: () => { oido?.cancelar(); mia?.pause(); decir(foco, { acento: aj.acento, lento: true }); } }, 'Solo la palabra'), oirme), estado),
      h('div', { class: 'fila' }, boton, seguir)));
    caja.querySelector(puede ? '.fila .principal' : '.fila button:last-child').focus({ preventScroll: true });
    sonar(false);
  }
  function fin() {
    cerrar();
    document.body.classList.remove('en-practica');
    const hechas = notas.filter((x) => x !== undefined), media = hechas.length ? Math.round(hechas.reduce((a, b) => a + b, 0) / hechas.length) : null;
    caja.replaceChildren(...[h('h1', { tabIndex: -1 }, 'Repetir en voz alta'), h('p', { class: 'titulo' }, media === null ? (grabadas.size ? `Grabaste ${grabadas.size} ${grabadas.size === 1 ? 'frase' : 'frases'}` : `Escuchaste ${lista.length} frases`) : `Se entendió el ${media} % en ${hechas.length} ${hechas.length === 1 ? 'frase' : 'frases'}`),
      media !== null && h('p', { class: 'nota' }, 'Mide si el dictado reconoció tus palabras. No es una nota de pronunciación.'),
      h('div', { class: 'fila' }, h('button', { class: 'principal', onclick: () => { dispatchEvent(new HashChangeEvent('hashchange')); } }, clase ? 'Otra vez' : 'Otras diez'), h('a', { class: 'boton', href: `#${salida}` }, clase ? 'Volver a tus clases' : 'Volver a Hablar'))].filter(Boolean));
    const fila = caja.lastElementChild;
    Promise.resolve(registro.guardado).then(() => seguirPlan('boton')).then((b) => fila.append(b));
    caja.querySelector('h1').focus({ preventScroll: true });
  }
  caja.replaceChildren(h('a', { class: 'volver', href: `#${salida}` }, clase ? 'Tus clases' : 'Hablar'), h('h1', {}, clase ? 'Pronunciación de tus clases' : 'Repetir en voz alta'),
    h('p', { class: 'entrada' }, `${clase ? `${lista.length === 1 ? 'Una frase' : `${lista.length} frases`}${lista.some((x) => x.en === x.foco) ? ' o palabras sueltas,' : ''} con lo que te costó pronunciar en clase.` : 'Diez frases, varias con tus palabras y con las que te costó pronunciar en clase.'} ${conDictado ? 'Oyes cada una, la lees en voz alta y ves qué partes se entendieron.' : puede ? 'Oyes cada una, te grabas leyéndola y te comparas con la original. Tus grabaciones no se guardan.' : 'Oyes cada una y la repites en voz alta.'}`),
    h('button', { class: 'principal', onclick: () => { despertar(); registro.anotarInicio('dispositivo'); document.body.classList.add('en-practica'); una(); } }, 'Empezar'));
  return cerrar;
}
