/* Marcador para Preply. Reconoce la página: vocabulario, canvas o informe de clase, y copia su texto.
   Solo lee: hace scroll, cambia de pestaña y despliega «See all». Nunca marca, borra ni escribe nada. */
(async () => {
  const ruta = location.pathname;
  document.getElementById('english-coach')?.remove();
  const caja = document.createElement('div');
  caja.id = 'english-coach';
  caja.style.cssText = 'position:fixed;right:20px;top:20px;z-index:2147483647;background:#fff;color:#1d2329;border:2px solid #0b6e5f;border-radius:10px;padding:16px;font:16px/1.4 sans-serif;max-width:320px';
  document.body.append(caja);
  const decir = (t) => { caja.textContent = t; };
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const ofrecer = (resumen, texto) => {
    decir(resumen);
    const boton = document.createElement('button');
    boton.textContent = 'Copiar para Cubun';
    boton.style.cssText = 'display:block;margin-top:10px;padding:8px 14px;border:0;border-radius:8px;background:#0b6e5f;color:#fff;font:inherit;cursor:pointer';
    boton.dataset.texto = texto;
    boton.onclick = async () => {
      await navigator.clipboard.writeText(texto);
      decir('Copiado. Pégalo en Palabras → Traer de Preply.');
      setTimeout(() => caja.remove(), 5000);
    };
    caja.append(boton);
  };
  if (!location.hostname.endsWith('preply.com') || !/vocab-bank|\/canvas\/|lesson-insights/.test(ruta)) {
    decir('Abre en Preply tu vocabulario (Practice → Vocabulary → View all), el Canvas o un informe de clase (Lesson Insights), y pulsa otra vez el marcador.');
    setTimeout(() => caja.remove(), 9000);
    return;
  }
  if (ruta.includes('/canvas/')) {
    const texto = [...document.querySelectorAll('[contenteditable=true]')].map((e) => e.innerText).join('\n').trim();
    if (!texto) return decir('El canvas aún no carga o esta página está vacía. Espera y pulsa otra vez.');
    return ofrecer(`Página del canvas leída: ${texto.split('\n').filter((l) => l.trim()).length} líneas. Si tienes más páginas, repite en cada una.`, 'ENGLISH-COACH canvas\n' + texto);
  }
  if (ruta.includes('lesson-insights')) {
    decir('Leyendo el informe…');
    for (const nombre of ['See all grammar feedback', 'See all vocabulary']) {
      [...document.querySelectorAll('button')].find((b) => b.textContent.includes(nombre))?.click();
      await esperar(1500);
    }
    const texto = document.body.innerText.replace(caja.innerText, '');
    if (!texto.includes('You said') && !texto.includes('Key vocabulary')) return decir('El informe aún no carga. Espera y pulsa otra vez.');
    return ofrecer('Informe de clase leído.', `ENGLISH-COACH informe ${ruta.match(/(\d+)/)?.[1] ?? ''}\n${texto}`);
  }
  const main = document.querySelector('main');
  const PREFIJO = /^(Open|Close) details for /;
  const filas = () => [...main.querySelectorAll('button[aria-label]')].filter((b) => PREFIJO.test(b.getAttribute('aria-label')));
  const total = (n) => +(main.textContent.match(new RegExp(n + ' \\((\\d+)\\)'))?.[1] ?? -1);
  const salida = ['ENGLISH-COACH 1'];
  let faltan = 0;
  for (const [nombre, clave] of [['Ready to practice', 'ready'], ['Up next', 'next'], ['Learned', 'learned']]) {
    const pestana = [...main.querySelectorAll('button')].find((b) => b.textContent.trim() === nombre);
    if (!pestana) continue;
    pestana.click();
    await esperar(1500);
    const meta = total(nombre);
    let antes = -1, quietas = 0;
    while (quietas < 8 && filas().length !== meta) {
      const lista = filas();
      quietas = lista.length === antes ? quietas + 1 : 0;
      antes = lista.length;
      decir(`Leyendo ${nombre}: ${antes}${meta < 0 ? '' : ' de ' + meta}…`);
      if (quietas > 1) { window.scrollBy(0, -900); await esperar(300); }
      window.scrollTo(0, document.documentElement.scrollHeight);
      await esperar(600);
    }
    const lista = filas();
    if (meta >= 0) faltan += Math.max(0, meta - lista.length);
    for (const b of lista) salida.push(clave + '\t' + b.getAttribute('aria-label').replace(PREFIJO, '').trim());
    window.scrollTo(0, 0);
  }
  const n = salida.length - 1;
  if (!n) return decir('No encontré palabras. ¿Iniciaste sesión?');
  ofrecer(`${n} palabras leídas.${faltan ? ` Faltaron ${faltan}: recarga la página y repite.` : ''}`, salida.join('\n'));
})();
