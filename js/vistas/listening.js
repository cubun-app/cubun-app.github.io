import { h, accion, cuestionario, reloj } from '../dom.js';
import { audioDe, cambiar, crearHistoria, fijas, historia, historias } from '../historias.js';
import { CATEGORIAS, temaDeHoy } from '../temas.js';
import { actualizar, hayGemini, pedir } from '../almacen.js';
import { sumar } from '../avance.js';
import { agregarPlan } from '../plan.js';
import { claveDe, combinar, elegir, hoyLocal, leer, sumarDias } from '../vocabulario.js';
import { callar, decir, frasesDe, hayVoz, Lector } from '../voz.js';
import { comparar } from './repetir.js';

export const ACENTOS = { 'en-US': 'Estados Unidos', 'en-GB': 'Reino Unido', 'en-AU': 'Australia', 'en-IN': 'India' };
const TIPOS = { ...CATEGORIAS, people: 'Gente', city: 'Ciudad', nature: 'Naturaleza', food: 'Comida', money: 'Dinero' };
const nota = (x) => h('small', { class: x.nota === null ? 'oculto' : 'sello' }, x.nota === null ? 'Sin responder' : `${x.nota} %`);

export default async function vista(caja, [id]) {
  if (id) return una(caja, await historia(id), await hayGemini());
  const [lista, todas, gemini] = await Promise.all([historias(), fijas(), hayGemini()]);
  const largo = h('select', { 'aria-label': 'Duración' }, h('option', { value: 'corta' }, 'Corta, 1 minuto'), h('option', { value: 'media' }, 'Media, 2 minutos'));
  const propio = h('input', { placeholder: 'Por ejemplo: a trip that went wrong', 'aria-label': 'Tema de la historia', maxlength: '200' });
  const crear = async (material, palabras) => { location.hash = `listening/${(await crearHistoria({ material, palabras, largo: largo.value })).id}`; };
  const orden = [...todas].sort((a, b) => (a.nota !== null) - (b.nota !== null));
  caja.replaceChildren(...[
    h('h1', {}, 'Listening'),
    h('p', { class: 'entrada' }, 'Escucha sin texto, responde y después léelo.'),
    h('section', { class: 'bloque' }, h('h2', {}, 'Historias'), h('p', { class: 'nota' }, `${todas.filter((x) => x.nota !== null).length} de ${todas.length} respondidas`),
      h('ul', { class: 'lista rejilla' }, orden.map((x) => h('li', {}, h('div', {}, h('a', { href: `#listening/${x.id}`, lang: 'en' }, x.title), h('small', {}, `${TIPOS[x.cat] ?? 'Historia'}, ${x.nivel}`)), nota(x))))),
    (lista.length > 0 || gemini) && h('section', { class: 'bloque' }, h('h2', {}, 'A tu medida'),
      lista.length > 0 && h('ul', { class: 'lista' }, lista.map((x) => h('li', {}, h('a', { href: `#listening/${x.id}`, lang: 'en' }, x.title), nota(x)))),
      gemini && h('details', {}, h('summary', {}, 'Crear otra con Gemini'), h('p', { class: 'nota' }, 'Usa el cupo gratuito de tu clave una sola vez; después queda guardada.'), h('div', { class: 'fila' }, largo),
        h('div', { class: 'fila' },
          accion('Con mis palabras', 'Escribiendo…', async () => { const ps = elegir((await leer()).palabras, hoyLocal(), 6).map((p) => p.texto); await crear('A surprising everyday story with a small twist.', ps); }),
          accion('Del tema de hoy', 'Escribiendo…', async () => { const t = await temaDeHoy(); await crear(`Topic: ${t.title}. ${t.context}${t.source ? ` Source: ${t.source}. This is news: use only these facts.` : ' Write a personal story about it.'}`); }),
          accion('Una noticia', 'Escribiendo…', async () => {
            const usadas = new Set(lista.map((x) => x.url));
            const { items } = await pedir('/api/noticias?tema=science');
            const n = items.find((x) => !usadas.has(x.url)) ?? items[0];
            if (!n) throw new Error('No hay noticias en este dispositivo. Prueba con otro tema.');
            const x = await crearHistoria({ largo: 'corta', material: `News. Source: ${n.source}. Date: ${n.date}. ${n.title}. ${n.summary}` });
            await cambiar(x.id, () => ({ url: n.url, source: n.source }));
            location.hash = `listening/${x.id}`;
          })),
        h('div', { class: 'fila' }, propio, accion('Crear', 'Escribiendo…', async () => { if (!propio.value.trim()) throw new Error('Escribe el tema.'); await crear(propio.value.trim()); })))),
  ].filter(Boolean));
}

