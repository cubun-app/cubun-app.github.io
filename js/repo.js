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
      throw Object.assign(new Error(navigator.onLine === false ? 'No internet. It will sync when you are back online.' : e.name === 'TimeoutError' ? 'GitHub took too long.' : 'Could not connect to GitHub.'), { red: true });
    }
    if (r.ok) return crudo ? r.text() : r.json();
    if (r.status === 401) throw new Error('GitHub did not accept the token: it expired or was copied wrong. Create a new one and paste it in Settings.');
    if (r.status === 429 || r.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub asks you to wait a few minutes.');
    if (r.status === 409 && (await r.text()).includes('empty')) throw new Error('The repository is empty. Add a README file to it on GitHub.');
    if (r.status === 409 || r.status === 422) throw new Conflicto('Another device saved at the same time.');
    if (r.status === 403 || r.status === 404) throw new Error('I could not find the repository, or the token has no write permission (Contents: Read and write).');
    throw new Error(`GitHub answered with error ${r.status}.`);
  }
  return {
    async probar() {
      const d = await gh('');
      if (d.private !== true) throw new Error('That repository is public: everyone could see your words and talks. Use a private one.');
      if (d.permissions && !d.permissions.push) throw new Error('That token can only read. It needs Contents: Read and write.');
      return d.full_name;
    },
    /** {cabeza, archivos: {ruta: sha}} */
    async listar() {
      const cabeza = (await gh('/git/ref/heads/main')).object.sha, { tree, truncated } = await gh(`/git/trees/${cabeza}?recursive=1`);
      if (truncated) throw new Error('The data repository is too big.');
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
