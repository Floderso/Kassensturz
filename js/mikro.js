/* SPDX-License-Identifier: CC-BY-4.0
   Kassensturz · Mikrolabor: fünf Marktmodelle */

const el = id => document.getElementById(id);
const zahl = id => +el(id).value;
const setze = (id, text) => { el(id).textContent = text; };

// ── Zahlen in deutscher Schreibweise ──
function fmt(v, dec = 0) {
  if (!Number.isFinite(v)) return '–';
  const t = Math.abs(v).toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return (v < 0 && /[1-9]/.test(t) ? '−' : '') + t;
}
const fmtSign = (v, dec = 1) => (v > 0 ? '+' : '') + fmt(v, dec);

// Punkte einer Funktion, soweit sie im Bild liegen
function verlauf(Qmax, Pmax, f, bis = Qmax) {
  const pts = [];
  for (let i = 0; i <= 240; i++) { const q = bis * i / 240, p = f(q); if (p >= 0 && p <= Pmax) pts.push([q, p]); }
  return pts;
}
// Name neben einer fallenden (rechts oberhalb) oder steigenden Linie (links oberhalb)
function benenne(svg, pts, anteil, text, Qmax, Pmax, steigend = false) {
  if (!pts.length) return;
  const [q, p] = pts[Math.min(pts.length - 1, Math.floor(pts.length * anteil))];
  schrift(svg, toX(q, Qmax) + (steigend ? -10 : 10), Math.max(RAND.T + 12, toY(p, Pmax) - 6), text, { anker: steigend ? 'end' : 'start' });
}

// ══ 1 · Angebot und Nachfrage ══
function drawAndNach() {
  const Pd0 = zahl('an_pd0'), bd = zahl('an_bd') / 100, Ps0 = zahl('an_ps0'), bs = zahl('an_bs') / 100;
  const label = d => d < 0.07 ? 'flach' : d < 0.18 ? 'mittel' : 'steil';
  setze('v_an_pd0', Pd0 + ' €'); setze('v_an_ps0', Ps0 + ' €');
  setze('v_an_bd', label(bd)); setze('v_an_bs', label(bs));
  const svg = neueFlaeche('svg-andnach');

  if (Pd0 <= Ps0) {
    setze('an_pstar', 'kein Gleichgewicht');
    ['an_qstar', 'an_cs', 'an_ps', 'an_tw'].forEach(id => setze(id, '–'));
    setze('an_jetzt', 'Niemand ist bereit, so viel zu zahlen, wie die Anbieter mindestens verlangen. Es wird nicht gehandelt.');
    return;
  }

  const Qstar = (Pd0 - Ps0) / (bd + bs);
  const Pstar = Pd0 - bd * Qstar;
  const CS = 0.5 * (Pd0 - Pstar) * Qstar;
  const PS = 0.5 * (Pstar - Ps0) * Qstar;
  setze('an_pstar', fmt(Pstar, 1) + ' €');
  setze('an_qstar', fmt(Qstar, 0) + ' Einheiten');
  setze('an_cs', fmt(CS)); setze('an_ps', fmt(PS)); setze('an_tw', fmt(CS + PS));
  setze('an_jetzt', `Bei deiner Einstellung werden ${fmt(Qstar, 0)} Einheiten zu je ${fmt(Pstar, 1)} € gehandelt.`);

  const Qmax = Qstar * 2, Pmax = Pd0 * 1.1;
  achsen(svg, Qmax, Pmax, 'Menge', 'Preis in €');
  flaeche(svg, 'himmel', [[0, Pd0], [Qstar, Pstar], [0, Pstar]], Qmax, Pmax);
  flaeche(svg, 'hell', [[0, Ps0], [Qstar, Pstar], [0, Pstar]], Qmax, Pmax);
  hilfslinie(svg, Qstar, Pstar, Qstar, 0, Qmax, Pmax);
  hilfslinie(svg, 0, Pstar, Qstar, Pstar, Qmax, Pmax);
  achsenkreuz(svg);
  const d = verlauf(Qmax, Pmax, q => Pd0 - bd * q), s = verlauf(Qmax, Pmax, q => Ps0 + bs * q);
  linie(svg, 'schiene', s, Qmax, Pmax);
  linie(svg, 'voll', d, Qmax, Pmax);
  marke(svg, Qstar, Pstar, Qmax, Pmax);
  benenne(svg, d, 0.78, 'Nachfrage', Qmax, Pmax);
  benenne(svg, s, 0.9, 'Angebot', Qmax, Pmax, true);
}

