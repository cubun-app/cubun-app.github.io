import { h, cifras, num, reloj, accion } from '../dom.js';
import { espiral, icono } from '../iconos.js';
import { ajustar, ajustes, leer as leerDoc, pedir } from '../almacen.js';
import { Charla } from '../charla.js';
import { CharlaDispositivo } from '../charla-dispositivo.js';
import { CerebroConectado, CerebroDialogo, CerebroGuiado, CerebroLocal, cargarContenido } from '../cerebros.js';
import { SITUACIONES } from '../tutor.js';
import { claveDe, elegir, hoyLocal, leer } from '../vocabulario.js';
import { bancoDeTemas, temaDeHoy, otroTema } from '../temas.js';
import { duracionMs, resumir } from '../metricas.js';
import { crearLeccion, leccion, leccionPara } from '../lecciones.js';
import { historia } from '../historias.js';
import { dictaEnTelefono, sinDictado } from '../dictado.js';
import { cargarOido, estadoOido, MB_DICTADO } from '../oido.js';
import { seguirPlan } from '../plan.js';
import repetir from './repetir.js';

const FASES = { conectando: 'Getting ready…', reconectando: 'Reconnecting…', pausada: 'Paused', escuchando: 'I’m listening. Tap when you finish', entendiendo: 'Turning your voice into text…', pensando: 'Thinking…', hablando: 'Tap to answer', espera: 'Tap to talk', cerrada: '' };
const MOTORES = {
  local: ['Assistant on this PC', 'Open conversation, no internet. It does not know current facts.'],
  internet: ['Assistant with internet', 'It talks better and looks up current facts. It sends the text of your talk to Gemini and uses its free quota; your voice stays on this PC if you dictate here.'],
  guia: ['Topic guide', 'It asks you questions and corrects common mistakes, without Gemini.'],
  gemini: ['Gemini', 'The most natural voice and the best corrections. It uses the free quota of your key.'],
};
/** Asistentes disponibles en este dispositivo y el elegido. Sin elección, uno que no use Gemini. */
export async function motores() {
  const [e, aj] = await Promise.all([pedir('/api/estado'), ajustes()]);
  const hay = [e.local && 'local', 'guia', e.conectado && 'internet', e.clave && 'gemini'].filter(Boolean);
  return { hay, actual: hay.includes(aj.motor) ? aj.motor : hay[0], hayLocal: !!e.local, dictaAqui: !!e.dictado && aj.dictado === 'local' };
}

async function modoDe(tipo, id) {
  if (tipo === 'tema') { const t = await temaDeHoy(); return { tipo, titulo: t.title, contenido: t }; }
  if (tipo === 'leccion') { const l = await leccion(id); return { tipo, titulo: l.title, contenido: l }; }
  if (tipo === 'historia') { const x = await historia(id); return { tipo, titulo: x.title, contenido: x }; }
  if (tipo === 'situacion') { const s = SITUACIONES[+id]; if (s) return { tipo, titulo: s[0], contenido: { guion: s[1] } }; }
  if (tipo === 'dialogo') { const d = (await cargarContenido('dialogos')).find((x) => x.id === id); if (!d) throw new Error('That dialogue does not exist.'); return { tipo, titulo: d.titulo, contenido: d }; }
  if (tipo === 'especifico' && id) return { tipo, titulo: id, contenido: { title: id } };
  return { tipo: 'libre', titulo: 'Free talk' };
}

