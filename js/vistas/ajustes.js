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

const cuando = (ms) => (ms ? new Date(ms).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never');

export default async function vista(caja) {
  const [aj, modo, con, est, voz, enTelefono] = await Promise.all([ajustes(), modoActual(), sync.conexion(), pedir('/api/estado'), hayVoz(), dictaEnTelefono && estadoOido()]);
  const web = modo === 'web', repintar = () => vista(caja);
  const opcion = (clave, texto, valores, aValor = (v) => v) => {
    const s = h('select', { onchange: () => ajustar(clave, aValor(s.value)) }, valores.map(([v, t]) => h('option', { value: String(v), selected: String(aj[clave]) === String(v) }, t)));
    return h('label', {}, texto, s);
  };

  // Sincronización
  const repo = h('input', { placeholder: 'user/cubun-data', 'aria-label': 'Data repository', value: con?.repo ?? '', autocapitalize: 'none', spellcheck: 'false' });
  const token = h('input', { type: 'password', placeholder: 'GitHub token', 'aria-label': 'GitHub token', autocomplete: 'off' });
  const linea = h('p', { role: 'status' });
  const pintar = () => { linea.className = sync.estado.error ? 'error' : ''; linea.textContent = sync.estado.ocupado ? 'Syncing…' : sync.estado.error || `Last time: ${cuando(sync.estado.ultima || con?.ultima)}. ${sync.estado.aviso}`; };
  addEventListener('sincronizado', pintar);
  pintar();
  const formulario = h('div', {}, h('div', { class: 'fila' }, repo, token),
    accion('Connect', 'Checking…', async () => { await sync.conectar(repo.value, token.value); await repintar(); }, 'principal'),
    h('details', {}, h('summary', {}, 'How to create the token'), h('ol', { lang: 'es' },
      h('li', {}, 'En GitHub abre Settings, Developer settings, Fine-grained tokens y pulsa «Generate new token».'),
      h('li', {}, 'En «Repository access» elige «Only select repositories» y marca solo tu repositorio privado de datos.'),
      h('li', {}, 'En «Permissions» da a «Contents» el acceso «Read and write». Nada más.'),
      h('li', {}, 'Copia el token y pégalo aquí. Se guarda solo en este dispositivo.'))));

  // Copia de seguridad
  const archivo = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Backup file' });
  const resultado = h('p', { role: 'status' });
  archivo.onchange = async () => {
    const f = archivo.files[0];
    archivo.value = '';
    if (!f) return;
    resultado.className = '';
    resultado.textContent = 'Adding the backup…';
    try {
      let copia;
      try { copia = JSON.parse(await f.text()); } catch { throw new Error('That file is not a Cubun backup.'); }
      const saltadas = await sync.importar(copia);
      resultado.textContent = `Backup added. Nothing you already had was deleted.${saltadas ? ` Could not read ${saltadas} talks.` : ''}`;
    } catch (e) { resultado.className = 'error'; resultado.textContent = e.message; }
  };
  const bajar = async () => {
    const datos = JSON.stringify(await sync.exportar()), nombre = `cubun-${hoyLocal()}.json`;
    const archivos = esIOS ? [new File([datos], nombre, { type: 'application/json' })] : null;
    if (archivos && navigator.canShare?.({ files: archivos })) {                 // en la app instalada del iPhone, descargar puede dejarte sin botón para volver
      resultado.className = '';
      resultado.replaceChildren('The backup is ready. ', h('button', { onclick: () => navigator.share({ files: archivos }).catch(() => {}) }, 'Save or send it'));
      return;
    }
    const url = URL.createObjectURL(new Blob([datos], { type: 'application/json' }));
    h('a', { href: url, download: nombre }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  // Gemini (opcional)
  const clave = h('input', { type: 'password', placeholder: 'Gemini key', 'aria-label': 'Gemini key', autocomplete: 'off' });
  const gemini = !web ? h('p', {}, est.clave ? 'The key is saved on this PC.' : 'There is no key on this PC. To add it, open “Configurar clave.cmd”.')
    : est.clave ? h('div', { class: 'fila' }, h('p', {}, 'The key is saved on this device.'), accion('Remove the key', 'Removing…', async () => { await base.quitar('privado', 'gemini'); await repintar(); }))
      : h('div', { class: 'fila' }, clave, accion('Save', 'Checking…', async () => {
        const v = clave.value.trim();
        if (!v) throw new Error('Paste the key.');
        await (await import('../gemini.js')).probarClave(v);
        await base.poner('privado', 'gemini', v);
        await repintar();
      }));

  const casillas = Object.entries(CATEGORIAS).map(([v, t]) => {
    const c = h('input', { type: 'checkbox', checked: aj.temas.includes(v), onchange: () => { const s = new Set(aj.temas); if (c.checked) s.add(v); else s.delete(v); aj.temas = [...s]; ajustar('temas', aj.temas); } });
    return h('label', {}, c, t);
  });
  const son = h('input', { type: 'checkbox', checked: aj.sonido, onchange: () => ajustar('sonido', son.checked) });
  const estado = (t, si, no) => h('li', {}, h('div', {}, t), h('small', {}, si ? 'Ready' : no));

  caja.replaceChildren(h('a', { class: 'volver', href: '#progreso' }, 'Progress'), h('h1', {}, 'Settings'),
    h('section', { class: 'bloque ajustes' }, h('h2', {}, 'Practice'),
      opcion('nivel', 'Level', [['B1', 'B1'], ['B1-B2', 'B1–B2'], ['B2', 'B2']]),
      opcion('acento', 'Accent', Object.entries(ACENTOS)),
      opcion('silencioMs', 'Thinking pause', [[800, '0.8 s'], [1200, '1.2 s'], [2000, '2 s'], [2500, '2.5 s'], [3000, '3 s'], [4000, '4 s'], [5000, '5 s']], Number),
      opcion('metaMin', 'Daily talking goal', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min']], Number),
      opcion('metaPuntos', 'Daily point goal', [[20, 'Light, 20'], [40, 'Normal, 40'], [80, 'Hard, 80']], Number),
      est.dictado && opcion('dictado', 'Dictation', [['local', 'On this PC, no internet'], ['navegador', 'From the browser']]),
      h('label', {}, 'Sounds for right and wrong', son),
      h('fieldset', {}, h('legend', {}, 'Topics you like'), h('div', { class: 'casillas' }, casillas)),
      aj.sinReglas?.length > 0 && h('fieldset', {}, h('legend', {}, 'Corrections turned off'), h('ul', { class: 'lista' }, aj.sinReglas.map((r) => h('li', {}, h('span', { lang: 'en' }, r), accion('Turn on', 'Saving…', async () => { await ajustar('sinReglas', ((await ajustes()).sinReglas ?? []).filter((x) => x !== r)); await repintar(); })))))),
    h('section', { class: 'bloque' }, h('h2', {}, 'Sync my devices'),
      h('p', {}, 'Your words, progress and talks are joined through a private GitHub repository of yours.'),
      con ? h('div', {}, h('p', {}, `Connected to ${con.repo}`), linea, h('div', { class: 'fila' }, accion('Sync now', 'Syncing…', async () => { await sync.sincronizar(); if (sync.estado.error) throw new Error(sync.estado.error); }, 'principal'), accion('Disconnect', 'Disconnecting…', async () => { await sync.desconectar(); await repintar(); }))) : formulario),
    h('section', { class: 'bloque' }, h('h2', {}, 'Backup'), h('p', {}, 'One file with all your progress. It has no keys or tokens.'),
      h('div', { class: 'fila' }, accion('Save backup', 'Preparing…', bajar), h('button', { onclick: () => archivo.click() }, 'Add a backup')), archivo, resultado),
    h('section', { class: 'bloque' }, h('h2', {}, 'Gemini, optional'), h('p', {}, 'The app works without Gemini. With a free key you also get its voice, live talk and content made for you.'), gemini),
    h('section', { class: 'bloque' }, h('h2', {}, 'This device'), h('ul', { class: 'lista' },
      estado('English voice', voz, 'Not available'), estado('Dictation', dictaEnTelefono ? enTelefono === 'listo' : est.dictado || hayDictado(), dictaEnTelefono ? 'Downloads when you start a talk' : 'Not available: type your answers'),
      ...(web ? [] : [estado('Assistant without internet', est.local, 'Missing: run “python motor.py instalar”')])),
      web ? h('p', { class: 'nota', lang: 'es' }, 'En iPhone: abre el menú Compartir de Safari y elige «Agregar a inicio». Hazlo antes de practicar y conecta la sincronización dentro de la app instalada: lo que hagas en Safari no pasa solo.') : h('p', { class: 'nota' }, h('a', { href: 'prueba.html' }, 'Gemini speed test'))));
  return () => removeEventListener('sincronizado', pintar);
}
