// Base de datos del navegador: documentos, charlas, audios y conexiones de este dispositivo.
const TABLAS = ['docs', 'charlas', 'audio', 'privado'];
let abierta;
function abrir() {
  return abierta ??= new Promise((ok, mal) => {
    const r = indexedDB.open('cubun', 1);
    r.onupgradeneeded = () => TABLAS.forEach((t) => r.result.createObjectStore(t));
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); abierta = null; }; r.result.onclose = () => { abierta = null; }; ok(r.result); };
    r.onerror = () => { abierta = null; mal(new Error('This browser does not let the app save data. Check if you are in a private window.')); };
  });
}
/** Una sola transacción: usar(tienda) devuelve un pedido cuyo resultado se entrega cuando ya quedó guardado. */
async function hacer(tabla, tipo, usar) {
  let t;
  try { t = (await abrir()).transaction(tabla, tipo); } catch (e) {
    if (e.name !== 'InvalidStateError') throw e;
    abierta = null;                    // el celular cierra la base al dejar la app en segundo plano: se abre otra vez
    t = (await abrir()).transaction(tabla, tipo);
  }
  return new Promise((ok, mal) => {
    const pedido = usar(t.objectStore(tabla));
    t.oncomplete = () => ok(pedido?.result);
    t.onerror = t.onabort = () => mal(t.error?.name === 'QuotaExceededError' ? new Error('There is no space left on this device.') : t.error ?? new Error('Could not save.'));
  });
}
export const obtener = (tabla, clave) => hacer(tabla, 'readonly', (s) => s.get(clave));
export const poner = (tabla, clave, valor) => hacer(tabla, 'readwrite', (s) => s.put(valor, clave));
export const quitar = (tabla, clave) => hacer(tabla, 'readwrite', (s) => s.delete(clave));
export const claves = (tabla, desde = '') => hacer(tabla, 'readonly', (s) => s.getAllKeys(IDBKeyRange.lowerBound(desde)));
/** Lee y cambia en la misma transacción: dos pestañas no se pisan. cambio devuelve el valor nuevo o undefined para no guardar. */
export const cambiar = (tabla, clave, cambio) => hacer(tabla, 'readwrite', (s) => {
  const r = s.get(clave);
  r.onsuccess = () => { const v = cambio(r.result); if (v !== undefined) s.put(v, clave); };
});
export const varios = (tabla, desde = '') => hacer(tabla, 'readonly', (s) => {
  const salida = [], r = s.openCursor(IDBKeyRange.lowerBound(desde));
  r.onsuccess = () => { const c = r.result; if (c) { salida.push([c.key, c.value]); c.continue(); } };
  return { get result() { return salida; } };
});
