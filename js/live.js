import { pedir } from './almacen.js';
import { aBase64 } from './audio.js';

const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const MAX_COLA = 125;        // 5 s de voz guardada mientras se reconecta
const MAX_INTENTOS = 5;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const pedirToken = async () => (await pedir('/api/token', {})).token;

/** Cierres que no se arreglan reintentando: cupo agotado, clave o configuración inválida. */
export function esDefinitivo(codigo, motivo = '') {
  return /quota|exhausted|billing|api key|permission|not found|not supported|invalid/i.test(motivo) || codigo === 1007;
}

/**
 * Conversación con Gemini Live. Eventos (detail):
 *  estado {estado, motivo}   conectando | lista | reconectando | pausada | cerrada
 *  audio {data}   interrumpida   fin-turno   uso {…}   oido {texto}   dicho {texto}
 *  fuentes {…}
 * Cada función puede traer ejecutar(args): lo que devuelva se le cuenta al modelo y él responde en voz alta.
 * Con silenciosa: true solo se registra.
 */
export class SesionLive extends EventTarget {
  constructor({ modelo, instrucciones, silencioMs = 1200, manual = false, voz = 'Kore', acento = 'en-US', buscar = true, funciones = [] }) {
    super();
    Object.assign(this, { modelo, instrucciones, silencioMs, manual, voz, acento, buscar, funciones });
    this.ws = null;
    this.handle = null;
    this.lista = false;
    this.cola = [];
    this.pendientes = [];    // registros silenciosos que esperan el final del turno
    this.hablo = false;      // ¿hubo voz en este turno?
    this.llamadas = 0;
    this.enCurso = new Set();   // funciones que aún no han dado su respuesta
    this.generacion = 0;     // cada conexión nueva invalida los eventos de la anterior
    this.estado = 'cerrada';
  }

  emitir(tipo, detail = {}) { this.dispatchEvent(new CustomEvent(tipo, { detail })); }
  cambiar(estado, motivo = '') { this.estado = estado; this.emitir('estado', { estado, motivo }); }

  setup() {
    const herramientas = [];
    if (this.buscar) herramientas.push({ googleSearch: {} });
    if (this.funciones.length) herramientas.push({ functionDeclarations: this.funciones.map((f) => f.declaracion) });
    return {
      setup: {
        model: `models/${this.modelo}`,
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { languageCode: this.acento, voiceConfig: { prebuiltVoiceConfig: { voiceName: this.voz } } },
        },
        systemInstruction: { parts: [{ text: this.instrucciones }] },
        realtimeInputConfig: {
          automaticActivityDetection: this.manual ? { disabled: true } : { silenceDurationMs: this.silencioMs },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        // Ventana corta: el cupo gratuito es de 65.000 tokens por minuto.
        contextWindowCompression: { triggerTokens: 8000, slidingWindow: { targetTokens: 4000 } },
        sessionResumption: this.handle ? { handle: this.handle } : {},
        ...(herramientas.length && { tools: herramientas }),
      },
    };
  }

  async iniciar() {
    this.cambiar('conectando');
    const gen = this.generacion + 1;   // la que usará conectar()
    try {
      await this.conectar();
    } catch (e) {
      if (gen !== this.generacion) return;   // el usuario ya pausó o terminó: el fallo no importa
      this.cerrar(e.message);
      throw e;
    }
  }

