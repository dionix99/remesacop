import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import handler, { firmaValida, procesar } from '../api/whatsapp.js';
import { loadConfig } from '../lib/rates.js';

const SECRETO = 's3cret';
const firmar = (raw) => 'sha256=' + crypto.createHmac('sha256', SECRETO).update(raw).digest('hex');
const prices = { ves: { price: 961 }, cop: { price: 3309.95 }, pen: { price: 3.5 }, bcv: { price: 857.8876 } };

function fakeRes() {
  const r = { code: null, body: null };
  r.status = (c) => { r.code = c; return r; };
  r.send = (b) => { r.body = b; return r; };
  return r;
}
function fakeReq(method, { query = {}, raw = null, headers = {} } = {}) {
  const req = raw ? Readable.from([raw]) : Readable.from([]);
  Object.assign(req, { method, query, headers });
  return req;
}

test('firma: válida, alterada y sin secreto', () => {
  const raw = Buffer.from('{"a":"ñ"}');
  assert.equal(firmaValida(raw, firmar(raw), SECRETO), true);
  assert.equal(firmaValida(Buffer.from('{"a":"x"}'), firmar(raw), SECRETO), false);
  assert.equal(firmaValida(raw, firmar(raw), undefined), false);
  assert.equal(firmaValida(raw, 'sha256=00', SECRETO), false);
  assert.equal(firmaValida(raw, undefined, SECRETO), false);
});

test('GET: verificación de Meta', async () => {
  process.env.WHATSAPP_VERIFY_TOKEN = 'mi-token';
  let res = fakeRes();
  await handler(fakeReq('GET', { query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'mi-token', 'hub.challenge': '12345' } }), res);
  assert.equal(res.code, 200); assert.equal(res.body, '12345');
  res = fakeRes();
  await handler(fakeReq('GET', { query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'otro', 'hub.challenge': '1' } }), res);
  assert.equal(res.code, 403);
});

test('POST sin firma o con firma falsa se rechaza', async () => {
  process.env.WHATSAPP_APP_SECRET = SECRETO;
  const raw = Buffer.from(JSON.stringify({ entry: [] }));
  let res = fakeRes();
  await handler(fakeReq('POST', { raw }), res);
  assert.equal(res.code, 401);
  res = fakeRes();
  await handler(fakeReq('POST', { raw, headers: { 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) } }), res);
  assert.equal(res.code, 401);
});

test('POST firmado vacío responde 200', async () => {
  process.env.WHATSAPP_APP_SECRET = SECRETO;
  const raw = Buffer.from(JSON.stringify({ entry: [] }));
  const res = fakeRes();
  await handler(fakeReq('POST', { raw, headers: { 'x-hub-signature-256': firmar(raw) } }), res);
  assert.equal(res.code, 200);
});

test('otros métodos', async () => {
  const res = fakeRes();
  await handler(fakeReq('PUT'), res);
  assert.equal(res.code, 405);
});

const env = { GEMINI_API_KEY: 'k', WHATSAPP_TOKEN: 'tok', WHATSAPP_PHONE_ID: '999' };
const msg = (m) => ({ entry: [{ changes: [{ value: { messages: [m] } }] }] });

function router(gemini) {
  const enviados = [];
  const f = async (url, init) => {
    if (url.includes('generativelanguage')) return gemini(init);
    if (url.includes('graph.facebook.com')) {
      enviados.push({ url, auth: init.headers.Authorization, body: JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => ({}) };
    }
    throw new Error('URL inesperada ' + url);
  };
  f.enviados = enviados;
  return f;
}
const gOk = (texto) => async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: texto }] } }] }) });

test('mensaje de texto -> Gemini -> respuesta por WhatsApp al mismo número', async () => {
  const f = router(gOk('¡Hola! ¿Cuánto quieres enviar?'));
  const n = await procesar(msg({ from: '57300111', type: 'text', text: { body: 'hola' } }), env, f, { cfg: loadConfig({}), getPrices: async () => prices });
  assert.equal(n, 1);
  assert.equal(f.enviados.length, 1);
  assert.match(f.enviados[0].url, /\/999\/messages$/);
  assert.equal(f.enviados[0].auth, 'Bearer tok');
  assert.equal(f.enviados[0].body.to, '57300111');
  assert.equal(f.enviados[0].body.text.body, '¡Hola! ¿Cuánto quieres enviar?');
});

test('si Gemini falla, el cliente igual recibe respuesta y se avisa', async () => {
  const f = router(async () => ({ ok: false, status: 500, json: async () => ({}) }));
  await procesar(msg({ from: '57300111', type: 'text', text: { body: 'hola' } }), env, f, { cfg: loadConfig({}), getPrices: async () => prices });
  assert.equal(f.enviados.length, 1);
  assert.match(f.enviados[0].body.text.body, /asesor/);
});

test('audio o imagen: pide texto y no llama a Gemini', async () => {
  let llamoGemini = false;
  const f = router(async () => { llamoGemini = true; return gOk('x')(); });
  await procesar(msg({ from: '57300111', type: 'audio' }), env, f, { cfg: loadConfig({}), getPrices: async () => prices });
  assert.equal(llamoGemini, false);
  assert.match(f.enviados[0].body.text.body, /texto/);
});

test('estados de entrega (sin mensajes) no generan respuesta', async () => {
  const f = router(gOk('x'));
  const n = await procesar({ entry: [{ changes: [{ value: { statuses: [{ id: 'a', status: 'read' }] } }] }] }, env, f, { cfg: loadConfig({}), getPrices: async () => prices });
  assert.equal(n, 0);
  assert.equal(f.enviados.length, 0);
});
