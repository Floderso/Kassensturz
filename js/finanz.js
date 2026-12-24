/* SPDX-License-Identifier: CC-BY-4.0
   Kassensturz · Finanztools: Fragen, Profil und drei Rechner */

// ══ Rechnen (unverändert übernommen) ══
const RENDITE_ANNAHMEN = { aktien: 7, anleihen: 2.5, tagesgeld: 3 };

function computeProfile(a) {
  let risk = 50;

  const ageScore =    { u25: 22, '25-35': 16, '36-50': 2, '51-65': -14, '65p': -22 };
  const horizScore =  { u1: -28, '1-5': -16, '5-15': 10, '15p': 26 };
  const crashScore =  { sell: -22, nervous: -8, calm: 10, buy: 22 };
  const incomeScore = { u1500: -6, '1500-2500': -2, '2500-4000': 4, '4000-7000': 8, '7000p': 12 };

  risk += ageScore[a.age]   || 0;
  risk += horizScore[a.horizon] || 0;
  risk += crashScore[a.crash]   || 0;
  risk += incomeScore[a.income] || 0;
  risk += ((3 - (a.security || 3)) * -7); // security=1 (sicher) → reduce risk; security=5 → add risk
  if (a.goal === 'notgroschen' || a.goal === 'kauf') risk -= 10;
  if (a.goal === 'rente' || a.goal === 'aufbau') risk += 8;

  risk = Math.max(5, Math.min(98, risk));

  // Asset allocation from risk score
  const stockPct = Math.round(risk * 0.85);
  const bondPct  = Math.round((100 - stockPct) * 0.55);
  const cashPct  = 100 - stockPct - bondPct;

  // Blended expected return
  // [ANNAHME] Nominale Renditeerwartungen p. a. je Anlageklasse — keine Prognose, ohne Quelle (F-059)
  const blendedRendite = (stockPct * RENDITE_ANNAHMEN.aktien + bondPct * RENDITE_ANNAHMEN.anleihen + cashPct * RENDITE_ANNAHMEN.tagesgeld) / 100;

  // Suggested monthly savings from saverate
  const saverateMap = { u100: 50, '100-300': 200, '300-1000': 500, '1000p': 1500 };
  const sparrate = saverateMap[a.saverate] || 200;

  const incomeMap = { u1500: 1200, '1500-2500': 2000, '2500-4000': 3200, '4000-7000': 5000, '7000p': 9000 };
  const nettoeinkommen = incomeMap[a.income] || 3000;

  const ageMap = { u25: 22, '25-35': 30, '36-50': 43, '51-65': 57, '65p': 68 };
  const alter = ageMap[a.age] || 35;

  const horizYears = { u1: 1, '1-5': 3, '5-15': 10, '15p': 25 };
  const jahre = horizYears[a.horizon] || 15;

  // Profile type
  let profileType, profileDesc;
  if      (risk < 20) { profileType = 'Sicherheitsparker';        profileDesc = 'Du bevorzugst maximale Sicherheit und kurze Horizonte.'; }
  else if (risk < 35) { profileType = 'Vorsichtiger Sparer';      profileDesc = 'Stabilität steht für dich im Vordergrund.'; }
  else if (risk < 50) { profileType = 'Ausgewogener Sparer';      profileDesc = 'Du suchst die Balance zwischen Sicherheit und Rendite.'; }
  else if (risk < 62) { profileType = 'Balancierter Aufbauer';    profileDesc = 'Du kannst mit moderaten Schwankungen gut umgehen.'; }
  else if (risk < 74) { profileType = 'Wachstumsorientierter';    profileDesc = 'Langfristige Rendite ist dir wichtiger als kurzfristige Sicherheit.'; }
  else if (risk < 85) { profileType = 'Langfristiger Aufbauer';   profileDesc = 'Du denkst in Jahrzehnten und nutzt den Zinseszins konsequent.'; }
  else                { profileType = 'Renditeoptimist';           profileDesc = 'Du akzeptierst hohe Schwankungen für maximale Rendite.'; }

  return { risk, stockPct, bondPct, cashPct, blendedRendite, profileType, profileDesc, sparrate, nettoeinkommen, alter, jahre };
}