export default async function hablar(caja, [tipo, id]) {
  if (tipo === 'repetir') return repetir(caja, id);
  if (tipo) return sala(caja, await modoDe(tipo, id));
  const [tema, { hay, actual, dictaAqui }, dialogos] = await Promise.all([temaDeHoy().catch(() => null), motores(), cargarContenido('dialogos')]);
  const propio = h('input', { placeholder: 'For example: electric bikes', 'aria-label': 'Your own topic', maxlength: '120' });
  const ir = () => { if (propio.value.trim()) location.hash = `hablar/especifico/${encodeURIComponent(propio.value.trim())}`; };
  propio.onkeydown = (e) => { if (e.key === 'Enter') ir(); };
  const elegirMotor = h('select', { 'aria-label': 'Who you talk to', onchange: async () => { await ajustar('motor', elegirMotor.value); hablar(caja, []); } }, hay.map((m) => h('option', { value: m, selected: m === actual }, MOTORES[m][0])));
  caja.replaceChildren(...[
    h('h1', {}, 'Talk'),
    h('a', { class: 'portada conversar', href: '#hablar/libre' }, espiral(), h('span', { class: 'orbe' }, icono('hablar')), h('span', {}, h('strong', {}, 'Free talk'), ' ', h('span', { class: 'detalle' }, actual === 'guia' ? 'Different questions' : 'About anything you like'))),
    h('div', { class: 'con-quien' }, h('label', {}, 'Talk with', elegirMotor), h('p', { class: 'nota' }, MOTORES[actual][1])),
    h('div', { class: 'columnas' }, tema && h('section', { class: 'bloque' }, h('h2', {}, 'Today’s topic'), h('p', { class: 'titulo', lang: 'en' }, tema.title), h('p', { lang: 'en' }, tema.context),
      h('div', { class: 'fila' }, h('a', { class: 'boton principal', href: '#hablar/tema' }, 'Talk about this'),
        accion('Another topic', 'Looking…', async () => { await otroTema(); await hablar(caja, []); }))),
    h('div', { class: 'lado' }, h('section', { class: 'bloque' }, h('a', { class: 'paso', href: '#hablar/repetir' }, icono('repetir'), h('strong', {}, 'Repeat out loud'), h('span', {}, 'Listen to a sentence and say it the same way'))),
      h('section', { class: 'bloque' }, h('h2', {}, 'Your own topic'), h('div', { class: 'fila' }, propio, h('button', { onclick: ir }, 'Talk'))))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Guided dialogues'), h('p', { class: 'nota' }, 'Six turns with a hint about what to say. Good to break the ice.'),
      h('ul', { class: 'lista rejilla' }, dialogos.map((d) => h('li', {}, h('div', {}, h('a', { href: `#hablar/dialogo/${d.id}` }, d.titulo), h('small', {}, d.escena)), h('small', { class: 'nivel' }, d.nivel))))),
    actual !== 'guia' && h('section', { class: 'bloque' }, h('h2', {}, 'Open situations'), h('ul', { class: 'enlaces' }, SITUACIONES.map(([n], i) => h('li', {}, h('a', { href: `#hablar/situacion/${i}` }, n))))),
    h('p', { class: 'nota' }, ['gemini', 'internet'].includes(actual) ? 'Google can use these conversations to improve its products: do not talk about secret work topics.' : dictaEnTelefono ? 'Your voice is turned into text on this phone and does not leave it.' : dictaAqui ? 'Your voice is turned into text on this PC and does not leave it.' : 'The browser may send your voice to its dictation service to turn it into text: do not talk about secret work topics.'),
  ].filter(Boolean));
}

async function crearCharla(modo, motor, palabras, aj, hayLocal) {
  if (modo.tipo === 'dialogo') return new CharlaDispositivo({ modo, palabras, ajustes: aj, motor: 'dialogo', cerebro: new CerebroDialogo({ dialogo: modo.contenido }) });
  if (motor === 'gemini') return new Charla({ modo, palabras, ajustes: aj });
  if (motor === 'internet') return new CharlaDispositivo({ modo, palabras, ajustes: aj, motor, cerebro: new CerebroConectado({ modo, nivel: aj.nivel, hayLocal }) });
  if (motor === 'local') return new CharlaDispositivo({ modo, palabras, ajustes: aj, motor, cerebro: new CerebroLocal({ modo, nivel: aj.nivel }) });
  return new CharlaDispositivo({ modo, palabras, ajustes: aj, motor, cerebro: new CerebroGuiado({ modo, palabras, banco: modo.tipo === 'libre' ? await bancoDeTemas() : [] }) });
}

