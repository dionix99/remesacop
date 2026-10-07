// Webhook de la API oficial de WhatsApp (Meta Cloud API).
//   GET  -> verificación que hace Meta al registrar el webhook
//   POST -> mensajes de clientes; se responde con Gemini (lib/bot.js)
//
// Variables de entorno (se ponen en Vercel, NUNCA en el código):
//   WHATSAPP_VERIFY_TOKEN  texto que tú inventas y pegas también en Meta
//   WHATSAPP_APP_SECRET    "Secreto de la app" de Meta (sirve para validar la firma)
//   WHATSAPP_TOKEN         token de acceso permanente de WhatsApp
//   WHATSAPP_PHONE_ID      ID del número de WhatsApp Business
//   GEMINI_API_KEY         tu clave de Gemini
//   opcionales: GEMINI_MODEL, GRAPH_VERSION, TASA_CONFIG, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID

import crypto from 'node:crypto';
import { getPrices } from '../lib/market.js';
import { loadConfig } from '../lib/rates.js';
import { responder } from '../lib/bot.js';

// Necesitamos el cuerpo EXACTO que mandó Meta para comprobar la firma.
export const config = { api: { bodyParser: false } };

async function leerCuerpo(req) {
    if (Buffer.isBuffer(req.body)) return req.body;
    if (typeof req.body === 'string') return Buffer.from(req.body);
    const trozos = [];
    for await (const t of req) trozos.push(typeof t === 'string' ? Buffer.from(t) : t);
    return Buffer.concat(trozos);
}

export function firmaValida(raw, cabecera, secreto) {
    if (!secreto || !cabecera || !cabecera.startsWith('sha256=')) return false;
    const esperada = crypto.createHmac('sha256', secreto).update(raw).digest('hex');
    const recibida = cabecera.slice(7);
    const a = Buffer.from(esperada), b = Buffer.from(recibida);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function enviarWhatsApp(env, doFetch, para, texto) {
    const v = env.GRAPH_VERSION || 'v23.0';
    const resp = await doFetch(`https://graph.facebook.com/${v}/${env.WHATSAPP_PHONE_ID}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.WHATSAPP_TOKEN}` },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: para, type: 'text', text: { body: texto.slice(0, 3500) } }),
        signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) throw new Error(`WhatsApp HTTP ${resp.status}`);
}

async function avisarTelegram(env, doFetch, resumen, cliente) {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
        console.log('[asesor]', cliente, resumen);   // sin Telegram configurado queda en los logs de Vercel
        return;
    }
    await doFetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: `🔔 Cliente de WhatsApp +${cliente}\n${resumen}` }),
        signal: AbortSignal.timeout(10000),
    });
}

// Separado del handler para poder probarlo sin servidor.
export async function procesar(payload, env, doFetch = fetch, extra = {}) {
    const cfg = extra.cfg || loadConfig(env);
    const precios = extra.getPrices || getPrices;
    const mensajes = [];
    for (const entry of (payload && payload.entry) || [])
        for (const ch of entry.changes || [])
            for (const m of (ch.value && ch.value.messages) || []) mensajes.push(m);

    for (const m of mensajes) {
        const cliente = m.from;
        let respuesta;
        if (m.type !== 'text') {
            respuesta = 'Por ahora solo puedo leer mensajes de texto 🙏. Escríbeme cuánto quieres enviar y desde qué país.';
        } else {
            try {
                respuesta = await responder(
                    { texto: m.text && m.text.body, cliente },
                    { env, fetch: doFetch, getPrices: precios, cfg, avisar: (r, c) => avisarTelegram(env, doFetch, r, c) }
                );
            } catch (e) {
                console.error('[bot]', String((e && e.message) || e));
                respuesta = 'Dame un momento 🙏 un asesor te responde enseguida.';
                try { await avisarTelegram(env, doFetch, 'El bot falló al responder a este cliente.', cliente); } catch (_) { /* nada */ }
            }
        }
        try { await enviarWhatsApp(env, doFetch, cliente, respuesta); }
        catch (e) { console.error('[whatsapp]', String((e && e.message) || e)); }
    }
    return mensajes.length;
}

export default async function handler(req, res) {
    const env = process.env;

    if (req.method === 'GET') {
        const q = req.query || {};
        if (q['hub.mode'] === 'subscribe' && env.WHATSAPP_VERIFY_TOKEN && q['hub.verify_token'] === env.WHATSAPP_VERIFY_TOKEN) {
            return res.status(200).send(String(q['hub.challenge'] || ''));
        }
        return res.status(403).send('Forbidden');
    }
    if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');

    const raw = await leerCuerpo(req);
    if (!firmaValida(raw, req.headers['x-hub-signature-256'], env.WHATSAPP_APP_SECRET)) {
        return res.status(401).send('Firma inválida');
    }
    let payload;
    try { payload = JSON.parse(raw.toString('utf8')); } catch (e) { return res.status(400).send('JSON inválido'); }

    // Se responde antes de terminar solo si algo falla; Meta reintenta si no recibe 200.
    try { await procesar(payload, env); } catch (e) { console.error('[webhook]', String((e && e.message) || e)); }
    return res.status(200).send('OK');
}
