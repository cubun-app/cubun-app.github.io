/* Marcador para Preply; va precedido de extension/leer.js. Reconoce la página: vocabulario, canvas o informe de clase, y le pasa su texto a Cubun.
   Solo lee: hace scroll, cambia de pestaña o de clase y despliega «See all». Nunca marca, borra ni escribe nada. */
(async () => {
  const CUBUN = '__CUBUN__', ruta = location.pathname;
  document.getElementById('english-coach')?.remove();
  const caja = document.createElement('div');
  caja.id = 'english-coach';
  caja.style.cssText = 'position:fixed;right:20px;top:20px;z-index:2147483647;background:#fff;color:#14241f;border:2px solid #0b6b5d;border-radius:14px;padding:16px;font:16px/1.4 sans-serif;max-width:330px;box-shadow:0 8px 30px #0003';
  document.body.append(caja);
  const decir = (t) => { caja.textContent = t; };
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const boton = (texto, f, principal) => {
    const b = document.createElement('button');
    b.textContent = texto;
    b.style.cssText = `display:block;width:100%;margin-top:10px;padding:10px 14px;border:1px solid #0b6b5d;border-radius:9px;font:inherit;cursor:pointer;${principal ? 'background:#0b6b5d;color:#fff' : 'background:#fff;color:#0b6b5d'}`;
    b.onclick = f;
    caja.append(b);
    return b;
  };
  const ofrecer = (resumen, texto) => {
    decir(resumen);
    const copiar = async () => { await navigator.clipboard.writeText(texto); decir('Copiado. En Cubun ábrelo en Lessons → Your classes → Add classes, y pégalo.'); setTimeout(() => caja.remove(), 7000); };
    if (/^http/.test(CUBUN)) boton('Enviar a Cubun', () => {
      const origen = new URL(CUBUN).origin, v = window.open(`${CUBUN}#clases/recibir`, '_blank');
      const alListo = (e) => {
        if (e.origin !== origen || e.source !== v || e.data !== 'cubun-listo') return;
        removeEventListener('message', alListo);
        clearTimeout(reloj);
        v.postMessage({ cubun: texto }, origen);
        decir('Enviado. Revísalo en la pestaña de Cubun.');
        setTimeout(() => caja.remove(), 5000);
      };
      addEventListener('message', alListo);
      const reloj = setTimeout(() => { removeEventListener('message', alListo); decir('Cubun no respondió. Ábrelo en este PC y repite, o copia el texto.'); boton('Copiar', copiar); }, 12000);
    }, true);
    boton('Copiar', copiar).dataset.texto = texto;
  };
  if (!location.hostname.endsWith('preply.com') || !/vocab-bank|\/canvas\/|lesson-insights/.test(ruta)) {
    decir('Abre en Preply un informe de clase (Lesson Insights), tu vocabulario (Practice → Vocabulary → View all) o el Canvas, y pulsa otra vez el marcador.');
    setTimeout(() => caja.remove(), 9000);
    return;
  }
  if (ruta.includes('/canvas/')) {
    const texto = [...document.querySelectorAll('[contenteditable=true]')].map((e) => e.innerText).join('\n').trim();
    if (!texto) return decir('El canvas aún no carga o esta página está vacía. Espera y pulsa otra vez.');
    return ofrecer(`Página del canvas leída: ${texto.split('\n').filter((l) => l.trim()).length} líneas. Si tienes más páginas, repite en cada una.`, 'ENGLISH-COACH canvas\n' + texto);
  }
  if (ruta.includes('lesson-insights')) {
    const una = async () => {
      decir('Leyendo esta clase…');
      const t = await leerPreply.clase();
      if (t) ofrecer('Clase leída.', t); else decir('El informe aún no carga. Espera y pulsa otra vez.');
    };
    const todas = async () => {
      const { textos, fallas } = await leerPreply.todas({ avisar: (va, de) => decir(`Leyendo tus clases: ${va} de ${de}. No cambies de pestaña…`) });
      if (!textos.length) return decir('No pude leer tus clases. Recarga la página y prueba con «Solo esta clase».');
      ofrecer(`${textos.length} clases leídas.${fallas ? ` ${fallas} no tenían informe o no cargaron.` : ''}`, textos.join('\n'));
    };
    decir('¿Qué quieres traer a Cubun?');
    boton('Solo esta clase', una, true);
    if (leerPreply.selector()) boton('Todas mis clases', todas);
    return;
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
