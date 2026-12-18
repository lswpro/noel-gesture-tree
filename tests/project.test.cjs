'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { simulate, read } = require('./browser.cjs');
const { bundle } = require('../scripts/build.cjs');
const { createServer } = require('../scripts/serve.cjs');

test('单文件构建与源码一致，页面引用都能解析', () => {
  const html = bundle();
  assert.ok(html === read('interactive_christmas_tree.html'), 'Run npm run build first');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1]);
  const defined = new Set(ids);
  assert.equal(defined.size, ids.length);
  for (const m of html.matchAll(/(?:href="#|for="|aria-controls=")([^"]+)"/g)) {
    assert.ok(defined.has(m[1]), m[1]);
  }
  for (const m of read('src/app.js').matchAll(/\$\('([^']+)'\)/g)) {
    assert.ok(defined.has(m[1]), m[1]);
  }
});

test('本地预览能提供两种入口和源码', async t => {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const file of ['index.html', 'src/app.js', 'src/style.css', 'interactive_christmas_tree.html']) {
    const response = await fetch(base + (file === 'index.html' ? '/' : '/' + file));
    assert.equal(response.status, 200);
    assert.ok((await response.text()) === read(file));
  }
  assert.equal((await fetch(base + '/missing')).status, 404);
});

test('模拟手势、相机去重、许愿、接星星和粒子跟随', () => {
  simulate(require('./interactions.cjs'));
});

test('拖尾按路径长度截断，按时间淡出，可关闭和清除', () => {
  simulate(function trailSettings() {
    const set = (key, value) => {
      $(key).value = String(value);
      $(key).oninput();
    };
    $('penOpen').click();
    assert.equal(penPanel.hidden, false);
    events.keydown({ key: 'Escape', target: $('penGain') });
    assert.equal(penPanel.hidden, true);
    set('trailLength', 350);
    set('trailDuration', 4);
    for (const fps of [15, 30, 60, 144]) {
      clearInk();
      for (let i = 0; i <= fps; i++) {
        now = 2000 + 1000 * i / fps;
        t = now / 1000;
        trace(100 + 1300 * i / fps, 400);
      }
      const length = trails.at(-1).x - trails[0].x;
      assert.ok(length <= 350 && length >= 343);
    }
    set('trailDuration', 0.2);
    now += 201;
    drawInk();
    assert.equal(trails.length, 0);
    set('trailLength', 0);
    trace(550, 300);
    assert.equal(trails.length, 0);
    set('trailLength', 1200);
    trace(760, 345);
    $('eraseInk').click();
    assert.equal(trails.length, 0);
    $('penReset').click();
    assert.deepEqual(ink, defaults);
  });
});

test('拖尾设置可恢复，拒绝存储时仍能使用', () => {
  const storage = new Map();
  simulate(function save() {
    $('penGain').value = '145';
    $('penGain').oninput();
    assert.equal($('gain').value, '145');
  }, { storage });
  simulate(function restore() {
    assert.equal(ink.gain, 145);
    assert.equal(sensitivity, 1.45);
  }, { storage });
  const denied = () => { throw Error('Storage disabled'); };
  simulate(function noStorage() {
    $('penReset').click();
    assert.deepEqual(ink, defaults);
  }, { storage: { get: denied, set: denied } });
});

test('急转弯没有预测残线，丢失手势后不跨屏连线', () => {
  simulate(function turns() {
    function point(x, y, ts) {
      const b = bounds();
      now = ts;
      t = ts / 1000;
      sampleTip({ x: 1 - b.left - x / W * b.width, y: b.top + y / H * b.height }, ts);
      moveTip(ts);
    }
    for (const fps of [15, 24, 30, 60]) {
      const step = 1000 / fps;
      clearInk();
      tip = null;
      let ts = 2000;
      for (let j = 0; j <= 12; j++) {
        point(100 + j * 42, 350, ts);
        ts += step;
      }
      const edge = cursor.x;
      const count = trails.length;
      moveTip(ts - step * 0.6);
      assert.ok(head.x > edge);
      assert.equal(trails.length, count);
      point(edge - 30, 350, ts);
      assert.ok(trails.every(p => p.x <= edge + 0.01));
      point(edge - 30, 350, ts + step);
      moveTip(ts + step + 10);
      assert.ok(Math.abs(head.x - cursor.x) < 0.01);
      applyHand(null);
      const before = trails.length;
      point(1300, 720, ts + 2 * step);
      assert.equal(trails.length, before + 1);
    }
  });
});

test('灯光分布、烟花队列上限和清理', () => {
  simulate(function lights() {
    const bulbs = particles.filter(p => p.kind === 6);
    assert.equal(bulbs.length, 192);
    assert.equal(new Set(bulbs.map(p => p.color)).size, 6);
    function settle() {
      for (let i = 0; i < 70; i++) {
        t += 0.1;
        points.begin();
        fireworks();
        assert.ok(comets.length <= 40 && embers.length <= 1980);
      }
      assert.equal(comets.length + embers.length + rings.length, 0);
    }
    skyBouquet(200, 320);
    assert.equal(comets.length, 3);
    settle();
    show();
    assert.equal(comets.length, 14);
    settle();
    show(true);
    assert.equal(comets.length, 20);
    for (let i = 0; i < 40; i++) show(true);
    settle();
  });
});