  async conectar() {
    const gen = ++this.generacion;
    const anterior = this.ws;
    this.lista = false;
    this.ws = null;
    clearTimeout(this.relojGoAway);
    this.goAway = false;
    this.limpiarTurno();     // Google no reconoce las llamadas de la conexión anterior
    anterior?.close();
    const token = await pedirToken();
    if (gen !== this.generacion) return;
    await new Promise((listo, fallo) => {
      const ws = new WebSocket(`${WS}?access_token=${encodeURIComponent(token)}`);
      this.ws = ws;
      ws.binaryType = 'arraybuffer';   // se lee sin esperas: los trozos de voz no se desordenan
      const reloj = setTimeout(() => { fallo(new Error('Google no respondió en 15 s')); ws.close(); }, 15000);
      ws.onopen = () => ws.send(JSON.stringify(this.setup()));
      ws.onmessage = (e) => {
        if (gen !== this.generacion) return;
        const m = JSON.parse(typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data));
        if (m.setupComplete) {
          clearTimeout(reloj);
          this.lista = true;
          for (const pcm of this.cola.splice(0)) this.mandarPcm(pcm);
          this.cambiar('lista');
          listo();
        }
        this.recibir(m);
      };
      ws.onclose = (e) => {
        clearTimeout(reloj);
        if (gen !== this.generacion) return listo();
        const estabaLista = this.lista;
        this.lista = false;
        if (!estabaLista) {
          const error = new Error(e.reason || `Conexión cerrada (${e.code})`);
          error.definitivo = esDefinitivo(e.code, e.reason);
          return fallo(error);
        }
        if (esDefinitivo(e.code, e.reason)) return this.cerrar(e.reason || `Conexión cerrada (${e.code})`);
        this.reconectar(e.reason || `código ${e.code}`);
      };
    });
  }

  async reconectar(motivo) {
    if (['reconectando', 'cerrada', 'pausada'].includes(this.estado)) return;
    this.cambiar('reconectando', motivo);
    const turno = this.reconexion = {};   // si el usuario pausa y reanuda, este bucle ya no manda
    let ultimo = motivo;
    for (let i = 0; i < MAX_INTENTOS; i++) {
      if (i) await esperar(500 * 2 ** i);
      if (this.estado !== 'reconectando' || turno !== this.reconexion) return;
      try {
        return await this.conectar();
      } catch (e) {
        ultimo = e.message;
        if (e.definitivo) break;
      }
    }
    if (this.estado === 'reconectando' && turno === this.reconexion) this.cerrar(ultimo);
  }

  recibir(m) {
    const c = m.serverContent;
    if (c) {
      if (c.interrupted) {
        this.responderPendientes(true);    // el usuario está hablando: no hay que pedir otra respuesta
        this.hablo = false;
        this.llamadas = 0;
        this.emitir('interrumpida');
      }
      for (const p of c.modelTurn?.parts ?? []) {
        if (!p.inlineData?.data) continue;
        this.hablo = true;
        this.emitir('audio', { data: p.inlineData.data });
      }
      if (c.inputTranscription?.text) this.emitir('oido', { texto: c.inputTranscription.text });
      if (c.outputTranscription?.text) this.emitir('dicho', { texto: c.outputTranscription.text });
      if (c.groundingMetadata) this.emitir('fuentes', c.groundingMetadata);
    }
    if (m.usageMetadata) this.emitir('uso', m.usageMetadata);
    for (const f of m.toolCall?.functionCalls ?? []) this.atender(f);
    for (const id of m.toolCallCancellation?.ids ?? []) this.enCurso.delete(id);
    if (c?.turnComplete) {
      const mudo = !this.hablo && this.llamadas > 0;
      this.responderPendientes();
      this.hablo = false;
      this.llamadas = 0;
      // Si solo llamó a una función, la respuesta hablada viene después: el turno aún no termina.
      if (!mudo) this.emitir('fin-turno');
      if (this.goAway && !mudo && !this.enCurso.size) this.reconectar('renovación de la conexión');
    }
    const r = m.sessionResumptionUpdate;
    if (r?.resumable && r.newHandle) this.handle = r.newHandle;
    if (m.goAway) {
      // Se renueva al terminar el turno; si nadie termina, unos segundos antes del corte.
      this.goAway = true;
      const s = parseFloat(m.goAway.timeLeft) || 10;
      this.relojGoAway = setTimeout(() => this.reconectar('renovación de la conexión'), Math.max(0, s - 5) * 1000);
    }
  }

  async atender({ id, name, args }) {
    this.llamadas++;
    const f = this.funciones.find((x) => x.declaracion.name === name);
    if (f?.silenciosa) {
      f.ejecutar(args ?? {});
      this.pendientes.push({ id, name });
      clearTimeout(this.relojPendientes);
      this.relojPendientes = setTimeout(() => this.responderPendientes(), 800);   // por si no llega el fin de turno
      return;
    }
    const { generacion } = this;
    this.enCurso.add(id);
    let respuesta;
    try {
      respuesta = f ? await f.ejecutar(args ?? {}) : { error: 'Unknown function' };
    } catch {
      respuesta = { error: 'Not available right now' };
    }
    // Tras una reconexión o una cancelación, esa llamada ya no existe para Google.
    if (generacion !== this.generacion || !this.enCurso.delete(id)) return;
    this.responder([{ id, name }], respuesta, 'WHEN_IDLE');
  }

  /** Gemini suele cerrar el turno al registrar un error; si no habló, hay que pedirle que conteste. */
  responderPendientes(callado = this.hablo || this.enCurso.size > 0) {
    clearTimeout(this.relojPendientes);
    const lista = this.pendientes.splice(0);
    if (!lista.length) return;
    if (callado) this.responder(lista, { result: 'saved' }, 'SILENT');
    else this.responder(lista, { result: 'saved', next: 'Now reply aloud to what the learner just said.' }, 'WHEN_IDLE');
  }

  responder(lista, respuesta, scheduling) {
    this.enviar({ toolResponse: { functionResponses: lista.map(({ id, name }) => ({ id, name, response: { ...respuesta, scheduling }, scheduling })) } });
  }

  enviar(o) {
    if (!this.lista || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(o));
    return true;
  }
  mandarPcm(pcm) {
    return this.enviar({ realtimeInput: { audio: { data: aBase64(pcm), mimeType: 'audio/pcm;rate=16000' } } });
  }
  enviarAudio(pcm) {
    if (this.mandarPcm(pcm)) return;
    if (this.estado === 'conectando' || this.estado === 'reconectando') {
      this.cola.push(pcm);
      if (this.cola.length > MAX_COLA) this.cola.shift();
    }
  }
  enviarTexto(text) { return this.enviar({ realtimeInput: { text } }); }
  empezarHabla() { this.enviar({ realtimeInput: { activityStart: {} } }); }
  terminarHabla() { this.enviar({ realtimeInput: { activityEnd: {} } }); }

  limpiarTurno() {
    clearTimeout(this.relojPendientes);
    this.pendientes = [];
    this.enCurso.clear();
    this.hablo = false;
    this.llamadas = 0;
  }
  soltar() {
    this.limpiarTurno();
    this.generacion++;
    clearTimeout(this.relojGoAway);
    this.lista = false;
    this.cola = [];
    this.ws?.close();
    this.ws = null;
  }
  pausar() { this.soltar(); this.cambiar('pausada'); }
  reanudar() { return this.iniciar(); }
  cerrar(motivo = '') { this.soltar(); this.cambiar('cerrada', motivo); }
}
