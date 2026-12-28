// Convierte el micrófono a 16 kHz (promediando las muestras) y lo agrupa en bloques de 40 ms de PCM de 16 bits.
const TAM = 640;
class Captura extends AudioWorkletProcessor {
  constructor() {
    super();
    this.razon = sampleRate / 16000;
    this.fase = 0;
    this.acumulado = 0;
    this.cuenta = 0;
    this.nuevo();
  }
  nuevo() {
    this.bloque = new Int16Array(TAM);
    this.n = 0;
    this.suma = 0;
  }
  process([entrada]) {
    const canal = entrada[0];
    if (!canal) return true;
    for (const x of canal) {
      this.acumulado += x;
      this.cuenta++;
      if (++this.fase < this.razon) continue;
      this.fase -= this.razon;
      const v = Math.max(-1, Math.min(1, this.acumulado / this.cuenta));
      this.acumulado = this.cuenta = 0;
      this.bloque[this.n++] = v < 0 ? v * 32768 : v * 32767;
      this.suma += v * v;
      if (this.n === TAM) {
        const pcm = this.bloque.buffer;
        this.port.postMessage({ pcm, rms: Math.sqrt(this.suma / TAM) }, [pcm]);
        this.nuevo();
      }
    }
    return true;
  }
}
registerProcessor('captura', Captura);
