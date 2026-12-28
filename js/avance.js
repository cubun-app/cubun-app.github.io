// Todo lo que practicas suma a los mismos puntos y a la misma racha: palabras, lecciones, historias y charlas.
import { actualizar } from './almacen.js';
import { conBase, proteger } from './camino.js';
import { hoyLocal } from './vocabulario.js';

/** Una entrada por actividad y día: repetir la misma no suma dos veces. */
export const sumar = (tipo, ident, puntos, datos = {}) => actualizar('camino', (doc) => {
  const c = conBase(doc), fecha = hoyLocal(), id = `${tipo}-${ident}-${fecha}`, ya = c.sesiones.find((s) => s.id === id);
  proteger(c, fecha);            // antes de sumar hoy: después ya no se ve el día que faltó
  if (!ya) c.sesiones.push({ id, fecha, tipo, puntos, ...datos });
  else if (puntos > ya.puntos) Object.assign(ya, { puntos, ...datos });
}).catch(() => {});         // el avance propio de cada sección ya quedó guardado
