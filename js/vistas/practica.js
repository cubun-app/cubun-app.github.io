import { cuantos, h, num } from '../dom.js';
import { actualizar, nuevoId } from '../almacen.js';
import { clases } from '../clases.js';
import { erroresTodos } from '../lecciones.js';
import * as C from '../camino.js';
import { claveDe } from '../vocabulario.js';
import * as P from '../practica.js';
import { callar, decir, hayVoz, sonar } from '../voz.js';
import { cargar } from './camino.js';
import { icono } from '../iconos.js';
import { anillo, tablero } from './tablero.js';
import { seguirPlan } from '../plan.js';

const azar = Math.random, SEGUNDOS = 60;
const PIDE = { presentar: 'Palabra nueva', significado: '¿Qué significa?', inversa: '¿Cómo se dice?', escuchar: 'Escucha y elige', definicion: '¿Qué palabra es?', completar: 'Completa la frase',
  escribir: 'Escribe la palabra que falta', dictado: 'Escucha y escribe', ordenar: 'Arma la frase en inglés', parejas: 'Une las parejas' };

async function preparar(tipo, id, n, d, oir) {
  const todas = [...d.vocab.values()];
  if (tipo === 'repaso') return { titulo: 'Repaso', ejercicios: P.repaso(C.porRepasar(d.vocab, d.hoy).slice(0, 15), todas, azar, oir) };
  if (tipo === 'clase') {
    const c = (await clases()).find((x) => x.id === id);
    if (!c) throw new Error('Esa clase no está guardada.');
    const ps = [...new Set(c.palabras.map((p) => claveDe(p.texto)))].map((k) => d.vocab.get(k)).filter((p) => p && (p.mia || p.usos)), nuevas = ps.filter((p) => !p.usos).slice(0, 5);
    return { titulo: c.titulo, tipo: 'vocabulario', volver: `#clases/${id}`, ejercicios: nuevas.length > 1 ? P.leccion(nuevas, 1, todas, azar, oir) : P.repaso([...ps].sort((a, b) => a.nivel - b.nivel).slice(0, 12), todas, azar, oir) };
  }
  if (tipo === 'frases' && id) {
    const cs = await clases(), c = cs.find((x) => x.id === id), es = c ? c.errores : cs.flatMap((x) => x.errores);
    return { titulo: c ? c.titulo : 'Frases de tus clases', volver: c ? `#clases/${id}` : '#clases', ejercicios: P.frases(P.frasesDeHoy(es, d.c.sesiones, d.hoy), azar) };
  }
  if (tipo === 'frases') return { titulo: 'Mis frases', ejercicios: P.frases(P.frasesDeHoy(await erroresTodos(), d.c.sesiones, d.hoy), azar) };
  if (tipo === 'rapida') {
    const sabidas = todas.filter((p) => p.usos > 0);
    if (sabidas.length < 8) return { ejercicios: [] };
    return { titulo: 'Un minuto', ejercicios: Array.from({ length: 80 }, (_, i) => P.ejercicio(i % 2 ? 'inversa' : 'significado', sabidas[Math.floor(azar() * sabidas.length)], todas, azar)) };
  }
  const e = C.estado(d.c, d.vocab).find((x) => x.id === id);
  if (!e) throw new Error('Esa etapa no existe.');
  const de = (claves) => claves.map((k) => d.vocab.get(k)).filter(Boolean);
  if (tipo === 'prueba') return { titulo: `Prueba: ${e.titulo}`, etapa: e, ...((ejercicios) => ({ ejercicios, vidas: Math.floor(ejercicios.length * 0.2) }))(P.prueba(de(e.claves), todas, azar, oir)) };
  const l = e.lecciones[+n];
  if (!l || !e.abierta) throw new Error('Esa lección aún está cerrada.');
  const ronda = Math.min(3, l.rondas + 1);
  return { titulo: `${e.titulo}, lección ${+n + 1}`, etapa: e, leccion: +n, ronda, ejercicios: P.leccion(de(l.claves), ronda, todas, azar, oir) };
}

