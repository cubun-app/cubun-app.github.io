// Tus clases de Preply: qué salió en gramática, vocabulario y pronunciación, y cómo practicarlo. Sin Gemini.
import { h, accion, cuantos, fechaCorta } from '../dom.js';
import { ajustes, leer } from '../almacen.js';
import { buscarClases, hayExtension } from '../auto.js';
import { clases, guardarClases, sonidos } from '../clases.js';
import { leccionPara } from '../lecciones.js';
import { frecuentes, TIPOS_ERROR, tipoDe } from '../metricas.js';
import { frasesDeHoy } from '../practica.js';
import { buzon, reconocer } from '../preply.js';
import { claveDe, combinar, actualizar as actualizarPalabras, dominada, leer as leerPalabras } from '../vocabulario.js';
import { decir, hayVoz } from '../voz.js';
import { cargar } from './camino.js';

const PREPLY = /^https:\/\/([a-z0-9-]+\.)*preply\.com$/;
const cuando = (i) => (i.dia ? fechaCorta(i.dia) : i.fecha);
const volver = (href, texto) => h('a', { class: 'volver', href }, texto);

/** El botón que se arrastra a la barra de marcadores. Lleva la dirección de este Cubun para poder enviarle lo leído. */
export function marcador(avisar) {
  const m = h('a', { class: 'marcador', onclick: (e) => { e.preventDefault(); avisar('Ese botón no se pulsa aquí: arrástralo a la barra de marcadores.'); } }, 'Copiar Preply');
  Promise.all(['extension/leer.js', 'js/preply-copiar.js'].map((f) => fetch(f).then((r) => r.text()))).then((t) => { m.href = `javascript:${encodeURIComponent(t.join('\n').replace('__CUBUN__', location.origin + location.pathname))}`; });
  return m;
}
export const casillas = (titulo, items, marcadas) => {
  const cajas = items.map((t) => h('label', {}, h('input', { type: 'checkbox', checked: marcadas, value: t }), t));
  return { nodo: items.length > 0 && h('fieldset', {}, h('legend', {}, `${titulo} (${items.length})`), h('div', { class: 'casillas', lang: 'en' }, cajas)), elegidas: () => cajas.map((l) => l.firstChild).filter((c) => c.checked).map((c) => c.value) };
};
/** Muestra lo leído y lo guarda cuando lo apruebas. `alGuardar(palabras)` devuelve el resumen de las palabras agregadas. */
export async function revisarInformes(previa, informes, alGuardar) {
  const docP = await leerPalabras(), quitada = (p) => Object.hasOwn(docP.borradas ?? {}, claveDe(p.texto)), conocidas = new Set(docP.palabras.map((p) => claveDe(p.texto))), vistas = new Set(), una = informes.length === 1;
  const nuevas = informes.flatMap((i) => i.palabras).filter((p) => { const k = claveDe(p.texto); return p.nivel !== 'A1' && !conocidas.has(k) && !vistas.has(k) && vistas.add(k); });
  const quitadas = nuevas.filter(quitada), basicas = una ? [] : nuevas.filter((p) => p.nivel === 'A2' && !quitada(p));          // de muchas clases juntas serían demasiadas
  const a = casillas('Palabras nuevas', nuevas.filter((p) => !basicas.includes(p) && !quitadas.includes(p)).map((p) => p.texto), true), b = casillas('Más básicas, de nivel A2', basicas.map((p) => p.texto), false), q = casillas('Las habías quitado', quitadas.map((p) => p.texto), false);
  const suma = (k) => informes.reduce((s, i) => s + i[k].length, 0);
  const cuenta = `${cuantos(suma('errores'), 'error corregido', 'errores corregidos')}, ${cuantos(suma('palabras'), 'palabra', 'palabras')} y ${cuantos(suma('sonidos'), 'palabra por pronunciar mejor', 'palabras por pronunciar mejor')}.`;
  previa.replaceChildren(h('p', {}, una ? `Clase «${informes[0].titulo}», ${cuando(informes[0])}: ${cuenta}` : `${informes.length} clases: ${cuenta}`),
    una ? h('ul', { class: 'correcciones', lang: 'en' }, informes[0].errores.map((e) => h('li', {}, h('s', {}, e.said), h('b', {}, e.better)))) : h('ul', { class: 'lista' }, informes.map((i) => h('li', {}, h('span', { lang: 'en' }, i.titulo), h('small', {}, cuando(i))))),
    a.nodo || '', b.nodo || '', q.nodo || '',
    accion('Guardar', 'Guardando…', async () => {
      const t = await alGuardar([...a.elegidas(), ...b.elegidas(), ...q.elegidas()].map((x) => ({ texto: x, preply: 'informe' })));
      await guardarClases(informes);
      previa.replaceChildren(h('p', {}, `${una ? 'Clase guardada' : `${informes.length} clases guardadas`}. Palabras: ${t}`), h('a', { class: 'boton principal', href: '#clases' }, 'Ver tus clases'));
    }, 'principal'));
}

