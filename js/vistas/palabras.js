import camino, { logros } from './camino.js';
import lista from './lista.js';
import practica from './practica.js';

const VISTAS = { lista, logros };
export default (caja, [sub, ...resto]) => {
  if (['leccion', 'prueba', 'repaso', 'rapida', 'frases', 'clase'].includes(sub)) return practica(caja, [sub, ...resto]);
  return (VISTAS[sub] ?? camino)(caja);
};