async function sala(caja, modo) {
  const [aj, doc, { actual: motor, hayLocal }, camino] = await Promise.all([ajustes(), leer(), motores(), leerDoc('camino')]);
  const dialogo = modo.tipo === 'dialogo', sinGemini = dialogo || motor !== 'gemini';
  // Primero las que practicaste hoy: usarlas hablando es lo que las fija.
  const deHoy = [...new Set((camino.sesiones ?? []).filter((s) => s.fecha === hoyLocal()).flatMap((s) => s.palabras ?? []))].slice(-4).reverse();
  const nombres = new Map(doc.palabras.map((p) => [claveDe(p.texto), p.texto]));
  const palabras = dialogo ? [] : [...new Set([...deHoy.map((k) => nombres.get(claveDe(k)) ?? k), ...elegir(doc.palabras, hoyLocal(), 8).map((p) => p.texto)])].slice(0, 8).map((texto) => ({ texto }));
  let nueva = await crearCharla(modo, motor, palabras, aj, hayLocal);
  let charla, cuadro, oculto, relojFrase;
  if (!caja.isConnected) return undefined;      // ya saliste mientras cargaba
  document.body.classList.add('en-charla');

  const circulo = h('button', { class: 'circulo', 'aria-label': 'Start talking' }, h('span', { class: 'onda' }), h('span', { class: 'nucleo' }));
  const fase = h('p', { class: 'fase', role: 'status' }, 'Tap the circle to start');
  const frase = h('p', { class: 'frase', lang: 'en' });
  const mia = h('p', { class: 'mia', lang: 'en' });
  const pista = h('div', { class: 'pista' }, dialogo && h('p', {}, modo.contenido.escena), modo.tipo === 'leccion' && h('p', { lang: 'en' }, modo.contenido?.challenge));
  const aviso = h('p', { class: 'aviso', role: 'alert', hidden: true });
  const enlaces = h('details', { class: 'enlaces-noticia', hidden: true });
  const tiempo = h('span', { class: 'tiempo' }, '0:00');
  const avisar = (texto, pasajero) => { aviso.textContent = texto; aviso.hidden = !texto; if (pasajero) setTimeout(() => { if (aviso.textContent === texto) aviso.hidden = true; }, 9000); };
  const mostrar = (t) => {
    frase.textContent = t || 'Nothing has been said yet.';
    clearTimeout(oculto);
    oculto = setTimeout(() => { frase.textContent = ''; }, 12000);
  };
  const ejemplo = () => { const p = charla.cerebro.pista; if (p) { charla.anotar({ t: 'ayuda', cual: 'otras' }); mostrar(p.modelo); } };
  const ayudas = h('div', { class: 'ayudas', inert: true },
    h('button', { onclick: () => charla.repetir() }, 'Repeat'), h('button', { onclick: () => charla.repetir(true) }, 'Slower'),
    dialogo ? h('button', { onclick: ejemplo }, 'See an example') : motor !== 'guia' && h('button', { onclick: () => charla.otrasPalabras() }, 'Other words'),
    h('button', { onclick: () => mostrar(charla.verFrase()) }, 'See the sentence'));
  const respuesta = h('input', { placeholder: 'Write your answer in English', 'aria-label': 'Your answer', lang: 'en', maxlength: '500', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'sentences', spellcheck: 'false', enterkeyhint: 'send' });
  const escribir = h('form', { class: 'escribir', hidden: true, onsubmit: (e) => { e.preventDefault(); if (respuesta.value.trim() && charla?.estado === 'lista') { charla.enviar(respuesta.value); respuesta.value = ''; } } }, respuesta, h('button', { class: 'principal' }, 'Send'));
  const teclado = h('button', { hidden: !sinGemini, disabled: true, onclick: () => { if (charla.escrito) { charla.usarVoz(); if (!charla.escrito) { escribir.hidden = true; teclado.textContent = 'Type'; } else avisar(sinDictado(), true); } else charla.usarTeclado(); } }, 'Type');
  const pausa = h('button', { disabled: true, onclick: () => (charla.estado === 'pausada' ? charla.reanudar() : charla.pausar()) }, 'Pause');
  const terminar = h('button', { onclick: () => (charla ? charla.terminar() : (location.hash = 'hablar')) }, 'Exit');

  caja.replaceChildren(h('div', { class: 'sala' },
    h('header', {}, h('h1', {}, modo.titulo), tiempo), aviso,
    h('div', { class: 'centro' }, circulo, fase, pista, frase, mia), enlaces, ayudas, escribir, h('footer', {}, teclado, pausa, terminar)));

  function animar() {
    const f = charla.fase;
    circulo.dataset.fase = f;
    circulo.style.setProperty('--n', Math.min(1, charla.nivel * (f === 'hablando' ? 5 : 9)).toFixed(3));
    const texto = f === 'hablando' && !sinGemini ? '' : f === 'escuchando' && charla.escrito ? 'Your turn' : FASES[f];
    if (fase.textContent !== texto) fase.textContent = texto;
    tiempo.textContent = reloj(charla.ms);
    cuadro = requestAnimationFrame(animar);
  }
  /** En iPhone el dictado se descarga una vez. Se pide antes de empezar, con su tamaño a la vista. */
  async function prepararVoz() {
    const e = await estadoOido();
    if (!caja.isConnected || charla) return;
    const abrir = () => { circulo.disabled = false; pista.replaceChildren(...inicial); fase.textContent = 'Tap the circle to start'; };
    if (e === 'listo') { cargarOido().catch(() => {}); return; }
    const inicial = [...pista.childNodes];
    circulo.disabled = true;
    fase.textContent = 'Set up your voice';
    const nota = h('p', { role: 'status' }, e === 'fallo' ? 'Last time the app closed while it was setting up dictation: the phone may be low on memory. Close other apps and try again, or answer by typing. You can also dictate with the keyboard microphone.'
      : `To hear you, Cubun needs to download English dictation once (${MB_DICTADO} MB). Use Wi-Fi and keep the app open. Your voice stays on the phone.`);
    const bajar = h('button', { class: 'principal', onclick: async () => {
      bajar.disabled = true;
      nota.textContent = 'Getting ready…';
      try { await cargarOido((p) => { nota.textContent = p < 99 ? `Downloading… ${p}%` : 'Almost there…'; }); if (!charla) { abrir(); avisar('Ready. You can talk now.', true); } } catch (err) { nota.textContent = err.message; bajar.textContent = 'Try again'; bajar.disabled = false; }
    } }, e === 'fallo' ? 'Try again' : 'Download');
    pista.replaceChildren(nota, h('div', { class: 'fila' }, bajar, h('button', { onclick: abrir }, 'Type this time')));
  }
  if (dictaEnTelefono && sinGemini) prepararVoz();
  circulo.onclick = () => {
    if (charla) { if (charla.estado === 'pausada') charla.reanudar(); else charla.tocar?.(); return; }
    avisar('');
    charla = nueva;
    circulo.setAttribute('aria-label', 'Voice assistant');
    terminar.textContent = 'Finish';
    const oir = (tipo, f) => charla.addEventListener(tipo, (e) => f(e.detail));
    oir('estado', ({ estado }) => {
      ayudas.inert = teclado.disabled = estado !== 'lista';
      pausa.disabled = !['lista', 'pausada', 'reconectando'].includes(estado);
      pausa.textContent = estado === 'pausada' ? 'Resume' : 'Pause';
    });
    oir('aviso', (d) => avisar(d.texto, d.pasajero));
    oir('escribir', ({ motivo, parcial }) => { if (parcial && !respuesta.value) respuesta.value = parcial; escribir.hidden = false; teclado.textContent = 'Talk'; if (motivo) avisar(motivo, true); respuesta.focus(); });
    for (const t of ['sinVoz', 'pendiente']) oir(t, ({ texto }) => mostrar(texto));
    oir('pista', (p) => { pista.replaceChildren(h('small', {}, `${p.paso} of ${p.de}`), h('p', {}, p.pide)); });
    oir('parcial', ({ texto }) => { mia.textContent = texto.length > 240 ? `…${texto.slice(-240)}` : texto; clearTimeout(relojFrase); });
    oir('dice', ({ texto }) => { if (charla.muda) mostrar(texto); clearTimeout(relojFrase); relojFrase = setTimeout(() => { mia.textContent = ''; }, 2500); });
    if (sinGemini) oir('correccion', (e) => { avisar(`Better: ${e.better}`, true); });
    oir('enlaces', ({ items }) => {
      enlaces.replaceChildren(h('summary', {}, 'Sources used'), h('ul', {}, items.map((n) => h('li', {}, h('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer' }, `${n.source}: ${n.title}`)))));
      enlaces.hidden = false;
    });
    oir('fin', ({ motivo }) => {
      cancelAnimationFrame(cuadro);
      if (location.hash.startsWith('#hablar/') && caja.isConnected) resumen(caja, charla, motivo);
    });
    charla.empezar();
    animar();
  };
  return () => { cancelAnimationFrame(cuadro); clearTimeout(oculto); clearTimeout(relojFrase); charla?.terminar(); };
}

