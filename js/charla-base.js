// Lo común a cualquier charla, con Gemini o sin él: registro de eventos, palabras usadas y pantalla encendida.
import { pedir } from './almacen.js';
import { sumar } from './avance.js';
import { duracionMs } from './metricas.js';
import { actualizar as guardarPalabras, claveDe, hoyLocal, registrar } from './vocabulario.js';

export function idDeCharla(d = new Date()) {
  const n = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}${n(d.getMonth() + 1)}${n(d.getDate())}-${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
}

export class CharlaBase extends EventTarget {
  constructor({ modo, palabras = [], ajustes }) {
    super();
    Object.assign(this, { modo, palabras, ajustes, id: idDeCharla(), eventos: [], sinGuardar: [], ultimaFrase: '', estado: 'cerrada', terminada: false });
  }
  emitir(tipo, detail = {}) { this.dispatchEvent(new CustomEvent(tipo, { detail })); }
  get ms() { return this.inicio ? Date.now() - this.inicio : 0; }

  anotarInicio(motor) {
    this.inicio = Date.now();
    this.anotar({ t: 'inicio', modo: this.modo.tipo, titulo: this.modo.titulo, motor, fecha: new Date().toISOString(), palabras: this.palabras.map((p) => p.texto) });
  }
  /** Cada evento se guarda en cuanto ocurre. Si falla, se reintenta con el siguiente. */
  anotar(evento) {
    const e = { ...evento, ms: this.ms };
    this.eventos.push(e);
    this.sinGuardar.push(e);
    this.guardado = (this.guardado ?? Promise.resolve()).then(async () => {
      while (this.sinGuardar.length) {
        await pedir('/api/charla', { id: this.id, evento: this.sinGuardar[0] });
        if (this.sinGuardar.shift().t === 'fin') dispatchEvent(new CustomEvent('guardado', { detail: 'charlas' }));
      }
    }).catch(() => { if (!this.avisado) { this.avisado = true; this.emitir('aviso', { texto: 'The talk is not being saved. When you finish, check the summary before closing.' }); } });
    return e;
  }

  palabraUsada({ word, correct }) {
    const p = this.palabras.find((x) => claveDe(x.texto) === claveDe(word ?? ''));
    if (!p || p.resultado === 'bien' || typeof correct !== 'boolean' || (p.resultado && !correct)) return;
    const antes = p.resultado;
    p.resultado = correct ? 'bien' : 'mal';
    this.anotar({ t: 'palabra', texto: p.texto, bien: correct });
    this.emitir('palabra', { texto: p.texto, bien: correct });
    if (antes === 'mal') return;         // la aprendió hoy, pero igual se repasa mañana
    this.palabrasGuardadas = guardarPalabras((doc) => {
      const g = doc.palabras.find((x) => claveDe(x.texto) === claveDe(p.texto));
      if (g) registrar(g, correct, hoyLocal());
    }).catch((e) => this.emitir('aviso', { texto: `The progress for “${p.texto}” was not saved: ${e.message}` }));
  }

  /** Hablar también suma puntos: dos por minuto, hasta treinta por charla. */
  sumarPuntos() {
    const min = duracionMs(this.eventos) / 60000;
    if (min >= 1 && this.eventos.some((e) => e.t === 'yo' || e.t === 'repite')) sumar('charla', this.id, Math.min(30, 10 + Math.round(min * 2)));
  }
  /** Mantiene la pantalla encendida y, en el celular, pausa si pasas a otra app. */
  vigilar() {
    navigator.wakeLock?.request('screen').then((w) => { this.pantalla = w; if (this.terminada) w.release(); }).catch(() => {});
    this.alOcultar ??= () => { if (document.hidden && matchMedia('(pointer: coarse)').matches) this.pausar(); };
    document.addEventListener('visibilitychange', this.alOcultar);
  }
  soltarPantalla() {
    this.pantalla?.release().catch(() => {});
    this.pantalla = null;
    if (this.alOcultar) document.removeEventListener('visibilitychange', this.alOcultar);
  }
}
