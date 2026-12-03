// Solo pruebas: con ?testraf en la URL los fotogramas se generan con un temporizador (para pasadas automáticas con la ventana oculta).
// Los temporizadores pasan por un Worker porque el navegador frena los de una página oculta hasta 1 por segundo o menos.
if (/[?&]testraf(?![a-z])/.test(location.search)) (() => {
  const w = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], {type: 'text/javascript'})));
  const cbs = new Map(), clear = window.clearTimeout.bind(window); let id = 1e6;
  w.onmessage = e => { const f = cbs.get(e.data); if (f) { cbs.delete(e.data); f(); } };
  window.setTimeout = (f, ms = 0, ...a) => { const i = ++id; cbs.set(i, () => typeof f === 'function' ? f(...a) : 0); w.postMessage([i, +ms || 0]); return i; };
  window.clearTimeout = i => { cbs.delete(i); clear(i); };
  window.requestAnimationFrame = cb => window.setTimeout(() => cb(performance.now()), 16);
})();
// Capa de idioma: los datos y la lógica del simulador siguen en catalán (los pasos guiados se validan
// con esos textos); aquí solo se traduce lo que se muestra: DOM, atributos, rótulos 3D y lienzos.
(() => {
  'use strict';
  const KEY = 'laboratori-clinic-3d-lang';
  let lang = 'es';
  try { lang = localStorage.getItem(KEY) || 'es'; } catch {}
  if (!['es','ca'].includes(lang)) lang = 'es';
  window.labLang = lang;
  document.documentElement.lang = lang;
  window.labSetLang = next => { try { localStorage.setItem(KEY,next); } catch {} location.reload(); };

  const dict = lang === 'es' ? (window.labI18nES || {}) : {};
  const exact = new Map();
  for (const [k,v] of Object.entries(dict)) if (v && k.trim() && k.trim() !== v.trim()) exact.set(k.trim(), v.trim());
  const frags = [...exact.keys()].filter(k => k.length >= 3).sort((a,b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const word = /[\p{L}\p{N}]/u;
  const bound = f => (word.test(f[0]) ? '(?<![\\p{L}\\p{N}])' : '') + esc(f) + (word.test(f[f.length-1]) ? '(?![\\p{L}\\p{N}])' : '');
  const rx = frags.length ? new RegExp(frags.map(bound).join('|'),'gu') : null;
  const cache = new Map();

  function t(text) {
    if (!rx || text == null) return text;
    const s = String(text);
    if (!/\p{L}{2}/u.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    const core = s.trim();
    let out;
    if (exact.has(core)) out = s.replace(core, () => exact.get(core));
    else { rx.lastIndex = 0; out = s.replace(rx, m => exact.get(m) ?? m); }
    if (cache.size > 20000) cache.clear();
    cache.set(s,out);
    return out;
  }
  window.labT = t;
  const bindSelector = () => {
    const b = document.getElementById('lang');
    if (!b) return;
    b.textContent = lang === 'es' ? 'Català' : 'Español';
    b.setAttribute('aria-label', lang === 'es' ? 'Canvia a català' : 'Cambiar a español');
    b.addEventListener('click', () => window.labSetLang(lang === 'es' ? 'ca' : 'es'));
  };
  if (document.body) bindSelector(); else document.addEventListener('DOMContentLoaded', bindSelector);
  if (!rx) return;

  const ATTRS = ['aria-label','title','placeholder','alt'];
  const done = new WeakMap();
  const SKIP = new Set(['SCRIPT','STYLE','TEXTAREA','CODE','PRE']);
  function textNode(node) {
    const parent = node.parentElement;
    if (!parent || SKIP.has(parent.tagName) || parent.closest('[data-no-translate]')) return;
    if (done.get(node) === node.data) return;
    if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.textContent);
    const next = t(node.data);
    if (next !== node.data) node.data = next;
    done.set(node, node.data);
  }
  function element(el) {
    if (el.closest?.('[data-no-translate]')) return;
    for (const a of ATTRS) {
      const v = el.getAttribute?.(a);
      if (v) { const n = t(v); if (n !== v) el.setAttribute(a,n); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (SKIP.has(root.tagName)) return; element(root); }
    const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = it.nextNode())) { if (n.nodeType === 3) textNode(n); else element(n); }
  }
  const observer = new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') textNode(m.target);
      else if (m.type === 'attributes') element(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  const start = () => {
    walk(document.body);
    document.title = t(document.title);
    observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