/* Dos formas de oír la misma historia, con los mismos controles: {tocar, atras, ir(0..1), ritmo, acento, cerrar}. alCambiar({sonando, va, texto}) */
function conDispositivo(x, acento, alCambiar) {
  const l = new Lector(x.text, { acento, alCambiar: () => alCambiar({ sonando: l.sonando, va: l.frases.length ? l.i / l.frases.length : 0, texto: `Frase ${Math.min(l.i + 1, l.frases.length)} de ${l.frases.length}`, error: l.error && 'Este dispositivo no pudo leer la historia. En Chrome las voces necesitan internet.' }) });
  return { async listo() { if (!(await hayVoz())) throw new Error('No encontré una voz en inglés en este dispositivo. En Chrome necesitas internet.'); l.alCambiar(); },
    tocar: () => (l.sonando ? l.pausar() : l.tocar()), atras: () => l.ir(l.i - 1), ir: (p) => l.ir(Math.floor(p * l.frases.length)), ritmo: (v) => l.cambiar({ ritmo: v * 0.95 }), acento: async (a) => l.cambiar({ acento: a }), cerrar: () => l.pausar() };
}
function conGemini(x, acento, alCambiar) {
  const audio = new Audio();
  let url, viva = true, v = 1;
  audio.preservesPitch = true;
  audio.onplay = audio.onpause = audio.ontimeupdate = () => { if (viva && audio.duration) alCambiar({ sonando: !audio.paused, va: audio.currentTime / audio.duration, texto: `${reloj(audio.currentTime * 1000)} / ${reloj(audio.duration * 1000)}` }); };
  async function cargar(cual) {
    audio.pause();
    const blob = await audioDe(x, cual);
    if (!viva) return;
    if (url) URL.revokeObjectURL(url);
    audio.src = url = URL.createObjectURL(blob);
    audio.playbackRate = v;
  }
  return { listo: () => cargar(acento), tocar: () => { if (!audio.paused) return audio.pause(); callar(); return audio.play(); }, atras: () => { audio.currentTime = Math.max(0, audio.currentTime - 5); }, ir: (p) => { if (audio.duration) audio.currentTime = p * audio.duration; },
    ritmo: (r) => { v = audio.playbackRate = r; }, acento: cargar, cerrar: () => { viva = false; audio.pause(); audio.removeAttribute('src'); if (url) URL.revokeObjectURL(url); } };
}

/** Pasa una palabra de la historia, con su ficha, a la lista de Palabras. */
function agregar(w) {
  const listo = () => h('small', {}, `${w.ficha.es.join(', ')}. En tus palabras`), sitio = h('span', {});
  const boton = accion('Agregar a mis palabras', 'Agregando…', async () => {
    const k = claveDe(w.word);
    await actualizar('fichas', (d) => { d.fichas = { [k]: w.ficha, ...d.fichas }; });
    await actualizar('palabras', (d) => { d.palabras = combinar(d.palabras ?? [], [{ texto: w.word, preply: 'ready' }], d.borradas).palabras; });
    sitio.replaceChildren(listo());
  }, 'discreto');
  leer().then(({ palabras }) => sitio.replaceChildren(palabras.some((p) => claveDe(p.texto) === claveDe(w.word)) ? listo() : boton)).catch(() => {});
  return sitio;
}

