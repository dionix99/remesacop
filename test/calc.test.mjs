// Comprueba que lib/calc.js sigue idéntico a la fórmula que corre dentro de index.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcTasa, bsCliente, remesaCalc, escenarios } from '../lib/calc.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = html.match(/\/\* CALC-START \*\/([\s\S]*?)\/\* CALC-END \*\//);
assert.ok(m, 'no se encontró el bloque CALC en index.html');
const app = new Function(m[1] + '; return { calcTasa, bsCliente, escenarios, remesaCalc };')();

const rnd = (a, b) => a + Math.random() * (b - a);

test('calcTasa igual que la app (Colombia y Perú, 5000 casos)', () => {
  for (let i = 0; i < 5000; i++) {
    const dir = i % 2 ? 'mul' : 'div';
    const c = {
      dir, monto: dir === 'mul' ? rnd(10, 800) : rnd(20000, 900000),
      com: rnd(0, 8), fee1: rnd(0, 0.5), fee2: rnd(0, 0.5),
      cop: dir === 'mul' ? rnd(2.5, 4.5) : rnd(3000, 4500), bs: rnd(500, 1500),
      objetivo: rnd(0.5, 2), dec: Math.floor(rnd(0, 4)),
    };
    assert.deepEqual(calcTasa(c), app.calcTasa(c));
    assert.equal(bsCliente(dir, c.monto, 3.7), app.bsCliente(dir, c.monto, 3.7));
  }
});

test('valores por defecto de la app', () => {
  const c = { dir: 'div', objetivo: 1.12, bs: 961, cop: 3309.95, com: 5, fee1: 0.1, fee2: 0.1, monto: 100000, dec: 2 };
  assert.deepEqual(calcTasa(c), app.calcTasa(c));
  assert.ok(calcTasa(c).cotizar > 0);
});
