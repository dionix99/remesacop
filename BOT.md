# Bot de WhatsApp (Gemini + tasa de remesacop)

Cómo funciona: el cliente escribe por WhatsApp → Meta llama a `/api/whatsapp` → el bot (`lib/bot.js`)
le pregunta a Gemini, que para cualquier cifra usa la herramienta `cotizar`, que calcula con la
misma fórmula y los mismos precios en vivo que la app (`lib/calc.js`, `lib/rates.js`, `lib/market.js`).

`/api/tasa` devuelve la tasa pública (`?pais=co&monto=100000` para cotizar un monto).
Nunca devuelve ganancia, comisión ni fees.

## Variables de entorno (Vercel → Settings → Environment Variables)

| Variable | Qué es |
|---|---|
| `GEMINI_API_KEY` | tu clave de Gemini |
| `WHATSAPP_VERIFY_TOKEN` | un texto que inventas; el mismo que pegas en Meta al registrar el webhook |
| `WHATSAPP_APP_SECRET` | "App secret" de la app de Meta (valida que los mensajes vienen de Meta) |
| `WHATSAPP_TOKEN` | token de acceso permanente de WhatsApp Cloud API |
| `WHATSAPP_PHONE_ID` | ID del número (no es el teléfono) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | opcional: te avisa por Telegram cuando un cliente quiere concretar |
| `TASA_CONFIG` | opcional, JSON parcial para cambiar parámetros, ej. `{"co":{"com":4,"objetivo":1.2}}` |
| `GEMINI_MODEL`, `GRAPH_VERSION` | opcionales (por defecto `gemini-flash-latest` y `v23.0`) |

Los parámetros de la tasa (ganancia objetivo 1,12, comisión 5 %, fees 0,1 %) viven en el navegador de
quien administra la app, así que el servidor usa los valores por defecto de `lib/rates.js`. Si los cambias
en la app, cámbialos también en `TASA_CONFIG`.

## Registrar el webhook en Meta
1. developers.facebook.com → tu app → WhatsApp → Configuración de la API.
2. Webhook: URL `https://remesacop.vercel.app/api/whatsapp`, token = `WHATSAPP_VERIFY_TOKEN`.
3. Suscribirse al campo `messages`.

## Pruebas
`node --test test/*.test.mjs` — comprueba que la fórmula del servidor sea idéntica a la de `index.html`.

## Texto del negocio
Edita `lib/faq.js` (horarios, montos, tiempos). El bot no inventa lo que no esté ahí.