/** Tres frases de la historia para escribir de oído. Compara palabra por palabra; no necesita micrófono. */
function dictado(x, acento, alAbrir) {
  const cortas = frasesDe(x.text.replace(/\s+/g, ' ')).filter((f) => { const n = f.split(' ').length; return n >= 5 && n <= 11 && !/["“”\d]/.test(f); });
  const paso = Math.max(1, Math.floor(cortas.length / 3)), elegidas = [0, 1, 2].map((i) => cortas[i * paso]).filter(Boolean);
  if (elegidas.length < 3) return '';
  const filas = elegidas.map((f, i) => {
    const campo = h('input', { lang: 'en', 'aria-label': `Frase ${i + 1}`, placeholder: 'Escribe lo que oyes', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '200' });
    const sale = h('div', { role: 'status' }), oir = (lento) => { alAbrir(); decir(f, { acento: acento(), lento }); };
    const form = h('form', { class: 'fila', onsubmit: (e) => {
      e.preventDefault();
      if (!campo.value.trim()) return;
      const c = comparar(f, campo.value);
      sale.replaceChildren(h('p', { lang: 'en' }, c.palabras.flatMap((p) => [h('span', { class: p.bien ? 'oida' : 'no-oida' }, p.texto), ' '])), h('p', { class: 'nota' }, c.acierto === 100 ? 'Todo bien.' : `${c.acierto} % de las palabras. Las marcadas faltaron o cambiaron.`));
    } }, campo, h('button', {}, 'Comprobar'));
    return h('li', {}, h('div', { class: 'escucha' }, h('button', { onclick: () => oir(false), 'aria-label': `Escuchar la frase ${i + 1}` }, 'Escuchar'), h('button', { onclick: () => oir(true), 'aria-label': `Escuchar despacio la frase ${i + 1}` }, 'Despacio')), form, sale);
  });
  return h('details', { class: 'bloque' }, h('summary', {}, 'Dictado: tres frases'), h('p', { class: 'nota' }, 'Escucha y escribe. No cuentan las mayúsculas ni la puntuación.'), h('ol', { class: 'preguntas' }, filas));
}

function una(caja, x, gemini) {
  let fuente, viva = true, contada = false, vuelta = 0;
  const estado = h('p', { class: 'nota', role: 'status' });
  const barra = h('input', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': 'Posición', disabled: true });
  const tiempo = h('span', { class: 'tiempo' });
  const tocar = h('button', { class: 'principal tocar', disabled: true, onclick: () => fuente.tocar() }, 'Escuchar');
  const atras = h('button', { disabled: true, onclick: () => fuente.atras() }, 'Atrás');
  const velocidad = h('select', { 'aria-label': 'Velocidad', onchange: () => fuente.ritmo(+velocidad.value) }, [['0.75', 'Despacio'], ['0.9', 'Un poco lento'], ['1', 'Normal'], ['1.15', 'Rápido']].map(([v, t]) => h('option', { value: v, selected: v === '1' }, t)));
  const acento = h('select', { 'aria-label': 'Acento', onchange: () => esperar(() => fuente.acento(acento.value)) }, Object.entries(ACENTOS).map(([v, t]) => h('option', { value: v, selected: v === x.acento }, t)));
  const voz = h('select', { 'aria-label': 'Voz', onchange: () => abrir() }, h('option', { value: 'dispositivo' }, 'Voz del dispositivo'), h('option', { value: 'gemini' }, 'Voz de Gemini'));
  const controles = (si) => { tocar.disabled = atras.disabled = barra.disabled = !si; };
  const cambio = ({ sonando, va, texto, error }) => {
    if (!viva) return;
    tocar.textContent = sonando ? 'Pausar' : 'Escuchar';
    barra.value = va * 1000;
    tiempo.textContent = texto;
    barra.setAttribute('aria-valuetext', texto);
    if (error) estado.textContent = error;
    if (sonando && !contada) { contada = true; cambiar(x.id, (y) => ({ veces: (y.veces ?? 0) + 1 })).catch(() => {}); }
  };
  barra.onchange = () => fuente.ir(barra.value / 1000);

  async function esperar(f) {
    const mia = ++vuelta;
    controles(false);
    acento.disabled = true;
    estado.textContent = voz.value === 'gemini' ? 'Preparando la voz. La primera vez puede tardar medio minuto…' : '';
    try {
      await f();
      if (!viva || mia !== vuelta) return;
      estado.textContent = '';
      controles(true);
    } catch (e) { if (viva && mia === vuelta) estado.replaceChildren(e.message, ' ', h('button', { onclick: () => abrir() }, 'Reintentar'), ' ', voz.value === 'gemini' ? h('button', { onclick: () => { voz.value = 'dispositivo'; abrir(); } }, 'Usar la voz del dispositivo') : h('a', { href: `#hablar/historia/${x.id}` }, 'Comentarla con el asistente')); }
    acento.disabled = false;
  }
  function abrir() {
    fuente?.cerrar();
    fuente = (voz.value === 'gemini' ? conGemini : conDispositivo)(x, acento.value, cambio);
    fuente.ritmo(+velocidad.value);
    return esperar(() => fuente.listo());
  }

  const texto = h('details', { class: 'bloque' }, h('summary', {}, 'Ver el texto'), h('div', { class: 'texto', lang: 'en' }, x.text.split(/\n\s*\n/).map((p) => h('p', {}, p))),
    h('h2', {}, 'Palabras útiles'), h('dl', { class: 'glosario', lang: 'en' }, x.words.map((w) => [h('dt', {}, w.word), h('dd', {}, w.meaning, w.ficha && h('div', { lang: 'es' }, agregar(w)))])));
  const escribe = dictado(x, () => acento.value, () => { if (tocar.textContent === 'Pausar') fuente.tocar(); });
  const fin = h('div', { class: 'cierre', hidden: true });
  const alTerminar = async (bien, total) => {
    fin.replaceChildren(h('p', { class: 'titulo' }, `Entendiste ${bien} de ${total}`), h('div', { class: 'fila' }, h('a', { class: 'boton principal', href: `#hablar/historia/${x.id}` }, 'Contarla con tus palabras'), h('a', { class: 'boton', href: '#listening' }, 'Otra historia')));
    fin.hidden = false;
    texto.open = true;
    if (x.hecha && escribe) escribe.open = true;
    await sumar('historia', x.id, 10 + bien, { bien, de: total });
    await cambiar(x.id, (y) => ({ nota: Math.max(y.nota ?? 0, Math.round((bien * 100) / total)), ...(y.hecha && y.hecha <= sumarDias(hoyLocal(), -7) && { repasada: 1 }), hecha: hoyLocal() })).catch((e) => fin.append(h('p', { class: 'error', role: 'alert' }, `No se guardó la nota: ${e.message}`)));
    await agregarPlan(fin.querySelector('.fila'));
  };
  caja.replaceChildren(h('a', { class: 'volver', href: '#listening' }, 'Listening'), h('h1', { lang: 'en' }, x.title),
    x.url && h('p', { class: 'nota' }, 'Basada en ', h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.source)) || '',
    h('div', { class: 'reproductor' }, h('div', { class: 'fila' }, tocar, atras, tiempo), barra, h('div', { class: 'fila' }, velocidad, acento, gemini ? voz : ''), estado),
    h('section', { class: 'bloque' }, h('h2', {}, 'Qué entendiste'), cuestionario(x.questions, alTerminar)), fin, escribe, texto);
  abrir();
  return () => { viva = false; fuente.cerrar(); callar(); };
}
