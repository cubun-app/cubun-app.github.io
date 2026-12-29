/* Lee los informes de clase de Preply (Lesson Insights). Lo usan la extensión y el marcador.
   Solo lee: despliega «See all» y cambia de clase en el menú. Nunca marca, borra ni escribe nada. */
var leerPreply = (() => {
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const ajenos = () => [...document.querySelectorAll('#english-coach, [role=menu]')];
  // Sin el recuadro del marcador ni el menú de clases: sus títulos se confundirían con el de la clase.
  const cuerpo = () => ajenos().reduce((s, x) => s.replace(x.innerText.trim(), ''), document.body.innerText);
  const cargo = () => /You said|Key vocabulary|Getting the sounds right/.test(cuerpo());
  const id = () => location.pathname.match(/(\d+)/)?.[1] ?? '';
  async function clase() {
    for (let i = 0; i < 24 && !cargo(); i++) await esperar(500);
    if (!cargo()) return '';
    await esperar(700);
    for (const nombre of [/See all grammar/, /See all vocab/, /See all pronun/]) {
      const b = [...document.querySelectorAll('button')].find((x) => nombre.test(x.textContent));
      if (b) { b.click(); await esperar(700); }
    }
    // En Pronunciation la palabra difícil solo se distingue por su resaltado.
    const sonidos = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Example').map((b) => {
      let c = b;
      while (c && !c.querySelector('mark')) c = c.parentElement;
      if (!c || [...c.querySelectorAll('button')].filter((x) => x.textContent.trim() === 'Example').length > 1) return '';      // esa tarjeta no tiene resaltado
      return [...c.querySelectorAll('mark')].map((m) => `${m.textContent.trim()}\t${m.parentElement.textContent.trim()}`).join('\n');
    }).filter(Boolean);
    return `ENGLISH-COACH informe ${id()}\n${cuerpo()}\nENGLISH-COACH sonidos\n${sonidos.join('\n')}`;
  }
  const selector = () => document.querySelector('button[aria-label="Select Lesson Insights"]');
  async function opciones() {
    const menu = () => [...document.querySelectorAll('[role=menu] [role=option] button')];
    if (!menu().length) { selector()?.click(); for (let i = 0; i < 10 && !menu().length; i++) await esperar(300); }
    return menu();
  }
  /** Solo letras y cifras: Cubun guarda los títulos sin comillas. La misma regla está en js/auto.js. */
  const llano = (t) => t.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
  /** «título|hora» de una opción del menú. */
  const claveDe = (b) => { const l = b.innerText.trim().split('\n').map((x) => x.trim()).filter(Boolean); return `${llano(l[0] ?? '')}|${l.slice(1).join(' ').match(/\d{2}:\d{2}/)?.[0] ?? ''}`; };
  /** Recorre las clases del menú, de la más nueva a la más antigua, sin abrir las `conocidas`. */
  async function todas({ conocidas = [], avisar = () => {} } = {}) {
    const textos = new Map(), ya = new Set(conocidas);
    let fallas = 0, vistas = 0;
    for (let i = 0; i < 300; i++) {
      let lista = await opciones();
      if (i >= lista.length - 1 && !(lista.length && ya.has(claveDe(lista.at(-1))))) {       // el menú trae diez y va agregando las más antiguas
        lista.at(-1)?.scrollIntoView({ block: 'end' });
        await esperar(2500);
        lista = await opciones();
      }
      const b = lista[i];
      if (!b) break;
      vistas++;
      if (ya.has(claveDe(b))) continue;
      const antes = location.pathname, titulo = b.innerText.trim().split('\n')[0].trim();
      avisar(i + 1, lista.length);
      b.click();
      for (let k = 0; k < 20 && location.pathname === antes; k++) await esperar(textos.size || fallas ? 300 : 100);
      const visible = () => [...document.querySelectorAll('h1,h2,h3,p,span')].some((x) => x.textContent.trim() === titulo && !x.closest('#english-coach, [role=menu]'));
      for (let k = 0; k < 30 && !visible(); k++) await esperar(300);
      const t = await clase();
      if (t && !textos.has(id())) textos.set(id(), t); else fallas++;
    }
    return { textos: [...textos.values()], fallas, vistas };
  }
  return { clase, todas, selector, esperar };
})();
