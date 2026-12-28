import { Microfono, Reproductor, aWav } from './audio.js';
import { SesionLive } from './live.js';
import { Medidor } from './medidor.js';
import { Habla } from './metricas.js';
import { CharlaBase } from './charla-base.js';
import { limpiar } from './vocabulario.js';
import { pedir } from './almacen.js';
import { instrucciones, NOTICIAS, OTRAS_PALABRAS, REGISTRAR, SALUDO, USADA } from './tutor.js';

const AVISO_TOKENS = 50000;      // el tope gratuito es 65.000 por minuto
let parlante;                    // uno solo para toda la app: el iPhone limita cuántos se pueden abrir

/** Mensaje claro para cada fallo conocido; lo demás se muestra tal cual. */
export function explicar(e) {
  const texto = e.message ?? '';
  if (e.name === 'NotAllowedError') return 'No hay permiso para usar el micrófono. Permítelo en los ajustes del navegador y vuelve a empezar.';
  if (e.name === 'NotFoundError') return 'No encontré ningún micrófono.';
  if (e.name === 'NotReadableError') return 'Otro programa está usando el micrófono, o el sistema lo tiene bloqueado.';
  if (/quota|exhausted/i.test(texto)) return 'Se agotó el cupo gratuito por ahora. Espera un minuto y empieza otra charla; si sigue igual, será hasta mañana.';
  return texto;
}

/**
 * Una conversación con Gemini Live. Eventos: estado {estado}, aviso {texto}, correccion {…}, palabra {texto, bien},
 * enlaces {items}, fin {motivo}. La pantalla lee fase y nivel en cada cuadro de animación.
 */
export class Charla extends CharlaBase {
  constructor({ modo, palabras = [], ajustes, modelo = 'gemini-4-live' }) {
    super({ modo, palabras, ajustes });
    this.tokens = [];
    this.yo = this.coach = '';
    this.trozos = [];
    this.ultimoAudio = [];
    this.pendientes = [];
    this.habla = new Habla();
    this.miVoz = null;
    this.medidor = new Medidor(ajustes.silencioMs);
    this.turno = { busco: false, uso: null, espera: null };
    this.rms = 0;
    const funciones = [
      { declaracion: REGISTRAR, silenciosa: true, ejecutar: (a) => this.corregir(a) },
      { declaracion: NOTICIAS, ejecutar: (a) => this.noticias(a) },
    ];
    if (palabras.length) funciones.push({ declaracion: USADA, silenciosa: true, ejecutar: (a) => this.palabraUsada(a) });
    this.s = new SesionLive({ modelo, silencioMs: ajustes.silencioMs, acento: ajustes.acento, buscar: false, funciones, instrucciones: instrucciones(modo, ajustes.nivel, palabras) });
    const oir = (tipo, f) => this.s.addEventListener(tipo, (e) => f(e.detail));
    oir('estado', (d) => this.alCambiar(d));
    oir('audio', ({ data }) => this.alOir(data));
    oir('interrumpida', () => { this.pendientes = []; this.voz.callar(); this.finTurno(true); });
    oir('fin-turno', () => this.finTurno());
    oir('oido', ({ texto }) => { this.yo += texto; });
    oir('dicho', ({ texto }) => { this.coach += texto; });
    oir('uso', (u) => this.contar(u));
  }

  get nivel() { return this.repeticion ? 0.08 : this.voz?.sonando ? this.voz.nivel : this.rms; }
  get fase() {
    if (this.estado !== 'lista') return this.estado;
    if (this.voz.sonando || this.repeticion) return 'hablando';
    const { ultimaVoz } = this.medidor;
    return ultimaVoz && !this.turno.espera && performance.now() - ultimaVoz > 700 ? 'pensando' : 'escuchando';
  }

  /** Debe llamarse desde un toque o clic: el celular no deja sonar nada antes. */
  async empezar() {
    this.voz = parlante ??= new Reproductor();
    this.anotarInicio('gemini');
    try {
      await this.voz.activar();
      if (!(await this.abrirMic())) return;
      await this.s.iniciar();
      if (this.terminada) return;
      this.s.enviarTexto(SALUDO);
      this.vigilar();
    } catch (e) { this.fallar(e); }
  }

  async abrirMic() {
    const mic = new Microfono();
    try {
      await mic.abrir(({ pcm, rms }) => this.alBloque(pcm, rms), () => this.fallar(new Error('Se perdió el micrófono. Revísalo y empieza otra charla.')));
    } catch (e) { await mic.cerrar(); throw e; }
    if (this.terminada || this.s.estado === 'pausada' && !this.reanudando) { await mic.cerrar(); return false; }
    this.mic = mic;
    return true;
  }

  alBloque(pcm, rms) {
    this.rms = rms;
    if (this.repeticion) return;             // si no, Gemini se oiría a sí mismo
    if (!this.voz.sonando) {                 // mientras habla el asistente puede ser su eco
      const ahora = performance.now();
      if (!this.turno.espera) this.medidor.bloque(rms, ahora);
      this.habla.bloque(this.medidor.hayVoz, ahora);
    }
    this.s.enviarAudio(pcm);
  }

  alOir(data) {
    this.trozos.push(data);
    this.miVoz ??= this.habla.tomar();
    if (this.repeticion) { this.pendientes.push(data); return; }      // lo que llegue sonará al terminar la repetición
    const retraso = this.voz.agregar(data);
    const m = this.medidor.audio(performance.now() + retraso);
    if (m) this.turno.espera = m;
  }

