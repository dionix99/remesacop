// GET /api/imagen?pais=co   -> JPG 1080×1080 con la tasa del día de Colombia
// GET /api/imagen?pais=pe   -> JPG 1080×1080 con la tasa del día de Perú
//
// Es la misma imagen de la pestaña "Imagen" de la app, pero generada en el servidor con la
// tasa pública calculada en vivo (la misma de /api/tasa). Sirve para que n8n la publique
// sola cada mañana en Facebook. NUNCA muestra ganancia, comisión ni fees: solo la tasa cotizada.

import { getPrices } from '../lib/market.js';
import { loadConfig, tasaPublica, PAISES } from '../lib/rates.js';
import { dibujar } from '../lib/imagen.js';

// La plantilla y la fuente se descargan de la propia app (son archivos públicos) y se guardan en memoria.
const BASE = process.env.IMAGEN_BASE_URL || 'https://remesacop.vercel.app';
const PLANTILLAS = { co: 'imagenes/plantilla-remesa.jpg', pe: 'imagenes/plantilla-remesa-pe.jpg' };
const FUENTE = 'fonts/Inter-ExtraBold.ttf';
const cache = new Map();

async function archivo(ruta) {
    if (cache.has(ruta)) return cache.get(ruta);
    const r = await fetch(`${BASE}/${ruta}`);
    if (!r.ok) throw new Error(`no se pudo bajar ${ruta} (${r.status})`);
    const buf = Buffer.from(await r.arrayBuffer());
    cache.set(ruta, buf);
    return buf;
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const pais = String((req.query && req.query.pais) || 'co').toLowerCase();
    if (!PAISES[pais]) return res.status(400).json({ ok: false, error: 'pais debe ser co o pe' });
    try {
        const prices = await getPrices();
        const r = tasaPublica(pais, prices, loadConfig());
        if (r.tasa == null) return res.status(503).json({ ok: false, error: r.motivo });

        const [plantilla, fuente] = await Promise.all([archivo(PLANTILLAS[pais]), archivo(FUENTE)]);
        const jpg = await dibujar({ pais, tasa: r.tasa, plantilla, fuente });

        res.setHeader('Content-Type', 'image/jpeg');
        res.status(200).send(jpg);
    } catch (err) {
        res.status(500).json({ ok: false, error: String((err && err.message) || err) });
    }
}