export default async function vista(caja, [id]) {
  if (id === 'traer' || id === 'recibir') return traer(caja, id === 'recibir');
  const todas = await clases();
  const sola = await hayExtension(), aviso = h('p', { class: 'nota', role: 'status' });
  if (id) return una(caja, todas.find((x) => x.id === id));
  const sons = await sonidos(todas), errores = todas.flatMap((c) => c.errores), repetidas = sons.filter((s) => s.clases > 1).sort((a, b) => b.clases - a.clases).slice(0, 6), tipos = frecuentes(errores).filter((g) => g.tipo !== 'other' && g.lista.length > 1).slice(0, 3);
  caja.replaceChildren(...[volver('#lecciones', 'Lecciones'), h('h1', {}, 'Tus clases'),
    h('p', { class: 'entrada' }, 'Lo que salió en tus clases de Preply, listo para practicar.'),
    h('div', { class: 'fila' }, errores.length > 0 && h('a', { class: 'boton', href: '#palabras/frases/clases' }, 'Corregir mis frases'), sons.length > 0 && h('a', { class: 'boton', href: '#hablar/repetir/clases' }, 'Practicar pronunciación'), sola ? accion('Buscar clases nuevas', 'Buscando en Preply…', async () => { const r = await buscarClases({ forzar: true, alAvanzar: (t) => { aviso.textContent = t; } }); if (r.estado === 'error') throw new Error(r.texto); aviso.textContent = r.texto ?? ''; }) : h('a', { class: `boton${todas.length ? '' : ' principal'}`, href: '#clases/traer' }, 'Traer clases')), aviso,
    (repetidas.length > 0 || tipos.length > 0) && h('section', { class: 'bloque' }, h('h2', {}, 'Lo que más se repite'),
      tipos.length > 0 && h('p', {}, 'Gramática: ', tipos.map((g) => `${g.nombre.toLowerCase()} (${g.lista.length})`).join(', '), '.'),
      repetidas.length > 0 && h('p', {}, 'Pronunciación: ', repetidas.flatMap((s, i) => [i ? ', ' : '', h('span', { lang: 'en' }, s.palabra.toLowerCase()), ` (${s.clases} clases)`]), '.')),
    todas.length ? h('ul', { class: 'lista rejilla' }, todas.map((c) => h('li', {}, h('div', {}, h('a', { href: `#clases/${c.id}`, lang: 'en' }, c.titulo), h('small', {}, `${cuantos(c.errores.length, 'corrección', 'correcciones')}, ${cuantos(c.palabras.length, 'palabra', 'palabras')}, ${c.sonidos.length} de pronunciación`)), h('small', {}, cuando(c))))) : h('p', {}, 'Aún no has traído ninguna.')].filter(Boolean));
}