// ── Rechenkonventionen der Finanztools (F-059) ──
// Jahresrendite → effektiver Monatszins; Einzahlungen jeweils am Monatsende (nachschüssig).
// Steuer beim Verkauf: Abgeltungsteuer + Soli auf den Gewinn nach Teilfreistellung (Aktienfonds 30 %,
// § 20 Abs. 1 InvStG) und Sparer-Pauschbetrag (§ 20 Abs. 9 EStG). Vereinfachung: keine Vorabpauschale,
// keine Kirchensteuer, Pauschbetrag nur einmal im Verkaufsjahr.
const SPARER_PAUSCHBETRAG = 1000, TEILFREISTELLUNG_AKTIEN = 0.30, SOLI_SATZ = 0.055;
function monatszins(jahresProzent) { return Math.pow(1 + jahresProzent / 100, 1 / 12) - 1; }
function steuerAufGewinn(gewinn, satzProzent, aktienfonds) {
  const stpfl = Math.max(0, gewinn * (aktienfonds ? 1 - TEILFREISTELLUNG_AKTIEN : 1) - SPARER_PAUSCHBETRAG);
  return stpfl * satzProzent / 100 * (1 + SOLI_SATZ);
}

function calcInvest(p) {
  const r = monatszins(p.rendite);
  let depot = p.startkapital;
  let einz  = p.startkapital;
  const years = [{ year: 0, depot, einz, real: depot }];

  for (let y = 1; y <= p.horizont; y++) {
    for (let m = 0; m < 12; m++) {
      depot = depot * (1 + r) + p.sparrate;
      einz += p.sparrate;
    }
    const real = depot / Math.pow(1 + p.inflation / 100, y);
    years.push({ year: y, depot, einz, real });
  }

  const renditeGewinn  = depot - einz;
  const steuerAbzug    = steuerAufGewinn(renditeGewinn, p.steuer, p.aktienfonds);
  const nachSteuer     = depot - steuerAbzug;
  const realEnd        = years[years.length - 1].real;

  // Tagesgeld comparison
  const tgR = monatszins(p.tagesgeld);
  let tgDepot = p.startkapital;
  for (let y = 0; y < p.horizont; y++)
    for (let m = 0; m < 12; m++) tgDepot = tgDepot * (1 + tgR) + p.sparrate;

  return { years, depot, nachSteuer, realEnd, einz, renditeGewinn, steuerAbzug, tgDepot };
}

