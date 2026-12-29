// Repetir en voz alta: oyes una frase, la dices y ves qué palabras se entendieron. Donde el dictado no es fiable, te grabas y te comparas. Sin Gemini.
import { h, cuantos, esIOS } from '../dom.js';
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
  const [aj, lista] = await Promise.all([ajustes(), frases(clase), esIOS ? null : prepararDictado()]);
  // En el iPhone el dictado se corta solo, sobre todo en la app instalada (bugs.webkit.org 321436 y 326069): allí se graba.
  let conDictado = !esIOS && hayDictado();
  const puede = conDictado || puedeGrabar();
  const registro = new CharlaBase({ modo: { tipo: 'repetir', titulo: 'Repeat out loud' }, ajustes: aj });
  const notas = [];
  let i = 0, oido, vivo = true, sinOir = 0, mia = null;
  const grabadas = new Set();               // frases que grabaste
  const olvidar = () => { if (mia) { mia.pause(); URL.revokeObjectURL(mia.src); mia = null; } };
  if (!(await hayVoz())) { caja.replaceChildren(h('a', { class: 'volver', href: '#hablar' }, 'Talk'), h('h1', {}, 'Repeat out loud'), h('p', { class: 'error' }, 'I found no English voice. In Chrome you need internet.')); return undefined; }
  if (!lista.length) { caja.replaceChildren(h('a', { class: 'volver', href: '#clases' }, 'Your classes'), h('h1', {}, 'Repeat out loud'), h('p', {}, 'There are no pronunciation words in your classes yet.')); return undefined; }
  const salida = !clase ? 'hablar' : clase === 'clases' ? 'clases' : `clases/${clase}`;
  const cerrar = () => { vivo = false; oido?.cancelar(); olvidar(); callar(); soltarMicrofono(); if (registro.inicio && !registro.terminada) { registro.terminada = true; registro.anotar({ t: 'fin' }); registro.sumarPuntos(); } };

  function una() {
    if (!vivo) return;
    if (i >= lista.length) return fin();
    const { en, es, foco } = lista[i], parte = foco && hueco(en, foco);
    olvidar();
    const texto = h('p', { class: 'grande', lang: 'en' }, parte ? [parte.antes, h('mark', {}, parte.palabra), parte.despues] : en), estado = h('p', { class: 'nota', role: 'status' }, '');
    const guia = () => { estado.textContent = !puede ? 'Listen and repeat it out loud.' : conDictado ? 'Listen, tap “Say it” and read it out loud.' : 'Listen, tap “Record me” and read it out loud. Then you hear how it sounded.'; };
    const sonar = (lento) => { oido?.cancelar(); mia?.pause(); return decir(en, { acento: aj.acento, lento }); };
    const calificar = (r) => {
      const c = comparar(en, r.texto), focoBien = foco && comparar(foco, c.palabras.filter((p) => p.bien).map((p) => p.texto).join(' ')).acierto === 100;
      notas[i] = Math.max(notas[i] ?? 0, c.acierto); registro.anotar({ t: 'repite', frase: en, oido: r.texto, acierto: c.acierto, hablaMs: r.hablaMs, ...(foco && { foco, focoBien }) });
      texto.replaceChildren(...c.palabras.flatMap((p) => [h('span', { class: p.bien ? 'oida' : 'no-oida' }, p.texto), ' ']));
      estado.textContent = c.acierto === 100 ? 'Everything was understood.' : `${c.acierto}% was understood. I heard: “${r.texto}”`;
      seguir.textContent = 'Next';
    };
    const seguir = h('button', { onclick: () => { oido?.cancelar(); oido = null; callar(); soltarMicrofono(); i++; una(); } }, puede ? 'Skip' : 'Next');
    const nombre = () => (conDictado ? 'Say it' : mia ? 'Record again' : 'Record me');
    const oirme = h('button', { hidden: true, onclick: () => { oido?.cancelar(); callar(); if (mia) { mia.currentTime = 0; mia.play().catch(() => {}); } } }, 'Hear myself');
    async function dictar() {
      estado.textContent = 'I’m listening';
      const este = oido = escuchar({ acento: aj.acento, silencioMs: 1400, esperaMs: 8000, alParcial: (t) => { estado.textContent = t; } });
      let r;
      try { r = await este.promesa; } catch (e) { r = { error: e.message }; }
      if (oido !== este || !vivo) return;
      soltarMicrofono();
      if (r.cancelado) guia();
      else if (r.texto) { sinOir = 0; calificar(r); }
      else if (r.error || ++sinOir > 1) {                    // el dictado no sirve aquí: el resto se practica grabándote
        if (puedeGrabar()) conDictado = false;
        estado.textContent = puedeGrabar() ? 'Dictation did not work. Record yourself instead: tap “Record me”, read the sentence and hear how it sounded.' : r.error ?? 'I can’t hear you. Repeat it out loud and go on.';
      } else estado.textContent = 'I didn’t hear you. Try again.';
    }
    async function grabarme() {
      estado.textContent = 'Opening the microphone…';
      olvidar();
      oirme.hidden = true;
      const este = oido = grabar({ alEmpezar: () => { if (oido === este) estado.textContent = 'Recording. Read the sentence and tap “I’m done”.'; } });
      let r;
      try { r = await este.promesa; } catch (e) { r = { error: e.message }; }
      if (oido !== este || !vivo) return;
      if (r.cancelado) { guia(); return; }
      if (r.error || r.silencio) { estado.textContent = r.error ?? 'The recording is silent. Try again, closer to the microphone.'; return; }
      mia = new Audio(URL.createObjectURL(r.blob));
      grabadas.add(i);
      registro.anotar({ t: 'repite', frase: en, ...(foco && { foco }) });
      oirme.hidden = false;
      seguir.textContent = 'Next';
      estado.textContent = 'This is how you sounded. Compare: “Listen” is the original and “Hear myself” is yours.';
      mia.play().catch(() => {});                            // si el teléfono no la deja sonar sola, queda el botón
    }
    const boton = h('button', { class: 'principal', hidden: !puede, onclick: async () => {
      if (oido) { oido.terminar(); return; }
      callar();
      boton.textContent = 'I’m done';
      const mio = conDictado ? dictar() : grabarme(), este = oido;
      await mio;
      if (oido === este) { oido = null; boton.textContent = nombre(); }
    } }, nombre());
    guia();
    caja.replaceChildren(h('div', { class: 'practica' },
      h('header', {}, h('button', { class: 'discreto', 'aria-label': 'Exit', onclick: () => { location.hash = salida; } }, '✕'), h('progress', { max: lista.length, value: i, 'aria-label': 'Progress' }), h('span', { class: 'marca' }, `${i + 1} of ${lista.length}`)),
      h('div', { class: 'ejercicio' }, h('h1', {}, 'Repeat out loud'), texto, es && h('p', { class: 'nota', lang: es.startsWith('In your class:') ? 'en' : 'es' }, es), foco && h('p', { class: 'nota' }, 'From your class: take care how “', h('span', { lang: 'en' }, foco), '” sounds.'),
        h('div', { class: 'escucha' }, h('button', { onclick: () => sonar(false) }, 'Listen'), h('button', { onclick: () => sonar(true) }, 'Slower'), foco && foco !== en && h('button', { onclick: () => { oido?.cancelar(); mia?.pause(); decir(foco, { acento: aj.acento, lento: true }); } }, 'Only the word'), oirme), estado),
      h('div', { class: 'fila' }, boton, seguir)));
    caja.querySelector(puede ? '.fila .principal' : '.fila button:last-child').focus({ preventScroll: true });
    sonar(false);
  }
  function fin() {
    cerrar();
    document.body.classList.remove('en-practica');
    const hechas = notas.filter((x) => x !== undefined), media = hechas.length ? Math.round(hechas.reduce((a, b) => a + b, 0) / hechas.length) : null;
    caja.replaceChildren(...[h('h1', { tabIndex: -1 }, 'Repeat out loud'), h('p', { class: 'titulo' }, media === null ? (grabadas.size ? `You recorded ${cuantos(grabadas.size, 'sentence', 'sentences')}` : `You listened to ${cuantos(lista.length, 'sentence', 'sentences')}`) : `${media}% understood in ${cuantos(hechas.length, 'sentence', 'sentences')}`),
      media !== null && h('p', { class: 'nota' }, 'This shows if dictation recognized your words. It is not a pronunciation score.'),
      h('div', { class: 'fila' }, h('button', { class: 'principal', onclick: () => { dispatchEvent(new HashChangeEvent('hashchange')); } }, clase ? 'Again' : 'Ten more'), h('a', { class: 'boton', href: `#${salida}` }, clase ? 'Back to your classes' : 'Back to Talk'))].filter(Boolean));
    const fila = caja.lastElementChild;
    Promise.resolve(registro.guardado).then(() => seguirPlan('boton')).then((b) => fila.append(b));
    caja.querySelector('h1').focus({ preventScroll: true });
  }
  caja.replaceChildren(h('a', { class: 'volver', href: `#${salida}` }, clase ? 'Your classes' : 'Talk'), h('h1', {}, clase ? 'Pronunciation from your classes' : 'Repeat out loud'),
    h('p', { class: 'entrada' }, `${clase ? `${cuantos(lista.length, 'sentence', 'sentences')}${lista.some((x) => x.en === x.foco) ? ' or single words,' : ''} with what was hard to pronounce in class.` : 'Ten sentences, some with your words and with the ones that were hard to pronounce in class.'} ${conDictado ? 'You hear each one, read it out loud and see which parts were understood.' : puede ? 'You hear each one, record yourself reading it and compare with the original. Your recordings are not saved.' : 'You hear each one and repeat it out loud.'}`),
    h('button', { class: 'principal', onclick: () => { despertar(); registro.anotarInicio('dispositivo'); document.body.classList.add('en-practica'); una(); } }, 'Start'));
  return cerrar;
}
