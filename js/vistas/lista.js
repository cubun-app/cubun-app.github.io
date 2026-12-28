import { h, accion, cifras, cuantos, fechaCorta } from '../dom.js';
import { actualizar as guardar, hayGemini, leer as leerDoc, pedir } from '../almacen.js';
import { actualizar, claveDe, combinar, dominada, hoyLocal, leer, toca, DOMINADA } from '../vocabulario.js';
import { reconocer } from '../preply.js';
import { hueco } from '../practica.js';
import { pestanas } from './camino.js';

export default async function vista(caja) {
  const hoy = hoyLocal();
  let { palabras } = await leer(), fichas = (await leerDoc('fichas')).fichas ?? {};
  const gemini = await hayGemini();
  const paquete = new Map((await fetch('js/paquete.json').then((r) => r.json()).catch(() => [])).map((x) => [claveDe(x.texto), x.ficha]));
  const fichaDe = (p) => (Object.hasOwn(fichas, claveDe(p.texto)) ? fichas[claveDe(p.texto)] : null) ?? paquete.get(claveDe(p.texto));
  const pendientes = h('div');
  const numeros = h('div', { class: 'numeros' }), lista = h('ul', { class: 'lista', lang: 'en' }), previa = h('div', { role: 'status' });
  const buscar = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar palabra', oninput: () => pintar() });
  const filtro = h('select', { 'aria-label': 'Mostrar', onchange: () => pintar() }, [['todas', 'Todas'], ['proceso', 'En repaso'], ['nuevas', 'Sin practicar'], ['dominadas', 'Dominadas']].map(([v, t]) => h('option', { value: v }, t)));
  const texto = h('textarea', { rows: '5', 'aria-label': 'Texto copiado de Preply' });
  const marcador = h('a', { class: 'marcador', onclick: (e) => { e.preventDefault(); previa.textContent = 'Ese botón no se pulsa aquí: arrástralo a la barra de marcadores.'; } }, 'Copiar Preply');
  fetch('js/preply-copiar.js').then((r) => r.text()).then((t) => { marcador.href = `javascript:${encodeURIComponent(t)}`; });

  function pintar() {
    numeros.replaceChildren(cifras([[palabras.length, 'Palabras'], [palabras.filter((p) => !dominada(p) && !p.proxima).length, 'Sin practicar'], [palabras.filter((p) => toca(p, hoy)).length, 'Para repasar hoy'], [palabras.filter(dominada).length, 'Dominadas']]));
    const q = buscar.value.trim().toLowerCase();
    const prueba = { todas: () => true, proceso: (p) => p.proxima && !dominada(p), nuevas: (p) => !p.proxima && !dominada(p), dominadas: dominada }[filtro.value];
    const visibles = palabras.filter((p) => prueba(p) && p.texto.toLowerCase().includes(q));
    lista.replaceChildren(...visibles.map((p) => h('li', {}, h('div', {}, h('span', {}, p.texto), (fichaDe(p) || p.es) && h('small', { lang: 'es' }, fichaDe(p)?.es.join(', ') ?? p.es)), h('small', { lang: 'es' },
      p.preply === 'learned' ? 'aprendida en Preply' : dominada(p) ? 'dominada' : !p.proxima ? 'sin practicar' : `nivel ${p.nivel} de ${DOMINADA}, ${p.proxima <= hoy ? 'toca hoy' : `repaso ${fechaCorta(p.proxima)}`}`), quitar(p))));
    pintarPendientes();
    if (!visibles.length) lista.append(h('li', { lang: 'es' }, palabras.length ? 'Ninguna coincide.' : 'Aún no hay palabras. Tráelas de Preply.'));
  }
  const quitar = (p) => {
    let seguro = false;
    const b = h('button', { class: 'discreto quitar', lang: 'es', 'aria-label': `Quitar ${p.texto}`, onclick: async () => {
      if (!seguro) { seguro = true; b.textContent = '¿Quitar?'; b.setAttribute('aria-label', `¿Quitar ${p.texto}? Toca otra vez`); setTimeout(() => { seguro = false; b.textContent = '✕'; b.setAttribute('aria-label', `Quitar ${p.texto}`); }, 4000); return; }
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
    const cuenta = h('h2', {}, `${cuantos(faltan.length, 'palabra', 'palabras')} sin ficha`);
    const guardarFichas = async (nuevas) => { fichas = await guardar('fichas', (doc) => (doc.fichas = { ...doc.fichas, ...nuevas })); };
    const manual = (p) => {
      const campo = (t, idioma) => h('input', { placeholder: t, 'aria-label': `${t}: ${p.texto}`, lang: idioma, maxlength: '160' });
      const nodo = h('details', {});
      const es = Object.assign(campo('Traducción', 'es'), { value: p.es ?? '' }), en = campo(`Frase en inglés con «${p.texto}»`, 'en'), ej = campo('Traducción de la frase', 'es');
      nodo.append(h('summary', { lang: 'en' }, p.texto), h('div', { class: 'fila' }, es, en, ej, accion('Guardar', 'Guardando…', async () => {
        if (!es.value.trim() || !ej.value.trim() || !hueco(en.value, p.texto)) throw new Error('Completa los tres campos; la frase debe incluir la palabra tal cual.');
        await guardarFichas({ [claveDe(p.texto)]: { es: [es.value.trim()], def: '', tipo: 'other', nivel: 'B1', tema: 'describing', base: claveDe(p.texto), ejemplos: [{ en: en.value.trim(), es: ej.value.trim() }], apta: true } });
        nodo.remove();                // las demás conservan lo escrito
        const quedan = palabras.filter((x) => !fichaDe(x));
        pendientes.dataset.clave = quedan.map((x) => x.texto).join('|');
        cuenta.textContent = quedan.length ? `${cuantos(quedan.length, 'palabra', 'palabras')} sin ficha` : 'Todas tienen ficha';
        pintar();
        (pendientes.querySelector('details details summary') ?? buscar).focus({ preventScroll: true });
      })));
      return nodo;
    };
    pendientes.append(h('section', { class: 'bloque' }, cuenta,
      h('p', {}, 'Necesitan traducción y ejemplos para entrar al camino. Se preparan una sola vez.'),
      gemini && accion('Preparar con Gemini', 'Preparando, puede tardar un par de minutos…', async () => {
        let quedan = faltan.map((p) => p.texto), sin = 0;
        while (quedan.length) {
          const r = await pedir('/api/estudio/fichas', { palabras: quedan.slice(0, 30) });
          await guardarFichas(Object.fromEntries(Object.entries(r.fichas).map(([t, f]) => [claveDe(t), f])));
          sin += r.faltan.length;
          quedan = quedan.slice(30);
        }
        pintar();
        if (sin) throw new Error(`${sin} no salieron bien. Inténtalo otra vez o complétalas a mano.`);
      }, 'principal'),
      h('details', {}, h('summary', {}, 'Completarlas a mano'), faltan.slice(0, 40).map(manual))));
  }
  const importar = async (nuevas) => {
    const r = await actualizar((doc) => { const c = combinar(doc.palabras, nuevas, doc.borradas); doc.palabras = c.palabras; return c; });
    palabras = r.palabras;
    pintar();
    return `${cuantos(r.agregadas, 'nueva', 'nuevas')}, ${cuantos(r.repetidas, 'ya estaba', 'ya estaban')}.`;
  };
  const casillas = (titulo, items, marcadas) => {
    const cajas = items.map((t) => h('label', {}, h('input', { type: 'checkbox', checked: marcadas, value: t }), t));
    return { nodo: items.length > 0 && h('fieldset', {}, h('legend', {}, `${titulo} (${items.length})`), h('div', { class: 'casillas', lang: 'en' }, cajas)), elegidas: () => cajas.map((l) => l.firstChild).filter((c) => c.checked).map((c) => c.value) };
  };

  function revisar() {
    const r = reconocer(texto.value);
    const conocidas = new Set(palabras.map((p) => claveDe(p.texto)));
    const cerrar = (t) => { previa.replaceChildren(h('p', {}, t)); texto.value = ''; };
    if (r.tipo === 'palabras') {
      if (!r.palabras.length) { previa.textContent = 'No encontré palabras en ese texto.'; return; }
      return importar(r.palabras).then(cerrar);
    }
    if (r.tipo === 'canvas') {
      const nuevas = r.palabras.filter((t) => !conocidas.has(claveDe(t)));
      const a = casillas('Palabras nuevas', nuevas, true), b = casillas('Para lecciones', r.contrastes, true), c = casillas('Nombres y frases', r.otros, false);
      previa.replaceChildren(h('p', {}, `Canvas leído. Ya tenías ${r.palabras.length - nuevas.length} de sus palabras. Quita lo que no quieras.`), a.nodo || '', b.nodo || '', c.nodo || '',
        accion('Guardar', 'Guardando…', async () => {
          const texto1 = await importar([...a.elegidas(), ...c.elegidas()].map((t) => ({ texto: t, preply: 'canvas' })));
          const contrastes = b.elegidas();
          await guardar('clases', (doc) => { doc.canvas = { fecha: hoy, contrastes: [...new Set([...(doc.canvas?.contrastes ?? []), ...contrastes])] }; });
          cerrar(`Palabras: ${texto1} ${cuantos(contrastes.length, 'contraste quedó', 'contrastes quedaron')} en Lecciones.`);
        }, 'principal'));
      return;
    }
    const inf = r.informe;
    const a = casillas('Palabras nuevas', inf.palabras.filter((p) => p.nivel !== 'A1' && !conocidas.has(claveDe(p.texto))).map((p) => p.texto), true);
    previa.replaceChildren(h('p', {}, `Clase «${inf.titulo}», ${inf.fecha}: ${cuantos(inf.errores.length, 'error corregido', 'errores corregidos')} y ${cuantos(inf.palabras.length, 'palabra', 'palabras')}.`),
      h('ul', { class: 'correcciones', lang: 'en' }, inf.errores.map((e) => h('li', {}, h('s', {}, e.said), h('b', {}, e.better)))), a.nodo || '',
      accion('Guardar', 'Guardando…', async () => {
        const t = await importar(a.elegidas().map((x) => ({ texto: x, preply: 'informe' })));
        await guardar('clases', (doc) => { doc.informes = [...(doc.informes ?? []).filter((x) => x.id !== inf.id), { ...inf, cuando: Date.now() }]; });
        cerrar(`Clase guardada. Palabras: ${t} Sus errores ya cuentan para elegir tus lecciones.`);
      }, 'principal'));
  }

  caja.replaceChildren(h('h1', {}, 'Palabras'), pestanas('lista'), numeros, pendientes,
    h('details', { class: 'bloque', open: !palabras.length }, h('summary', {}, 'Agregar palabras'),
      h('p', {}, 'Escribe o pega una por línea. Si quieres, con su traducción: «rural = del campo».'),
      texto, accion('Revisar', 'Leyendo…', async () => revisar(), 'principal'), previa,
      h('details', {}, h('summary', {}, 'Traerlas de Preply'), h('ol', {}, h('li', {}, 'Una sola vez, en el PC: arrastra ', marcador, ' a la barra de marcadores de Chrome (Ctrl+Mayús+B la muestra).'),
        h('li', {}, 'Ábrelo en tu ', h('a', { href: 'https://preply.com/en/practice/vocab-bank', target: '_blank', rel: 'noopener noreferrer' }, 'vocabulario'), ', en las notas de tu clase (Canvas) o en el informe de una clase (Lesson Insights), y pulsa «Copiar para Cubun».'),
        h('li', {}, 'Pega arriba y revisa. También sirve copiar la página entera del informe.')))),
    h('div', { class: 'fila' }, buscar, filtro), lista);
  pintar();
}
