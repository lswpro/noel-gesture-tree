'use strict';

// Minimal browser fixtures for input/state tests. The canvas accepts commands
// but does not rasterise. Test the visual result in an actual browser.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const source = read('src/app.js');
const page = read('index.html');
const noop = () => {};
const gradient = () => ({ addColorStop: noop });

function context(canvas) {
  return {
    canvas, arc: noop, beginPath: noop, clearRect: noop, closePath: noop,
    drawImage: noop, fill: noop, fillRect: noop, fillText: noop, lineTo: noop,
    moveTo: noop, putImageData: noop, restore: noop, rotate: noop,
    save: noop, scale: noop, setLineDash: noop, setTransform: noop,
    stroke: noop, strokeRect: noop, translate: noop,
    createRadialGradient: gradient, createLinearGradient: gradient,
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
  };
}

function simulate(scenario, options = {}) {
  const ids = new Map();
  const events = {};
  const storage = options.storage || new Map();
  function element(name) {
    const el = {
      tagName: name.toUpperCase(), children: [], open: false, value: '',
      style: { setProperty(k, v) { this[k] = v; } },
      classList: { toggle: noop }, focus: noop,
      append(...items) {
        for (const child of items) {
          child.parent = el;
          el.children.push(child);
        }
      },
      contains: other => other === el || el.children.includes(other),
      get lastElementChild() { return el.children.at(-1); },
      addEventListener(k, fn) { el['on' + k] = fn; },
      setPointerCapture: noop,
      replaceChildren(...items) { el.children = []; el.append(...items); },
      replaceWith(other) { ids.set(el.id, other); },
      remove() {
        if (el.parent) el.parent.children = el.parent.children.filter(x => x !== el);
      },
      setAttribute(k, val) { el[k] = val; },
      querySelector(tag) { return el.children.find(x => x.tagName === tag.toUpperCase()) || el; },
      click() { if (!el.disabled) el.onclick?.({ target: el }); },
      showModal() { el.open = true; },
      close() { el.open = false; el.onclose?.(); },
      requestSubmit() { el.onsubmit({ preventDefault: noop }); }
    };
    if (name === 'canvas') {
      const ctx = context(el);
      el.getContext = kind => kind === '2d' ? ctx : null;
    }
    return el;
  }
  for (const [tag, name, id] of page.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)) {
    const el = element(name);
    el.id = id;
    el.hidden = /\shidden\b/.test(tag);
    if (name === 'canvas') {
      el.width = Number(tag.match(/width="(\d+)"/)?.[1] || 300);
      el.height = Number(tag.match(/height="(\d+)"/)?.[1] || 150);
    }
    ids.set(id, el);
  }
  function get(id) {
    assert.ok(ids.has(id), 'Missing element #' + id);
    return ids.get(id);
  }
  const listen = (type, callback) => { events[type] = callback; };
  const scope = {
    window: {}, document: { createElement: element, getElementById: get, addEventListener: listen },
    navigator: {}, performance, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1,
    setTimeout: noop, clearTimeout: noop, requestAnimationFrame: noop,
    addEventListener: listen, assert, events,
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, val) { storage.set(key, val); }
    }
  };

  // Inject only this repository's test function inside the application closure.
  // The live page never exports private state or exposes a test interface.
  const end = source.lastIndexOf('})();');
  assert.ok(end > 0);
  const body = source.slice(0, end) + ';\n(' + scenario.toString() + ')();\n})();';
  new Function(...Object.keys(scope), body)(...Object.values(scope));
}
module.exports = { simulate, read };