async function una(caja, c) {
  if (!c) throw new Error('Esa clase no está guardada.');
  const [d, aj, oir, recomendada, f] = await Promise.all([cargar(), ajustes(), hayVoz(), leccionPara(c.errores), leer('fichas')]);
  const mias = new Map((await leerPalabras()).palabras.map((p) => [claveDe(p.texto), p]));
  const escuchar = (t) => oir && h('button', { class: 'discreto', 'aria-label': `Escuchar: ${t}`, onclick: () => decir(t, { acento: aj.acento }) }, 'Escuchar');
  const fichaDe = (p) => d.vocab.get(claveDe(p.texto))?.ficha ?? (Object.hasOwn(f.fichas ?? {}, claveDe(p.texto)) ? f.fichas[claveDe(p.texto)] : null);
  const estado = (p) => { const m = mias.get(claveDe(p.texto)); return !m ? p.nivel : dominada(m) ? 'Dominada' : fichaDe(p) && !d.vocab.has(claveDe(p.texto)) ? 'Solo para leer' : m.usos ? 'En repaso' : 'Sin practicar'; };
  const utiles = c.palabras.map((p) => d.vocab.get(claveDe(p.texto))).filter((p) => p && (p.mia || p.usos)), faltan = c.palabras.filter((p) => p.nivel !== 'A1' && !mias.has(claveDe(p.texto)));
  const sinFicha = c.palabras.filter((p) => mias.has(claveDe(p.texto)) && !d.vocab.has(claveDe(p.texto)) && !Object.hasOwn(f.fichas ?? {}, claveDe(p.texto)));
  const puede = frasesDeHoy(c.errores, [], d.hoy).length > 0;
  caja.replaceChildren(...[volver('#clases', 'Tus clases'), h('h1', { lang: 'en' }, c.titulo), h('p', { class: 'nota' }, cuando(c)),
    h('section', { class: 'bloque' }, h('h2', {}, 'Gramática'), c.errores.length ? h('ul', { class: 'correcciones' }, c.errores.map((e) => h('li', {}, h('s', { lang: 'en' }, e.said), h('b', { lang: 'en' }, e.better), h('small', {}, TIPOS_ERROR[TIPOS_ERROR[e.tipo] ? e.tipo : tipoDe(e.tipo)]), e.nota && h('p', { class: 'nota', lang: 'en' }, e.nota)))) : h('p', {}, 'Sin correcciones en esta clase.'),
      h('div', { class: 'fila' }, puede && h('a', { class: 'boton principal', href: `#palabras/frases/${c.id}` }, 'Corregir estas frases'), recomendada && h('a', { class: 'boton', href: `#lecciones/${recomendada.id}` }, 'Lección: ', h('span', { lang: 'en' }, recomendada.title)))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Vocabulario'), c.palabras.length ? h('ul', { class: 'lista rejilla' }, c.palabras.map((p) => h('li', {}, h('div', {}, h('span', { lang: 'en' }, p.texto), h('small', {}, fichaDe(p)?.es?.join(', ') ?? '')), h('small', {}, estado(p))))) : h('p', {}, 'Sin palabras en esta clase.'),
      c.sinonimos.length > 0 && h('div', {}, h('h3', {}, 'Otra forma de decirlo'), h('ul', { class: 'correcciones sinonimos', lang: 'en' }, c.sinonimos.map((s) => h('li', {}, h('span', {}, s.said), h('b', {}, s.better))))),
      sinFicha.length > 0 && h('p', { class: 'nota' }, `${cuantos(sinFicha.length, 'palabra necesita', 'palabras necesitan')} traducción y ejemplos para practicarse. `, h('a', { href: '#palabras/lista' }, 'Prepararlas')),
      h('div', { class: 'fila' }, utiles.length > 0 && h('a', { class: 'boton principal', href: `#palabras/clase/${c.id}` }, 'Practicar estas palabras'), faltan.length > 0 && accion(`Agregar ${cuantos(faltan.length, 'palabra', 'palabras')}`, 'Agregando…', async () => {
        await actualizarPalabras((doc) => { const r = combinar(doc.palabras, faltan.map((p) => ({ texto: p.texto, preply: 'informe' })), doc.borradas); doc.palabras = r.palabras; });
        await una(caja, c);
      }))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Pronunciación'), c.sonidos.length ? h('ul', { class: 'lista' }, c.sonidos.map((s) => h('li', {}, h('div', {}, h('span', { lang: 'en' }, s.palabra), h('small', { lang: 'en' }, s.frase)), escuchar(s.palabra)))) : h('p', {}, 'Sin palabras de pronunciación en esta clase.'),
      c.sonidos.length > 0 && h('div', { class: 'fila' }, h('a', { class: 'boton principal', href: `#hablar/repetir/${c.id}` }, 'Practicarlas en voz alta')))]);
}

