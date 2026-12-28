// Charla sin Gemini: el navegador escucha y habla; un cerebro local decide qué decir y corrector.js señala los errores.
// Tiene los mismos eventos que Charla, más: pista {pide, modelo, paso, de}, parcial {texto} y escribir {motivo}.
import { CharlaBase } from './charla-base.js';
import { arreglado, corregir, ignorar, nucleo } from './corrector.js';
import { CerebroGuiado } from './cerebros.js';
import { dictaEnPC, escuchar, hayDictado, prepararDictado, quedoAMedias, sinDictado, soltarMicrofono } from './dictado.js';
import { limpiar } from './vocabulario.js';
import { palabrasDe } from './metricas.js';
import { callar, decir, despertar, frasesDe, hayVoz } from './voz.js';

const simple = (t) => palabrasDe(t).join(' ');
export const REPITE = /^(?:(?:i'm )?sorry|excuse me|pardon(?: me)?|what|huh|again|come again|repeat(?: (?:it|that))?(?: please)?|(?:sorry |excuse me )?(?:(?:can|could) you (?:please )?(?:repeat|say) .*|what(?:'s| is| was) (?:your|the) question|what did you (?:say|ask)(?: me)?|say (?:it|that) again.*|i (?:didn't|did not|couldn't|can't) (?:hear|catch) .*))$/;
export const VA_A_PREGUNTAR = /^(?:.{0,12}\b)?(?:i have|i've got|can i ask(?: you)?|may i ask(?: you)?|let me ask you|i want to ask you)(?: (?:a|an|one|another|some|something))?(?: questions?)?(?: (?:for|to) you)?(?: about(?: how)?)?$/;
/** Un golpe, un suspiro o una tos no son una respuesta. */
const CORTAS = /^(?:yes|yeah|yep|yup|no|nope|ok|okay|sure|maybe|sorry|what|why|hi|hey|hello|thanks|never|always|sometimes|nothing|great|good|fine|right|true|bye|stop|both|me too|\d+|one|two|three|four|five|six|seven|eight|nine|ten)$/;
export const esRuido = ({ texto, hablaMs }) => hablaMs > 0 && hablaMs < 350 && !CORTAS.test(simple(texto));

export class CharlaDispositivo extends CharlaBase {
  constructor({ modo, palabras = [], ajustes, cerebro, motor = 'dispositivo' }) {
    super({ modo, palabras, ajustes });
    Object.assign(this, { cerebro, motor, paso: '', turnoCoach: [], vuelta: 0, escrito: false });
    // Ayudan al dictado del PC con los nombres y palabras que pueden salir.
    this.pistas = [modo.contenido?.title, ...palabras.slice(0, 8).map((p) => p.texto)].filter(Boolean).join(', ').slice(0, 280);
    cerebro.alConsultar = (items) => this.emitir('enlaces', { items });
    cerebro.alAvisar = (texto) => this.emitir('aviso', { texto, pasajero: true });
  }
  /** Conversa con un modelo, en este PC o por internet; los demás siguen un guion. */
  get abierta() { return ['local', 'internet'].includes(this.motor); }
  get fase() { return this.estado !== 'lista' ? this.estado : this.paso; }
  get nivel() {
    if (this.paso === 'hablando') return 0.07 + 0.05 * Math.sin(performance.now() / 110);
    if (this.paso === 'escuchando' && this.oido?.nivel != null) return this.oido.nivel;
    return this.paso === 'escuchando' ? Math.max(0, 0.09 - (performance.now() - (this.ultimoParcial ?? 0)) / 9000) : 0;
  }
  cambiar(estado) { this.estado = estado; this.emitir('estado', { estado }); }

  /** Debe llamarse desde un toque o clic: el celular no deja sonar nada antes. */
  async empezar() {
    despertar();
    this.cambiar('conectando');
    this.anotarInicio(this.motor);
    ignorar(this.ajustes.sinReglas);
    try {
      let falla;
      await Promise.all([this.cerebro.preparar().catch((e) => { falla = e; }), prepararDictado()]);
      if (falla) this.pasarAGuia(falla);
      if (this.terminada) return;
      this.escrito = !hayDictado();
      if (!(await hayVoz())) { this.muda = true; this.emitir('aviso', { texto: 'No hay una voz en inglés disponible: verás las frases escritas.' }); }
      if (this.terminada) return;
      this.cambiar('lista');
      this.vigilar();
      if (this.escrito) this.emitir('escribir', { motivo: sinDictado() });
      await this.contestar(this.cerebro.abrir());
    } catch (e) { this.fallar(e); }
  }

  /** Dice cada frase en cuanto está lista, mientras el cerebro prepara la siguiente. */
  async contestar(frases, previa = '') {
    const mia = ++this.vuelta, turno = this.turno = (this.turno ?? 0) + 1;
    const dichas = this.turnoCoach = this.sinAnotar = [];
    this.falla = null;
    this.paso = 'pensando';
    const desde = performance.now();
    let espera;
    const lista = this.porDecir = [];
    let avisar, acabo = false, error = null;
    const hay = () => new Promise((r) => { avisar = r; });
    if (previa) lista.push(previa);
    let dichoAlgo = false;
    this.preparadas = (async () => {
      try { for await (const f of frases) { if (turno !== this.turno || this.terminada) break; dichoAlgo = true; lista.push(f); avisar?.(); } } catch (e) { error = e; if (turno === this.turno) this.falla = e; }
      if (!error && !dichoAlgo && this.abierta && turno === this.turno && !this.terminada) this.falla = error = new Error('El asistente no contestó. Inténtalo otra vez.');
      acabo = true;
      avisar?.();
    })();
    while (mia === this.vuelta) {
      if (!lista.length) {
        if (acabo) break;
        this.paso = 'pensando';
        await hay();
        continue;
      }
      const f = lista.shift();
      dichas.push(f);
      this.emitir('dice', { texto: f });
      this.paso = 'hablando';
      espera ??= Math.round(performance.now() - desde);      // lo que tardó en empezar a contestar
      if (this.muda) await new Promise((r) => setTimeout(r, 300));
      else if (await decir(f, { acento: this.ajustes.acento, ritmo: this.ajustes.ritmo ?? 0.95 }) === null && mia === this.vuelta) this.emitir('sinVoz', { texto: f });
    }
    if (this.sinAnotar === dichas) this.sinAnotar = null;
    if (dichas.length && !this.terminada) { const texto = dichas.join(' '); if (mia === this.vuelta) this.ultimaFrase = texto; this.anotar({ t: 'coach', texto, espera, ...(mia !== this.vuelta && { cortada: true }) }); }
    if (mia !== this.vuelta || this.terminada) return;
    if (error) return this.suplir(error);
    if (this.cerebro.pista) this.emitir('pista', this.cerebro.pista);
    if (this.cerebro.terminado) { this.terminar(); return; }
    this.oir();
  }

  /** Si el modelo del PC falla a mitad de charla, sigue la guía por temas en vez de cerrarla. */
  suplir(error) {
    return this.contestar(this.pasarAGuia(error));
  }
  /** Cambia de cerebro y devuelve la respuesta que faltaba. */
  pasarAGuia(error) {
    if (!this.abierta) throw error;
    this.falla = null;
    this.motor = 'guia';
    this.cerebro = new CerebroGuiado({ modo: this.modo, palabras: this.palabras });
    this.emitir('aviso', { texto: 'El asistente falló. Sigue la guía por temas.', pasajero: true });
    return this.ultimoMio ? this.cerebro.responder(this.ultimoMio) : this.cerebro.abrir();
  }

  /** Un turno tuyo: por voz o escrito, lo que llegue primero. */
  async oir() {
    if (this.cerebro.terminado) { this.terminar(); return; }
    const mia = ++this.vuelta;
    this.paso = 'escuchando';
    if (this.escrito) return;
    this.parcial = '';
    this.oido = escuchar({ acento: this.ajustes.acento, silencioMs: this.ajustes.silencioMs, esperaMs: 40000, pistas: this.pistas, alCerrar: () => { if (mia === this.vuelta) this.paso = 'entendiendo'; }, alParcial: (texto) => { this.parcial = texto; this.ultimoParcial = performance.now(); this.emitir('parcial', { texto }); this.adelantar(texto); } });
    let r;
    try { r = await this.oido.promesa; } catch (e) {
      if (mia !== this.vuelta) return;
      this.usarTeclado(e.message);
      return;
    }
    if (mia !== this.vuelta || r.cancelado) return;
    if (r.texto && esRuido(r)) { this.oir(); return; }
    this.sinOir = r.texto ? 0 : (this.sinOir ?? 0) + 1;
    if (!r.texto && matchMedia('(pointer: coarse)').matches) {                       // en el celular el dictado a veces deja de responder sin dar error
      if (this.sinOir > 1) { this.sinOir = 0; this.usarTeclado('No te oigo. Escribe tu respuesta o usa el micrófono de tu teclado.'); return; }
      if (!r.oyo) this.emitir('aviso', { texto: 'No te oí. Toca el círculo para intentarlo otra vez o toca Escribir.', pasajero: true });
    }
    if (!r.texto) { this.paso = 'espera'; soltarMicrofono(); if (r.oyo) this.emitir('aviso', { texto: 'Te oí, pero no pude pasarlo a texto. Toca el círculo para repetirlo o escríbelo.', pasajero: true }); return; }       // no hablaste: se queda esperando un toque
    if (r.incompleto) this.emitir('aviso', { texto: 'Se perdió una parte de tu respuesta. Contesto a lo que sí entendí.', pasajero: true });
    this.recibir(r.texto, r.hablaMs, r.pausas).catch((e) => this.fallar(e));
  }
  /** Solo con el dictado del PC: ahí el parcial es la frase completa, no palabras sueltas. */
  adelantar(texto) {
    const dijo = simple(texto);
    if (this.motor !== 'local' || !dictaEnPC() || quedoAMedias(texto) || REPITE.test(dijo) || VA_A_PREGUNTAR.test(dijo)) return;
    const hay = corregir(texto, 2).length;
    this.cerebro.adelantar(hay ? arreglado(texto) : texto);
  }
  usarTeclado(motivo = '') {
    const parcial = ['escuchando', 'entendiendo'].includes(this.paso) ? this.parcial : '', cortado = ['hablando', 'pensando'].includes(this.paso);
    this.vuelta++;
    this.oido?.cancelar();
    callar();
    soltarMicrofono();
    this.escrito = true;
    this.paso = 'escuchando';
    this.emitir('escribir', { motivo, parcial });
    if (cortado) this.mostrarPendiente();
  }
  /** Si cortaste al asistente, lo que le faltaba decir se muestra escrito: así no se pierde la pregunta. */
  async mostrarPendiente() {
    const turno = this.turno;
    await this.completarTurno();
    if (turno !== this.turno || this.terminada) return;
    this.emitir('pendiente', { texto: this.resto });
    if (this.cerebro.terminado) this.terminar();
  }
  /** Espera el turno entero del asistente, aunque se haya cortado, y lo deja como la última frase. */
  async completarTurno() {
    const turno = this.turno;
    await this.preparadas;
    if (turno !== this.turno) return;
    if (this.falla && this.abierta) for await (const f of this.pasarAGuia(this.falla)) this.porDecir.push(f);
    this.resto = [this.turnoCoach.at(-1), ...this.porDecir].filter(Boolean).join(' ');
    this.ultimaFrase = [...this.turnoCoach, ...this.porDecir].join(' ') || this.ultimaFrase;
    if (this.cerebro.pista) this.emitir('pista', this.cerebro.pista);
  }
  usarVoz() { if (!hayDictado()) return; this.escrito = false; if (this.estado === 'lista' && this.paso !== 'hablando' && this.paso !== 'pensando') this.oir(); }
  enviar(texto) {
    if (this.estado !== 'lista' || !limpiar(texto)) return;
    const mia = ++this.vuelta;
    this.oido?.cancelar();
    callar();
    this.paso = 'pensando';
    setTimeout(() => { if (mia === this.vuelta) this.recibir(limpiar(texto), 0).catch((e) => this.fallar(e)); });      // primero queda anotada la frase que cortaste
  }

  /** El círculo: corta al asistente, da por terminado tu turno o vuelve a escuchar. */
  tocar() {
    if (this.estado !== 'lista') return;
    if (this.paso === 'hablando') { this.vuelta++; callar(); this.mostrarPendiente(); this.oir(); }
    else if (this.paso === 'escuchando' && this.oido?.activo) this.oido.terminar();
    else if (this.paso === 'espera') this.oir();
  }

  async recibir(texto, hablaMs, pausas = []) {
    if (this.cerebro.terminado) { this.terminar(); return; }
    this.vuelta++;
    this.anotar({ t: 'yo', texto, hablaMs, pausas, ...(hablaMs ? {} : { escrito: true }) });
    const dijo = simple(texto), guiado = this.motor === 'dialogo';
    if (!guiado && this.ultimaFrase && REPITE.test(dijo)) { await this.contestar(['Of course.', ...frasesDe(this.ultimaFrase.replace(/^Of course\. /, '')).slice(-2)]); return; }
    if (!guiado && VA_A_PREGUNTAR.test(dijo) && /question|ask/.test(dijo)) { await this.contestar(["Sure, go ahead. I'm listening."]); return; }
    const errores = corregir(texto, 2).map((e) => ({ ...e, ...nucleo(e.said, e.better) }));
    for (const e of errores) this.emitir('correccion', this.anotar({ t: 'error', ...e }));
    this.revisarPalabras(texto, errores);
    const previa = errores.length ? `A small correction: ${errores[0].better.replace(/^…\s*|\s*…$/g, '')}.`.replace(/([.!?])\.$/, '$1') : '';
    this.ultimoMio = errores.length ? arreglado(texto) : texto;
    await this.contestar(this.cerebro.responder(this.ultimoMio), previa);
  }
  /** Usarla en una frase propia de cuatro palabras o más, sin un error ahí, cuenta como acierto. Repetir al asistente no. */
  revisarPalabras(texto, errores) {
    const t = ` ${simple(texto)} `, eco = ` ${simple(this.ultimaFrase)} `;
    if (t.trim().split(' ').length < 4) return;
    for (const p of this.palabras) {
      const w = ` ${simple(p.texto)} `;
      if (w.trim() && t.includes(w) && !eco.includes(t.trim()) && !errores.some((e) => ` ${simple(e.said)} `.includes(w))) this.palabraUsada({ word: p.texto, correct: true });
    }
  }

  // Ayudas para entender
  async repetir(lento = false, seguir = false) {
    const cortado = seguir || this.paso === 'hablando';
    if (this.estado !== 'lista' || (['pensando', 'entendiendo'].includes(this.paso) && !seguir) || !(this.ultimaFrase || cortado)) return false;
    if (!seguir) this.anotar({ t: 'ayuda', cual: lento ? 'lento' : 'repetir' });
    const mia = ++this.vuelta;
    this.oido?.cancelar();
    callar();
    this.paso = 'hablando';
    if (cortado) await this.completarTurno();              // aún hablaba: repite este turno completo, no el anterior
    if (mia !== this.vuelta) return true;
    for (const f of frasesDe(this.ultimaFrase)) { if (mia !== this.vuelta) return true; await decir(f, { acento: this.ajustes.acento, ritmo: lento ? 0.65 : 0.95 }); }
    if (mia === this.vuelta) this.oir();
    return true;
  }
  /** En un diálogo muestra un ejemplo; en una charla abierta pide lo mismo más fácil. */
  otrasPalabras() {
    if (this.estado !== 'lista') return;
    this.anotar({ t: 'ayuda', cual: 'otras' });
    this.oido?.cancelar();
    callar();
    if (this.abierta) this.contestar(this.cerebro.responder('I did not understand. Please say the same idea with simpler words.')).catch((e) => this.fallar(e));
    else this.repetir(true);
  }
  verFrase() {
    const f = this.turnoCoach.join(' ') || this.ultimaFrase;
    if (f) this.anotar({ t: 'ayuda', cual: 'ver' });
    return f;
  }

  async pausar() {
    if (this.estado !== 'lista') return;
    this.vuelta++;
    this.oido?.cancelar();
    callar();
    soltarMicrofono();
    this.anotar({ t: 'pausa' });
    this.soltarPantalla();
    this.cambiar('pausada');
  }
  async reanudar() {
    if (this.estado !== 'pausada') return;
    despertar();
    this.anotar({ t: 'sigue' });
    this.cambiar('lista');
    this.vigilar();
    if (['hablando', 'pensando'].includes(this.paso)) this.repetir(false, true).catch((e) => this.fallar(e)); else this.oir();
  }
  fallar(e) { if (!this.terminada) this.cerrarTodo(e.message ?? 'La charla se cerró.'); }
  terminar() { if (!this.terminada) this.cerrarTodo(''); }
  cerrarTodo(motivo) {
    if (this.sinAnotar?.length) this.anotar({ t: 'coach', texto: this.sinAnotar.join(' '), cortada: true });
    this.sinAnotar = null;
    this.terminada = true;
    this.vuelta++;
    this.oido?.cancelar();
    this.cerebro.soltar?.();
    callar();
    soltarMicrofono();
    this.anotar({ t: 'fin' });
    this.sumarPuntos();
    this.soltarPantalla();
    this.cambiar('cerrada');
    this.emitir('fin', { motivo });
  }
}
