// Precios en vivo (Binance P2P + dólar BCV). Lo usan /api/prices y /api/tasa,
// así la app y el bot siempre leen exactamente lo mismo.

const API_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';
const BCV_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';

const MARKETS = {
    VES: { fiat: 'VES', payType: 'Mercantil' },
    COP: { fiat: 'COP', payType: 'BancolombiaSA' },
    PEN: { fiat: 'PEN', payType: 'Yape' },
};

function buildPayload(fiat, payType) {
    return {
        asset: 'USDT',
        fiat,
        merchantCheck: false,
        page: 1,
        rows: 20,
        tradeType: 'BUY',
        payTypes: [payType],
        classifies: ['mass', 'profession'],
    };
}

async function fetchOrders(fiat, payType) {
    // AbortSignal.timeout cancela la petición de verdad (no solo deja de esperarla)
    const resp = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(fiat, payType)),
        signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    return json.data || [];
}

export function bestUnverifiedBuy(orders) {
    const unverified = orders.filter(o => o.advertiser && o.advertiser.userType === 'user');
    if (unverified.length === 0) return null;
    unverified.sort((a, b) => parseFloat(a.adv.price) - parseFloat(b.adv.price));
    return {
        price: parseFloat(unverified[0].adv.price),
        nick: unverified[0].advertiser.nickName,
    };
}

// Tasa oficial del BCV (Bs por dólar)
async function fetchBcv() {
    const resp = await fetch(BCV_URL, { signal: AbortSignal.timeout(10000) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    const price = parseFloat(json.promedio ?? json.venta ?? json.compra);
    if (!(price > 0)) throw new Error('Respuesta BCV sin tasa');
    return { price, updatedAt: json.fechaActualizacion || null };
}

// Devuelve { ves, cop, pen, bcv, errors } igual que respondía /api/prices.
// Cada mercado falla por separado: si PEN (Yape) no responde, Colombia sigue funcionando igual.
export async function getPrices() {
    const fetchOne = async (key) => {
        try {
            const orders = await fetchOrders(MARKETS[key].fiat, MARKETS[key].payType);
            const value = bestUnverifiedBuy(orders);
            return { key, value, error: value ? null : 'Sin anuncios de vendedores no verificados' };
        } catch (e) {
            return { key, value: null, error: String((e && e.message) || e) };
        }
    };

    const bcvPromise = fetchBcv().then(
        value => ({ value, error: null }),
        e => ({ value: null, error: String((e && e.message) || e) })
    );
    const results = await Promise.all([fetchOne('VES'), fetchOne('COP'), fetchOne('PEN')]);
    const bcv = await bcvPromise;

    const ves = results.find(r => r.key === 'VES');
    const cop = results.find(r => r.key === 'COP');
    const pen = results.find(r => r.key === 'PEN');

    return {
        ves: ves.value,
        cop: cop.value,
        pen: pen.value,
        bcv: bcv.value,
        errors: { ves: ves.error, cop: cop.error, pen: pen.error, bcv: bcv.error },
    };
}

// ── Precios de comerciante VERIFICADO (solo para "Mi ganancia real", nunca para la tasa pública) ──
// Colombia: lado vender (tradeType SELL), Bancolombia, monto 20.000 COP, solo verificados.
// Mercantil: lado comprar (tradeType BUY), monto 10.000 Bs, solo verificados.
// En los dos se toma el primer anuncio de la lista, como lo muestra Binance.
export const VERIFIED = {
    COP: { fiat: 'COP', payType: 'BancolombiaSA', tradeType: 'SELL', amount: '20000' },
    VES: { fiat: 'VES', payType: 'Mercantil', tradeType: 'BUY', amount: '10000' },
};

async function fetchVerifiedOrders({ fiat, payType, tradeType, amount }) {
    const resp = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            asset: 'USDT',
            fiat,
            tradeType,
            page: 1,
            rows: 10,
            payTypes: [payType],
            transAmount: amount,
            publisherType: 'merchant',
            countries: [],
        }),
        signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    return json.data || [];
}

// Primer anuncio de un comerciante verificado (userType 'merchant'), en el orden que devuelve Binance.
export function firstVerified(orders) {
    const o = orders.find(x => x.advertiser && x.advertiser.userType === 'merchant');
    if (!o) return null;
    const price = parseFloat(o.adv.price);
    return price > 0 ? { price, nick: o.advertiser.nickName } : null;
}

export async function getVerifiedPrices() {
    const one = async (key) => {
        try {
            const value = firstVerified(await fetchVerifiedOrders(VERIFIED[key]));
            return { value, error: value ? null : 'Sin anuncios de comerciantes verificados' };
        } catch (e) {
            return { value: null, error: String((e && e.message) || e) };
        }
    };
    const [cop, ves] = await Promise.all([one('COP'), one('VES')]);
    return { cop: cop.value, ves: ves.value, errors: { cop: cop.error, ves: ves.error } };
}
