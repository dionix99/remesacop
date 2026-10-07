// Fórmula de la tasa: copia EXACTA del bloque CALC-START/CALC-END de index.html.
// test/calc.test.mjs comprueba que sigue idéntica; si cambias una, cambia la otra.
function bsObtenidos(monto, comPct, fee1Pct, fee2Pct, cop, bs) {
  return monto * (1 - comPct / 100) / cop * (1 - fee1Pct / 100) * bs * (1 - fee2Pct / 100);
}
function roundUp(x, d) { var f = Math.pow(10, d); return Math.ceil(x * f - 1e-9) / f; }
function roundDown(x, d) { var f = Math.pow(10, d); return Math.floor(x * f + 1e-9) / f; }
/* Colombia: la tasa son COP por Bs (Bs = COP ÷ tasa).  Perú ('mul'): la tasa son Bs por 1 PEN (Bs = PEN × tasa). */
function bsCliente(dir, monto, tasa) { return dir === 'mul' ? monto * tasa : monto / tasa; }
function calcTasa(c) {
  var bsO = bsObtenidos(c.monto, c.com, c.fee1, c.fee2, c.cop, c.bs);
  var disp = bsO - c.objetivo * c.bs;
  var ok = isFinite(disp) && disp > 0;
  if (c.dir === 'mul') {
    var exactaM = ok ? disp / c.monto : null;
    return { bsO: bsO, exacta: exactaM, cotizar: ok ? roundDown(exactaM, c.dec) : null };
  }
  var exacta = ok ? c.monto / disp : null;
  return { bsO: bsO, exacta: exacta, cotizar: ok ? roundUp(exacta, c.dec) : null };
}
function escenarios(c, tasa) {
  var defs = [
    { cop: c.cop, bs: c.bs },
    { cop: c.cop + c.ajCop, bs: c.bs },
    { cop: c.cop + c.ajCop, bs: c.bs + c.ajBs }
  ];
  return defs.map(function (d) {
    var bsObt = bsObtenidos(c.monto, c.com, c.fee1, c.fee2, d.cop, d.bs);
    var o = { cop: d.cop, bs: d.bs, bsObt: bsObt, bsCli: null, gBs: null, gUsdt: null, gCop: null };
    if (tasa > 0) {
      o.bsCli = bsCliente(c.dir, c.monto, tasa);
      o.gBs = bsObt - o.bsCli;
      o.gUsdt = o.gBs / d.bs;
      o.gCop = o.gUsdt * d.cop;
    }
    return o;
  });
}
function gananciaA(c, esc, tasa) { return tasa > 0 ? (esc.bsObt - bsCliente(c.dir, c.monto, tasa)) / esc.bs : null; }
function remesaCalc(r) {
  var out = { bsCli: bsCliente(r.pais === 'pe' ? 'mul' : 'div', r.monto, r.tasa), esperado: null, real: null, dif: null, estado: 'pendiente', bsReales: null };
  var bsO = bsObtenidos(r.monto, r.com, r.fee, r.fee, r.copDia, r.bsDia);
  out.esperado = (bsO - out.bsCli) / r.bsDia;
  var rt = r.retiro;
  if (rt) {
    var bsReal = null, divisor = r.bsDia;
    if (rt.bsRecibidos > 0) { bsReal = rt.bsRecibidos; if (rt.bsReal > 0) divisor = rt.bsReal; }
    else if (rt.copReal > 0 && rt.bsReal > 0) {
      bsReal = bsObtenidos(r.monto, r.com, r.fee, r.fee, rt.copReal, rt.bsReal);
      divisor = rt.bsReal;
    }
    if (bsReal != null) {
      out.bsReales = bsReal;
      out.real = (bsReal - out.bsCli) / divisor;
      out.dif = out.real - out.esperado;
      out.estado = out.real < 0 ? 'perdida' : (out.real >= out.esperado - 1e-9 ? 'igual' : 'menos');
    }
  }
  return out;
}

export { bsObtenidos, roundUp, roundDown, bsCliente, calcTasa, escenarios, gananciaA, remesaCalc };
