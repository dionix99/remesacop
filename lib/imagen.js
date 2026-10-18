// Dibuja la imagen publicitaria con la tasa del día (la misma de la pestaña "Imagen" de la app):
// la plantilla de cada país a 1080×1080 y la tasa escrita dentro del recuadro.
// Es una función pura: recibe la plantilla y la fuente ya descargadas y devuelve un JPG.

import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';

// Misma posición y tamaño por defecto que usa la app (en % del ancho/alto, y px de la letra).
export const POSICION = {
    co: { x: 81, y: 51, size: 100 },
    pe: { x: 81, y: 51, size: 62 },
};

const LADO = 1080;
const FAMILIA = 'InterRemesa';
let fuenteLista = false;

// 3.4399 -> "3,44"   |   1234.5 -> "1.234,50"
export function formatoTasa(t) {
    if (!(t > 0) || !isFinite(t)) return '—';
    const [ent, dec] = t.toFixed(2).split('.');
    return ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec;
}

export async function dibujar({ pais, tasa, plantilla, fuente }) {
    const pos = POSICION[pais];
    if (!pos) throw new Error('país no soportado: ' + pais);
    if (!fuenteLista && fuente) {
        GlobalFonts.register(fuente, FAMILIA);
        fuenteLista = true;
    }

    const cv = createCanvas(LADO, LADO);
    const ctx = cv.getContext('2d');

    // La plantilla se estira para cubrir todo el lienzo (igual que en la app).
    const im = await loadImage(plantilla);
    const sc = Math.max(LADO / im.width, LADO / im.height);
    const dw = im.width * sc, dh = im.height * sc;
    ctx.drawImage(im, (LADO - dw) / 2, (LADO - dh) / 2, dw, dh);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.font = `800 ${pos.size}px ${FAMILIA}, Arial, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(formatoTasa(tasa), LADO * pos.x / 100, LADO * pos.y / 100);
    ctx.shadowBlur = 0;

    return cv.encode('jpeg', 92);
}