// ══ 2 · Preiselastizität ══
function drawElast() {
  const eps = -(zahl('el_e') / 10), P0 = zahl('el_p0'), dp = zahl('el_dp') / 100;
  const P1 = P0 * (1 + dp), Q0 = 50;
  const A = Q0 / Math.pow(P0, eps);
  const Q1 = A * Math.pow(Math.max(P1, 0.1), eps);
  const R0 = P0 * Q0, R1 = P1 * Q1, dR = R1 - R0;

  setze('v_el_e', fmt(eps, 1)); setze('v_el_p0', P0 + ' €'); setze('v_el_dp', fmtSign(Math.round(dp * 100), 0) + ' %');
  setze('el_q0', fmt(Q0, 1) + ' Einheiten'); setze('el_q1', fmt(Q1, 1) + ' Einheiten');
  setze('el_r0', fmt(R0) + ' €'); setze('el_r1', fmt(R1) + ' €');
  const gleich = Math.abs(dR) < 0.5;
  setze('el_dr', gleich ? '±0 €' : `${fmtSign(dR, 0)} € (${fmtSign(dR / R0 * 100, 1)} %)`);
  el('el_dr').className = gleich ? '' : dR > 0 ? 'ist-gewinn' : 'ist-verlust';
  const einheit = Math.abs(Math.abs(eps) - 1) < 0.01, elastisch = Math.abs(eps) > 1.01;
  const typ = einheit ? 'einheitselastisch' : elastisch ? 'elastisch' : 'unelastisch';
  setze('el_typ', einheit ? 'einheitselastisch, |ε| = 1' : elastisch ? 'elastisch, |ε| > 1' : 'unelastisch, |ε| < 1');

  const Pmax = Math.max(100, Math.ceil(P1 * 1.1 / 20) * 20), Qmax = Math.max(120, Math.ceil(Q1 * 1.15 / 20) * 20);
  const svg = neueFlaeche('svg-elastizitaet');
  achsen(svg, Qmax, Pmax, 'Menge', 'Preis in €');
  // Umsatz = Preis × Menge. Gemeinsamer Teil, dazu was durch Preis oder Menge gewonnen und verloren geht.
  const qMin = Math.min(Q0, Q1), pMin = Math.min(P0, P1);
  flaeche(svg, 'himmel', rechteck(0, qMin, 0, pMin), Qmax, Pmax);
  if (dp > 0) {
    flaeche(svg, 'gewinn', rechteck(0, Q1, P0, P1), Qmax, Pmax);
    flaeche(svg, 'verlust', rechteck(Q1, Q0, 0, P0), Qmax, Pmax);
  } else if (dp < 0) {
    flaeche(svg, 'gewinn', rechteck(Q0, Q1, 0, P1), Qmax, Pmax);
    flaeche(svg, 'verlust', rechteck(0, Q0, P1, P0), Qmax, Pmax);
  }
  achsenkreuz(svg);
  const d = [];
  for (let p = 2; p <= Pmax; p += 0.5) { const q = A * Math.pow(p, eps); if (q <= Qmax) d.push([q, p]); }
  linie(svg, 'voll', d, Qmax, Pmax);
  marke(svg, Q0, P0, Qmax, Pmax, false);
  // Rechts oberhalb einer fallenden Kurve ist frei; nur wenn beide Punkte eng liegen, rutscht das untere Wort darunter
  const eng = Math.abs(toY(P0, Pmax) - toY(P1, Pmax)) < 20 && Math.abs(toX(Q0, Qmax) - toX(Q1, Qmax)) < 64;
  schrift(svg, toX(Q0, Qmax) + 10, toY(P0, Pmax) + (dp > 0 && eng ? 18 : -8), 'vorher');
  if (dp) {
    marke(svg, Q1, P1, Qmax, Pmax);
    schrift(svg, toX(Q1, Qmax) + 10, toY(P1, Pmax) + (dp < 0 && eng ? 18 : -8), 'nachher');
  }

  const prozent = Math.abs((Q1 - Q0) / Q0 * 100);
  setze('el_jetzt', `Deine Kurve ist ${typ} (ε = ${fmt(eps, 1)}). ` + (dp === 0 ? 'Ohne Preisänderung bleibt der Umsatz gleich.'
    : `Bei ${fmt(Math.abs(dp * 100))} % Preisänderung ändert sich die Menge um ${fmt(prozent, 1)} %, der Umsatz ` +
      (gleich ? 'bleibt gleich.' : `${dR > 0 ? 'steigt' : 'sinkt'} um ${fmt(Math.abs(dR / R0 * 100), 1)} %.`)));
}

