// Repositorio PRIVADO de datos en GitHub. Un guardado = un solo commit con todos los archivos.
const API = 'https://api.github.com';
export class Conflicto extends Error {}

export function crearRepo(repo, token) {
  async function gh(ruta, { method = 'GET', body, crudo = false } = {}) {
    let r;
    try {
      r = await fetch(`${API}/repos/${repo}${ruta}`, {
        method, cache: 'no-store', signal: AbortSignal.timeout(30000), body: body ? JSON.stringify(body) : undefined,
        headers: { Authorization: `Bearer ${token}`, Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      });
    } catch (e) {
      throw Object.assign(new Error(navigator.onLine === false ? 'Sin internet. Se sincroniza cuando vuelva.' : e.name === 'TimeoutError' ? 'GitHub tardó demasiado.' : 'No se pudo conectar con GitHub.'), { red: true });
    }
    if (r.ok) return crudo ? r.text() : r.json();
    if (r.status === 401) throw new Error('GitHub no aceptó el token: venció o está mal copiado. Crea otro y pégalo en Ajustes.');
    if (r.status === 429 || r.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub pide esperar unos minutos.');
    if (r.status === 409 && (await r.text()).includes('empty')) throw new Error('El repositorio está vacío. Créale un archivo README en GitHub.');
    if (r.status === 409 || r.status === 422) throw new Conflicto('Otro dispositivo guardó al mismo tiempo.');
    if (r.status === 403 || r.status === 404) throw new Error('No encontré el repositorio o el token no tiene permiso de escritura (Contents: Read and write).');
    throw new Error(`GitHub respondió con el error ${r.status}.`);
  }
  return {
    async probar() {
      const d = await gh('');
      if (d.private !== true) throw new Error('Ese repositorio es público: tus palabras y charlas quedarían a la vista. Usa uno privado.');
      if (d.permissions && !d.permissions.push) throw new Error('Ese token solo permite leer. Necesita Contents: Read and write.');
      return d.full_name;
    },
    /** {cabeza, archivos: {ruta: sha}} */
    async listar() {
      const cabeza = (await gh('/git/ref/heads/main')).object.sha, { tree, truncated } = await gh(`/git/trees/${cabeza}?recursive=1`);
      if (truncated) throw new Error('El repositorio de datos es demasiado grande.');
      return { cabeza, archivos: Object.fromEntries(tree.filter((x) => x.type === 'blob').map((x) => [x.path, x.sha])) };
    },
    leer: (sha) => gh(`/git/blobs/${sha}`, { crudo: true }),
    /** archivos: {ruta: texto}. Falla con Conflicto si `padre` ya no es la última versión. Devuelve {ruta: sha} de la raíz. */
    async guardar(archivos, mensaje, padre) {
      const base = (await gh(`/git/commits/${padre}`)).tree.sha;
      const t = await gh('/git/trees', { method: 'POST', body: { base_tree: base, tree: Object.entries(archivos).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })) } });
      const c = await gh('/git/commits', { method: 'POST', body: { message: mensaje, tree: t.sha, parents: [padre] } });
      await gh('/git/refs/heads/main', { method: 'PATCH', body: { sha: c.sha } });
      return Object.fromEntries((t.tree ?? []).filter((x) => x.type === 'blob').map((x) => [x.path, x.sha]));
    },
  };
}
