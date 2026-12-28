// Repetir en voz alta: oyes una frase, la dices y ves qué palabras se entendieron. Sin Gemini.
import { h } from '../dom.js';
import { ajustes, leer } from '../almacen.js';
import { cargarContenido } from '../cerebros.js';
import { CharlaBase } from '../charla-base.js';
import { escuchar, hayDictado, prepararDictado, soltarMicrofono } from '../dictado.js';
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

async function frases() {
  const [doc, f, lecciones] = await Promise.all([leer('palabras'), leer('fichas'), cargarContenido('lecciones')]);
  const mias = mezclar(Object.values(f.fichas ?? {}).filter((x) => x.apta && x.ejemplos.length)).slice(0, 6).map((x) => mezclar(x.ejemplos)[0]);
  const fijas = mezclar(lecciones.flatMap((l) => l.examples));
  return mezclar([...(doc.palabras.length ? mias : []), ...fijas].slice(0, POR_VEZ));
}

export default async function vista(caja) {
  const [aj, lista] = await Promise.all([ajustes(), frases(), prepararDictado()]);
  const puede = hayDictado();
  const registro = new CharlaBase({ modo: { tipo: 'repetir', titulo: 'Repetir en voz alta' }, ajustes: aj });
  const notas = [];
  let i = 0, oido, vivo = true, sinOir = 0, aMano = false;
  if (!(await hayVoz())) { caja.replaceChildren(h('a', { class: 'volver', href: '#hablar' }, 'Hablar'), h('h1', {}, 'Repetir en voz alta'), h('p', { class: 'error' }, 'No encontré una voz en inglés. En Chrome necesitas internet.')); return undefined; }
  const cerrar = () => { vivo = false; oido?.cancelar(); callar(); soltarMicrofono(); if (registro.inicio && !registro.terminada) { registro.terminada = true; registro.anotar({ t: 'fin' }); registro.sumarPuntos(); } };

  function una() {
    if (!vivo) return;
    if (i >= lista.length) return fin();
    const { en, es } = lista[i];
    const texto = h('p', { class: 'grande', lang: 'en' }, en), estado = h('p', { class: 'nota', role: 'status' }, 'Escucha y repite');
    const sonar = (lento) => { oido?.cancelar(); oido = null; return decir(en, { acento: aj.acento, lento }); };
    const campo = h('input', { lang: 'en', 'aria-label': 'Escribe la frase', placeholder: 'Escribe lo que oíste', maxlength: '300', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const mano = h('form', { class: 'escribir', hidden: !aMano, onsubmit: (e) => { e.preventDefault(); if (campo.value.trim()) calificar({ texto: campo.value.trim(), escrita: true }); } }, campo, h('button', {}, 'Comprobar'));
    const calificar = (r) => {
      const c = comparar(en, r.texto);
      if (!r.escrita) { notas[i] = Math.max(notas[i] ?? 0, c.acierto); registro.anotar({ t: 'repite', frase: en, oido: r.texto, acierto: c.acierto, hablaMs: r.hablaMs }); }
      texto.hidden = false;
      texto.replaceChildren(...c.palabras.flatMap((p) => [h('span', { class: p.bien ? 'oida' : 'no-oida' }, p.texto), ' ']));
      estado.textContent = r.escrita ? (c.acierto === 100 ? 'Bien escrita.' : 'Revisa las palabras marcadas.') : c.acierto === 100 ? 'Se entendió todo.' : `Se entendió el ${c.acierto} %. Se oyó: «${r.texto}»`;
      seguir.textContent = 'Siguiente';
    };
    const seguir = h('button', { onclick: () => { oido?.cancelar(); callar(); soltarMicrofono(); i++; una(); } }, puede ? 'Saltar' : 'Siguiente');
    const grabar = h('button', { class: 'principal', hidden: !puede, onclick: async () => {
      if (oido) { oido.terminar(); return; }
      callar();
      grabar.textContent = 'Terminé';
      estado.textContent = 'Te escucho';
      oido = escuchar({ acento: aj.acento, silencioMs: 1400, esperaMs: 8000, alParcial: (t) => { estado.textContent = t; } });
      let r;
      try { r = await oido.promesa; } catch (e) { r = { error: e.message }; }
      oido = null;
      soltarMicrofono();
      if (!vivo) return;
      grabar.textContent = 'Decirla';
      if (!r.cancelado && (r.error || (!r.texto && ++sinOir > 1))) {            // sin dictado se puede seguir: oír y escribir
        aMano = true;
        mano.hidden = false;
        texto.hidden = true;
        estado.textContent = r.error ?? 'No te oigo. Escucha la frase y escríbela.';
        campo.focus();
        return;
      }
      if (!r.texto) { estado.textContent = (r.cancelado ? 'Escucha y repite' : 'No te oí. Inténtalo otra vez.'); return; }
      sinOir = 0;
      calificar(r);
    } }, 'Decirla');
    caja.replaceChildren(h('div', { class: 'practica' },
      h('header', {}, h('button', { class: 'discreto', 'aria-label': 'Salir', onclick: () => { location.hash = 'hablar'; } }, '✕'), h('progress', { max: lista.length, value: i, 'aria-label': 'Avance' }), h('span', { class: 'marca' }, `${i + 1} de ${lista.length}`)),
      h('div', { class: 'ejercicio' }, h('h1', {}, 'Repetir en voz alta'), texto, h('p', { class: 'nota' }, es), mano,
        h('div', { class: 'escucha' }, h('button', { onclick: () => sonar(false) }, 'Escuchar'), h('button', { onclick: () => sonar(true) }, 'Más despacio')), estado),
      h('div', { class: 'fila' }, grabar, seguir)));
    caja.querySelector(puede ? '.fila .principal' : '.fila button:last-child').focus({ preventScroll: true });
    sonar(false);
  }
  function fin() {
    cerrar();
    document.body.classList.remove('en-practica');
    const hechas = notas.filter((x) => x !== undefined), media = hechas.length ? Math.round(hechas.reduce((a, b) => a + b, 0) / hechas.length) : null;
    caja.replaceChildren(h('h1', { tabIndex: -1 }, 'Repetir en voz alta'), h('p', { class: 'titulo' }, media === null ? `Escuchaste ${lista.length} frases` : `Se entendió el ${media} % en ${hechas.length} ${hechas.length === 1 ? 'frase' : 'frases'}`),
      h('p', { class: 'nota' }, 'Mide si el dictado reconoció tus palabras. No es una nota de pronunciación.'),
      h('div', { class: 'fila' }, h('button', { class: 'principal', onclick: () => { dispatchEvent(new HashChangeEvent('hashchange')); } }, 'Otras diez'), h('a', { class: 'boton', href: '#hablar' }, 'Volver a Hablar')));
    const fila = caja.lastElementChild;
    Promise.resolve(registro.guardado).then(() => seguirPlan('boton')).then((b) => fila.append(b));
    caja.querySelector('h1').focus({ preventScroll: true });
  }
  caja.replaceChildren(h('a', { class: 'volver', href: '#hablar' }, 'Hablar'), h('h1', {}, 'Repetir en voz alta'),
    h('p', { class: 'entrada' }, `Diez frases, varias con tus palabras. ${puede ? 'Verás qué partes se entendieron.' : 'No hay dictado disponible: escucha y repite por tu cuenta.'}`),
    h('button', { class: 'principal', onclick: () => { despertar(); registro.anotarInicio('dispositivo'); document.body.classList.add('en-practica'); una(); } }, 'Empezar'));
  return cerrar;
}
