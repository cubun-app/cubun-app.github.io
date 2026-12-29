// Hace en el navegador lo mismo que servidor.py: mismas rutas, mismos errores. Así el resto de la app no distingue dónde está.
import * as base from './base.js';
import * as gemini from './gemini.js';
import { charlaSana } from './sano.js';

const DOCUMENTOS = ['palabras', 'clases', 'lecciones', 'historias', 'temas', 'ajustes', 'fichas', 'camino', 'noticias'];
const fallo = (estado, texto) => Object.assign(new Error(texto), { estado });
const clave = async () => (await base.obtener('privado', 'gemini')) ?? '';
const vacio = (nombre) => (nombre === 'palabras' ? { version: 0, palabras: [] } : { version: 0 });

function documento(nombre) {
  if (!DOCUMENTOS.includes(nombre)) throw fallo(404, 'Unknown document');
  return nombre;
}
async function guardar(nombre, doc) {
  if (nombre === 'palabras' && !(Array.isArray(doc.palabras) && doc.palabras.length <= 5000 && doc.palabras.every((p) => typeof p?.texto === 'string'))) throw fallo(400, 'Invalid word list');
  let choque = false;
  const version = doc.version + 1;
  await base.cambiar('docs', nombre, (actual) => {
    if ((actual?.version ?? 0) !== doc.version) { choque = true; return undefined; }
    return { ...doc, version };
  });
  if (choque) throw fallo(409, 'Another window saved first');
  return { version };
}

export async function atender(rutaCompleta, cuerpo) {
  const { pathname: ruta, searchParams } = new URL(rutaCompleta, 'https://local');
  const tras = (inicio) => (ruta.startsWith(inicio) ? ruta.slice(inicio.length) : null);
  const doc = tras('/api/doc/'), audio = tras('/api/audio/'), estudio = tras('/api/estudio/');
  if (doc) return cuerpo ? guardar(documento(doc), cuerpo) : (await base.obtener('docs', documento(doc))) ?? vacio(doc);
  if (ruta === '/api/estado') return { clave: !!(await clave()), web: true };
  if (ruta === '/api/charla') {
    if (!/^\d{8}-\d{6}-[a-z0-9]{4}$/.test(cuerpo.id)) throw fallo(400, 'Invalid event');
    await base.cambiar('charlas', cuerpo.id, (eventos = []) => [...eventos, cuerpo.evento]);
    return { ok: true };
  }
  if (ruta === '/api/charla/completa') {        // llega de otro dispositivo: solo reemplaza una más corta
    if (!/^\d{8}-\d{6}-[a-z0-9]{4}$/.test(cuerpo.id) || !charlaSana(cuerpo.eventos)) throw fallo(400, 'Invalid talk');
    await base.cambiar('charlas', cuerpo.id, (ya) => (ya?.length >= cuerpo.eventos.length ? undefined : cuerpo.eventos));
    return { ok: true };
  }
  if (ruta === '/api/charlas') return { charlas: (await base.varios('charlas', searchParams.get('desde') ?? '')).map(([id, eventos]) => ({ id, eventos })) };
  if (ruta === '/api/noticias') return { items: [] };          // las fuentes no permiten leerlas desde una página web
  if (ruta === '/api/medicion') return { ok: true };           // diagnóstico solo del PC
  if (ruta === '/api/token') return { token: await gemini.crearToken(await clave()) };
  if (ruta === '/api/definir') return gemini.definir(await clave(), cuerpo);
  if (estudio === 'fichas') return gemini.fichas(await clave(), cuerpo);
  if (estudio) return gemini.generar(await clave(), estudio, cuerpo);
  if (ruta === '/api/voz') {
    const nombre = `${cuerpo.id}.${cuerpo.acento}`;
    if (await base.obtener('audio', nombre)) return { nuevo: false };
    await base.poner('audio', nombre, await gemini.crearAudio(await clave(), cuerpo));
    return { nuevo: true };
  }
  if (audio) {
    const blob = await base.obtener('audio', audio);
    if (!blob) throw fallo(404, 'That audio does not exist yet');
    return blob;
  }
  throw fallo(404, 'Not found');
}
