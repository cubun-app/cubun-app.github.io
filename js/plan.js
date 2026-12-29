// El plan del día: lo usan la pantalla Hoy y el final de cada actividad, para seguir sin volver al menú.
import { h, cuantos, num } from './dom.js';
import { ajustes, charlas } from './almacen.js';
import { porDia } from './metricas.js';
import { lecciones, recomendadas } from './lecciones.js';
import { fijas, historias } from './historias.js';
import { hoyLocal, sumarDias } from './vocabulario.js';
import { cargar } from './vistas/camino.js';
import { delDia, porRepasar, puntosDia, racha, siguiente } from './camino.js';

/** Los tres pasos de hoy y cuál sigue. */
export async function planDeHoy() {
  const doc = await cargar();
  // Repasos y lecciones nuevas se turnan: si no, las que salen mal taparían todo lo demás.
  const deClase = doc.c.sesiones.filter((s) => s.tipo === 'clase').map((s) => s.id.replace(/-\d{4}-\d\d-\d\d$/, '')), fueRepaso = deClase.indexOf(deClase.at(-1)) < deClase.length - 1;
  const [aj, ch, [sugerida], propias, incluidas, creadas] = await Promise.all([ajustes(), charlas(3), recomendadas(1, fueRepaso).then((r) => (r.length ? r : recomendadas(1))), historias(), fijas(), lecciones()]);
  const hoy = hoyLocal(), min = porDia(ch, 1).at(-1).min, puntos = puntosDia(doc.c, hoy), dias = racha(doc.c, hoy), hechas = delDia(doc.c, hoy);
  const repaso = porRepasar(doc.vocab, hoy).length, sigue = siguiente(doc.c, aj.nivel, doc.vocab), hizo = (...t) => hechas.some((s) => t.includes(s.tipo));
  // Un repaso corto no reemplaza la lección: si no, los días de una o dos palabras no enseñarían nada nuevo.
  const repasadas = hechas.filter((s) => s.tipo === 'repaso').reduce((s, x) => s + (x.de ?? 0), 0), faltaRepaso = repaso > 0 && !hizo('repaso');
  const palabrasListas = !faltaRepaso && ((hizo('leccion') || hechas.some((s) => s.tipo === 'prueba' && s.superada)) || repasadas >= 12 || (!sigue && doc.c.etapas.length > 0));
  const todasHistorias = [...propias, ...incluidas];
  const vuelve = todasHistorias.find((x) => x.hecha && !x.repasada && x.hecha <= sumarDias(hoy, -7));      // una vez más a la semana: se entiende mejor sin leerla
  const oir = vuelve ?? todasHistorias.find((x) => x.nota === null) ?? (sugerida ? null : [...todasHistorias].sort((a, b) => (a.hecha ?? '').localeCompare(b.hecha ?? ''))[0]);
  // Un día se lee una lección y al otro se escucha una historia: las dos siguen a un toque en el menú.
  const tocaOir = !!oir && (!sugerida || new Date(`${hoy}T12:00:00`).getDate() % 2 === 1), estudio = hizo('clase', 'historia');
  // Hablar cierra el día: usa la lección o la historia que acabas de terminar.
  const visto = hechas.findLast((s) => s.tipo === 'clase' || s.tipo === 'historia'), ident = visto?.id.replace(/^(clase|historia)-|-\d{4}-\d\d-\d\d$/g, '');
  const sigueAhi = visto && (ident.startsWith('fija-') || [...creadas, ...propias].some((x) => x.id === ident));        // pudo borrarse hoy mismo
  const pasos = [
    { titulo: 'Palabras', texto: faltaRepaso ? `${cuantos(repaso, 'palabra', 'palabras')} por repasar` : sigue ? sigue.etapa.titulo : 'Tu camino está al día', href: faltaRepaso ? '#palabras/repaso' : sigue ? `#palabras/${sigue.leccion === null ? `prueba/${sigue.etapa.id}` : `leccion/${sigue.etapa.id}/${sigue.leccion}`}` : '#palabras', hecho: palabrasListas, alDia: !hizo('leccion', 'prueba', 'repaso') },
    tocaOir ? { titulo: 'Listening', texto: oir === vuelve ? `${oir.title} (again)` : oir.title, href: `#listening/${oir.id}`, idioma: 'en', hecho: estudio }
      : { titulo: 'Lección', texto: sugerida ? sugerida.l.title : 'Las hiciste todas', href: sugerida ? `#lecciones/${sugerida.l.id}` : '#lecciones', idioma: sugerida && 'en', hecho: estudio },
    { titulo: 'Hablar', texto: `${num(Math.floor(min))} de ${aj.metaMin} minutos`, href: sigueAhi && min < 1 ? `#hablar/${visto.tipo === 'clase' ? 'leccion' : 'historia'}/${ident}` : '#hablar', hecho: min >= aj.metaMin },
  ];
  const falta = pasos.find((p) => !p.hecho), listos = pasos.filter((p) => p.hecho).length;
  return { aj, hoy, puntos, dias, pasos, falta, listos, c: doc.c };
}

/** Agrega ese botón a una fila, salvo que ya tenga uno que lleve al mismo sitio. */
export async function agregarPlan(fila) {
  const b = await seguirPlan('boton');
  if (!b.hash || ![...fila.querySelectorAll('a')].some((a) => a.hash === b.hash)) fila.append(b);
}
/** Botón hacia el siguiente paso, para el final de una actividad. Se llama cuando el avance ya quedó guardado. */
export async function seguirPlan(clase = 'boton principal') {
  try {
    const { falta, pasos, listos } = await planDeHoy();
    return falta ? h('a', { class: clase, href: falta.href, onclick: () => { if (falta.href === location.hash) dispatchEvent(new HashChangeEvent('hashchange')); } }, `Seguir tu plan: ${falta.href.includes('palabras/leccion') ? 'palabras nuevas' : falta.titulo}`) : h('p', { class: 'nota' }, `Completaste el plan de hoy, ${listos} de ${pasos.length}.`);
  } catch { return h('a', { class: clase, href: '#hoy' }, 'Volver a Hoy'); }
}