function calcKredit(p) {
  // Sollzins p. a. / 12: übliche Konvention bei Annuitätendarlehen (der Effektivzins liegt leicht darüber)
  const r = p.zinssatz / 100 / 12;
  const n = p.laufzeit * 12;
  // Monthly mortgage payment (annuity)
  const monatRate = r > 0
    ? p.kreditsumme * r * Math.pow(1+r, n) / (Math.pow(1+r, n) - 1)
    : p.kreditsumme / n;

  const gesamtZahlung = monatRate * n;
  const zinsenGesamt  = gesamtZahlung - p.kreditsumme;

  // SCENARIO A: Sondertilgung. Nach vollständiger Tilgung fließen Rate und Zusatzbudget in dasselbe
  // Portfolio wie in B — beide Szenarien haben über die ganze Laufzeit denselben Mittelabfluss (F-032).
  const extraMonthly_A = p.budget / 12;
  const ri = monatszins(p.portfolio_rendite);
  let restschuld = p.kreditsumme;
  let gezahlteZinsen = 0;
  let yearsTilgung = 0;
  let portfolioA = 0, einzahlungA = 0;
  const verlauf_A = [{ year: 0, netto: 0 }];

  for (let y = 1; y <= p.laufzeit; y++) {
    for (let m = 0; m < 12; m++) {
      let frei = monatRate + extraMonthly_A;
      if (restschuld > 0) {
        const zinsAnteil = restschuld * r;
        const zahlung    = Math.min(restschuld + zinsAnteil, frei);
        gezahlteZinsen  += zinsAnteil;
        restschuld       = Math.max(0, restschuld + zinsAnteil - zahlung);
        frei            -= zahlung;
      }
      portfolioA = portfolioA * (1 + ri) + frei;
      einzahlungA += frei;
    }
    if (restschuld <= 0 && yearsTilgung === 0) yearsTilgung = y;
    // Vermögen = Immobilienwert (= Kreditsumme angenommen) − Restschuld + Portfolio nach Steuer. Gezahlte Zinsen
    // sind darin enthalten (weniger Geld im Portfolio); beide Szenarien haben denselben Mittelabfluss.
    const portfolioA_ns = portfolioA - steuerAufGewinn(portfolioA - einzahlungA, p.steuer, p.aktienfonds);
    verlauf_A.push({ year: y, netto: p.kreditsumme - restschuld + portfolioA_ns });
  }
  const zinsenSpartA  = zinsenGesamt - gezahlteZinsen;
  const portfolioA_NS = portfolioA - steuerAufGewinn(portfolioA - einzahlungA, p.steuer, p.aktienfonds);
  const nettoA        = p.kreditsumme - Math.max(0, restschuld) + portfolioA_NS;

  // SCENARIO B: Investieren (extra budget goes into portfolio)
  const extraMonthly_B = p.budget / 12;
  let portfolioB = 0;
  let restschuldB = p.kreditsumme;
  let zinsenB = 0;
  const verlauf_B = [{ year: 0, netto: 0 }];

  for (let y = 1; y <= p.laufzeit; y++) {
    for (let m = 0; m < 12; m++) {
      if (restschuldB > 0) {
        const zinsAnteil = restschuldB * r;
        const tilgung    = Math.min(restschuldB, monatRate - zinsAnteil);
        zinsenB         += zinsAnteil;
        restschuldB      = Math.max(0, restschuldB - tilgung);
      }
      portfolioB = portfolioB * (1 + ri) + extraMonthly_B;
    }
    const portfolioNachSteuer = portfolioB - steuerAufGewinn(portfolioB - p.budget * y, p.steuer, p.aktienfonds);
    verlauf_B.push({ year: y, netto: p.kreditsumme - Math.max(0, restschuldB) + portfolioNachSteuer });
  }

  const portfolioSteuer = steuerAufGewinn(portfolioB - p.budget * p.laufzeit, p.steuer, p.aktienfonds);
  const portfolioNS     = portfolioB - portfolioSteuer;
  const nettoB          = p.kreditsumme - Math.max(0, restschuldB) + portfolioNS;

  return { monatRate, zinsenGesamt, zinsenSpartA, nettoA, nettoB, portfolioNS, portfolioA_NS, verlauf_A, verlauf_B, yearsTilgung };
}

// Altersvorsorge (F-030, F-031): Wunschrente und gesetzliche Rente in heutiger Kaufkraft; die gesetzliche
// Rente wächst annahmegemäß mit der Inflation. Die Lücke wird bis Rentenbeginn inflationiert und über die
// gewählte Rentenphase als real konstante Monatsrente entnommen (Barwert mit realer Rendite, nachschüssig).
function calcRente(p) {
  const jahre = Math.max(1, p.rentenalter - p.alter);
  const pi = p.inflation / 100;
  const luecke = Math.max(0, p.wunschrente - p.gesrente);                 // heutige Kaufkraft
  const lueckeNominalStart = luecke * Math.pow(1 + pi, jahre);            // Euro bei Rentenbeginn

  // Rentenbarwertfaktor über die Rentenphase mit realem Monatszins
  const rReal = (1 + p.depot_rendite / 100) / (1 + pi) - 1;
  const iReal = Math.pow(1 + rReal, 1 / 12) - 1;
  const m = p.rentenphase * 12;
  const rbf = Math.abs(iReal) > 1e-12 ? (1 - Math.pow(1 + iReal, -m)) / iReal : m;
  const benoetigtesKapital = lueckeNominalStart * rbf;
  // Vergleichswert: feste Entnahmerate 4 % (Bengen 1994, US-Daten, 30 Jahre)
  const kapital4Prozent = lueckeNominalStart * 12 / 0.04;

  // Sparrate (nachschüssig, effektiver Monatszins), um das Kapital zu erreichen
  const r = monatszins(p.depot_rendite);
  const n = jahre * 12;
  const fv_factor = r > 0 ? (Math.pow(1 + r, n) - 1) / r : n;
  const fv_start  = p.depot_start * Math.pow(1 + r, n);
  const sparrateNötig = Math.max(0, (benoetigtesKapital - fv_start) / fv_factor);

  const verlauf = [{ year: 0, depot: p.depot_start }];
  let depot = p.depot_start;
  for (let y = 1; y <= jahre; y++) {
    for (let mo = 0; mo < 12; mo++) depot = depot * (1 + r) + sparrateNötig;
    verlauf.push({ year: y, depot });
  }

  // Nominaler Betrag bei Rentenbeginn, der der heutigen Wunschrente entspricht
  const wunschNominal = p.wunschrente * Math.pow(1 + pi, jahre);

  return { jahre, luecke, lueckeNominalStart, benoetigtesKapital, kapital4Prozent, sparrateNötig, verlauf, wunschNominal, rbf };
}

