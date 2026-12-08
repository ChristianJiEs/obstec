// Funciones que llaman las apps (iOS: evaluateJavaScript; Android: evaluateJavascript).
const obstec = (() => {
  const raiz = document.documentElement, txt = document.getElementById('texto');
  const sinTildes = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let marcas = [], idx = -1;
  function limpiar() {
    for (const m of txt.querySelectorAll('mark:not(.nota)')) m.replaceWith(document.createTextNode(m.textContent));
    txt.normalize(); marcas = []; idx = -1;
  }
  // Avisa a la app (iOS: mensaje «obstec»; Android: interfaz ObstecApp).
  function avisar(o) {
    const s = JSON.stringify(o);
    if (window.webkit && webkit.messageHandlers && webkit.messageHandlers.obstec) webkit.messageHandlers.obstec.postMessage(s);
    else if (window.ObstecApp) ObstecApp.mensaje(s);
  }
  // Envuelve en <mark class="nota"> la primera aparición de r.texto (espacios normalizados) desde la sección r.ancla.
  function envolver(r) {
    const ini = document.getElementById(r.ancla), nodos = [];
    const w = document.createTreeWalker(txt, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const nd = w.currentNode;
      if (!ini || ini.contains(nd) || ini.contains(txt) || (ini.compareDocumentPosition(nd) & Node.DOCUMENT_POSITION_FOLLOWING)) nodos.push(nd);
    }
    let plano = '', esp = true; const mapa = [];
    for (const nd of nodos) {
      const t = nd.textContent;
      for (let i = 0; i < t.length; i++) {
        if (/\s/.test(t[i])) { if (!esp) { plano += ' '; mapa.push([nd, i]); esp = true; } }
        else { plano += t[i]; mapa.push([nd, i]); esp = false; }
      }
    }
    const q = (r.texto || '').replace(/\s+/g, ' ').trim(), k = q ? plano.indexOf(q) : -1;
    if (k < 0) return false;
    const [n0, o0] = mapa[k], [n1, o1] = mapa[k + q.length - 1];
    const tramo = nodos.slice(nodos.indexOf(n0), nodos.indexOf(n1) + 1);
    tramo.forEach((nd, j) => {
      const a = j === 0 ? o0 : 0, b = j === tramo.length - 1 ? o1 + 1 : nd.textContent.length;
      if (b <= a) return;
      let x = nd;
      if (a > 0) x = x.splitText(a);
      if (b - a < x.textContent.length) x.splitText(b - a);
      if (!x.textContent.trim()) return;
      const m = document.createElement('mark');
      m.className = 'nota' + (r.conNota ? ' connota' : '');
      m.dataset.id = r.id;
      x.replaceWith(m); m.append(x);
    });
    return true;
  }
  txt.addEventListener('click', e => {
    const m = e.target.closest && e.target.closest('mark.nota');
    if (m && !String(window.getSelection())) avisar({nota: m.dataset.id});
  });
  function estado() { return marcas.length ? (idx + 1) + ' de ' + marcas.length : (marcas.length === 0 ? '0' : ''); }
  return {
    letra(px) { raiz.style.setProperty('--fs', px + 'px'); },
    ir(ancla) {
      const e = document.getElementById(ancla);
      if (e) { e.scrollIntoView({block: 'start'}); e.classList.add('destello'); setTimeout(() => e.classList.remove('destello'), 1700); }
      return !!e;
    },
    buscar(q, desde) {
      limpiar();
      if (!q || q.length < 2) return '';
      const nq = sinTildes(q), w = document.createTreeWalker(txt, NodeFilter.SHOW_TEXT), nodos = [];
      while (w.nextNode()) nodos.push(w.currentNode);
      for (const n of nodos) {
        const t = n.textContent, nt = sinTildes(t); let i = nt.indexOf(nq), pos = 0;
        if (i < 0) continue;
        const frag = document.createDocumentFragment();
        while (i >= 0) {
          frag.append(t.slice(pos, i)); const m = document.createElement('mark');
          m.textContent = t.slice(i, i + q.length); frag.append(m); marcas.push(m);
          pos = i + q.length; i = nt.indexOf(nq, pos);
        }
        frag.append(t.slice(pos)); n.replaceWith(frag);
      }
      if (!marcas.length) return '0';
      // Si se pide, empezar en la primera coincidencia a partir de una sección (búsqueda global).
      let ini = 0;
      if (desde) {
        const s = document.getElementById(desde);
        if (s) { const k = marcas.findIndex(m => s.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING); if (k >= 0) ini = k; }
      }
      idx = ini - 1;
      return this.mover(1);
    },
    mover(d) {
      if (!marcas.length) return estado();
      if (idx >= 0) marcas[idx].classList.remove('actual');
      idx = (idx + d + marcas.length) % marcas.length;
      marcas[idx].classList.add('actual'); marcas[idx].scrollIntoView({block: 'center'});
      return estado();
    },
    limpiar() { limpiar(); return ''; },
    // Encabezado visible más reciente (para guardar la sección en favoritos).
    seccionActual() {
      // Cuenta como actual el último título que ya entró en el tercio superior de la pantalla:
      // es el que el lector tiene a la vista, aunque arriba quede el final de la sección anterior.
      let r = {ancla: 'inicio', titulo: ''};
      const limite = Math.max(90, window.innerHeight / 3);
      for (const h of txt.querySelectorAll('h2[id],h3[id],h4[id],h5[id]')) {
        if (h.getBoundingClientRect().top > limite) break;
        r = {ancla: h.id, titulo: h.textContent.trim()};
      }
      return JSON.stringify(r);
    },
    // Texto seleccionado con su página y sección (para «Copiar con cita»).
    seleccion() {
      const s = window.getSelection(), t = s ? s.toString().trim() : '';
      if (!t || !s.rangeCount) return JSON.stringify({texto: ''});
      const ini = s.getRangeAt(0).startContainer;
      const antes = e => e.compareDocumentPosition(ini) & Node.DOCUMENT_POSITION_FOLLOWING || e.contains(ini);
      let pagina = null, seccion = '', ancla = 'inicio';
      for (const p of txt.querySelectorAll('.pag')) { if (antes(p)) pagina = parseInt(p.id.slice(1)); else break; }
      for (const h of txt.querySelectorAll('h2[id],h3[id],h4[id],h5[id]')) { if (antes(h)) { seccion = h.textContent.trim(); ancla = h.id; } else break; }
      return JSON.stringify({texto: t, pagina, seccion, ancla});
    },
    // Resaltados guardados por la persona: lista JSON de {id, texto, ancla, conNota}. Devuelve cuántos encontró.
    resaltar(json) {
      for (const m of txt.querySelectorAll('mark.nota')) m.replaceWith(...m.childNodes);
      txt.normalize();
      let n = 0;
      for (const r of JSON.parse(json)) if (envolver(r)) n++;
      const s = window.getSelection(); if (s) s.removeAllRanges();
      return String(n);
    },
    // Lleva a la vista un resaltado y lo hace destellar.
    irANota(id) {
      const m = txt.querySelector('mark.nota[data-id="' + CSS.escape(id) + '"]');
      if (m) { m.scrollIntoView({block: 'center'}); m.classList.add('destello'); setTimeout(() => m.classList.remove('destello'), 1700); }
      return !!m;
    }
  };
})();
