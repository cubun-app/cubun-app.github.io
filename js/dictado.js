// Pasa tu voz a texto sin Gemini. En el PC, con el dictado local (whisper.cpp); en iPhone, con uno que corre en el teléfono (oido.js); si no están, con el del navegador, que en Chrome necesita internet.
import { ajustes, pedir } from './almacen.js';
import { esIOS } from './dom.js';
import { aWav, aBase64, Microfono } from './audio.js';
import { Medidor } from './medidor.js';
import { Habla } from './metricas.js';
import { cargarOido, estadoOido, oidoCargado, transcribir as transcribirAqui } from './oido.js';

const Motor = () => globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
let local = false, caido = false;
export const dictaEnPC = () => local;
/** En iPhone nunca se usa el dictado del navegador. */
export const dictaEnTelefono = esIOS;
export const hayDictado = () => (esIOS ? oidoCargado() : local || (!caido && !!Motor()));
export const sinDictado = () => (esIOS ? 'Para hablar falta el dictado del teléfono. Sal y vuelve a entrar a la charla para prepararlo.' : caido ? 'El dictado de este PC no arrancó: escribe tus respuestas. Si prefieres el del navegador, elígelo en Ajustes.' : 'Este navegador no tiene dictado: escribe tus respuestas.');
/** Elige y prende el dictado antes de una charla. Si elegiste el de este PC y falla, tu voz no se manda al del navegador: se escribe. */
export async function prepararDictado() {
  local = caido = false;
  if (esIOS) { if (await estadoOido() === 'listo') await cargarOido().catch(() => {}); return; }
  try {
    if (!(await pedir('/api/estado')).dictado || (await ajustes()).dictado !== 'local') return;
    await pedir('/api/local/prender', { que: 'dictado' });
    local = true;
  } catch { caido = true; }
}

const MENSAJES = {
  'not-allowed': 'No hay permiso para usar el micrófono. Permítelo en los ajustes del navegador o del teléfono.',
  'service-not-allowed': 'Este navegador no deja usar el dictado aquí.',
  'audio-capture': 'No encontré ningún micrófono.',
  network: 'El dictado necesita internet y no pudo conectarse.',
  'language-not-supported': 'El dictado no acepta ese acento. Cambia el acento en Ajustes.',
};

/**
 * Escucha un turno completo. Termina tras `silencioMs` sin oír nada nuevo, o al llamar a terminar().
 * promesa → {texto, hablaMs, pausas?, oyo?}; texto vacío si no hablaste en `esperaMs` (oyo: hubo voz, pero no salió texto). cancelar() descarta todo.
 */
export const escuchar = (opciones) => (local || esIOS ? escucharLocal(opciones) : escucharNavegador(opciones));
function escucharNavegador({ acento = 'en-US', silencioMs = 1200, esperaMs = 12000, alParcial = () => {} } = {}) {
  let r, reloj, listo, fallo, cerrado = false, previo = '', actual = '', inicio = 0, ultima = 0, vacios = 0, rapido = 0, empezo = false;
  const promesa = new Promise((a, b) => { listo = a; fallo = b; });
  const texto = () => `${previo} ${actual}`.replace(/\s+/g, ' ').trim();
  const cerrar = (f) => {
    if (cerrado) return;
    cerrado = true;
    clearTimeout(reloj);
    if (r) { r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch { /* ya estaba cerrado */ } }
    f();
  };
  const terminar = () => cerrar(() => listo({ texto: texto(), oyo: !!inicio, hablaMs: ultima ? Math.max(400, Math.round(ultima - inicio)) : 0 }));
  const esperar = (ms) => { clearTimeout(reloj); reloj = setTimeout(terminar, ms); };

  function abrir() {
    r = new (Motor())();
    r.lang = acento;
    r.interimResults = true;
    r.continuous = !matchMedia('(pointer: coarse)').matches;      // en el celular el modo continuo repite frases
    r.maxAlternatives = 1;
    r.onstart = () => { if (!empezo) { empezo = true; esperar(esperaMs); } };      // no cuenta el tiempo de leer los permisos
    r.onspeechstart = () => { inicio ||= performance.now(); if (!texto()) esperar(esperaMs); };
    r.onresult = (e) => {
      const partes = [];
      for (const x of e.results) {
        const t = x[0].transcript.trim();
        // Algunos Android entregan cada resultado como repetición ampliada del anterior.
        if (partes.length && t.toLowerCase().startsWith(partes.at(-1).toLowerCase())) partes[partes.length - 1] = t; else if (t) partes.push(t);
      }
      actual = partes.join(' ');
      if (!texto()) return;
      ultima = performance.now();
      inicio ||= ultima - 400;
      vacios = 0;
      alParcial(texto());
      esperar(Math.max(700, silencioMs));
    };
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') cerrar(() => fallo(Object.assign(new Error(MENSAJES[e.error] ?? 'El dictado falló.'), { dictado: e.error }))); };
    // El navegador corta solo cada cierto tiempo: se vuelve a abrir mientras siga corriendo el turno.
    r.onend = () => {
      if (cerrado) return;
      previo = texto();
      actual = '';
      if (++vacios > 12 || rapido > 6) return terminar();
      const desde = performance.now();
      setTimeout(() => { if (!cerrado) try { abrir(); } catch (err) { cerrar(() => fallo(err)); } }, 120);
      rapido = desde - abierto < 400 ? rapido + 1 : 0;
    };
    const abierto = performance.now();
    r.start();
  }
  if (!Motor()) fallo(new Error('Este navegador no tiene dictado.'));
  else try { abrir(); if (!empezo) esperar(60000); } catch (e) { fallo(e); }
  return { promesa, terminar, cancelar: () => cerrar(() => listo({ texto: '', hablaMs: 0, cancelado: true })), get activo() { return !!texto(); }, nivel: null };
}

