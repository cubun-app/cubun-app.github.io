// Mantiene iguales los datos de tus dispositivos usando un repositorio privado de GitHub. Funciona sobre almacen.js, así que sirve en el PC y en la web.
import * as base from './base.js';
import { actualizar, leer, pedir } from './almacen.js';
import { DOCUMENTOS, fusionar, iguales } from './fusion.js';
import { Conflicto, crearRepo } from './repo.js';
import { charlaSana } from './sano.js';

const ESPERA = 20000, VIEJA = 2 * 36e5;
export const estado = { ocupado: false, error: '', ultima: 0, aviso: '' };
const subidas = [];                    // horas de los últimos envíos, para frenar si algo se repite solo
const avisar = (cambios = []) => dispatchEvent(new CustomEvent('sincronizado', { detail: { cambios } }));

export const conexion = async () => (await base.obtener('privado', 'sync').catch(() => null)) ?? null;
export async function conectar(repo, token) {
  const nombre = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(nombre)) throw new Error('Escribe el repositorio así: usuario/nombre.');
  if (!token.trim()) throw new Error('Pega el token de GitHub.');
  const completo = await crearRepo(nombre, token.trim()).probar();
  await base.poner('privado', 'sync', { repo: completo, token: token.trim(), vistos: {} });
  await sincronizar();
  if (estado.error) throw new Error(estado.error);
}
export async function desconectar() { await base.quitar('privado', 'sync'); Object.assign(estado, { error: '', ultima: 0 }); avisar(); }

/** Con cierre, o sin nada nuevo en dos horas. */
const terminada = ({ id, eventos }) => eventos.some((e) => e.t === 'fin') || Date.now() - new Date(+id.slice(0, 4), id.slice(4, 6) - 1, +id.slice(6, 8), +id.slice(9, 11), +id.slice(11, 13)) - (eventos.at(-1)?.ms ?? 0) > VIEJA;
const deLineas = (t) => t.split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } });

async function pasada(con) {
  const repo = crearRepo(con.repo, con.token), { cabeza, archivos } = await repo.listar();
  const subir = {}, cambios = [], vistos = { ...con.vistos }, rotos = [];
  for (const nombre of DOCUMENTOS) {
    const ruta = `${nombre}.json`, sha = archivos[ruta], visto = vistos[nombre] ?? {};
    const mio = await leer(nombre);
    if (sha === visto.sha && mio.version === visto.version) continue;
    if (!sha && !mio.version) continue;
    let suyo = null;
    if (sha) try { suyo = JSON.parse(await repo.leer(sha)); } catch (e) { if (e instanceof SyntaxError) { rotos.push(ruta); continue; } throw e; }       // lo demás sí se sincroniza
    let unido = fusionar(nombre, mio, suyo), version = mio.version;
    if (suyo && !iguales(unido, mio)) {
      // Se une de nuevo dentro del guardado: así entra lo que hayas hecho mientras se descargaba.
      version = await actualizar(nombre, (d) => {
        unido = fusionar(nombre, d, suyo);
        for (const k of Object.keys(d)) if (k !== 'version') delete d[k];
        Object.assign(d, structuredClone(unido));
        return d.version + 1;
      }, { avisar: false });
      cambios.push(nombre);
    }
    if (!suyo || !iguales(unido, suyo)) subir[ruta] = `${JSON.stringify(unido)}\n`;
    vistos[nombre] = { sha, version };
  }
  estado.aviso = await pasarCharlas({ repo, archivos, subir, vistos, cambios });
  if (Object.keys(subir).length) {
    await repo.probar();                 // si alguien lo hizo público, no se sube nada
    subidas.push(Date.now());
    const nuevas = await repo.guardar(subir, 'Actualizar datos', cabeza);
    for (const nombre of DOCUMENTOS) if (subir[`${nombre}.json`]) vistos[nombre].sha = nuevas[`${nombre}.json`];
  }
  await base.cambiar('privado', 'sync', (x) => (x?.repo === con.repo ? { ...x, vistos, ultima: Date.now() } : undefined));
  if (rotos.length) throw Object.assign(new Error(`En el repositorio está dañado: ${rotos.join(', ')}. No se tocó; lo demás quedó sincronizado.`), { cambios });
  return cambios;
}
/** Las charlas solo crecen: si un lado tiene más turnos, esa versión pasa al otro. Una dañada se salta y se nombra. */
async function pasarCharlas({ repo, archivos, subir, vistos, cambios }) {
  const { charlas } = await pedir('/api/charlas?desde='), mias = new Map(charlas.map((c) => [c.id, c]));
  const v = vistos.charlas = { ...vistos.charlas }, malas = [];
  for (const c of charlas) {
    const ruta = `charlas/${c.id}.jsonl`, sana = charlaSana(c.eventos), sha = archivos[ruta];
    if (!sana || !terminada(c)) continue;
    if (!sha || (v[c.id] && c.eventos.length > v[c.id].n)) { subir[ruta] = `${sana.map((e) => JSON.stringify(e)).join('\n')}\n`; v[c.id] = { sha: null, n: c.eventos.length }; }
    else if (v[c.id] && !v[c.id].sha) v[c.id] = { sha, n: v[c.id].n };             // sin registro previo se descarga y se compara
  }
  const traer = Object.keys(archivos).map((r) => r.match(/^charlas\/(\d{8}-\d{6}-[a-z0-9]{4})\.jsonl$/)?.[1]).filter((id) => id && !subir[`charlas/${id}.jsonl`] && archivos[`charlas/${id}.jsonl`] !== v[id]?.sha);
  for (let i = 0; i < traer.length; i += 6) await Promise.all(traer.slice(i, i + 6).map(async (id) => {
    const sha = archivos[`charlas/${id}.jsonl`], eventos = charlaSana(deLineas(await repo.leer(sha)));
    if (eventos && eventos.length > (mias.get(id)?.eventos.length ?? 0)) {
      try { await pedir('/api/charla/completa', { id, eventos }); cambios.push('charlas'); } catch (e) { if (e.estado !== 400 && e.estado !== 413) throw e; malas.push(id); return; }
    }
    v[id] = { sha, n: eventos?.length ?? 0 };
    const mia = mias.get(id), sana = mia && terminada(mia) && charlaSana(mia.eventos);
    if (eventos && sana?.length > eventos.length) { subir[`charlas/${id}.jsonl`] = `${sana.map((e) => JSON.stringify(e)).join('\n')}\n`; v[id] = { sha: null, n: mia.eventos.length }; }      // la de aquí está más completa
  }));
  malas.push(...Object.keys(v).filter((id) => v[id].n === 0 && archivos[`charlas/${id}.jsonl`] && !malas.includes(id)));      // se recuerda mientras siga allí
  return malas.length ? `${malas.length === 1 ? 'Una charla del repositorio está dañada y no se copió' : `${malas.length} charlas del repositorio están dañadas y no se copiaron`}: ${malas.join(', ')}.` : '';
}

