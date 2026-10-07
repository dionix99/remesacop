import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, tasaPublica, cotizar } from '../lib/rates.js';

const prices = { ves: { price: 961 }, cop: { price: 3309.95 }, pen: { price: 3.5 }, bcv: { price: 857.8876 } };

test('config por defecto y override parcial', () => {
  const d = loadConfig({});
  assert.equal(d.co.objetivo, 1.12);
  const o = loadConfig({ TASA_CONFIG: '{"co":{"com":4}}' });
  assert.equal(o.co.com, 4);
  assert.equal(o.co.fee1, 0.1);        // lo no tocado se mantiene
  assert.equal(o.pe.dir, 'mul');
  assert.throws(() => loadConfig({ TASA_CONFIG: '{malo' }), /JSON/);
});

test('tasa y cotización Colombia', () => {
  const cfg = loadConfig({});
  const r = tasaPublica('co', prices, cfg);
  assert.ok(r.tasa > 3 && r.tasa < 5, 'tasa fuera de rango: ' + r.tasa);
  const q = cotizar('co', 100000, prices, cfg);
  assert.ok(q.ok);
  assert.ok(Math.abs(q.bs - 100000 / q.tasa) < 0.01);
  assert.ok(q.usdBcv > 0);
});

test('tasa y cotización Perú (multiplica)', () => {
  const cfg = loadConfig({});
  const q = cotizar('pe', 100, prices, cfg);
  assert.ok(q.ok);
  assert.ok(Math.abs(q.bs - 100 * q.tasa) < 0.01);
});

test('sin precios no inventa tasa', () => {
  const cfg = loadConfig({});
  assert.equal(tasaPublica('co', { ves: null, cop: null, pen: null, bcv: null }, cfg).tasa, null);
  assert.equal(cotizar('pe', 100, { ves: { price: 961 }, pen: null }, cfg).ok, false);
  assert.equal(tasaPublica('xx', prices, cfg).tasa, null);
});