// ══ 3 · Steuerlast ══
function drawSteuer() {
  const t = zahl('st_t'), ed = zahl('st_ed') / 10, es = zahl('st_es') / 10;
  setze('v_st_t', t + ' €'); setze('v_st_ed', '−' + fmt(ed, 1)); setze('v_st_es', '+' + fmt(es, 1));

  // Lineare Kurven durch das Gleichgewicht (Q0, P0); Steigungen so, dass die angezeigten Werte die
  // Punktelastizitäten im Gleichgewicht vor Steuer sind (F-062): |εD| = P0/(Q0·sd), εS = P0/(Q0·ss)
  const P0 = 55, Q0 = 45;
  const sd = P0 / (Q0 * ed), ss = P0 / (Q0 * es);
  const Pd0 = P0 + sd * Q0;   // Prohibitivpreis
  const Ps0 = P0 - ss * Q0;   // Achsenabschnitt Angebot (bei εS < 1 negativ)
  // Mit Steuer t auf das Angebot: P = Ps0 + ss·Q + t
  const Qt = (Pd0 - Ps0 - t) / (sd + ss);
  const handel = Qt > 0;
  const Pc = Pd0 - sd * Qt, Pp = Pc - t;
  const kaeufer = t > 0 ? (Pc - P0) / t : NaN;
  // Verdrängt die Steuer den ganzen Handel, geht genau die frühere Wohlfahrt verloren, nicht mehr.
  const dwl = handel ? 0.5 * t * Math.max(Q0 - Qt, 0) : 0.5 * (Pd0 - Ps0) * Q0;

  setze('st_pc', handel ? fmt(Pc, 1) + ' €' : '–');
  setze('st_pp', handel ? fmt(Pp, 1) + ' €' : '–');
  setze('st_cb', handel && t ? fmt(kaeufer * 100) + ' % der Steuer' : '–');
  setze('st_pb', handel && t ? fmt((1 - kaeufer) * 100) + ' % der Steuer' : '–');
  setze('st_rev', fmt(t * Math.max(Qt, 0))); setze('st_dwl', fmt(dwl));

  const Qmax = Q0 * 2.2, Pmax = Math.max(P0 * 2, handel ? Pc * 1.15 : 0);
  const svg = neueFlaeche('svg-steuer');
  achsen(svg, Qmax, Pmax, 'Menge', 'Preis in €');
  if (handel && t) {
    flaeche(svg, 'himmel', rechteck(0, Qt, Pp, Pc), Qmax, Pmax);
    flaeche(svg, 'verlust', [[Qt, Pc], [Q0, P0], [Qt, Pp]], Qmax, Pmax);
    hilfslinie(svg, Qt, 0, Qt, Pc, Qmax, Pmax);
  }
  achsenkreuz(svg);
  const ohne = verlauf(Qmax, Pmax, q => Ps0 + ss * q), mit = verlauf(Qmax, Pmax, q => Ps0 + ss * q + t), d = verlauf(Qmax, Pmax, q => Pd0 - sd * q);
  if (t) linie(svg, 'strich', ohne, Qmax, Pmax);
  linie(svg, 'schiene', mit, Qmax, Pmax);
  linie(svg, 'voll', d, Qmax, Pmax);
  marke(svg, Q0, P0, Qmax, Pmax, false);
  benenne(svg, d, 0.86, 'Nachfrage', Qmax, Pmax);
  benenne(svg, mit, 0.94, t ? 'Angebot mit Steuer' : 'Angebot', Qmax, Pmax, true);
  if (handel && t) {
    marke(svg, Qt, Pc, Qmax, Pmax);
    marke(svg, Qt, Pp, Qmax, Pmax);
    schrift(svg, RAND.L + 6, toY(Pc, Pmax) - 6, `${BREITE < 480 ? 'Käufer' : 'Käufer zahlen'} ${fmt(Pc, 0)} €`);
    schrift(svg, RAND.L + 6, Math.min(toY(Pp, Pmax) + 16, RAND.T + GH - 4), `${BREITE < 480 ? 'Anbieter' : 'Anbieter bekommen'} ${fmt(Pp, 0)} €`);
  }

  setze('st_jetzt', !t ? 'Ohne Steuer gibt es keine Last zu verteilen.'
    : !handel ? `Bei ${t} € Steuer lohnt sich kein Handel mehr. Der Staat nimmt nichts ein, und die ganze Wohlfahrt dieses Marktes geht verloren.`
    : `Bei deiner Einstellung tragen die Käufer ${fmt(kaeufer * 100)} % der Steuer. ` +
      (kaeufer > 0.6 ? 'Sie können kaum ausweichen, darum liegt die Hauptlast bei ihnen (typisch für Benzin, Tabak, Energie).'
        : kaeufer < 0.4 ? 'Sie weichen leicht aus, darum liegt die Hauptlast beim Anbieter.'
        : 'Beide Seiten tragen ähnlich viel.'));
}