// ── localStorage: kann fehlen, werfen oder fremde Inhalte enthalten (F-060) ──
function lsGetJSON(key) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
function lsSetJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}
function gueltigesProfil(p) {
  if (!p || typeof p !== 'object') return null;
  const zahlen = ['risk', 'stockPct', 'bondPct', 'cashPct', 'blendedRendite', 'sparrate', 'nettoeinkommen', 'alter', 'jahre'];
  if (!zahlen.every(k => typeof p[k] === 'number' && Number.isFinite(p[k]))) return null;
  return typeof p.profileType === 'string' ? p : null;
}

// ══ Anzeige ══
const el = id => document.getElementById(id);
const wert = id => +el(id).value;
const setze = (id, text) => { el(id).textContent = text; };
const pz = (v, st = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st }) + ' %';

// Eingaben stehen genau da, Ergebnisse sinnvoll gerundet (keine Scheingenauigkeit)
function euro(v) {
  if (Math.abs(v) >= 1e6) return (v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' Mio. €';
  return Math.round(v).toLocaleString('de-DE') + ' €';
}
function rund(v) {
  const stufe = Math.abs(v) >= 1e5 ? 1000 : Math.abs(v) >= 1e4 ? 100 : Math.abs(v) >= 1000 ? 10 : 1;
  return euro(Math.round(v / stufe) * stufe);
}
const achseEuro = v => v >= 1e6 ? (v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' Mio.'
  : v >= 1000 ? (v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Tsd.' : v.toLocaleString('de-DE');

// Balkenliste: [Name, Betrag, vorn?, Zusatz hinter dem Betrag]
function balken(id, zeilen, zusatz = '') {
  const max = Math.max(1, ...zeilen.map(z => z[1]));
  el(id).innerHTML = zeilen.map(([name, v, vorn]) => `<li${vorn ? ' class="ist-vorn"' : ''}><span>${name}</span><b>${rund(v)}${zusatz}</b>
    <div class="spur"><div class="fuellung" style="--w:${Math.max(0, v / max * 100)}%"></div></div></li>`).join('');
}

RAND.L = 62;
const FLACH = { verhaeltnis: 0.5, hoechstens: 320 };
function jahresMarken(jahre) {
  const schritt = [1, 2, 5, 10].find(s => jahre / s <= (BREITE < 480 ? 5 : 8)) || 10;
  return Array.from({ length: Math.floor(jahre / schritt) + 1 }, (_, i) => i * schritt);
}

// ── Rechner 1: Investieren ──
function renderInvest() {
  const p = {
    startkapital: wert('startkapital'), sparrate: wert('sparrate'), rendite: wert('rendite'), horizont: wert('horizont'),
    steuer: wert('invest_steuer'), aktienfonds: el('invest_aktienfonds').checked, inflation: wert('inflation'), tagesgeld: wert('tagesgeld'),
  };
  setze('v_startkapital', euro(p.startkapital));
  setze('v_sparrate', euro(p.sparrate) + ' im Monat');
  setze('v_rendite', pz(p.rendite));
  setze('v_horizont', p.horizont === 1 ? '1 Jahr' : p.horizont + ' Jahre');
  setze('v_invest_steuer', p.steuer + ' % + Soli');
  setze('v_inflation', pz(p.inflation));
  setze('v_tagesgeld', pz(p.tagesgeld, 2));

  const r = calcInvest(p);
  const dauer = p.horizont === 1 ? 'einem Jahr' : p.horizont + ' Jahren';
  el('invest_satz').innerHTML = `Nach ${dauer} sind es <b>${rund(r.depot)}</b>. Davon hast du ${rund(r.einz)} eingezahlt, der Rest ist Ertrag.`;
  setze('kpi_endbetrag', rund(r.depot));
  setze('kpi_real', rund(r.realEnd));
  setze('kpi_zinsen', `${rund(r.renditeGewinn)} (${r.depot > 0 ? (r.renditeGewinn / r.depot * 100).toFixed(0) : 0} %)`);
  setze('kpi_steuer', rund(r.steuerAbzug));
  setze('kpi_nachsteuer', rund(r.nachSteuer));
  el('invest_regel').innerHTML = (p.rendite > 0
    ? `Teile 72 durch deine Rendite: Bei ${pz(p.rendite)} verdoppelt sich dein Kapital etwa alle <b>${(72 / p.rendite).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Jahre</b>.`
    : 'Ohne Rendite verdoppelt sich dein Kapital nie, es wächst nur durch deine Einzahlungen.');
  balken('invest-vergleich-bars', [['Depot', r.depot, true], ['Depot nach Steuer', r.nachSteuer], ['Tagesgeld, vor Steuer', r.tgDepot], ['Nur Einzahlungen', r.einz]]);

  const svg = neueFlaeche('invest-chart', FLACH);
  const J = p.horizont, max = Math.max(...r.years.map(d => d.depot), 1) * 1.08;
  const reihe = k => r.years.map(d => [d.year, d[k]]);
  achsen(svg, J, max, 'Jahre', 'Euro', { xMarken: jahresMarken(J), yText: achseEuro });
  flaeche(svg, 'himmel', [...reihe('depot'), ...reihe('einz').reverse()], J, max);
  flaeche(svg, 'hell', [[0, 0], ...reihe('einz'), [J, 0]], J, max);
  achsenkreuz(svg);
  linie(svg, 'strich', reihe('real'), J, max);
  linie(svg, 'voll', reihe('depot'), J, max);
  marke(svg, J, r.depot, J, max);
}

// ── Rechner 2: Kredit oder investieren ──
function renderKredit() {
  const p = {
    kreditsumme: wert('kreditsumme'), zinssatz: wert('kreditzins'), laufzeit: wert('laufzeit'), budget: wert('budget'),
    portfolio_rendite: wert('portfolio_rendite'), steuer: wert('kredit_steuer'), aktienfonds: el('kredit_aktienfonds').checked,
  };
  setze('v_kreditsumme', euro(p.kreditsumme));
  setze('v_kreditzins', pz(p.zinssatz, 2));
  setze('v_laufzeit', p.laufzeit + ' Jahre');
  setze('v_budget', euro(p.budget) + ' im Jahr');
  setze('v_portfolio_rendite', pz(p.portfolio_rendite));
  setze('v_kredit_steuer', p.steuer + ' % + Soli');

  const r = calcKredit(p);
  const diff = r.nettoB - r.nettoA, gleich = Math.abs(diff) < p.kreditsumme * 0.01;
  el('kredit_satz').innerHTML = gleich ? 'Beide Wege liegen am Ende <b>etwa gleichauf</b>.'
    : `<b>${diff > 0 ? 'Investieren' : 'Sondertilgen'}</b> liegt nach ${p.laufzeit} Jahren vorn, mit <b>${rund(Math.abs(diff))}</b> mehr Vermögen.`;
  balken('kredit-bars', [['Sondertilgen', r.nettoA, !gleich && diff < 0], ['Investieren', r.nettoB, !gleich && diff > 0]]);
  setze('kredit_rate', euro(r.monatRate) + ' im Monat');
  setze('kredit_gespart', rund(r.zinsenSpartA));
  setze('kredit_frei', r.yearsTilgung ? `nach ${r.yearsTilgung} Jahren` : `nach ${p.laufzeit} Jahren`);
  setze('kredit_depot_a', rund(r.portfolioA_NS));
  setze('kredit_depot_b', rund(r.portfolioNS));

  // Grobe Nettorendite für den Hinweis: Steuer auf den Gewinn nach Teilfreistellung (ohne Pauschbetrag)
  const netto = p.portfolio_rendite * (1 - p.steuer / 100 * (1 + SOLI_SATZ) * (p.aktienfonds ? 1 - TEILFREISTELLUNG_AKTIEN : 1));
  el('kredit_regel').innerHTML = netto > p.zinssatz
    ? `Deine Rendite nach Steuer (<b>${pz(netto)}</b>) ist höher als der Kreditzins (<b>${pz(p.zinssatz, 2)}</b>). Rein rechnerisch lohnt Investieren mehr. Aber die Rendite ist unsicher, der Zinsvorteil durch Tilgung ist garantiert.`
    : `Der Kreditzins (<b>${pz(p.zinssatz, 2)}</b>) ist mindestens so hoch wie deine Rendite nach Steuer (<b>${pz(netto)}</b>). Sondertilgen ist rechnerisch die bessere Wahl, und die Ersparnis ist sicher.`;

  const svg = neueFlaeche('kredit-chart', FLACH);
  const J = p.laufzeit, a = r.verlauf_A.map(d => [d.year, d.netto]), b = r.verlauf_B.map(d => [d.year, d.netto]);
  const max = Math.max(1, ...a.map(d => d[1]), ...b.map(d => d[1])) * 1.08;
  achsen(svg, J, max, 'Jahre', 'Euro', { xMarken: jahresMarken(J), yText: achseEuro });
  achsenkreuz(svg);
  linie(svg, 'schiene', b, J, max);
  linie(svg, 'voll', a, J, max);
}

// ── Rechner 3: Altersvorsorge ──
function renderRente() {
  const p = {
    alter: wert('alter'), rentenalter: wert('rentenalter'), depot_start: wert('depot_start'), wunschrente: wert('wunschrente'),
    gesrente: wert('gesrente'), depot_rendite: wert('depot_rendite'), inflation: wert('rente_inflation'), rentenphase: wert('rentenphase'),
  };
  // Das Rentenalter muss über dem heutigen Alter liegen
  if (p.rentenalter <= p.alter) { p.rentenalter = p.alter + 1; el('rentenalter').value = p.rentenalter; }
  setze('v_alter', p.alter + ' Jahre');
  setze('v_rentenalter', p.rentenalter + ' Jahre');
  setze('v_depot_start', euro(p.depot_start));
  setze('v_wunschrente', euro(p.wunschrente) + ' im Monat');
  setze('v_gesrente', euro(p.gesrente) + ' im Monat');
  setze('v_depot_rendite', pz(p.depot_rendite));
  setze('v_rente_inflation', pz(p.inflation));
  setze('v_rentenphase', p.rentenphase + ' Jahre');

  const r = calcRente(p);
  const jahre = r.jahre === 1 ? '1 Jahr' : r.jahre + ' Jahre';
  el('rente_satz').innerHTML = r.luecke <= 0
    ? `Keine Lücke: Die gesetzliche Rente deckt deinen Wunsch von <b>${euro(p.wunschrente)}</b> im Monat.`
    : r.sparrateNötig > 0
      ? `Dir fehlen ${euro(r.luecke)} im Monat. Um die Lücke zu schließen, legst du <b>${rund(r.sparrateNötig)} im Monat</b> zurück, ${jahre} lang.`
      : `Dir fehlen ${euro(r.luecke)} im Monat. Dein vorhandenes Depot reicht dafür schon aus.`;
  setze('kpi_luecke', euro(r.luecke) + ' im Monat');
  setze('kpi_kapital', rund(r.benoetigtesKapital));
  setze('kpi_sparrate', rund(r.sparrateNötig) + ' im Monat');
  setze('kpi_jahre', jahre);
  balken('rente-bars', [['Dein Wunsch', p.wunschrente, true], ['Gesetzliche Rente', p.gesrente], ['Private Vorsorge schließt die Lücke', Math.min(p.wunschrente, r.luecke)],
    [`Dein Wunsch in Euro von ${2026 + r.jahre}, mit Inflation`, r.wunschNominal]], ' im Monat');
  el('rente_regel').innerHTML = r.luecke <= 0
    ? 'Alle Beträge sind in heutiger Kaufkraft. Annahme: Die gesetzliche Rente steigt mit der Inflation.'
    : `Für ${euro(r.luecke)} im Monat in heutiger Kaufkraft (bei Rentenbeginn ${rund(r.lueckeNominalStart)}, danach mit der Inflation steigend) über ${p.rentenphase} Jahre brauchst du bei Rentenbeginn <b>${rund(r.benoetigtesKapital)}</b>. Zum Vergleich: Nach der 4-%-Regel (Bengen 1994, US-Daten, 30 Jahre Entnahme) wären es ${rund(r.kapital4Prozent)}. Annahme: Die gesetzliche Rente steigt mit der Inflation.`;

  const svg = neueFlaeche('rente-chart', FLACH);
  const J = r.jahre, d = r.verlauf.map(v => [v.year, v.depot]);
  const max = Math.max(1, ...d.map(v => v[1]), r.benoetigtesKapital) * 1.12;
  achsen(svg, J, max, 'Alter', 'Euro', { xMarken: jahresMarken(J), xText: v => String(p.alter + v), yText: achseEuro });
  flaeche(svg, 'himmel', [[0, 0], ...d, [J, 0]], J, max);
  achsenkreuz(svg);
  linie(svg, 'voll', d, J, max);
  if (r.benoetigtesKapital > 0) {
    linie(svg, 'strich', [[0, r.benoetigtesKapital], [J, r.benoetigtesKapital]], J, max);
    schrift(svg, RAND.L + 8, toY(r.benoetigtesKapital, max) + 18, `Ziel ${rund(r.benoetigtesKapital)}`);
  }
}

const RECHNER = { invest: renderInvest, kredit: renderKredit, rente: renderRente };
let aktiv = 'invest';
function zeichneRechner(id, ansagen = false) {
  RECHNER[id]();
  zeichneAlleRegler(el('tool-' + id));
  if (ansagen) sage(el(id + '_satz').textContent);
}
for (const id of Object.keys(RECHNER)) {
  el('tool-' + id).querySelectorAll('input').forEach(i => i.addEventListener('input', () => zeichneRechner(id, true)));
}
const waehleRechner = richteReiterEin(el('rechner-reiter'), tab => {
  aktiv = tab.dataset.rechner;
  zeichneRechner(aktiv);
  history.replaceState(null, '', '#' + aktiv);
});

// ══ Fragen ══
const FRAGEN = ['age', 'income', 'saverate', 'goal', 'horizon', 'crash', 'knowledge'];
const STABILITAET = ['', 'Sehr sicherheitsorientiert', 'Eher sicher', 'Ausgewogen', 'Eher renditestark', 'Renditeoptimiert'];
const answers = {};
let schritt = 1, weiterUhr;

function zeige(teil, fokus) {
  for (const t of ['fragen', 'profil', 'rechner']) el(t).hidden = t !== teil;
  if (!fokus) return;
  window.scrollTo(0, 0);
  fokus.focus({ preventScroll: true });
}
function zeigeFrage(n, fokus = true) {
  clearTimeout(weiterUhr);
  schritt = n;
  FRAGEN.forEach((_, i) => { el('frage-' + (i + 1)).hidden = i + 1 !== n; });
  setze('schritt-text', `Frage ${n} von ${FRAGEN.length}`);
  [...el('schritte').children].forEach((li, i) => li.classList.toggle('ist-voll', i < n));
  el('zurueck').hidden = n === 1;
  el('weiter').hidden = n !== 6;
  el('frage-fehlt').hidden = true;
  document.querySelectorAll('.antwort').forEach(b => b.setAttribute('aria-pressed', String(answers[b.dataset.key] === b.dataset.val)));
  zeige('fragen', fokus ? el('frage-' + n).querySelector('h2') : null);
}
document.querySelectorAll('.antwort').forEach(b => b.addEventListener('click', () => {
  answers[b.dataset.key] = b.dataset.val;
  b.parentElement.querySelectorAll('.antwort').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  el('frage-fehlt').hidden = true;
  if (schritt === 6) return;   // dort kommt noch der Regler, weiter geht es mit dem Knopf
  clearTimeout(weiterUhr);
  weiterUhr = setTimeout(() => schritt === FRAGEN.length ? beende() : zeigeFrage(schritt + 1), 280);
}));
el('security').addEventListener('input', e => {
  answers.security = +e.target.value;
  setze('v_security', STABILITAET[answers.security]);
  zeichneRegler(e.target);
});
el('zurueck').addEventListener('click', () => zeigeFrage(schritt - 1));
el('weiter').addEventListener('click', () => {
  if (answers.crash) zeigeFrage(7);
  else { el('frage-fehlt').hidden = false; el('frage-6').querySelector('.antwort').focus(); }
});
el('ohne-fragen').addEventListener('click', () => oeffneRechner(null));

function beende() {
  const p = computeProfile(answers);
  lsSetJSON('finanz_profile', p);
  lsSetJSON('finanz_answers', answers);
  setze('profil-name', 'Dein Profil: ' + p.profileType);
  setze('profil-text', p.profileDesc);
  const teile = [['Aktien und ETFs', p.stockPct, true], ['Anleihen', p.bondPct], ['Tagesgeld', p.cashPct]];
  el('profil-anteile').innerHTML = teile.map(([n, v, vorn]) => `<li${vorn ? ' class="ist-vorn"' : ''}><span>${n}</span><b>${v} %</b>
    <div class="spur"><div class="fuellung" style="--w:${v}%"></div></div></li>`).join('');
  setze('profil-annahmen', `Erwartete Rendite ${pz(p.blendedRendite)} im Jahr. Annahmen: Aktien ${RENDITE_ANNAHMEN.aktien} %, Anleihen ${pz(RENDITE_ANNAHMEN.anleihen)}, Tagesgeld ${RENDITE_ANNAHMEN.tagesgeld} %. Das ist keine Prognose.`);
  zeige('profil', el('profil-name'));
}

function uebernimm(p) {
  el('sparrate').value = p.sparrate;
  el('rendite').value = p.blendedRendite.toFixed(1);
  el('horizont').value = Math.min(40, Math.max(1, p.jahre));
  el('startkapital').value = 0;
  el('alter').value = p.alter;
  el('depot_rendite').value = p.blendedRendite.toFixed(1);
}
function oeffneRechner(p, fokus = true) {
  if (p) {
    uebernimm(p);
    el('profil-kurz').innerHTML = `Dein Profil: <b></b>, ${p.stockPct} % Aktien, ${p.bondPct} % Anleihen, ${p.cashPct} % Tagesgeld`;
    el('profil-kurz').querySelector('b').textContent = p.profileType;
  } else setze('profil-kurz', 'Die Regler stehen auf Beispielwerten. Sieben Fragen stellen sie auf dich ein.');
  setze('neu-fragen', p ? 'Fragen neu beantworten' : 'Fragen beantworten');
  zeige('rechner', fokus ? document.querySelector('#rechner-reiter [aria-selected="true"]') : null);
  zeichneRechner(aktiv);
}
const gespeichert = () => gueltigesProfil(lsGetJSON('finanz_profile'));
el('zu-rechnern').addEventListener('click', () => oeffneRechner(gespeichert() || computeProfile(answers)));
function vonVorn() {
  Object.keys(answers).forEach(k => delete answers[k]);
  el('security').value = 3;
  setze('v_security', STABILITAET[3]);
  zeichneRegler(el('security'));
  zeigeFrage(1);
}
el('neu-fragen').addEventListener('click', vonVorn);
el('nochmal').addEventListener('click', vonVorn);

// ══ Start ══
// Abgeltungsteuer aus der eigenen Reform, falls eine gespeichert ist und vom geltenden Recht abweicht
const reform = lsGetJSON('haushaltsspiel_params');
if (typeof reform?.abgeltung === 'number' && Number.isFinite(reform.abgeltung) && reform.abgeltung !== 25) {
  el('invest_steuer').value = reform.abgeltung;
  setze('reform-hinweis', `Die Abgeltungsteuer steht auf ${el('invest_steuer').value} %, wie in deiner Reform. Heute gelten 25 %.`);
  el('reform-hinweis').hidden = false;
}
setze('v_security', STABILITAET[3]);
zeichneRegler(el('security'));
function ausAdresse() {
  const id = location.hash.slice(1);
  if (!Object.hasOwn(RECHNER, id)) return false;
  waehleRechner(document.querySelector(`[data-rechner="${id}"]`));
  return true;
}
const direkt = ausAdresse();
if (direkt || gespeichert()) oeffneRechner(gespeichert(), false);
else zeigeFrage(1, false);
window.addEventListener('hashchange', () => { if (ausAdresse() && el('rechner').hidden) oeffneRechner(gespeichert(), false); });

let breiteVorher = innerWidth;
window.addEventListener('resize', () => { if (innerWidth !== breiteVorher && !el('rechner').hidden) { breiteVorher = innerWidth; zeichneRechner(aktiv); } });
document.fonts?.ready.then(() => { if (!el('rechner').hidden) zeichneRechner(aktiv); });
