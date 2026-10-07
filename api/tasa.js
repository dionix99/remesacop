// GET /api/tasa            -> tasa del día de Colombia y Perú
// GET /api/tasa?pais=co&monto=100000 -> además cuántos Bs recibe el cliente
//
// Solo devuelve lo que ya ve cualquier cliente (la tasa cotizada). NUNCA devuelve
// la ganancia objetivo, la comisión de la empleada ni los fees.

import { getPrices } from '../lib/market.js';
import { loadConfig, tasaPublica, cotizar, PAISES } from '../lib/rates.js';

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const cfg = loadConfig();
        const prices = await getPrices();
        const out = { ok: true, updatedAt: new Date().toISOString(), bcv: prices.bcv ? prices.bcv.price : null, paises: {} };

        for (const pais of Object.keys(PAISES)) {
            const r = tasaPublica(pais, prices, cfg);
            out.paises[pais] = r.tasa == null
                ? { ok: false, motivo: r.motivo }
                : { ok: true, moneda: PAISES[pais].moneda, tasa: r.tasa };
        }

        const { pais, monto } = req.query || {};
        if (pais) {
            const m = Number(monto);
            if (!PAISES[pais] || !(m > 0) || !isFinite(m)) {
                return res.status(400).json({ ok: false, error: 'pais debe ser co o pe y monto un número mayor que 0' });
            }
            out.cotizacion = cotizar(pais, m, prices, cfg);
        }
        res.status(200).json(out);
    } catch (err) {
        res.status(500).json({ ok: false, error: String((err && err.message) || err) });
    }
}