// ══ 4 · Mindestlohn ══
function drawMindestlohn() {
  const Weq = zahl('ml_weq'), Wmin = zahl('ml_wmin'), eL = zahl('ml_eL') / 10;
  setze('v_ml_weq', fmt(Weq, 1) + ' €/h'); setze('v_ml_wmin', fmt(Wmin, 1) + ' €/h'); setze('v_ml_eL', '−' + fmt(eL, 1));

  const Leq = 100;
  const sd = eL * Leq / Weq;      // Arbeitsnachfrage: eL = (dL/dW)·(W/L)
  const ss = 0.5 * Leq / Weq;     // Arbeitsangebot (Elastizität 0,5)
  const L0d = Leq + sd * Weq, L0s = Leq - ss * Weq;
  const Ld = Math.max(0, L0d - sd * Wmin), Ls = Math.max(0, L0s + ss * Wmin);
  const ohneArbeit = Math.max(0, Ls - Ld);
  const bindet = Wmin > Weq;

  setze('ml_l0', fmt(Leq)); setze('ml_l1', fmt(bindet ? Ld : Leq)); setze('ml_ls', fmt(bindet ? Ls : Leq));
  setze('ml_unemp', bindet ? fmt(ohneArbeit) : 'kein Effekt');
  el('ml_unemp').className = bindet ? 'ist-verlust' : '';
  setze('ml_wb0', fmt(Weq * Leq)); setze('ml_wb1', fmt(bindet ? Wmin * Ld : Weq * Leq));

  const Lmax = 170, Wmax = Math.max(Wmin, Weq) * 1.6;
  const svg = neueFlaeche('svg-mindestlohn');
  achsen(svg, Lmax, Wmax, 'Beschäftigung (Index)', 'Lohn in € pro Stunde');
  hilfslinie(svg, Leq, Weq, Leq, 0, Lmax, Wmax);
  hilfslinie(svg, 0, Weq, Leq, Weq, Lmax, Wmax);
  achsenkreuz(svg);
  const d = verlauf(Lmax, Wmax, l => (L0d - l) / sd), s = verlauf(Lmax, Wmax, l => (l - L0s) / ss);
  linie(svg, 'schiene', s, Lmax, Wmax);
  linie(svg, 'voll', d, Lmax, Wmax);
  linie(svg, 'strich', [[0, Wmin], [Lmax, Wmin]], Lmax, Wmax);
  if (bindet && Ls > Ld) {
    const x1 = toX(Ld, Lmax), x2 = toX(Math.min(Ls, Lmax), Lmax);
    svg.append(svgEl('rect', { x: x1, y: toY(Wmin, Wmax) - 6, width: Math.max(2, x2 - x1), height: 12, fill: `url(#${svg.id}-schraffur)`, stroke: FARBE.verlust, 'stroke-width': 2 }));
  }
  marke(svg, Leq, Weq, Lmax, Wmax);
  schrift(svg, RAND.L + 6, toY(Wmin, Wmax) + (bindet ? -10 : 18), `Mindestlohn ${fmt(Wmin, 1)} €`);
  benenne(svg, d, 0.04, 'Arbeitsnachfrage', Lmax, Wmax);
  benenne(svg, s, 0.98, 'Arbeitsangebot', Lmax, Wmax);

  setze('ml_jetzt', !bindet
    ? `Der Mindestlohn (${fmt(Wmin, 1)} €) liegt nicht über dem Marktlohn (${fmt(Weq, 1)} €). Er bindet nicht und verändert die Beschäftigung nicht.`
    : `Der Mindestlohn liegt ${fmt((Wmin / Weq - 1) * 100)} % über dem Marktlohn. Die Beschäftigung sinkt um ${fmt((Leq - Ld) / Leq * 100, 1)} % (Elastizität −${fmt(eL, 1)}). ` +
      (eL < 0.3 ? 'So eine kleine Elastizität entspricht der aktuellen Forschungslage (Dube 2019).' : 'So eine hohe Elastizität entspricht dem klassischen Modell, empirisch wird sie oft überschätzt.'));
}