/** El corrector usa reglas y puede equivocarse: esto apaga la regla para las próximas charlas. */
const noEra = (e) => e.reglas.map((r) => h('button', { class: 'discreto', onclick: async (ev) => {
  const b = ev.currentTarget;
  b.disabled = true;
  try { await ajustar('sinReglas', [...new Set([...((await ajustes()).sinReglas ?? []), r])]); b.replaceWith(h('small', {}, 'Done: I will not mark this again. You can turn it back on in Settings.')); } catch (err) { b.disabled = false; b.textContent = err.message; }
} }, e.reglas.length > 1 ? `It was not a mistake: “${r}”` : 'It was not a mistake'));
export function detalleCharla(eventos) {
  const vistos = new Set();
  const errores = eventos.filter((e) => e.t === 'error').filter((e) => { const k = `${e.said}|${e.better}`.toLowerCase(); return !vistos.has(k) && vistos.add(k); });
  const m = resumir(eventos);
  return [
    cifras([[reloj(duracionMs(eventos)), 'Length'], [`${num(m.hablaMs / 60000, 1)} min`, 'You talked'], [num(m.ppm), 'Words per minute'], [num(m.porRespuesta, 1), 'Words per answer'],
      [m.sinTexto === null ? '–' : `${num(m.sinTexto)}%`, 'Understood without reading'], [m.errores, 'Mistakes noted']]),
    h('section', { class: 'bloque' }, h('h2', {}, 'Corrections'),
      errores.length ? h('ul', { class: 'correcciones', lang: 'en' }, errores.map((e) => h('li', {}, h('s', {}, e.said), h('b', {}, e.better), e.nota && h('small', {}, e.nota), e.reglas && noEra(e)))) : h('p', {}, 'I found no mistakes that I know. There may be others.')),
    h('details', { class: 'bloque' }, h('summary', {}, 'Read the conversation'), h('div', { class: 'texto', lang: 'en' },
      eventos.filter((e) => e.t === 'yo' || e.t === 'coach').map((e) => h('p', { class: e.t }, h('b', {}, e.t === 'yo' ? 'You ' : 'Coach '), e.texto)))),
  ];
}

