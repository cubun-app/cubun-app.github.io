import { h, accion, cifras, cuantos, fechaCorta, num } from '../dom.js';
import { actualizar as guardar, hayGemini, leer as leerDoc } from '../almacen.js';
import { actualizar, claveDe, combinar, dominada, hoyLocal, leer, toca, DOMINADA } from '../vocabulario.js';
import { buzon, reconocer } from '../preply.js';
import { prepararFichas } from '../clases.js';
import { hueco } from '../practica.js';
import { pestanas } from './camino.js';
import { casillas, marcador, revisarInformes } from './clases.js';

export default async function vista(caja) {
  const hoy = hoyLocal();
  let { palabras } = await leer(), fichas = (await leerDoc('fichas')).fichas ?? {};
  const gemini = await hayGemini();
  const paquete = new Map((await fetch('js/paquete.json').then((r) => r.json()).catch(() => [])).map((x) => [claveDe(x.texto), x.ficha]));
  const fichaDe = (p) => (Object.hasOwn(fichas, claveDe(p.texto)) ? fichas[claveDe(p.texto)] : null) ?? paquete.get(claveDe(p.texto));
  const pendientes = h('div');
  const numeros = h('div', { class: 'numeros' }), lista = h('ul', { class: 'lista', lang: 'en' }), previa = h('div', { role: 'status' });
  const buscar = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search words', oninput: () => pintar() });
  const filtro = h('select', { 'aria-label': 'Show', onchange: () => pintar() }, [['todas', 'All'], ['proceso', 'In review'], ['nuevas', 'Not practiced'], ['dominadas', 'Mastered']].map(([v, t]) => h('option', { value: v }, t)));
  const texto = h('textarea', { rows: '5', 'aria-label': 'Text copied from Preply' });

  function pintar() {
    numeros.replaceChildren(cifras([[palabras.length, 'Words'], [palabras.filter((p) => !dominada(p) && !p.proxima).length, 'Not practiced'], [palabras.filter((p) => toca(p, hoy)).length, 'To review today'], [palabras.filter(dominada).length, 'Mastered']]));
    const q = buscar.value.trim().toLowerCase();
    const prueba = { todas: () => true, proceso: (p) => p.proxima && !dominada(p), nuevas: (p) => !p.proxima && !dominada(p), dominadas: dominada }[filtro.value];
    const visibles = palabras.filter((p) => prueba(p) && p.texto.toLowerCase().includes(q));
    lista.replaceChildren(...visibles.map((p) => h('li', {}, h('div', {}, h('span', { lang: 'en' }, p.texto), (fichaDe(p) || p.es) && h('small', { lang: 'es' }, fichaDe(p)?.es.join(', ') ?? p.es)), h('small', {},
      p.preply === 'learned' ? 'learned in Preply' : dominada(p) ? 'mastered' : !p.proxima ? 'not practiced' : `level ${p.nivel} of ${DOMINADA}, ${p.proxima <= hoy ? 'due today' : `review ${fechaCorta(p.proxima)}`}`), quitar(p))));
    pintarPendientes();
    if (!visibles.length) lista.append(h('li', {}, palabras.length ? 'No words match.' : 'No words yet. Bring them from Preply.'));
  }
  const quitar = (p) => {
    let seguro = false;
    const b = h('button', { class: 'discreto quitar', 'aria-label': `Remove ${p.texto}`, onclick: async () => {
      if (!seguro) { seguro = true; b.textContent = 'Remove?'; b.setAttribute('aria-label', `Remove ${p.texto}? Tap again`); setTimeout(() => { seguro = false; b.textContent = '✕'; b.setAttribute('aria-label', `Remove ${p.texto}`); }, 4000); return; }
      b.disabled = true;
      try {
        palabras = await actualizar((doc) => { const k = claveDe(p.texto), habia = doc.palabras.find((x) => claveDe(x.texto) === k); doc.palabras = doc.palabras.filter((x) => x !== habia); doc.borradas = { ...doc.borradas, [k]: Math.max(Date.now(), (habia?.agregada ?? 0) + 1) }; return doc.palabras; });
        const lugar = [...lista.children].indexOf(b.closest('li'));
        pintar();
        (lista.children[Math.min(lugar, lista.children.length - 1)]?.querySelector('button') ?? buscar).focus({ preventScroll: true });
      } catch (e) { previa.textContent = e.message; b.disabled = false; }
    } }, '✕');
    return b;
  };
  function pintarPendientes() {
    const faltan = palabras.filter((p) => !fichaDe(p));
    const clave = faltan.map((p) => p.texto).join('|');
    if (pendientes.dataset.clave === clave) return;           // nada cambió: no borra lo que estés escribiendo
    pendientes.dataset.clave = clave;
    pendientes.replaceChildren();
    if (!faltan.length) return;
    const cuenta = h('h2', {}, `${cuantos(faltan.length, 'word', 'words')} without a card`);
    const guardarFichas = async (nuevas) => { fichas = await guardar('fichas', (doc) => (doc.fichas = { ...doc.fichas, ...nuevas })); };
    const manual = (p) => {
      const campo = (t, idioma) => h('input', { placeholder: t, 'aria-label': `${t}: ${p.texto}`, lang: idioma, maxlength: '160' });
      const nodo = h('details', {});
      const es = Object.assign(campo('Translation', 'es'), { value: p.es ?? '' }), en = campo(`English sentence with “${p.texto}”`, 'en'), ej = campo('Translation of the sentence', 'es');
      nodo.append(h('summary', { lang: 'en' }, p.texto), h('div', { class: 'fila' }, es, en, ej, accion('Save', 'Saving…', async () => {
        if (!es.value.trim() || !ej.value.trim() || !hueco(en.value, p.texto)) throw new Error('Fill in all three fields; the sentence must include the word exactly.');
        await guardarFichas({ [claveDe(p.texto)]: { es: [es.value.trim()], def: '', tipo: 'other', nivel: 'B1', tema: 'describing', base: claveDe(p.texto), ejemplos: [{ en: en.value.trim(), es: ej.value.trim() }], apta: true } });
        nodo.remove();                // las demás conservan lo escrito
        const quedan = palabras.filter((x) => !fichaDe(x));
        pendientes.dataset.clave = quedan.map((x) => x.texto).join('|');
        cuenta.textContent = quedan.length ? `${cuantos(quedan.length, 'word', 'words')} without a card` : 'All words have a card';
        pintar();
        (pendientes.querySelector('details details summary') ?? buscar).focus({ preventScroll: true });
      })));
      return nodo;
    };
    pendientes.append(h('section', { class: 'bloque' }, cuenta,
      h('p', {}, 'They need a translation and examples to join the path. You prepare them only once.'),
      gemini && accion('Prepare with Gemini', 'Preparing, it can take a couple of minutes…', async () => {
        const sin = await prepararFichas(faltan.map((p) => p.texto), (todas) => { fichas = todas; });
        pintar();
        if (sin) throw new Error(`${sin} did not work. Try again or fill them in by hand.`);
      }, 'principal'),
      h('details', {}, h('summary', {}, 'Fill them in by hand'), faltan.slice(0, 40).map(manual))));
  }
  const importar = async (nuevas) => {
    const r = await actualizar((doc) => { const c = combinar(doc.palabras, nuevas, doc.borradas); doc.palabras = c.palabras; return c; });
    palabras = r.palabras;
    pintar();
    return `${num(r.agregadas)} new, ${num(r.repetidas)} already there.`;
  };
  function revisar() {
    const r = reconocer(texto.value);
    const conocidas = new Set(palabras.map((p) => claveDe(p.texto)));
    const cerrar = (t) => { previa.replaceChildren(h('p', {}, t)); texto.value = ''; };
    if (r.tipo === 'palabras') {
      if (!r.palabras.length) { previa.textContent = 'I found no words in that text.'; return; }
      return importar(r.palabras).then(cerrar);
    }
    if (r.tipo === 'canvas') {
      const nuevas = r.palabras.filter((t) => !conocidas.has(claveDe(t)));
      const a = casillas('New words', nuevas, true), b = casillas('For lessons', r.contrastes, true), c = casillas('Names and phrases', r.otros, false);
      previa.replaceChildren(h('p', {}, `Canvas read. You already had ${r.palabras.length - nuevas.length} of its words. Uncheck what you don’t want.`), a.nodo || '', b.nodo || '', c.nodo || '',
        accion('Save', 'Saving…', async () => {
          const texto1 = await importar([...a.elegidas(), ...c.elegidas()].map((t) => ({ texto: t, preply: 'canvas' })));
          const contrastes = b.elegidas();
          await guardar('clases', (doc) => { doc.canvas = { fecha: hoy, contrastes: [...new Set([...(doc.canvas?.contrastes ?? []), ...contrastes])] }; });
          cerrar(`Words: ${texto1} ${cuantos(contrastes.length, 'contrast was', 'contrasts were')} added to Lessons.`);
        }, 'principal'));
      return;
    }
    if (!r.informes.length) { previa.textContent = 'I found no class in that text.'; return; }
    return revisarInformes(previa, r.informes, importar).then(() => { texto.value = ''; });
  }

  caja.replaceChildren(h('h1', {}, 'Words'), pestanas('lista'), numeros, pendientes,
    h('details', { class: 'bloque', open: !palabras.length }, h('summary', {}, 'Add words'),
      h('p', {}, 'Write or paste one per line. You can add the translation: “', h('span', { lang: 'es' }, 'rural = del campo'), '”.'),
      texto, accion('Check', 'Reading…', async () => revisar(), 'principal'), previa,
      h('details', {}, h('summary', {}, 'Bring them from Preply'), h('ol', { lang: 'es' }, h('li', {}, 'Una sola vez, en el PC: arrastra ', marcador((t) => { previa.textContent = t; }), ' a la barra de marcadores de Chrome (Ctrl+Mayús+B la muestra).'),
        h('li', {}, 'Ábrelo en tu ', h('a', { href: 'https://preply.com/en/practice/vocab-bank', target: '_blank', rel: 'noopener noreferrer' }, 'vocabulario'), ', en las notas de tu clase (Canvas) o en el informe de una clase (Lesson Insights), y pulsa el marcador.'),
        h('li', {}, 'Pega arriba y pulsa «Check». Tus clases quedan en ', h('a', { href: '#clases', lang: 'en' }, 'Your classes'), '.')))),
    h('div', { class: 'fila' }, buscar, filtro), lista);
  pintar();
  if (buzon.texto) { texto.value = buzon.texto; buzon.texto = ''; texto.closest('details').open = true; await revisar(); }
}