// ══ 5 · Monopol ══
function drawMonopol() {
  const MC = zahl('mo_mc'), Pd0 = zahl('mo_pmax'), sRaw = zahl('mo_slope');
  setze('v_mo_mc', MC + ' €'); setze('v_mo_pmax', Pd0 + ' €'); setze('v_mo_slope', sRaw < 6 ? 'flach' : sRaw < 14 ? 'mittel' : 'steil');
  const sd = sRaw / 100;
  const svg = neueFlaeche('svg-monopol');

  if (Pd0 <= MC) {
    ['mo_pm', 'mo_pw', 'mo_qm', 'mo_qw', 'mo_lerner', 'mo_profit', 'mo_dwl'].forEach(id => setze(id, '–'));
    setze('mo_jetzt', `Die Grenzkosten (${MC} €) sind mindestens so hoch wie die höchste Zahlungsbereitschaft (${Pd0} €). Niemand kauft zu einem Preis, der die Grenzkosten deckt, weder im Monopol noch im Wettbewerb.`);
    return;
  }

  // Lineare Nachfrage P = Pd0 − sd·Q, Grenzerlös Pd0 − 2·sd·Q; Monopol: Grenzerlös = Grenzkosten
  const Qm = (Pd0 - MC) / (2 * sd), Pm = Pd0 - sd * Qm, Qw = (Pd0 - MC) / sd, Pw = MC;
  const profit = (Pm - MC) * Qm, dwl = 0.5 * (Pm - MC) * (Qw - Qm), lerner = (Pm - MC) / Pm;
  setze('mo_pm', fmt(Pm, 1) + ' €'); setze('mo_pw', fmt(Pw, 1) + ' €');
  setze('mo_qm', fmt(Qm) + ' Einheiten'); setze('mo_qw', fmt(Qw) + ' Einheiten');
  setze('mo_lerner', fmt(lerner, 2)); setze('mo_profit', fmt(profit)); setze('mo_dwl', fmt(dwl));

  const Qmax = Qw * 1.3, Pmax = Pd0 * 1.1;
  achsen(svg, Qmax, Pmax, 'Menge', 'Preis in €');
  flaeche(svg, 'himmel', rechteck(0, Qm, MC, Pm), Qmax, Pmax);
  flaeche(svg, 'verlust', [[Qm, Pm], [Qw, Pw], [Qm, Pw]], Qmax, Pmax);
  hilfslinie(svg, Qm, Pm, Qm, 0, Qmax, Pmax);
  achsenkreuz(svg);
  const d = verlauf(Qmax, Pmax, q => Pd0 - sd * q), ge = verlauf(Qmax, Pmax, q => Pd0 - 2 * sd * q);
  linie(svg, 'schiene', [[0, MC], [Qmax, MC]], Qmax, Pmax);
  linie(svg, 'strich', ge, Qmax, Pmax);
  linie(svg, 'voll', d, Qmax, Pmax);
  marke(svg, Qm, Pm, Qmax, Pmax);
  marke(svg, Qw, Pw, Qmax, Pmax);
  schrift(svg, toX(Qm, Qmax) + 10, toY(Pm, Pmax) - 8, 'Monopol');
  schrift(svg, toX(Qw, Qmax) + 8, toY(Pw, Pmax) - 10, 'Wettbewerb');
  benenne(svg, d, 0.1, 'Nachfrage', Qmax, Pmax);

  setze('mo_jetzt', `Der Preis liegt ${fmt((1 / (1 - lerner) - 1) * 100)} % über den Grenzkosten, der Aufschlag macht ${fmt(lerner * 100)} % des Preises aus. ` +
    `Das Monopol produziert ${fmt((Qw - Qm) / Qw * 100)} % weniger als im Wettbewerb.`);
}

