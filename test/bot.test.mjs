import test from 'node:test';
import assert from 'node:assert/strict';
import { responder } from '../lib/bot.js';
import { loadConfig, cotizar } from '../lib/rates.js';

const prices = { ves: { price: 961 }, cop: { price: 3309.95 }, pen: { price: 3.5 }, bcv: { price: 857.8876 } };
const cfg = loadConfig({});
const env = { GEMINI_API_KEY: 'k-test' };

function fakeGemini(pasos) {
  const llamadas = [];
  const f = async (url, init) => {
    const body = JSON.parse(init.body);
    llamadas.push({ url, headers: init.headers, body });
    const paso = pasos.shift();
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts: paso } }] }) };
  };
  f.llamadas = llamadas;
  return f;
}

test('cotiza con la herramienta y Gemini solo redacta', async () => {
  const f = fakeGemini([
    [{ functionCall: { name: 'cotizar', args: { pais: 'co', monto: 100000 } } }],
    [{ text: 'Por 100.000 COP recibe lo que dice la herramienta' }],
  ]);
  const out = await responder({ texto: '¿cuánto llega si envío 100 mil?', cliente: '57300' }, { env, fetch: f, getPrices: async () => prices, cfg });
  assert.match(out, /100\.000 COP/);
  assert.equal(f.llamadas.length, 2);
  // la clave va en cabecera (no en la URL) y las reglas viajan como systemInstruction
  assert.equal(f.llamadas[0].headers['x-goog-api-key'], 'k-test');
  assert.ok(!f.llamadas[0].url.includes('k-test'));
  assert.match(f.llamadas[0].body.systemInstruction.parts[0].text, /Nunca calcules/);
  // lo que recibe Gemini es exactamente lo que calcula nuestra fórmula
  const fr = f.llamadas[1].body.contents.at(-1).parts[0].functionResponse;
  assert.equal(fr.name, 'cotizar');
  assert.deepEqual(fr.response, cotizar('co', 100000, prices, cfg));
  assert.equal(fr.response.ok, true);
});

test('no inventa si no hay precios', async () => {
  const f = fakeGemini([
    [{ functionCall: { name: 'cotizar', args: { pais: 'pe', monto: 50 } } }],
    [{ text: 'Te confirmo la tasa en unos minutos' }],
  ]);
  await responder({ texto: '50 soles', cliente: '51900' }, { env, fetch: f, getPrices: async () => ({ ves: null, pen: null, bcv: null }), cfg });
  const fr = f.llamadas[1].body.contents.at(-1).parts[0].functionResponse;
  assert.equal(fr.response.ok, false);
});

test('rechaza montos inválidos que invente el modelo', async () => {
  const f = fakeGemini([
    [{ functionCall: { name: 'cotizar', args: { pais: 'co', monto: -5 } } }],
    [{ text: 'ok' }],
  ]);
  await responder({ texto: 'x', cliente: '1' }, { env, fetch: f, getPrices: async () => prices, cfg });
  assert.equal(f.llamadas[1].body.contents.at(-1).parts[0].functionResponse.response.ok, false);
});

test('avisar_asesor llama al aviso con el cliente', async () => {
  const avisos = [];
  const f = fakeGemini([
    [{ functionCall: { name: 'avisar_asesor', args: { resumen: 'Quiere enviar 200000 COP' } } }],
    [{ text: 'Un asesor te escribe enseguida' }],
  ]);
  await responder({ texto: 'quiero enviar', cliente: '57311' }, { env, fetch: f, getPrices: async () => prices, cfg, avisar: async (r, c) => avisos.push([r, c]) });
  assert.deepEqual(avisos, [['Quiere enviar 200000 COP', '57311']]);
});

test('no entra en bucle infinito de herramientas', async () => {
  const siempre = () => [{ functionCall: { name: 'cotizar', args: { pais: 'co', monto: 1000 } } }];
  const f = fakeGemini([siempre(), siempre(), siempre(), siempre(), siempre()]);
  const out = await responder({ texto: 'x', cliente: '1' }, { env, fetch: f, getPrices: async () => prices, cfg });
  assert.equal(f.llamadas.length, 4);
  assert.match(out, /asesor/);
});

test('texto vacío y sin clave', async () => {
  assert.match(await responder({ texto: '  ', cliente: '1' }, { env, getPrices: async () => prices, cfg }), /ayudar/);
  await assert.rejects(responder({ texto: 'hola', cliente: '1' }, { env: {}, getPrices: async () => prices, cfg }), /GEMINI_API_KEY/);
});

test('recorta mensajes larguísimos', async () => {
  const f = fakeGemini([[{ text: 'ok' }]]);
  await responder({ texto: 'a'.repeat(5000), cliente: '1' }, { env, fetch: f, getPrices: async () => prices, cfg });
  assert.equal(f.llamadas[0].body.contents[0].parts[0].text.length, 600);
});
