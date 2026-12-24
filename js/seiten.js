/* SPDX-License-Identifier: CC-BY-4.0
   Kassensturz · gemeinsame Bedienung der Unterseiten */

// Reiter: Pfeiltasten, Pos1 und Ende; bei = Funktion, die den neuen Reiter bekommt.
function richteReiterEin(liste, bei) {
  const reiter = [...liste.querySelectorAll('[role="tab"]')];
  const waehle = (tab, fokus) => {
    for (const t of reiter) {
      const an = t === tab;
      t.setAttribute('aria-selected', String(an));
      t.tabIndex = an ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !an;
    }
    if (fokus) tab.focus();
    bei?.(tab);
  };
  reiter.forEach((tab, i) => {
    tab.addEventListener('click', () => waehle(tab));
    tab.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const ziel = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: reiter.length - 1 }[e.key];
      if (ziel === undefined) return;
      e.preventDefault();
      waehle(reiter[(ziel + reiter.length) % reiter.length], true);
    });
  });
  return waehle;
}

// Regler: gefüllter Teil der Spur und Wert mit Einheit für Screenreader.
function zeichneRegler(input) {
  const anteil = (input.value - input.min) / (input.max - input.min) * 100;
  input.style.setProperty('--anteil', anteil + '%');
  const wert = document.getElementById('v_' + input.id);
  if (wert) input.setAttribute('aria-valuetext', wert.textContent);
}
function zeichneAlleRegler(wurzel = document) {
  wurzel.querySelectorAll('input[type="range"]').forEach(zeichneRegler);
}

// Ansage für Screenreader, erst wenn die Regler zur Ruhe kommen.
let ansageUhr;
function sage(text) {
  clearTimeout(ansageUhr);
  ansageUhr = setTimeout(() => {
    const a = document.getElementById('ansage');
    if (a) a.textContent = text;
  }, 700);
}

// ══ Zeichnen ══
const FARBE = {
  tinte: '#0F2C45', tinte2: '#3D5870', himmel: '#7CC0EA', hell: '#E3F1FB', silber: '#C5CCD3',
  gewinn: '#1F7A4A', verlust: '#A85200', verlustFlaeche: '#D9741C', weiss: '#FFFFFF',
};
const NS = 'http://www.w3.org/2000/svg';
const RAND = { L: 40, R: 14, T: 26, B: 40 };
let BREITE = 640, HOEHE = 440, GW = 0, GH = 0;


// ── Zeichenfläche: passt sich der Breite an, damit die Schrift immer gleich groß bleibt ──
const toX = (q, Qmax) => RAND.L + (q / Qmax) * GW;
const toY = (p, Pmax) => RAND.T + GH * (1 - p / Pmax);