// ══ Bedienung ══
const MODELLE = { andnach: [drawAndNach, 'an'], elastizitaet: [drawElast, 'el'], steuer: [drawSteuer, 'st'], mindestlohn: [drawMindestlohn, 'ml'], monopol: [drawMonopol, 'mo'] };
let aktiv = 'andnach';
function zeichneModell(id, ansagen = false) {
  const [fn, kurz] = MODELLE[id];
  fn();
  zeichneAlleRegler(el('panel-' + id));
  if (ansagen) sage(el(kurz + '_jetzt').textContent);
}
const waehleReiter = richteReiterEin(el('modelle'), tab => {
  aktiv = tab.dataset.panel;
  zeichneModell(aktiv);
  history.replaceState(null, '', '#' + aktiv);
});
for (const id of Object.keys(MODELLE)) {
  el('panel-' + id).querySelectorAll('input').forEach(i => i.addEventListener('input', () => zeichneModell(id, true)));
}
function ausAdresse() {
  const id = location.hash.slice(1);
  if (Object.hasOwn(MODELLE, id)) waehleReiter(document.querySelector(`[data-panel="${id}"]`));
}
window.addEventListener('hashchange', ausAdresse);
zeichneModell(aktiv);
ausAdresse();

let breiteVorher = innerWidth;
window.addEventListener('resize', () => { if (innerWidth !== breiteVorher) { breiteVorher = innerWidth; zeichneModell(aktiv); } });
document.fonts?.ready.then(() => zeichneModell(aktiv));
