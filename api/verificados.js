import { getVerifiedPrices, VERIFIED } from '../lib/market.js';

// Precios del primer anuncio de comerciante verificado (para la sección con clave "Mi ganancia real").
// No alimenta la tasa pública de clientes ni del bot.
export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const p = await getVerifiedPrices();
        res.status(200).json({
            ok: true,
            updatedAt: new Date().toISOString(),
            filtros: {
                cop: `vender · ${VERIFIED.COP.payType} · ${VERIFIED.COP.amount} COP · verificados`,
                ves: `comprar · ${VERIFIED.VES.payType} · ${VERIFIED.VES.amount} Bs · verificados`,
            },
            cop: p.cop,
            ves: p.ves,
            errors: p.errors,
        });
    } catch (err) {
        res.status(500).json({ ok: false, error: String((err && err.message) || err) });
    }
}
