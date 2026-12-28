export function mediana(xs) {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

/**
 * Mide de la última voz oída por el micrófono al primer audio del asistente.
 * neta = total − pausa configurada (el tiempo que Google espera para saber que terminaste).
 */
export class Medidor {
  constructor(silencioMs) {
    this.silencioMs = silencioMs;
    this.ruido = 0.003;
    this.seguidos = 0;
    this.minimo = Infinity;
    this.n = 0;
    this.nuevoTurno();
  }
  nuevoTurno() { this.ultimaVoz = null; this.respondio = false; }
  bloque(rms, ahora) {
    // El ruido constante (ventilador, calle) se ve en el mínimo de cada 2 s; la voz siempre deja huecos.
    this.minimo = Math.min(this.minimo, rms);
    if (++this.n === 50) {
      this.ruido = Math.min(0.03, Math.max(0.001, this.minimo));
      this.minimo = Infinity;
      this.n = 0;
    }
    const umbral = Math.max(0.01, this.ruido * 3);
    this.hayVoz = rms > umbral;
    if (this.hayVoz) {
      if (++this.seguidos >= 3) this.ultimaVoz = ahora;   // 120 ms seguidos: descarta golpes
    } else {
      this.seguidos = 0;
    }
  }
  /** Solo el primer audio de cada turno devuelve una medición. */
  audio(ahora) {
    if (this.respondio || this.ultimaVoz === null) return null;
    this.respondio = true;
    const total = ahora - this.ultimaVoz;
    if (total < this.silencioMs / 2) return null;   // un ruido posterior a la voz: no es una espera real
    return { total: Math.round(total), neta: Math.round(total - this.silencioMs) };
  }
}