const EXTRA = 4000;      // ms de más si la frase quedó a medias: «I think that the…»
const A_MEDIAS = /(?:\.\.\.|…|,|-)$|\b(?:and|but|because|or|if|when|while|the|a|an|my|your|his|her|our|their|of|for|with|from|about|how|to|in|at|on|is|are|was|were|am|i|we|they|very|really|um|uh|well)[.?!]?$/i;
export const quedoAMedias = (t) => A_MEDIAS.test(String(t).trim());
const PREVIO = 10, ADELANTO = 550, TRAMO = 8000 / 40, TOPE = 5 * 60000, PACIENCIA = 45000;       // bloques de 40 ms antes de la voz; ms de silencio para empezar a transcribir; bloques de un tramo; ms que dura un turno; ms que se espera el texto
/** Junta los tramos: el punto que el dictado pone al final de cada uno sobra si la frase seguía. */
export const unir = (partes) => partes.map((x) => x.trim()).filter(Boolean).reduce((a, b) => {
  const w = a.match(/([\w']+)\W*$/)?.[1];          // la última palabra puede oírse también al empezar el tramo siguiente
  if (w && b.toLowerCase().startsWith(`${w.toLowerCase()} `)) b = b.slice(w.length + 1);
  const sigue = /^(?:[a-z]|(?:And|But|So|Because|Or|Which)\b)/.test(b);
  return a ? `${a.replace(/\s*(?:\.{2,}|…)$/, '').replace(sigue ? /[.,]$/ : /$^/, '')} ${sigue && !/^I\b/.test(b) ? b[0].toLowerCase() + b.slice(1) : b}` : b;
}, '');
let mic, usar = null, abriendo, ctx = null;
/** Se llama dentro de un toque: el iPhone solo abre audio así, y los turnos siguientes lo reutilizan. */
export function permitirMicrofono() { if (!esIOS) return; if (!ctx || ctx.state === 'closed') ctx = new AudioContext(); ctx.resume().catch(() => {}); }
/** Cierra el micrófono del dictado local. Se llama al pausar o terminar. */
export function soltarMicrofono() { usar = null; const m = mic; mic = abriendo = null; m?.cerrar().catch(() => {}); }
function abrirMicrofono() {
  if (abriendo) return abriendo;
  const m = mic = new Microfono(ctx);
  let tarde;
  const limite = new Promise((_, no) => { tarde = setTimeout(() => no(Object.assign(new Error('lento'), { lento: true })), 20000); });       // incluye leer el permiso
  return abriendo = Promise.race([limite, m.abrir((b) => usar?.(b), () => { if (mic === m) { const u = usar; soltarMicrofono(); u?.({ perdido: true }); } })]).finally(() => clearTimeout(tarde))
    .then(() => { if (mic !== m) m.cerrar(); }, (e) => { if (mic === m) mic = abriendo = null; m.cerrar().catch(() => {}); throw e; });
}
const ERRORES_MIC = { NotAllowedError: 'not-allowed', NotFoundError: 'audio-capture' };

function escucharLocal({ silencioMs = 1200, esperaMs = 12000, pistas = '', alParcial = () => {}, alCerrar = () => {} } = {}) {
  let listo, fallo, cerrado = false, pide = null, rms = 0, extra = 0, inicio = 0, reloj, pulso, visto, cancelado = false;
  const promesa = new Promise((a, b) => { listo = a; fallo = b; });
  const bloques = [], tramos = [], medidor = new Medidor(silencioMs), habla = new Habla();
  const cerrar = (f) => { if (cerrado) return; cerrado = true; clearTimeout(reloj); clearInterval(pulso); if (usar === alBloque) usar = null; if (esIOS) soltarMicrofono(); f(); };          // con el micrófono abierto, el iPhone baja la voz del asistente
  // Empieza a transcribir en cuanto callas; si sigues hablando, ese intento se descarta. Pasados unos segundos ya no se descarta:
  // queda como tramo listo y lo siguiente se transcribe aparte. Así una respuesta larga no se repite entera en cada pausa ni se pierde.
  const pedirTexto = (audio, corte) => (esIOS ? transcribirAqui(audio, corte.signal).then(unir) : pedir('/api/local/oir', audio, { signal: corte.signal, headers: pistas ? { 'X-Pistas': encodeURIComponent(pistas) } : {} }).then((r) => r.texto));
  const texto = () => unir([...tramos, pide].map((x) => x?.texto ?? ''));
  function transcribir() {
    pide?.corte.abort();
    extra = 0;
    const corte = new AbortController(), audio = esIOS ? bloques.slice() : aWav(bloques.map(aBase64), 16000);
    const p = pide = { hasta: medidor.ultimaVoz, corte, bloques: bloques.length, texto: '' };
    p.promesa = pedirTexto(audio, corte).catch((e) => { if (corte.signal.aborted) throw e; return pedirTexto(audio, corte); }).then((t) => { p.texto = t; }).finally(() => { p.listo = true; });
    p.promesa.then(() => { if (!cerrado && medidor.ultimaVoz === p.hasta && p.texto) { extra = quedoAMedias(p.texto) ? EXTRA : 0; alParcial(texto()); } }, () => {});
    return p;
  }
  function guardarTramo() {
    tramos.push(pide);
    bloques.splice(0, Math.max(0, pide.bloques - PREVIO / 2));
    pide = null;
  }
  const terminar = () => cerrar(async () => {
    if (!inicio) return listo({ texto: '', hablaMs: 0 });
    alCerrar();
    if (pide?.hasta !== medidor.ultimaVoz) transcribir();
    const partes = [...tramos, pide];
    let tope;
    const fallas = (await Promise.race([Promise.allSettled(partes.map((x) => x.promesa)), new Promise((r) => { tope = setTimeout(() => r(null), PACIENCIA); })]))?.filter((x) => x.status === 'rejected');
    clearTimeout(tope);
    if (!fallas) partes.forEach((x) => x.corte.abort());
    // Lo que sí se entendió se usa aunque falte un pedazo.
    if (cancelado) listo({ texto: '', hablaMs: 0, cancelado: true });
    else if (texto() || !fallas?.length) listo({ texto: texto(), oyo: true, ...habla.tomar(), ...((!fallas || fallas.length > 0) && { incompleto: true }) });
    else fallo(fallas[0].reason);
  });
  function alBloque({ pcm, rms: r, perdido }) {
    if (perdido && inicio) return terminar();          // lo que ya dijiste no se pierde
    if (perdido) return cerrar(() => fallo(Object.assign(new Error('Se perdió el micrófono.'), { dictado: 'audio-capture' })));
    const ahora = visto = performance.now();
    rms = r;
    medidor.bloque(r, ahora);
    bloques.push(pcm);
    if (medidor.ultimaVoz === null) { if (bloques.length > PREVIO) bloques.shift(); return; }
    if (!inicio) { inicio = ahora; clearTimeout(reloj); }
    habla.bloque(medidor.hayVoz, ahora);
    if (pide && medidor.ultimaVoz !== pide.hasta && pide.bloques >= TRAMO) guardarTramo();
    const callado = ahora - medidor.ultimaVoz;
    // Mientras no llega el texto no se sabe si la frase quedó a medias: se espera un poco más, que igual hace falta para contestar.
    const margen = pide?.hasta === medidor.ultimaVoz && !pide.listo ? EXTRA : extra;
    if (callado >= silencioMs + margen || ahora - inicio > TOPE) terminar();
    else if (callado >= ADELANTO && pide?.hasta !== medidor.ultimaVoz) transcribir();
  }
  abrirMicrofono().then(() => { if (cerrado) return; usar = alBloque; visto = performance.now(); reloj = setTimeout(terminar, esperaMs);
    // Un micrófono que se queda mudo sin avisar dejaría la charla esperando para siempre.
    pulso = setInterval(() => { if (performance.now() - visto > 6000) { soltarMicrofono(); alBloque({ perdido: true }); } }, 2000); }, (e) => { const tipo = ERRORES_MIC[e.name]; cerrar(() => fallo(Object.assign(new Error(MENSAJES[tipo] ?? (e.lento ? 'El micrófono no respondió.' : 'No se pudo abrir el micrófono.')), { dictado: tipo }))); });
  return { promesa, terminar, cancelar: () => { cancelado = true; for (const x of [...tramos, pide]) x?.corte.abort(); cerrar(() => listo({ texto: '', hablaMs: 0, cancelado: true })); }, get activo() { return !!inicio; }, get nivel() { return rms; } };
}
