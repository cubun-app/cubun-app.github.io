import { h, accion, esIOS } from '../dom.js';
import { ajustar, ajustes, modoActual, pedir } from '../almacen.js';
import { CATEGORIAS } from '../temas.js';
import * as sync from '../sync.js';
import * as base from '../base.js';
import { hoyLocal } from '../vocabulario.js';
import { ACENTOS } from './listening.js';
import { dictaEnTelefono, hayDictado } from '../dictado.js';
import { estadoOido } from '../oido.js';
import { hayVoz } from '../voz.js';

const cuando = (ms) => (ms ? new Date(ms).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'nunca');

export default async function vista(caja) {
  const [aj, modo, con, est, voz, enTelefono] = await Promise.all([ajustes(), modoActual(), sync.conexion(), pedir('/api/estado'), hayVoz(), dictaEnTelefono && estadoOido()]);
  const web = modo === 'web', repintar = () => vista(caja);
  const opcion = (clave, texto, valores, aValor = (v) => v) => {
    const s = h('select', { onchange: () => ajustar(clave, aValor(s.value)) }, valores.map(([v, t]) => h('option', { value: String(v), selected: String(aj[clave]) === String(v) }, t)));
    return h('label', {}, texto, s);
  };

  // Sincronización
  const repo = h('input', { placeholder: 'usuario/cubun-data', 'aria-label': 'Repositorio de datos', value: con?.repo ?? '', autocapitalize: 'none', spellcheck: 'false' });
  const token = h('input', { type: 'password', placeholder: 'Token de GitHub', 'aria-label': 'Token de GitHub', autocomplete: 'off' });
  const linea = h('p', { role: 'status' });
  const pintar = () => { linea.className = sync.estado.error ? 'error' : ''; linea.textContent = sync.estado.ocupado ? 'Sincronizando…' : sync.estado.error || `Última vez: ${cuando(sync.estado.ultima || con?.ultima)}. ${sync.estado.aviso}`; };
  addEventListener('sincronizado', pintar);
  pintar();
  const formulario = h('div', {}, h('div', { class: 'fila' }, repo, token),
    accion('Conectar', 'Comprobando…', async () => { await sync.conectar(repo.value, token.value); await repintar(); }, 'principal'),
    h('details', {}, h('summary', {}, 'Cómo crear el token'), h('ol', {},
      h('li', {}, 'En GitHub abre Settings, Developer settings, Fine-grained tokens y pulsa «Generate new token».'),
      h('li', {}, 'En «Repository access» elige «Only select repositories» y marca solo tu repositorio privado de datos.'),
      h('li', {}, 'En «Permissions» da a «Contents» el acceso «Read and write». Nada más.'),
      h('li', {}, 'Copia el token y pégalo aquí. Se guarda solo en este dispositivo.'))));

  // Copia de seguridad
  const archivo = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Archivo de copia' });
  const resultado = h('p', { role: 'status' });
  archivo.onchange = async () => {
    const f = archivo.files[0];
    archivo.value = '';
    if (!f) return;
    resultado.className = '';
    resultado.textContent = 'Uniendo la copia…';
    try {
      let copia;
      try { copia = JSON.parse(await f.text()); } catch { throw new Error('Ese archivo no es una copia de Cubun.'); }
      const saltadas = await sync.importar(copia);
      resultado.textContent = `Copia unida. No se borró nada de lo que ya tenías.${saltadas ? ` No se pudieron leer ${saltadas} charlas.` : ''}`;
    } catch (e) { resultado.className = 'error'; resultado.textContent = e.message; }
  };
  const bajar = async () => {
    const datos = JSON.stringify(await sync.exportar()), nombre = `cubun-${hoyLocal()}.json`;
    const archivos = esIOS ? [new File([datos], nombre, { type: 'application/json' })] : null;
    if (archivos && navigator.canShare?.({ files: archivos })) {                 // en la app instalada del iPhone, descargar puede dejarte sin botón para volver
      resultado.className = '';
      resultado.replaceChildren('La copia está lista. ', h('button', { onclick: () => navigator.share({ files: archivos }).catch(() => {}) }, 'Guardarla o enviarla'));
      return;
    }
    const url = URL.createObjectURL(new Blob([datos], { type: 'application/json' }));
    h('a', { href: url, download: nombre }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  // Gemini (opcional)
  const clave = h('input', { type: 'password', placeholder: 'Clave de Gemini', 'aria-label': 'Clave de Gemini', autocomplete: 'off' });
  const gemini = !web ? h('p', {}, est.clave ? 'La clave está guardada en este PC.' : 'No hay clave en este PC. Para ponerla, abre «Configurar clave.cmd».')
    : est.clave ? h('div', { class: 'fila' }, h('p', {}, 'La clave está guardada en este dispositivo.'), accion('Quitar la clave', 'Quitando…', async () => { await base.quitar('privado', 'gemini'); await repintar(); }))
      : h('div', { class: 'fila' }, clave, accion('Guardar', 'Comprobando…', async () => {
        const v = clave.value.trim();
        if (!v) throw new Error('Pega la clave.');
        await (await import('../gemini.js')).probarClave(v);
        await base.poner('privado', 'gemini', v);
        await repintar();
      }));

  const casillas = Object.entries(CATEGORIAS).map(([v, t]) => {
    const c = h('input', { type: 'checkbox', checked: aj.temas.includes(v), onchange: () => { const s = new Set(aj.temas); if (c.checked) s.add(v); else s.delete(v); aj.temas = [...s]; ajustar('temas', aj.temas); } });
    return h('label', {}, c, t);
  });
  const son = h('input', { type: 'checkbox', checked: aj.sonido, onchange: () => ajustar('sonido', son.checked) });
  const estado = (t, si, no) => h('li', {}, h('div', {}, t), h('small', {}, si ? 'Listo' : no));

  caja.replaceChildren(h('a', { class: 'volver', href: '#progreso' }, 'Progreso'), h('h1', {}, 'Ajustes'),
    h('section', { class: 'bloque ajustes' }, h('h2', {}, 'Práctica'),
      opcion('nivel', 'Nivel', [['B1', 'B1'], ['B1-B2', 'B1–B2'], ['B2', 'B2']]),
      opcion('acento', 'Acento', Object.entries(ACENTOS)),
      opcion('silencioMs', 'Pausa para pensar', [[800, '0,8 s'], [1200, '1,2 s'], [2000, '2 s'], [2500, '2,5 s'], [3000, '3 s'], [4000, '4 s'], [5000, '5 s']], Number),
      opcion('metaMin', 'Meta diaria hablando', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min']], Number),
      opcion('metaPuntos', 'Meta diaria de puntos', [[20, 'Suave, 20'], [40, 'Normal, 40'], [80, 'Intensa, 80']], Number),
      est.dictado && opcion('dictado', 'Dictado', [['local', 'En este PC, sin internet'], ['navegador', 'Del navegador']]),
      h('label', {}, 'Sonidos de acierto y error', son),
      h('fieldset', {}, h('legend', {}, 'Temas que te interesan'), h('div', { class: 'casillas' }, casillas)),
      aj.sinReglas?.length > 0 && h('fieldset', {}, h('legend', {}, 'Correcciones apagadas'), h('ul', { class: 'lista' }, aj.sinReglas.map((r) => h('li', {}, h('span', { lang: 'en' }, r), accion('Reactivar', 'Guardando…', async () => { await ajustar('sinReglas', ((await ajustes()).sinReglas ?? []).filter((x) => x !== r)); await repintar(); })))))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Sincronizar mis dispositivos'),
      h('p', {}, 'Tus palabras, avance y charlas se unen por medio de un repositorio privado tuyo en GitHub.'),
      con ? h('div', {}, h('p', {}, `Conectado a ${con.repo}`), linea, h('div', { class: 'fila' }, accion('Sincronizar ahora', 'Sincronizando…', async () => { await sync.sincronizar(); if (sync.estado.error) throw new Error(sync.estado.error); }, 'principal'), accion('Desconectar', 'Desconectando…', async () => { await sync.desconectar(); await repintar(); }))) : formulario),
    h('section', { class: 'bloque' }, h('h2', {}, 'Copia de seguridad'), h('p', {}, 'Un archivo con todo tu avance. No incluye claves ni tokens.'),
      h('div', { class: 'fila' }, accion('Guardar copia', 'Preparando…', bajar), h('button', { onclick: () => archivo.click() }, 'Unir una copia')), archivo, resultado),
    h('section', { class: 'bloque' }, h('h2', {}, 'Gemini, opcional'), h('p', {}, 'La app funciona sin Gemini. Con una clave gratuita tienes además su voz, su charla en vivo y contenido a tu medida.'), gemini),
    h('section', { class: 'bloque' }, h('h2', {}, 'Este dispositivo'), h('ul', { class: 'lista' },
      estado('Voz en inglés', voz, 'No disponible'), estado('Dictado', dictaEnTelefono ? enTelefono === 'listo' : est.dictado || hayDictado(), dictaEnTelefono ? 'Se descarga al empezar una charla' : 'No disponible: escribe tus respuestas'),
      ...(web ? [] : [estado('Asistente sin internet', est.local, 'Falta: ejecuta «python motor.py instalar»')])),
      web ? h('p', { class: 'nota' }, 'En iPhone: abre el menú Compartir de Safari y elige «Agregar a inicio». Hazlo antes de practicar y conecta la sincronización dentro de la app instalada: lo que hagas en Safari no pasa solo.') : h('p', { class: 'nota' }, h('a', { href: 'prueba.html' }, 'Diagnóstico de velocidad de Gemini'))));
  return () => removeEventListener('sincronizado', pintar);
}