function traer(caja, recibir) {
  const previa = h('div', { class: 'previa', role: 'status' }), texto = h('textarea', { rows: '5', 'aria-label': 'Texto copiado de Preply' });
  const agregar = async (nuevas) => { const r = await actualizarPalabras((doc) => { const c = combinar(doc.palabras, nuevas, doc.borradas); doc.palabras = c.palabras; return c; }); return `${cuantos(r.agregadas, 'nueva', 'nuevas')}, ${cuantos(r.repetidas, 'ya estaba', 'ya estaban')}.`; };
  const leerTexto = async (t) => {
    const r = reconocer(t);
    if (r.tipo !== 'informe') { buzon.texto = t; location.hash = 'palabras/lista'; return; }      // vocabulario o canvas: se revisan en Mis palabras
    if (!r.informes.length) { previa.textContent = 'No encontré una clase en ese texto.'; return; }
    await revisarInformes(previa, r.informes, agregar);
    previa.scrollIntoView({ block: 'nearest' });
  };
  caja.replaceChildren(volver('#clases', 'Tus clases'), h('h1', {}, 'Traer clases de Preply'), previa,
    h('section', { class: 'bloque' }, h('h2', {}, 'Que lleguen solas'), h('p', {}, 'Con la extensión de Cubun en el Chrome del PC, tus clases nuevas llegan al abrir la app. Se instala una vez:'),
      h('ol', {}, h('li', {}, 'Abre ', h('strong', {}, 'chrome://extensions'), ' y activa «Modo de desarrollador».'), h('li', {}, 'Pulsa «Cargar extensión sin empaquetar» y elige la carpeta «extension», dentro de la carpeta de Cubun.'), h('li', {}, 'Recarga Cubun. Necesita tu sesión de Preply iniciada en ese Chrome.'))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Con el marcador'), h('ol', {}, h('li', {}, 'Una sola vez, en el PC: arrastra ', marcador((t) => { previa.textContent = t; }), ' a la barra de marcadores de Chrome (Ctrl+Mayús+B la muestra). Si ya tenías uno, cámbialo por este.'),
      h('li', {}, 'Abre en Preply el informe de una clase (Lesson Insights) y pulsa el marcador. Puedes traer esa clase o todas.'), h('li', {}, 'Pulsa «Enviar a Cubun» y revisa aquí lo que llegó.'))),
    h('details', { class: 'bloque' }, h('summary', {}, 'Pegar el texto'), h('p', {}, 'También sirve copiar la página entera del informe, con sus listas desplegadas.'), texto, accion('Revisar', 'Leyendo…', () => leerTexto(texto.value), 'principal')));
  if (!recibir || !window.opener) return undefined;
  previa.textContent = 'Esperando lo que envía Preply…';
  const saludar = () => window.opener?.postMessage('cubun-listo', '*');        // no lleva datos: solo avisa que ya puede enviar
  const reloj = setInterval(saludar, 500), parar = () => { clearInterval(reloj); clearTimeout(limite); removeEventListener('message', oir); };
  const limite = setTimeout(() => { parar(); previa.textContent = 'No llegó nada. Vuelve a Preply y pulsa otra vez el marcador.'; }, 15000);
  function oir(e) {
    if (!PREPLY.test(e.origin) || e.source !== window.opener || typeof e.data?.cubun !== 'string') return;
    parar();
    leerTexto(e.data.cubun).catch((x) => { previa.textContent = x.message; });
  }
  addEventListener('message', oir);
  saludar();
  return parar;
}
