import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadImage } from '@napi-rs/canvas';
import { dibujar, formatoTasa } from '../lib/imagen.js';

const fuente = readFileSync(new URL('../fonts/Inter-ExtraBold.ttf', import.meta.url));
const plantillas = {
  co: readFileSync(new URL('../imagenes/plantilla-remesa.jpg', import.meta.url)),
  pe: readFileSync(new URL('../imagenes/plantilla-remesa-pe.jpg', import.meta.url)),
};

test('formato de la tasa: 2 decimales con coma', () => {
  assert.equal(formatoTasa(3.4399), '3,44');
  assert.equal(formatoTasa(263.5), '263,50');
  assert.equal(formatoTasa(1234.5), '1.234,50');
  assert.equal(formatoTasa(null), '—');
  assert.equal(formatoTasa(0), '—');
});

for (const pais of ['co', 'pe']) {
  test(`la imagen de ${pais} sale como JPG de 1080×1080`, async () => {
    const tasa = pais === 'co' ? 3.44 : 263.57;
    const jpg = await dibujar({ pais, tasa, plantilla: plantillas[pais], fuente });
    assert.equal(jpg[0], 0xff); assert.equal(jpg[1], 0xd8);   // firma de un JPG
    const im = await loadImage(jpg);
    assert.equal(im.width, 1080);
    assert.equal(im.height, 1080);
  });
}

test('la imagen cambia cuando cambia la tasa', async () => {
  const a = await dibujar({ pais: 'co', tasa: 3.44, plantilla: plantillas.co, fuente });
  const b = await dibujar({ pais: 'co', tasa: 3.51, plantilla: plantillas.co, fuente });
  assert.notDeepEqual(a, b);
});

test('país no soportado da error', async () => {
  await assert.rejects(() => dibujar({ pais: 'ar', tasa: 1, plantilla: plantillas.co, fuente }), /no soportado/);
});
