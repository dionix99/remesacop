import { getPrices } from '../lib/market.js';

export default async function handler(req, res) {
    // La app llama a /api/prices desde el mismo dominio, así que no se
    // necesitan cabeceras CORS: otros sitios no pueden usar este proxy.
    res.setHeader('Cache-Control', 'no-store');

    try {
        const p = await getPrices();
        res.status(200).json({
            ok: true,
            updatedAt: new Date().toISOString(),
            ves: p.ves,
            cop: p.cop,
            pen: p.pen,
            bcv: p.bcv,
            errors: p.errors,
        });
    } catch (err) {
        res.status(500).json({ ok: false, error: String((err && err.message) || err) });
    }
}
