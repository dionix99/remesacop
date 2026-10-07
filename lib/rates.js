// Tasa pública del día (la que ven clientes y empleadas), calculada en el servidor
// con la misma fórmula y los mismos precios en vivo que la app.
//
// Los parámetros de la app (ganancia objetivo, comisión de la empleada, fees...) viven en el
// navegador de quien administra, así que el servidor no los puede leer: se configuran aquí
// o con la variable de entorno TASA_CONFIG (JSON parcial, ver README del bot).

import { calcTasa, bsCliente } from './calc.js';

const DEFAULTS = {
    co: { dir: 'div', objetivo: 1.12, com: 5, fee1: 0.1, fee2: 0.1, monto: 100000, dec: 2 },
    pe: { dir: 'mul', objetivo: 1.12, com: 5, fee1: 0.1, fee2: 0.1, monto: 100, dec: 2 },
};

export function loadConfig(env = process.env) {
    let over = {};
    if (env.TASA_CONFIG) {
        try { over = JSON.parse(env.TASA_CONFIG); } catch (e) { throw new Error('TASA_CONFIG no es un JSON válido'); }
    }
    return {
        co: { ...DEFAULTS.co, ...(over.co || {}), dir: 'div' },
        pe: { ...DEFAULTS.pe, ...(over.pe || {}), dir: 'mul' },
    };
}

export const PAISES = {
    co: { nombre: 'Colombia', moneda: 'COP', precio: 'cop' },
    pe: { nombre: 'Perú', moneda: 'PEN', precio: 'pen' },
};

// Devuelve { tasa, dec, bcv } o { tasa: null, motivo } si faltan precios en vivo.
export function tasaPublica(pais, prices, cfg) {
    const meta = PAISES[pais];
    if (!meta) return { tasa: null, motivo: 'país no soportado' };
    const bs = prices.ves && prices.ves.price;
    const local = prices[meta.precio] && prices[meta.precio].price;
    if (!(bs > 0) || !(local > 0)) return { tasa: null, motivo: 'sin precios en vivo de Binance' };
    const c = { ...cfg[pais], bs, cop: local };
    const t = calcTasa(c).cotizar;
    if (t == null) return { tasa: null, motivo: 'con estos precios no se alcanza la ganancia objetivo' };
    return { tasa: t, dec: Math.max(2, c.dec), bcv: prices.bcv ? prices.bcv.price : null };
}

// Cuántos Bs recibe el cliente por un monto (en COP si pais=co, en PEN si pais=pe).
export function cotizar(pais, monto, prices, cfg) {
    const r = tasaPublica(pais, prices, cfg);
    if (r.tasa == null) return { ok: false, motivo: r.motivo };
    const bs = bsCliente(cfg[pais].dir, monto, r.tasa);
    return {
        ok: true,
        pais,
        moneda: PAISES[pais].moneda,
        monto,
        tasa: r.tasa,
        bs: Math.round(bs * 100) / 100,
        usdBcv: r.bcv ? Math.round((bs / r.bcv) * 100) / 100 : null,
    };
}
