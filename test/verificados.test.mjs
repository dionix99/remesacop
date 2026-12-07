import test from 'node:test';
import assert from 'node:assert/strict';
import { firstVerified, VERIFIED } from '../lib/market.js';

const ad = (type, price, nick) => ({ advertiser: { userType: type, nickName: nick }, adv: { price: String(price) } });

test('firstVerified toma el primer anuncio de comerciante verificado, en el orden de Binance', () => {
  const r = firstVerified([ad('user', 3400, 'a'), ad('merchant', 3448, 'b'), ad('merchant', 3450, 'c')]);
  assert.deepEqual(r, { price: 3448, nick: 'b' });
});

test('firstVerified devuelve null si no hay verificados', () => {
  assert.equal(firstVerified([ad('user', 3400, 'a')]), null);
  assert.equal(firstVerified([]), null);
});

test('filtros: Colombia vender 20.000 Bancolombia, Mercantil comprar 10.000', () => {
  assert.equal(VERIFIED.COP.tradeType, 'SELL');
  assert.equal(VERIFIED.COP.amount, '20000');
  assert.equal(VERIFIED.COP.payType, 'BancolombiaSA');
  assert.equal(VERIFIED.VES.tradeType, 'BUY');
  assert.equal(VERIFIED.VES.amount, '10000');
  assert.equal(VERIFIED.VES.payType, 'Mercantil');
});
