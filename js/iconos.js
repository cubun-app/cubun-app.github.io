// Iconos de trazo propios. Heredan el color del texto y no se anuncian: siempre van junto a una palabra.
const TRAZOS = {
  hoy: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  hablar: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6',
  lecciones: 'M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5c-3.5 0-6.5.5-8.5 2M12 6.5V20',
  listening: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14.5h2.5a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2zM20 14.5h-2.5a1 1 0 0 0-1 1V19a1 1 0 0 0 1 1h.5a2 2 0 0 0 2-2z',
  palabras: 'M3 18 7.5 6 12 18M4.6 14h5.8M20.5 11v7M20.5 14.5a3 3.5 0 1 1-6 0 3 3.5 0 0 1 6 0',
  progreso: 'M4 20.5h16M6.5 17v-4M12 17V5M17.5 17V9',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  repetir: 'M17 3l3 3-3 3M20 6H9a5 5 0 0 0-5 5v1M7 21l-3-3 3-3M4 18h11a5 5 0 0 0 5-5v-1',
  reloj: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 7.5V12l3 2',
  frase: 'M4 5h16v11h-9l-4.5 4v-4H4zM8 9h8M8 12.5h5',
  hecho: 'M5 12.5 10 17.5 19.5 7',
  altavoz: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  noticias: 'M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2zM17 9h3v9a2 2 0 0 1-2 2M7 8.5h7M7 12h7M7 15.5h4',
  estrella: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.8-5.3-2.9-5.3 2.9 1.1-5.8-4.3-4.1 5.9-.8z',
  fuego: 'M12 3c.5 3.5 6 5.5 6 11a6 6 0 0 1-12 0c0-2.5 1.2-4.2 2.5-5.2.2 1.8 1 2.7 2 3.2C10 8.5 10.5 5.5 12 3',
  gema: 'M7 4h10l4 5-9 11L3 9zM3 9h18M9.5 9 12 20l2.5-11L12 4z',
};
const SVG = 'http://www.w3.org/2000/svg';
function dibujo(clase, caja, d) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  s.setAttribute('viewBox', caja); s.setAttribute('class', clase); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
export const icono = (nombre) => dibujo('icono', '0 0 24 24', TRAZOS[nombre]);
/** La espiral del icono de la app. */
export const espiral = () => dibujo('espiral', '40 60 380 390', 'M256 262c0-14 20-16 28-2 12 22-8 50-38 48-42-3-62-50-40-88 28-48 96-54 134-10 44 52 26 134-34 166-22 12-48 17-74 14l-86 34 22-66c-50-40-62-118-24-174 44-64 134-80 198-36');