export default async function vista(caja, [tipo, id, n]) {
  const d = await cargar();
  let oir = await hayVoz();
  const plan = await preparar(tipo, id, n, d, oir);
  if (!plan.ejercicios.length) { caja.replaceChildren(h('a', { class: 'volver', href: '#palabras' }, 'Palabras'), h('h1', {}, 'Nada por practicar aquí'), h('p', {}, 'Sigue con tu próxima lección.'), h('a', { class: 'boton principal', href: plan.volver ?? '#palabras' }, plan.volver ? 'Volver a la clase' : 'Ir al camino')); return; }
  const { aj, hoy, vocab } = d, todas = [...vocab.values()], textos = todas.map((p) => p.texto);
  const pr = new P.Practica(plan.ejercicios, { vidas: plan.vidas ?? null });
  const sesion = nuevoId(), rapida = tipo === 'rapida';
  let responder = null, reloj, espera, viva = true, quedan = SEGUNDOS;
  document.body.classList.add('en-practica');

  const barra = h('progress', { max: rapida ? SEGUNDOS : pr.total, value: 0, 'aria-label': rapida ? 'Tiempo' : 'Avance' });
  const marca = h('span', { class: 'marca', role: rapida ? null : 'status' });
  const cuerpo = h('div', { class: 'ejercicio' }), pie = h('footer', { class: 'respuesta' });
  let seguro = false;
  const salir = h('button', { class: 'discreto', 'aria-label': 'Salir de la práctica', onclick: () => {
    if (seguro || !pr.calificados) { location.hash = plan.volver ?? 'palabras'; return; }
    seguro = true;
    salir.textContent = 'Salir sin guardar';
    salir.removeAttribute('aria-label');
    setTimeout(() => { seguro = false; salir.textContent = '✕'; salir.setAttribute('aria-label', 'Salir de la práctica'); }, 4000);
  } }, '✕');
  caja.replaceChildren(h('div', { class: 'practica' }, h('header', {}, salir, barra, marca), cuerpo, pie));

  const voz = (texto, lento) => decir(texto, { acento: aj.acento, lento });
  const botonVoz = (texto, grande) => oir && h('div', { class: grande ? 'escucha grande' : 'escucha' }, h('button', { onclick: () => voz(texto) }, 'Escuchar'), h('button', { onclick: () => voz(texto, true) }, 'Despacio'));
  const pintarMarca = () => {
    if (!rapida) barra.value = pr.hechos;
    const dato = (clase, ...dentro) => h('span', { class: clase }, ...dentro);
    if (rapida) { marca.replaceChildren(dato('chip', `${quedan} s`), dato('chip bien', cuantos(pr.bien, 'acierto', 'aciertos'))); return; }
    if (pr.vidas === null) {
      marca.replaceChildren(...[dato('chip bien', `✓ ${cuantos(pr.bien, 'acierto', 'aciertos')}`), pr.seguidas >= 3 && dato('chip fuego', icono('fuego'), `${pr.seguidas} seguidas`)].filter(Boolean));
      return;
    }
    const fallos = Math.min(plan.vidas, plan.vidas - pr.vidas), sinMargen = pr.vidas <= 0;
    marca.classList.toggle('sin-margen', sinMargen);
    marca.replaceChildren(dato('texto', sinMargen ? 'Sin margen: otro fallo termina la prueba' : `Fallos: ${fallos} de ${plan.vidas}`),
      h('span', { class: 'ranuras', 'aria-hidden': 'true' }, Array.from({ length: plan.vidas }, (_, i) => h('i', { class: i < fallos ? 'usada' : '' }, i < fallos ? '✕' : ''))));
  };

  function cerrar(e, nota, correcta) {
    responder = null;
    const ok = nota !== 'mal';
    if (aj.sonido) sonar(ok ? 'bien' : 'mal');
    pr.responder(ok);
    pintarMarca();
    if (rapida) { espera = setTimeout(siguiente, ok ? 350 : 1400); }
    const seguir = h('button', { class: 'principal', onclick: siguiente }, 'Continuar');
    pie.className = `respuesta ${ok ? 'bien' : 'mal'}`;
    pie.replaceChildren(h('div', { role: 'status' }, h('strong', {}, nota === 'casi' ? 'Bien, ojo con la escritura' : ok ? 'Correcto' : e.tipo === 'parejas' ? 'Completas, con errores' : e.tipo === 'ordenar' ? 'Una forma correcta es:' : 'Todavía no'), (!ok || nota === 'casi') && correcta && h('p', { lang: ['significado', 'parejas'].includes(e.tipo) ? 'es' : 'en' }, correcta), e.nota && h('p', { class: 'nota', lang: 'en' }, e.nota),
      e.palabra && e.tipo !== 'significado' && h('p', { class: 'nota' }, `${e.palabra}: ${e.ficha.es.join(', ')}`),
      !ok && !rapida && pr.vidas === null && !e.otraVez && e.tipo !== 'parejas' && h('p', { class: 'nota' }, 'La verás otra vez al final. Aquí no hay límite de fallos.')), !rapida && seguir);
    responder = (t) => { if (t === 'Enter' && !rapida) siguiente(); };
    if (oir && e.palabra && !rapida) voz(e.ejemplo && e.tipo !== 'definicion' ? e.ejemplo.en : e.palabra);
    if (!rapida) seguir.focus({ preventScroll: true });
  }

  function siguiente() {
    clearTimeout(espera);
    if (!viva) return;
    if (pr.terminada || (rapida && quedan <= 0)) return final();
    const e = pr.actual;
    pie.className = 'respuesta';
    pie.replaceChildren();
    cuerpo.replaceChildren(...[h('h1', {}, e.dicho ? 'Corrige la frase' : PIDE[e.tipo]), e.otraVez && h('p', { class: 'nota' }, 'Vamos otra vez con esta'), ...dibujar(e)].filter(Boolean));
    window.scrollTo(0, 0);
    if (oir && ['presentar', 'escuchar', 'dictado'].includes(e.tipo)) voz(e.palabra);
    const foco = cuerpo.querySelector('input') ?? cuerpo.querySelector('h1');
    if (foco.tagName === 'H1') foco.tabIndex = -1;
    foco.focus({ preventScroll: true });
  }

  const conHueco = (e, dentro) => h('p', { class: 'enunciado', lang: 'en' }, e.hueco.antes, dentro, e.hueco.despues);
  function eleccion(e, idioma) {
    const fijar = (i) => {
      if (!botones[i] || botones[i].disabled) return;
      botones.forEach((b) => { b.disabled = true; });
      botones[e.correcta].classList.add('bien');
      if (i !== e.correcta) botones[i].classList.add('mal');
      cerrar(e, P.acierta(e, i), e.opciones[e.correcta]);
    };
    const botones = e.opciones.map((o, i) => h('button', { 'data-n': String(i + 1), onclick: () => fijar(i) }, o));
    responder = (t) => fijar(+t - 1);
    return h('div', { class: 'opciones', lang: idioma }, botones);
  }
  function escritura(e, pista) {
    const campo = h('input', { class: 'campo', lang: 'en', 'aria-label': 'Tu respuesta', placeholder: pista, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done' });
    const listo = () => {
      if (campo.disabled || !campo.value.trim()) return;
      campo.disabled = boton.disabled = true;
      cerrar(e, P.acierta(e, campo.value, textos), e.palabra);
    };
    const boton = h('button', { class: 'principal', onclick: listo }, 'Comprobar');
    const nose = h('button', { class: 'discreto', onclick: () => { if (campo.disabled) return; campo.disabled = boton.disabled = nose.disabled = true; cerrar(e, 'mal', e.palabra); } }, 'No la recuerdo');
    responder = (t) => { if (t === 'Enter' && document.activeElement !== nose) listo(); };
    return h('div', {}, campo, h('div', { class: 'fila' }, boton, nose));
  }
  const sinEscuchar = () => h('button', { class: 'discreto', onclick: () => {
    callar();
    oir = false;
    pr.cola = pr.cola.map((x) => (['escuchar', 'dictado'].includes(x.tipo) ? { ...P.ejercicio(x.tipo === 'escuchar' ? 'significado' : 'inversa', vocab.get(x.palabra.toLowerCase()) ?? todas.find((p) => p.texto === x.palabra), todas, azar), otraVez: x.otraVez } : x));
    siguiente();
  } }, 'Ahora no puedo escuchar');

  function dibujar(e) {
    if (e.tipo === 'presentar') {
      const seguir = () => { pr.responder(true); pintarMarca(); siguiente(); };
      responder = (t) => { if (t === 'Enter') seguir(); };
      return [h('div', { class: 'carta' }, h('p', { class: 'grande', lang: 'en' }, e.palabra), h('p', { class: 'titulo' }, e.ficha.es.join(', ')), e.ficha.def && h('p', { class: 'nota', lang: 'en' }, e.ficha.def),
        h('p', { lang: 'en' }, e.ejemplo.en), h('p', { class: 'nota' }, e.ejemplo.es), botonVoz(e.palabra)), h('button', { class: 'principal', onclick: seguir }, 'Continuar')];
    }
    if (e.tipo === 'significado') return [h('p', { class: 'grande', lang: 'en' }, e.palabra), botonVoz(e.palabra), eleccion(e, 'es')];
    if (e.tipo === 'inversa') return [h('p', { class: 'grande' }, e.ficha.es.join(', ')), eleccion(e, 'en')];
    if (e.tipo === 'definicion') return [h('p', { class: 'enunciado', lang: 'en' }, e.ficha.def), eleccion(e, 'en')];
    if (e.tipo === 'escuchar') return [botonVoz(e.palabra, true), eleccion(e, 'en'), sinEscuchar()];
    if (e.tipo === 'completar') return [conHueco(e, h('span', { class: 'hueco' }, '\u00a0')), h('p', { class: 'nota' }, e.ejemplo.es), eleccion(e, 'en')];
    if (e.tipo === 'escribir') return [conHueco(e, h('span', { class: 'hueco' }, '\u00a0')), h('p', { class: 'nota' }, e.ejemplo.es), escritura(e, `Empieza por «${e.palabra[0]}»`)];
    if (e.tipo === 'dictado') return [botonVoz(e.palabra, true), h('p', { class: 'nota' }, `Significa: ${e.ficha.es[0]}`), escritura(e, 'Lo que escuchas'), sinEscuchar()];
    if (e.tipo === 'ordenar') return ordenar(e);
    return parejas(e);
  }

  function ordenar(e) {
    let solto = false, reloj;
    const puestas = [], linea = h('div', { class: 'linea', lang: 'en', 'aria-label': 'Tu frase' }), banco = h('div', { class: 'banco', lang: 'en' });
    const listo = h('button', { class: 'principal', disabled: true, onclick: () => {
      if (listo.disabled) return;
      listo.disabled = true;
      linea.inert = banco.inert = true;
      cerrar(e, P.acierta(e, puestas.map((i) => e.piezas[i])), e.ejemplo?.en ?? e.buenas.join(' '));
    } }, 'Comprobar');
    const pintar = () => {
      linea.replaceChildren(...puestas.map((i, k) => h('button', { onpointerdown: (ev) => arrastrar(ev, i), onkeydown: (ev) => mover(ev, k), onclick: () => { if (!solto) tocar(i); } }, e.piezas[i])));
      banco.replaceChildren(...e.piezas.map((t, i) => h('button', { disabled: puestas.includes(i), onpointerdown: (ev) => arrastrar(ev, i), onclick: () => { if (!solto) tocar(i); } }, t)));
      listo.disabled = !puestas.length;
    };
    const tocar = (i) => {
      const k = puestas.indexOf(i);
      if (k >= 0) puestas.splice(k, 1); else puestas.push(i);
      pintar();
      (k >= 0 ? banco.children[i] : banco.querySelector('button:not([disabled])') ?? listo).focus({ preventScroll: true });
    };
    /** Con el teclado, las flechas mueven la palabra dentro de la frase. */
    const mover = (ev, k) => {
      const a = k + ({ ArrowLeft: -1, ArrowRight: 1 }[ev.key] ?? 0);
      if (a === k || a < 0 || a >= puestas.length) return;
      ev.preventDefault();
      puestas.splice(a, 0, ...puestas.splice(k, 1));
      pintar();
      linea.children[a].focus();
    };
    /** Arrastra una palabra a cualquier lugar de la frase. Fuera de la frase, vuelve abajo. Un toque sin mover sigue siendo un toque. */
    function arrastrar(ev, i) {
      if (ev.button || !ev.isPrimary || linea.inert) return;
      clearTimeout(reloj);
      solto = false;
      const boton = ev.currentTarget, caja = boton.getBoundingClientRect(), dx = ev.clientX - caja.left, dy = ev.clientY - caja.top, fin = new AbortController();
      let copia, hueco;
      const seguir = (m) => {
        if (m.pointerId !== ev.pointerId) return;
        if (!copia) {
          if (Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < 7) return;
          copia = boton.cloneNode(true);
          copia.className = 'en-mano';
          copia.setAttribute('aria-hidden', 'true');
          copia.style.width = `${caja.width}px`;
          hueco = h('span', { class: 'lugar' });
          hueco.style.width = `${caja.width}px`;
          hueco.style.height = `${caja.height}px`;
          cuerpo.append(copia);
          if (linea.contains(boton)) boton.after(hueco);         // empieza en su sitio: un movimiento mínimo no la cambia de puesto
          boton.classList.add('sale');            // sigue en la página: si se quitara, el celular dejaría de avisar del dedo
        }
        copia.style.transform = `translate(${m.clientX - dx}px, ${m.clientY - dy}px)`;
        const l = linea.getBoundingClientRect();
        if (m.clientY < l.top - 24 || m.clientY > l.bottom + 12) { hueco.remove(); return; }
        const otras = [...linea.querySelectorAll('button:not(.sale)')];
        const antes = otras.find((b) => { const r = b.getBoundingClientRect(); return m.clientY < r.top - 4 || (m.clientY <= r.bottom + 4 && m.clientX < r.left + r.width / 2); });
        if (!hueco.isConnected || hueco.nextElementSibling !== (antes ?? null)) linea.insertBefore(hueco, antes ?? null);
      };
      const soltar = (m) => {
        if (m.pointerId !== undefined && m.pointerId !== ev.pointerId) return;
        fin.abort();
        if (!copia && (m.type !== 'pointerup' || linea.inert)) return;
        solto = true;                             // el clic que llega al soltar no cuenta; con el dedo puede tardar
        reloj = setTimeout(() => { solto = false; }, 400);
        if (!copia) { tocar(i); return; }         // aquí y no en el clic: si el dedo se demora, el celular no manda clic
        copia.remove();
        if (m.type === 'pointerup' && !linea.inert) {
          const k = hueco.isConnected ? [...linea.children].filter((x) => !x.classList.contains('sale')).indexOf(hueco) : -1, estaba = puestas.indexOf(i);
          if (estaba >= 0) puestas.splice(estaba, 1);
          if (k >= 0) puestas.splice(k, 0, i);
        }
        pintar();
        (puestas.includes(i) ? linea.children[puestas.indexOf(i)] : banco.children[i]).focus({ preventScroll: true });
      };
      const { signal } = fin;
      addEventListener('pointermove', seguir, { signal });
      for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, soltar, { signal });
      addEventListener('keydown', (k) => { if (k.key === 'Escape') soltar({ type: 'escape' }); }, { signal });
    }
    pintar();
    responder = (t) => { if (t === 'Enter' && document.activeElement?.closest('.banco, .linea') === null) listo.click(); };
    return [e.dicho ? h('p', { class: 'enunciado', lang: 'en' }, h('s', {}, e.dicho.replace(/^[.\s]+/, ''))) : h('p', { class: 'enunciado' }, e.ejemplo.es), h('p', { class: 'nota' }, 'Toca o arrastra las palabras. En tu frase puedes cambiarlas de lugar.'), linea, banco, listo];
  }

  function parejas(e) {
    let elegida = null, hechas = 0, fallos = 0;
    const boton = (texto, lado) => h('button', { onclick: (ev) => {
      const b = ev.currentTarget;
      if (!elegida || elegida.lado === lado) { elegida?.b.classList.remove('elegida'); elegida?.b.removeAttribute('aria-pressed'); elegida = { b, lado, texto }; b.classList.add('elegida'); b.setAttribute('aria-pressed', 'true'); if (lado === 'en' && oir) voz(texto); return; }
      const [en, es] = lado === 'es' ? [elegida.texto, texto] : [texto, elegida.texto], otra = elegida.b;
      otra.classList.remove('elegida');
      otra.removeAttribute('aria-pressed');
      elegida = null;
      if (e.pares.some((p) => p.en === en && p.es === es)) {
        for (const x of [b, otra]) { x.disabled = true; x.classList.add('bien'); }
        if (++hechas === e.pares.length) cerrar(e, fallos ? 'mal' : 'bien', fallos ? `${fallos} ${fallos === 1 ? 'cruce' : 'cruces'} antes de lograrlo` : '');
      } else { fallos++; for (const x of [b, otra]) { x.classList.add('mal'); setTimeout(() => x.classList.remove('mal'), 500); } }
    } }, texto);
    responder = null;
    return [h('div', { class: 'parejas' }, h('div', { lang: 'en' }, e.izquierda.map((t) => boton(t, 'en'))), h('div', {}, e.derecha.map((t) => boton(t, 'es'))))];
  }

  const alTeclear = (ev) => {
    if (ev.repeat || ev.ctrlKey || ev.metaKey || !responder) return;
    if (ev.key === 'Enter' && document.activeElement?.tagName === 'BUTTON') return;      // el botón ya responde a Enter
    if (ev.key === 'Enter' || (/^[1-4]$/.test(ev.key) && document.activeElement?.tagName !== 'INPUT')) { ev.preventDefault(); responder(ev.key); }
  };
  document.addEventListener('keydown', alTeclear);

  /** El resultado primero; puntos y racha de aciertos al lado. */
  function resumen(s, superada) {
    const parte = pr.calificados ? pr.bien / pr.calificados : 0, fallos = pr.calificados - pr.bien;
    const dato = (dibujo, valor, texto) => h('div', {}, icono(dibujo), h('b', {}, valor), h('small', {}, texto));
    return h('section', { class: `bloque resultado${superada === false ? ' mal' : ''}` },
      superada === false ? anillo(1, num(fallos), cuantos(fallos, 'fallo', 'fallos').replace(/^\S+ /, ''), `${cuantos(fallos, 'fallo', 'fallos')}; se permitían ${plan.vidas}`)
        : anillo(parte, `${num(parte * 100)} %`, 'aciertos', `${num(parte * 100)} % de aciertos`),
      h('div', {}, h('p', { class: 'titulo' }, `${num(pr.bien)} de ${num(pr.calificados)} correctas`),
        h('div', { class: 'datos' }, dato('estrella', `+${s.puntos}`, 'puntos'), dato('fuego', num(pr.mejor), 'seguidas, tu mejor tramo'))));
  }

  function final() {
    clearInterval(reloj);
    callar();
    responder = null;
    document.body.classList.remove('en-practica');
    const superada = tipo === 'prueba' ? pr.superada : undefined, perfecta = pr.calificados > 0 && pr.bien === pr.calificados && !rapida;
    const resultados = rapida || tipo === 'frases' ? [] : pr.resultados();
    const datos = { bien: pr.bien, calificados: pr.calificados, mejor: pr.mejor, superada, perfecta };
    const s = { id: sesion, fecha: hoy, tipo: plan.tipo ?? tipo, puntos: C.puntuar(plan.tipo ?? tipo, datos), bien: pr.bien, de: pr.calificados, mejor: pr.mejor, ...(perfecta && { perfecta }), palabras: rapida || tipo === 'frases' ? [] : [...pr.palabras.keys()].map((t) => t.toLowerCase()),
      ...(plan.etapa && { etapa: plan.etapa.id }), ...(plan.ronda && { leccion: plan.leccion, ronda: plan.ronda }), ...(tipo === 'prueba' && { superada }), ...(pr.frases.length && { frases: pr.frases }) };
    const titulo = tipo === 'prueba' ? (superada ? 'Etapa superada' : 'No pasaste la prueba esta vez') : perfecta ? 'Sin un solo error' : rapida ? 'Se acabó el tiempo' : 'Lección terminada'.replace('Lección', tipo === 'leccion' ? 'Lección' : 'Práctica');
    const estado = h('p', { class: 'nota', role: 'status' }, 'Guardando…'), extra = h('div');
    const seguir = h('a', { class: 'boton', href: plan.volver ?? '#palabras' }, plan.volver ? 'Volver a la clase' : 'Volver a Palabras');
    const falladas = resultados.filter((r) => !r.bien).map((r) => vocab.get(r.clave)).filter(Boolean);
    caja.replaceChildren(...[h('h1', { tabIndex: -1 }, titulo), h('p', { class: 'nota' }, plan.titulo), superada === false && h('p', {}, `Se permitían ${plan.vidas} fallos de ${plan.ejercicios.length}. Repasa estas palabras e inténtalo otra vez.`.replace('Se permitían 1 fallos', 'Se permitía 1 fallo')), plan.ronda && h('p', { class: 'estrellas grandes', role: 'img', 'aria-label': `${plan.ronda} de 3 estrellas` }, [1, 2, 3].map((i) => h('i', { class: i <= plan.ronda ? 'llena' : '' }, '★'))), plan.ronda < 3 && h('p', { class: 'nota' }, `Vuelta ${plan.ronda} de 3. ${plan.ronda === 1 ? 'En la siguiente recuerdas más' : 'En la tercera las escribes'}.`),
      resumen(s, superada),
      h('div', { class: 'fila' }, seguir, superada === false && h('button', { onclick: () => dispatchEvent(new HashChangeEvent('hashchange')) }, 'Intentar otra vez')), estado, extra, falladas.length > 0 && h('section', { class: 'bloque' }, h('h2', {}, 'Volverán mañana'), h('ul', { class: 'lista' }, falladas.map((p) => h('li', {}, h('span', { lang: 'en' }, p.texto), h('small', {}, p.ficha.es.join(', ')))))) ].filter(Boolean));
    caja.querySelector('h1').focus({ preventScroll: true });
    if (aj.sonido && superada !== false) sonar('fin');
    const guardar = async () => {
      estado.textContent = 'Guardando…';
      try {
        if (resultados.length) await actualizar('palabras', (doc) => C.aplicar(doc, resultados, vocab, hoy, sesion));
        const antes = new Set(Object.keys(d.c.logros));
        const c = await actualizar('camino', (doc) => { C.anotar(C.conBase(doc), s, vocab, hoy); return doc; });
        const nuevos = C.logros(c, vocab, hoy).filter((l) => l.listo && !antes.has(l.id));
        extra.replaceChildren(tablero(c, hoy, aj.metaPuntos, { compacto: true }), ...nuevos.map((l) => h('p', { class: 'cierre' }, h('strong', {}, `Logro: ${l.nombre}. `), l.texto)));
        estado.textContent = 'Avance guardado.';
        seguir.before(await seguirPlan());
      } catch (e) { estado.replaceChildren(h('span', { class: 'error' }, `No se guardó: ${e.message} `), h('button', { onclick: guardar }, 'Reintentar')); }
    };
    guardar();
  }

  pintarMarca();
  siguiente();
  if (rapida) reloj = setInterval(() => { quedan--; barra.value = SEGUNDOS - quedan; pintarMarca(); if (quedan <= 0) { clearTimeout(espera); final(); } }, 1000);
  return () => { viva = false; clearInterval(reloj); clearTimeout(espera); callar(); document.removeEventListener('keydown', alTeclear); };
}