async function resumen(caja, charla, motivo) {
  document.body.classList.remove('en-charla');
  const errores = charla.eventos.filter((e) => e.t === 'error');
  const usadas = charla.palabras.filter((p) => p.resultado);
  const [fija, { hay }] = await Promise.all([errores.length ? leccionPara(errores) : null, motores()]).catch(() => [null, { hay: [] }]);
  await charla.guardado;                     // los minutos de esta charla ya cuentan para el plan
  const sigue = await seguirPlan('boton');
  const gemini = hay.includes('gemini'), d = charla.cerebro?.d;
  caja.replaceChildren(...[
    h('h1', { tabIndex: -1 }, 'Summary'), h('p', { class: 'nota' }, charla.modo.titulo), motivo && h('p', { class: 'error', role: 'alert' }, motivo),
    d && charla.cerebro.terminado && h('p', { class: 'titulo' }, `${charla.cerebro.logrados} of ${d.turnos.length} answers on the first or second try`),
    ...detalleCharla(charla.eventos),
    usadas.length > 0 && h('section', { class: 'bloque' }, h('h2', {}, 'Your words'), h('ul', { class: 'fichas', lang: 'en' }, usadas.map((p) => h('li', { class: p.resultado }, p.texto)))),
    h('div', { class: 'fila' },
      errores.length > 0 && fija && h('a', { class: 'boton principal', href: `#lecciones/${fija.id}` }, `Review: ${fija.title}`),
      errores.length > 0 && charla.motor !== 'dialogo' && gemini && accion('Make a lesson from these mistakes', 'Making the lesson…', async () => {
        const l = await crearLeccion({ origen: 'errores', titulo: 'Mistakes from your talk', material: `Mistakes the learner made while speaking:\n${errores.slice(0, 12).map((e) => `- "${e.said}" should be "${e.better}" (${e.nota})`).join('\n')}` });
        location.hash = `lecciones/${l.id}`;
      }),
      h('a', { class: 'boton', href: '#hablar' }, 'Another talk'), sigue),
  ].filter(Boolean));
  caja.querySelector('h1').focus({ preventScroll: true });
  if (caja.isConnected) window.scrollTo(0, 0);
}