function svgEl(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
function neueFlaeche(id, { verhaeltnis = 0.72, hoechstens = 480 } = {}) {
  const svg = document.getElementById(id);
  svg.replaceChildren();
  BREITE = Math.max(280, Math.round(svg.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(svg.parentElement).paddingLeft)));
  HOEHE = BREITE < 480 ? 250 : Math.round(Math.min(BREITE * verhaeltnis, hoechstens));
  GW = BREITE - RAND.L - RAND.R;
  GH = HOEHE - RAND.T - RAND.B;
  svg.setAttribute('viewBox', `0 0 ${BREITE} ${HOEHE}`);
  svg.style.height = HOEHE + 'px';
  const defs = svgEl('defs', {});
  const muster = svgEl('pattern', { id: id + '-schraffur', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  muster.append(svgEl('rect', { width: 6, height: 6, fill: FARBE.weiss }), svgEl('rect', { width: 2, height: 6, fill: FARBE.verlustFlaeche }));
  defs.append(muster);
  svg.append(defs);
  return svg;
}
// Schrift mit weißem Rand, damit sie über Linien lesbar bleibt; x wird in die Fläche geschoben.
function schrift(svg, x, y, text, { anker = 'start', stark = true, farbe = FARBE.tinte, rand = true } = {}) {
  const t = svgEl('text', {
    x, y, 'font-size': 13, 'font-weight': stark ? 700 : 400, fill: farbe, 'text-anchor': anker,
    ...(rand ? { stroke: FARBE.weiss, 'stroke-width': 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke' } : {}),
  });
  t.textContent = text;
  svg.append(t);
  const b = t.getComputedTextLength?.() || 0;
  const links = anker === 'end' ? x - b : anker === 'middle' ? x - b / 2 : x;
  const schub = links < RAND.L + 4 ? RAND.L + 4 - links : links + b > BREITE - 2 ? BREITE - 2 - links - b : 0;
  if (schub) t.setAttribute('x', x + schub);
  return t;
}
// Runde Achsenmarken: 0, 25, 50 … statt krummer Viertel
function marken(max, anzahl = 5) {
  const roh = max / anzahl, zehner = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 2.5, 5, 10].map(f => f * zehner).find(w => w >= roh * 0.999);
  const liste = [];
  for (let i = 0; i * schritt <= max * 1.0001; i++) liste.push(i * schritt);
  return liste;
}
const alsZahl = v => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
function achsen(svg, Qmax, Pmax, xName, yName, { xMarken = marken(Qmax, BREITE < 480 ? 4 : 6), xText = alsZahl, yText = alsZahl } = {}) {
  const text = (attr, inhalt) => { const t = svgEl('text', { 'font-size': 12, fill: FARBE.tinte2, ...attr }); t.textContent = inhalt; svg.append(t); };
  for (const q of xMarken) {
    const x = toX(q, Qmax);
    if (q) svg.append(svgEl('line', { x1: x, x2: x, y1: RAND.T, y2: RAND.T + GH, stroke: FARBE.silber }));
    text({ x, y: RAND.T + GH + 16, 'text-anchor': x > BREITE - 24 ? 'end' : 'middle' }, xText(q));
  }
  for (const p of marken(Pmax)) {
    const y = toY(p, Pmax);
    if (p) svg.append(svgEl('line', { x1: RAND.L, x2: RAND.L + GW, y1: y, y2: y, stroke: FARBE.silber }));
    text({ x: RAND.L - 6, y: y + 4, 'text-anchor': 'end' }, yText(p));
  }
  text({ x: RAND.L + GW, y: HOEHE - 6, 'text-anchor': 'end', 'font-weight': 600, fill: FARBE.tinte }, xName);
  text({ x: 0, y: 12, 'font-weight': 600, fill: FARBE.tinte }, yName);
}
function achsenkreuz(svg) {
  svg.append(svgEl('path', { d: `M${RAND.L} ${RAND.T}V${RAND.T + GH}H${RAND.L + GW}`, fill: 'none', stroke: FARBE.tinte, 'stroke-width': 2 }));
}
function punkte(pts, Qmax, Pmax) {
  return pts.filter(([q, p]) => isFinite(q) && isFinite(p))
    .map(([q, p]) => `${toX(Math.max(0, Math.min(q, Qmax)), Qmax).toFixed(1)},${toY(Math.max(0, Math.min(p, Pmax)), Pmax).toFixed(1)}`).join(' ');
}
// Flächen: himmel, hell, gewinn, verlust (schraffiert mit Rand)
function flaeche(svg, art, pts, Qmax, Pmax) {
  const stil = {
    himmel: { fill: FARBE.himmel }, hell: { fill: FARBE.hell }, gewinn: { fill: FARBE.gewinn },
    verlust: { fill: `url(#${svg.id}-schraffur)`, stroke: FARBE.verlust, 'stroke-width': 2, 'stroke-linejoin': 'round' },
  }[art];
  svg.append(svgEl('polygon', { points: punkte(pts, Qmax, Pmax), ...stil }));
}
const rechteck = (q0, q1, p0, p1) => [[q0, p0], [q1, p0], [q1, p1], [q0, p1]];
// Linien: voll (Nachfrage), schiene (Angebot, hellblau mit Rand), strich (Vergleich)
function linie(svg, art, pts, Qmax, Pmax) {
  const basis = { points: punkte(pts, Qmax, Pmax), fill: 'none' };
  if (art === 'schiene') {
    svg.append(svgEl('polyline', { ...basis, stroke: FARBE.tinte, 'stroke-width': 7 }), svgEl('polyline', { ...basis, stroke: FARBE.himmel, 'stroke-width': 3 }));
  } else if (art === 'strich') {
    svg.append(svgEl('polyline', { ...basis, stroke: FARBE.tinte2, 'stroke-width': 2.5, 'stroke-dasharray': '7 4' }));
  } else svg.append(svgEl('polyline', { ...basis, stroke: FARBE.tinte, 'stroke-width': 3 }));
}
function hilfslinie(svg, q1, p1, q2, p2, Qmax, Pmax) {
  svg.append(svgEl('line', { x1: toX(q1, Qmax), y1: toY(p1, Pmax), x2: toX(q2, Qmax), y2: toY(p2, Pmax), stroke: FARBE.tinte, 'stroke-dasharray': '3 3' }));
}
function marke(svg, q, p, Qmax, Pmax, gefuellt = true) {
  svg.append(svgEl('rect', { x: toX(q, Qmax) - 5, y: toY(p, Pmax) - 5, width: 10, height: 10, fill: gefuellt ? FARBE.tinte : FARBE.weiss, stroke: gefuellt ? FARBE.weiss : FARBE.tinte, 'stroke-width': 2 }));
}
