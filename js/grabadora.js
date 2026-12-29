// Graba tu voz para oírte y compararte. No la pasa a texto, no la guarda y no sale del dispositivo.
const TOPE = 20000;
export const puedeGrabar = () => !!(globalThis.MediaRecorder && navigator.mediaDevices?.getUserMedia);

/** true si solo hay silencio. Si el navegador no puede leer el audio, se da por bueno. */
async function enSilencio(blob) {
  try {
    const a = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    return !a.getChannelData(0).some((x) => Math.abs(x) > 0.01);
  } catch { return false; }
}
/** promesa → {blob, silencio} o {cancelado}. alEmpezar avisa cuando el micrófono ya graba. */
export function grabar({ alEmpezar = () => {} } = {}) {
  let flujo, r, reloj, cancelado = false, fin = false;
  const soltar = () => { clearTimeout(reloj); flujo?.getTracks().forEach((t) => t.stop()); };      // si queda abierto, el iPhone baja el volumen de lo que suena después
  const parar = () => { fin = true; if (r?.state === 'recording') r.stop(); };
  const promesa = (async () => {
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (fin) return { cancelado: true };
      const partes = [];
      r = new MediaRecorder(flujo);
      const listo = new Promise((si, no) => { r.onstop = si; r.onerror = (e) => no(e.error ?? new Error()); });
      r.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
      r.start();
      reloj = setTimeout(parar, TOPE);
      alEmpezar();
      await listo;
      soltar();
      if (cancelado) return { cancelado: true };
      const blob = new Blob(partes, { type: r.mimeType });
      return { blob, silencio: !blob.size || await enSilencio(blob) };
    } catch (e) {
      if (cancelado) return { cancelado: true };
      throw new Error(e.name === 'NotAllowedError' ? 'No hay permiso para usar el micrófono. Actívalo para esta app en los ajustes del teléfono o del navegador. Mientras tanto, repite la frase en voz alta y sigue.' : e.name === 'NotFoundError' ? 'No encontré ningún micrófono. Repite la frase en voz alta y sigue.' : 'No se pudo grabar. Inténtalo otra vez.');
    } finally { soltar(); }
  })();
  return { promesa, terminar: parar, cancelar: () => { cancelado = true; parar(); } };
}