  finTurno(interrumpida = false) {
    const yo = limpiar(this.yo), coach = limpiar(this.coach);
    if (yo) this.anotar({ t: 'yo', texto: yo, ...(this.miVoz ?? this.habla.tomar()), espera: this.turno.espera?.neta });
    if (coach) {
      this.anotar({ t: 'coach', texto: coach, ...(interrumpida && { cortada: true }) });
      this.ultimaFrase = coach;
    }
    if (this.trozos.length) this.ultimoAudio = this.trozos;
    const u = this.turno.uso;
    if (this.turno.espera || u) {
      pedir('/api/medicion', { fecha: new Date().toISOString(), modelo: this.s.modelo, silencioMs: this.s.silencioMs, modo: this.modo.tipo, busco: this.turno.busco, ...this.turno.espera,
        minuto: +(this.ms / 60000).toFixed(2), tokensEntrada: u?.promptTokenCount, tokensSalida: u?.responseTokenCount, tokensTotal: u?.totalTokenCount }).catch(() => {});
    }
    this.yo = this.coach = '';
    this.trozos = [];
    this.miVoz = null;
    this.turno = { busco: false, uso: null, espera: null };
    this.medidor.nuevoTurno();
  }

  corregir({ said, better, reason, kind }) {
    if (!said || !better) return;
    this.emitir('correccion', this.anotar({ t: 'error', said: limpiar(said), better: limpiar(better), nota: limpiar(reason ?? ''), tipo: kind ?? 'other' }));
  }

  async noticias({ topic }) {
    this.turno.busco = true;
    const { items } = await pedir(`/api/noticias?tema=${encodeURIComponent(topic)}`);
    if (!items.length) return { error: 'No news available right now' };
    this.emitir('enlaces', { items });
    return { headlines: items.map(({ url, ...n }) => n) };
  }

  contar(u) {
    this.turno.uso = u;
    const ahora = Date.now();
    this.tokens = this.tokens.filter((t) => t.cuando > ahora - 60000);
    this.tokens.push({ cuando: ahora, n: u.totalTokenCount ?? 0 });
    const alto = this.tokensMinuto > AVISO_TOKENS;
    if (alto && !this.alto) this.emitir('aviso', { texto: 'Vas cerca del límite gratuito por minuto. Haz una pausa corta o da respuestas más largas.', pasajero: true });
    this.alto = alto;
  }
  get tokensMinuto() { return this.tokens.filter((t) => t.cuando > Date.now() - 60000).reduce((s, t) => s + t.n, 0); }

  // Ayudas para entender. Repetir y despacio usan el audio ya recibido: no gastan cupo.
  repetir(lento = false) {
    const audio = this.trozos.length ? this.trozos : this.ultimoAudio;
    if (!audio.length || this.estado !== 'lista') return false;
    this.anotar({ t: 'ayuda', cual: lento ? 'lento' : 'repetir' });
    this.pararRepeticion();
    this.voz.callar();
    const url = URL.createObjectURL(aWav(audio));
    const a = this.repeticion = new Audio(url);
    a.preservesPitch = true;
    a.playbackRate = lento ? 0.75 : 1;
    a.onended = a.onerror = () => { if (this.repeticion === a) this.pararRepeticion(); };
    a.play().catch(() => this.pararRepeticion());
    return true;
  }
  pararRepeticion() {
    const a = this.repeticion;
    if (!a) return;
    this.repeticion = null;
    a.pause();
    URL.revokeObjectURL(a.src);
    for (const data of this.pendientes.splice(0)) this.voz.agregar(data);
  }
  otrasPalabras() {
    if (this.estado !== 'lista') return;
    this.anotar({ t: 'ayuda', cual: 'otras' });
    this.pararRepeticion();
    this.voz.callar();
    this.s.enviarTexto(OTRAS_PALABRAS);
  }
  verFrase() {
    const frase = limpiar(this.coach) || this.ultimaFrase;
    if (frase) this.anotar({ t: 'ayuda', cual: 'ver' });
    return frase;
  }

  alCambiar({ estado, motivo }) {
    this.estado = estado;
    if (estado === 'reconectando') this.finTurno(true);
    this.emitir('estado', { estado });
    if (estado === 'cerrada') this.cerrarTodo(motivo);
  }

  async pausar() {
    if (!['lista', 'reconectando'].includes(this.estado)) return;
    const mic = this.mic;
    this.mic = null;
    this.pararRepeticion();
    this.voz.callar();
    this.finTurno(true);
    this.anotar({ t: 'pausa' });
    this.s.pausar();
    this.rms = 0;
    this.soltarPantalla();
    await mic?.cerrar();
  }
  async reanudar() {
    if (this.estado !== 'pausada' || this.reanudando) return;
    this.reanudando = true;
    try {
      await this.voz.activar();
      if (await this.abrirMic()) { this.anotar({ t: 'sigue' }); await this.s.reanudar(); this.vigilar(); }
    } catch (e) { this.fallar(e); }
    this.reanudando = false;
  }

  fallar(e) { if (!this.terminada) this.s.cerrar(e.message ? explicar(e) : 'La charla se cerró.'); }
  terminar() { if (!this.terminada) this.s.cerrar(); }

  cerrarTodo(motivo) {
    if (this.terminada) return;
    this.terminada = true;
    this.pararRepeticion();
    this.voz?.callar();
    this.finTurno(true);
    this.anotar({ t: 'fin' });
    this.sumarPuntos();
    this.mic?.cerrar();
    this.mic = null;
    this.soltarPantalla();
    this.emitir('fin', { motivo: motivo ? explicar({ message: motivo }) : '' });
  }
}
