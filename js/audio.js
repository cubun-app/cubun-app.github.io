export function aBase64(buffer) {
  const b = new Uint8Array(buffer);
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}

export function pcmAFloat(base64) {
  const s = atob(base64);
  const n = s.length >> 1;
  const f = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8);
    f[i] = (v > 32767 ? v - 65536 : v) / 32768;
  }
  return f;
}

/** Micrófono: llama a alBloque({pcm, rms}) cada 40 ms. */
export class Microfono {
  /** Con un contexto ya abierto en un toque, el celular deja usar el micrófono en los turnos siguientes. */
  constructor(ctx = null) { this.prestado = !!ctx; this.ctx = ctx; }
  async abrir(alBloque, alPerder) {
    this.flujo = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (this.cerrado) { this.flujo.getTracks().forEach((t) => t.stop()); return; }          // se cerró mientras pedía permiso
    this.flujo.getAudioTracks()[0].onended = alPerder;   // desconectado o sin permiso a mitad de la charla
    // iPhone y Android no siempre aceptan 16 kHz en el micrófono: el worklet convierte desde la frecuencia real.
    this.ctx ??= matchMedia('(pointer: coarse)').matches ? new AudioContext() : new AudioContext({ sampleRate: 16000 });
    const ctx = this.ctx;
    await (ctx.captura ??= ctx.audioWorklet.addModule('js/captura-worklet.js'));
    if (this.cerrado) return;
    this.nodo = new AudioWorkletNode(this.ctx, 'captura', { numberOfOutputs: 0 });
    this.nodo.port.onmessage = (e) => alBloque(e.data);
    this.fuente = this.ctx.createMediaStreamSource(this.flujo);
    this.fuente.connect(this.nodo);
    await this.ctx.resume();
  }
  async cerrar() {
    this.cerrado = true;
    this.flujo?.getTracks().forEach((t) => t.stop());
    this.fuente?.disconnect();
    if (this.nodo) this.nodo.port.onmessage = null;
    if (!this.prestado && this.ctx?.state !== 'closed') await this.ctx?.close();
    this.flujo = this.fuente = this.nodo = this.ctx = null;
  }
}

/** Encadena los trozos de voz del asistente sin huecos; callar() los corta de inmediato. */
export class Reproductor {
  constructor() {
    this.ctx = new AudioContext({ sampleRate: 24000 });
    this.fuentes = new Set();
    this.siguiente = 0;
    this.analizador = this.ctx.createAnalyser();
    this.analizador.fftSize = 512;
    this.analizador.connect(this.ctx.destination);
    this.muestras = new Float32Array(512);
  }
  /** Volumen de lo que suena ahora, para animar el círculo. */
  get nivel() {
    this.analizador.getFloatTimeDomainData(this.muestras);
    return Math.sqrt(this.muestras.reduce((s, x) => s + x * x, 0) / this.muestras.length);
  }
  activar() { return this.ctx.resume(); }
  get sonando() { return this.fuentes.size > 0; }
  /** Devuelve cuántos ms faltan para que empiece a oírse este trozo. */
  agregar(base64) {
    const datos = pcmAFloat(base64);
    if (!datos.length) return 0;
    const bufer = this.ctx.createBuffer(1, datos.length, 24000);
    bufer.copyToChannel(datos, 0);
    const fuente = this.ctx.createBufferSource();
    fuente.buffer = bufer;
    fuente.connect(this.analizador);
    const inicio = Math.max(this.ctx.currentTime + 0.06, this.siguiente);   // colchón: con 30 ms se midió un hueco de 16
    fuente.start(inicio);
    this.siguiente = inicio + bufer.duration;
    this.fuentes.add(fuente);
    fuente.onended = () => this.fuentes.delete(fuente);
    return (inicio - this.ctx.currentTime) * 1000;
  }
  callar() {
    for (const f of this.fuentes) { f.onended = null; f.stop(); }
    this.fuentes.clear();
    this.siguiente = 0;
  }
}

/** Une los trozos de voz de un turno en un WAV, para repetirlo sin volver a pedirlo a Gemini. */
export function aWav(trozos, tasa = 24000) {
  const partes = trozos.map((t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)));
  const largo = partes.reduce((s, p) => s + p.length, 0);
  const v = new DataView(new ArrayBuffer(44));
  const texto = (pos, s) => [...s].forEach((c, i) => v.setUint8(pos + i, c.charCodeAt(0)));
  texto(0, 'RIFF'); v.setUint32(4, 36 + largo, true); texto(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, tasa, true); v.setUint32(28, tasa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  texto(36, 'data'); v.setUint32(40, largo, true);
  return new Blob([v.buffer, ...partes], { type: 'audio/wav' });
}