let enCurso, otra = false, reloj;
/** Une y guarda en ambos lados. Si ya hay una en marcha, hace otra al terminar. Nunca lanza: el resultado queda en `estado`. */
export function sincronizar() {
  if (enCurso) { otra = true; return enCurso; }
  clearTimeout(reloj);
  enCurso = (async () => {
    const con = await conexion();
    if (!con) return;
    estado.ocupado = true;
    avisar();
    let cambios = [];
    try {
      do {
        otra = false;
        for (let i = 0; ; i++) {
          try { cambios = [...cambios, ...await pasada(await conexion() ?? con)]; break; } catch (e) {
            if (!(e instanceof Conflicto) || i === 3) throw e;
            await new Promise((r) => setTimeout(r, 400 * (i + 1) + Math.random() * 600));
          }
        }
      } while (otra);
      Object.assign(estado, { error: '', ultima: Date.now() });
    } catch (e) { estado.error = e.message; cambios.push(...e.cambios ?? []); }
    estado.ocupado = false;
    avisar(cambios);
  })().finally(() => { enCurso = null; });
  return enCurso;
}
/** En un dispositivo recién conectado, trae primero lo que ya existe: evita armar otro camino de palabras. */
export async function primeraVez() {
  const con = await conexion();
  if (con && !con.ultima) await sincronizar();
}
export async function iniciar() {
  const programar = () => { clearTimeout(reloj); while (subidas[0] < Date.now() - 6e5) subidas.shift(); reloj = setTimeout(sincronizar, subidas.length > 10 ? 3e5 : ESPERA); };
  addEventListener('guardado', programar);
  addEventListener('online', sincronizar);
  document.addEventListener('visibilitychange', () => sincronizar());
  estado.ultima = (await conexion())?.ultima ?? 0;
  return sincronizar();
}

/* ---------- Copia en un archivo: sirve sin GitHub ---------- */
export async function exportar() {
  const docs = Object.fromEntries(await Promise.all(DOCUMENTOS.map(async (n) => [n, await leer(n)])));
  return { app: 'cubun', formato: 1, fecha: new Date().toISOString(), docs, charlas: (await pedir('/api/charlas?desde=')).charlas };
}
const esObjeto = (x) => x && typeof x === 'object' && !Array.isArray(x);
export async function importar(copia) {
  if (copia?.app !== 'cubun' || copia.formato !== 1 || !esObjeto(copia.docs)) throw new Error('Ese archivo no es una copia de Cubun.');
  const docs = DOCUMENTOS.filter((n) => esObjeto(copia.docs[n]));
  for (const n of docs) fusionar(n, copia.docs[n], copia.docs[n]);          // si algo está dañado, falla antes de guardar nada
  for (const n of docs) await actualizar(n, (d) => { const u = fusionar(n, d, copia.docs[n]); for (const k of Object.keys(d)) if (k !== 'version') delete d[k]; Object.assign(d, u); });
  let saltadas = 0;
  for (const c of Array.isArray(copia.charlas) ? copia.charlas : []) {
    const eventos = charlaSana(c?.eventos);
    if (eventos) await pedir('/api/charla/completa', { id: String(c.id), eventos }).catch((e) => { if (e.estado !== 400) throw e; saltadas++; }); else saltadas++;
  }
  return saltadas;
}
