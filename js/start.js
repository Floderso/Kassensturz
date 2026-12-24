// SPDX-License-Identifier: CC-BY-4.0
// Copyright 2025 Florian Aram Feuerriegel — kassensturz.org
// Startseite: Regler drehen, sehen wer gewinnt und wer verliert.

import { DEZILE, PRESETS } from './data.js';
import { berechne } from './rechner/berechne.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const LS_KEY = 'haushaltsspiel_params';

// ── Regler aus dem Markup ─────────────────────────────────────
const REGLER = $$('.regler').map(el => {
  const id = el.dataset.param;
  const input = document.getElementById(id);
  const art = input.type === 'checkbox' ? 'check' : 'range';
  return {
    id, el, input, art,
    zahl: $('.regler-zahl', el),
    alt: $('.regler-alt', el),
    fehler: $('.regler-fehler', el),
    gruppe: el.closest('.tafel').id.replace('tafel-', ''),
    label: $('label', el).textContent.trim(),
    einheit: input.dataset.einheit || '',
    nachkomma: +(input.dataset.nachkomma || 0),
    tastenschritt: +(input.dataset.tastenschritt || 0),
    min: +input.min, max: +input.max, step: +input.step || 1,
    start: art === 'check' ? input.defaultChecked : +input.defaultValue,
  };
});
const R = Object.fromEntries(REGLER.map(r => [r.id, r]));
const SQ = { ...Object.fromEntries(REGLER.map(r => [r.id, r.start])), ...PRESETS.status_quo };

const PAKET_NAMEN = Object.fromEntries($$('.paket').map(b => [b.dataset.paket, $('b', b).textContent]));
PAKET_NAMEN.status_quo = 'Status quo 2026';

const EINORDNUNG = [
  'ärmste 10 % der Haushalte', 'zweites Zehntel', 'drittes Zehntel', 'viertes Zehntel', 'fünftes Zehntel',
  'sechstes Zehntel', 'siebtes Zehntel', 'achtes Zehntel', 'neuntes Zehntel',
  'reichste 10 bis 5 %', 'reichste 5 bis 1 %', 'reichste 1 % der Haushalte',
];

// ── Zahlen auf Deutsch ────────────────────────────────────────
const nf = (x, dec = 0) => new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: dec, maximumFractionDigits: dec,
}).format(x).replace('-', '−');

function wertText(r, v) {
  if (r.art === 'check') return v ? 'an' : 'aus';
  if (r.id === 'startjahr') return String(v);
  return nf(v, r.nachkomma);
}
function wertMitEinheit(r, v) {
  if (r.id === 'bge' && v === 0) return 'aus';
  const t = wertText(r, v);
  return r.art === 'range' && r.einheit ? `${t} ${r.einheit}` : t;
}
const euroDelta = x => Math.abs(x) < 0.5 ? '±0 €' : `${x > 0 ? '+' : '−'}${nf(Math.abs(x))} €`;
const prozDelta = x => Math.abs(x) < 0.05 ? '±0 %' : `${x > 0 ? '+' : '−'}${nf(Math.abs(x), 1)} %`;
const mrd = x => `${x < 0 ? '−' : ''}${nf(Math.abs(x), 1)} Mrd. €`;
const gleich = (a, b) => typeof a === 'number' ? Math.abs(a - b) < 1e-9 : a === b;

// ── Rechnen ───────────────────────────────────────────────────
const rSQ = berechne(SQ);
const nettoSQ = rSQ.hh_delta.netto.map((n, i) => n - rSQ.hh_delta.delta[i]);

function rechne(params) {
  const r = berechne(params);
  const delta = r.hh_delta.delta;
  return {
    delta,
    netto: r.hh_delta.netto,
    prozent: delta.map((d, i) => 100 * d / nettoSQ[i]),
    saldo: r.saldo,
    saldoDelta: r.saldo - rSQ.saldo,
    bip: r.saldo_bip_pct,
  };
}

// ── Zustand ───────────────────────────────────────────────────
let p = { ...SQ };
let basis = 'status_quo';
let mass = 'euro';
let fassungA = null;
let offen = null;
let erg = rechne(p);

// Nimmt fremde Werte (Link, Speicher) nur an, wenn sie zu einem Regler passen.
// Der Bericht zählt, was übernommen und was dabei angepasst oder verworfen wurde.
function bereinige(obj, bericht = { genommen: 0, angepasst: 0 }) {
  const out = { ...SQ };
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const r of REGLER) {
    if (!Object.hasOwn(obj, r.id)) continue;
    const v = obj[r.id];
    if (r.art === 'check' && typeof v === 'boolean') { out[r.id] = v; bericht.genommen++; }
    else if (r.art === 'range' && typeof v === 'number' && Number.isFinite(v)) {
      out[r.id] = aufRaster(r, v);
      bericht.genommen++;
      if (v < r.min || v > r.max) bericht.angepasst++;
    } else bericht.angepasst++;
  }
  return out;
}
const abweichungen = params => REGLER.filter(r => !gleich(params[r.id], SQ[r.id]));

function paketVon(params) {
  for (const k of Object.keys(PRESETS)) {
    const voll = { ...SQ, ...PRESETS[k] };
    if (REGLER.every(r => gleich(voll[r.id], params[r.id]))) return k;
  }
  return null;
}
function nameVon(params, ausgang = basis) {
  const k = paketVon(params);
  if (k) return PAKET_NAMEN[k] || k;
  if (ausgang && ausgang !== 'status_quo' && PAKET_NAMEN[ausgang]) return `${PAKET_NAMEN[ausgang]}, angepasst`;
  return 'Deine Reform';
}

// ── Achse zeichnen ────────────────────────────────────────────
const LEITER = { euro: [250, 500, 1000, 1500, 2500, 5000, 10000, 25000, 50000, 100000], prozent: [1, 2, 5, 10, 20, 50, 100, 200] };
const zeilen = $$('.gruppe');
const achse = $('#achse');

function werte(e) { return mass === 'euro' ? e.delta : e.prozent; }
function massstab() {
  // Der Maßstab richtet sich nach den unteren 90 % der Haushalte (D1 bis D9).
  // Die reichsten Gruppen dürfen darüber hinausragen und bekommen ein Bruchzeichen.
  const kandidaten = [...werte(erg).slice(0, 9)];
  if (fassungA) kandidaten.push(...werte(fassungA.erg).slice(0, 9));
  const groesst = Math.max(0, ...kandidaten.map(Math.abs));
  const leiter = LEITER[mass];
  return leiter.find(s => s >= groesst * 1.02) ?? leiter[leiter.length - 1];
}
const fmtMass = v => mass === 'euro' ? euroDelta(v) : prozDelta(v);

function zeichneAchse() {
  const s = massstab();
  const w = werte(erg);
  const wa = fassungA ? werte(fassungA.erg) : null;
  zeilen.forEach((li, i) => {
    const v = w[i];
    const balken = $('.balken', li);
    const anteil = Math.min(Math.abs(v) / s, 1);
    balken.className = 'balken ' + (v < 0 ? 'minus' : 'plus');
    balken.style.setProperty('--w', Math.abs(v) < (mass === 'euro' ? 0.5 : 0.05) ? 0 : anteil.toFixed(4));
    li.classList.toggle('bricht-plus', v > 0 && Math.abs(v) > s);
    li.classList.toggle('bricht-minus', v < 0 && Math.abs(v) > s);
    const betrag = $('.gruppe-betrag', li);
    betrag.textContent = fmtMass(v);
    const null_ = Math.abs(v) < (mass === 'euro' ? 0.5 : 0.05);
    betrag.className = 'gruppe-betrag ' + (null_ ? 'ist-null' : v > 0 ? 'ist-plus' : 'ist-minus');
    const geist = $('.geist', li);
    if (wa) {
      geist.hidden = false;
      geist.className = 'geist ' + (wa[i] < 0 ? 'minus' : 'plus');
      geist.style.setProperty('--w', Math.min(Math.abs(wa[i]) / s, 1).toFixed(4));
    } else geist.hidden = true;
    if (offen === i) zeichneSteckbrief(li, i);
  });
  $('#skala-min').textContent = fmtMass(-s);
  $('#skala-max').textContent = fmtMass(s);
  $('#unterzeile').textContent = mass === 'euro'
    ? 'Netto mehr oder weniger pro Haushalt und Jahr'
    : 'Änderung in Prozent des heutigen Nettos, pro Haushalt';
  $('#legende-geist').hidden = !fassungA;
  achse.classList.toggle('hat-fokus', offen !== null);
}

function zeichneSteckbrief(li, i) {
  const d = DEZILE[i];
  const box = $('.steckbrief', li);
  const zeilenA = fassungA
    ? `<dt>Fassung A</dt><dd>${euroDelta(fassungA.erg.delta[i])} (${prozDelta(fassungA.erg.prozent[i])})</dd>` : '';
  box.innerHTML = `<dl>
    <dt>Wer ist das?</dt><dd>${EINORDNUNG[i]}</dd>
    <dt>Haushalte in dieser Gruppe</dt><dd>${nf(d.anzahl, 2).replace(/,?0+$/, '')} Mio.</dd>
    <dt>Typisches Bruttoeinkommen</dt><dd>${nf(d.brutto)} € im Jahr</dd>
    <dt>Netto heute</dt><dd>${nf(nettoSQ[i])} €</dd>
    <dt>Netto mit ${nameVon(p) === 'Status quo 2026' ? 'Status quo' : 'dieser Reform'}</dt><dd>${nf(erg.netto[i])} €</dd>
    <dt class="summe">Unterschied</dt><dd class="summe">${euroDelta(erg.delta[i])} (${prozDelta(erg.prozent[i])})</dd>
    ${zeilenA}
  </dl>`;
}

// ── Band, Status, Regler ──────────────────────────────────────
function zeichneKasse() {
  $('#kasse-zahl').textContent = mrd(erg.saldo);
  const quote = `${erg.bip < 0 ? 'Defizit' : 'Überschuss'} ${nf(Math.abs(erg.bip), 2)} % des BIP`;
  const z = $('#kasse-zeile');
  if (Math.abs(erg.saldoDelta) < 0.05) z.textContent = `So steht es heute · ${quote}`;
  else z.innerHTML = `<b>${nf(Math.abs(erg.saldoDelta), 1)} Mrd. € ${erg.saldoDelta < 0 ? 'weniger' : 'mehr'}</b> als heute · ${quote}`;
}

function zeichneStatus() {
  const geaendert = abweichungen(p);
  const n = geaendert.length;
  $('#status-leer').hidden = n > 0;
  $('#status-geaendert').hidden = n === 0;
  $('#status-name').textContent = nameVon(p);
  $('#status-zahl').textContent = n === 1 ? '1 Änderung' : `${n} Änderungen`;
  $('#griff-zahl').innerHTML = n === 0 ? 'nichts geändert' : `<span class="zahl-marke">${n}</span> geändert`;
  const genau = paketVon(p);
  $$('.paket').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.paket === genau)));
  const proGruppe = {};
  for (const r of geaendert) proGruppe[r.gruppe] = (proGruppe[r.gruppe] || 0) + 1;
  $$('.reiter [role="tab"]').forEach(tab => {
    const marke = $('.zahl-marke', tab);
    if (!marke) return;
    const g = tab.id.replace('tab-', '');
    marke.hidden = !proGruppe[g];
    marke.textContent = proGruppe[g] || '';
    tab.setAttribute('aria-label', `${$('span', tab).textContent}${proGruppe[g] ? `, ${proGruppe[g]} geändert` : ''}`);
  });
}

function zeichneRegler(nurZahlFuer = null) {
  for (const r of REGLER) {
    const v = p[r.id];
    if (r.art === 'check') r.input.checked = v;
    else {
      if (+r.input.value !== v) r.input.value = v;
      r.input.style.setProperty('--anteil', `${((v - r.min) / (r.max - r.min)) * 100}%`);
      r.input.setAttribute('aria-valuetext', wertMitEinheit(r, v));
      if (r.zahl !== document.activeElement || nurZahlFuer === r.id) r.zahl.value = wertText(r, v);
    }
    const anders = !gleich(v, SQ[r.id]);
    r.el.classList.toggle('ist-geaendert', anders);
    r.alt.hidden = !anders;
    if (anders) {
      r.alt.textContent = wertMitEinheit(r, SQ[r.id]);
      r.alt.setAttribute('aria-label', `${r.label} zurücksetzen auf ${wertMitEinheit(r, SQ[r.id])}`);
      r.alt.title = 'Zurück auf den Status quo 2026';
    }
  }
  R.abgeltung.el.classList.toggle('ist-aus', p.synthetisch);
  R.gewst.el.classList.toggle('ist-aus', p.gewst_aus);
}

function zeichneVergleich() {
  $('#vergleich-aus').hidden = !!fassungA;
  $('#vergleich-an').hidden = !fassungA;
  if (!fassungA) return;
  $('#a-name').textContent = fassungA.name;
  $('#a-kasse').textContent = mrd(fassungA.erg.saldo);
  $('#b-name').textContent = nameVon(p);
  $('#b-kasse').textContent = mrd(erg.saldo);
}

let rafId = 0;
function zeichne() {
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    erg = rechne(p);
    zeichneKasse();
    zeichneStatus();
    zeichneRegler();
    zeichneAchse();
    zeichneVergleich();
    merkeSpaeter();
    ansageSpaeter();
  });
}

// ── Link, Speicher, Ansage ────────────────────────────────────
function diff(params) {
  const d = {};
  for (const r of abweichungen(params)) d[r.id] = params[r.id];
  return d;
}
function linkFuer(params) {
  const d = diff(params);
  const hash = Object.keys(d).length ? '#' + btoa(JSON.stringify(d)) : '';
  return location.origin + location.pathname + hash;
}
let merkTimer = 0;
function merkeSpaeter() {
  clearTimeout(merkTimer);
  merkTimer = setTimeout(() => {
    const d = diff(p);
    const hash = Object.keys(d).length ? '#' + btoa(JSON.stringify(d)) : '';
    const such = location.search.replace(/([?&])preset=[^&]*&?/, '$1').replace(/[?&]$/, '');
    history.replaceState(null, '', location.pathname + such + hash);
    try { localStorage.setItem(LS_KEY, JSON.stringify(p)); } catch { /* ohne Speicher geht es auch */ }
  }, 300);
}
let ansageTimer = 0;
let erstesZeichnen = true;
function ansageSpaeter() {
  if (erstesZeichnen) { erstesZeichnen = false; return; }
  clearTimeout(ansageTimer);
  ansageTimer = setTimeout(() => {
    const w = werte(erg);
    const plus = w.filter(v => v > (mass === 'euro' ? 0.5 : 0.05)).length;
    const minus = w.filter(v => v < -(mass === 'euro' ? 0.5 : 0.05)).length;
    const kasse = Math.abs(erg.saldoDelta) < 0.05 ? 'Staatskasse unverändert'
      : `Staatskasse ${nf(Math.abs(erg.saldoDelta), 1)} Milliarden ${erg.saldoDelta < 0 ? 'weniger' : 'mehr'} als heute`;
    sage(`${kasse}. ${plus} von 12 Gruppen gewinnen, ${minus} verlieren.`);
  }, 900);
}
function sage(text) {
  const a = $('#ansage');
  a.textContent = '';
  setTimeout(() => { a.textContent = text; }, 30);
}

// ── Eingaben ──────────────────────────────────────────────────
function setze(id, v) {
  p = { ...p, [id]: v };
  zeigeHinweis('');
  zeichne();
}
function aufRaster(r, v) {
  const n = Math.round((v - r.min) / r.step);
  const dez = (String(r.step).split('.')[1] || '').length;
  return +Math.min(r.max, Math.max(r.min, r.min + n * r.step)).toFixed(dez);
}

// Liest deutsche Schreibweise (14.000 / 14,5) und Dezimalpunkt (14.5), mit oder ohne Einheit.
// Alles andere ist keine Zahl: „12abc“ wird nicht stillschweigend zu 12.
function leseZahl(r, text) {
  const t = text.replace(/\s/g, '').replace(/[−–]/g, '-').replace(/(mrd\.?)?(€|%|euro)?(\/(monat|t))?$/i, '');
  const alsPunkt = () => +t.replace(',', '.');
  if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) {
    const tausender = +t.replace(/\./g, '').replace(',', '.');
    return tausender > r.max && !t.includes(',') && +t <= r.max ? +t : tausender;
  }
  if (r.nachkomma === 0 && /^[+-]?\d{1,3}(,\d{3})+$/.test(t)) return +t.replace(/,/g, '');
  if (/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(t)) return alsPunkt();
  return NaN;
}
function zeigeFehler(r, text, ungueltig = false) {
  r.fehler.textContent = text;
  r.fehler.hidden = false;
  r.zahl.setAttribute('aria-describedby', `f_${r.id} h_${r.id}`);
  if (ungueltig) r.zahl.setAttribute('aria-invalid', 'true');
  else r.zahl.removeAttribute('aria-invalid');
  sage(`${r.label}: ${text}`);
}
function loescheFehler(r) {
  if (!r.fehler || r.fehler.hidden) return;
  r.fehler.hidden = true;
  r.zahl.removeAttribute('aria-invalid');
  r.zahl.setAttribute('aria-describedby', `h_${r.id}`);
}
// Wenn sich alles auf einmal ändert (Paket, Zurücksetzen, Link), sind alte Meldungen überholt.
function raeumeAuf() {
  REGLER.forEach(loescheFehler);
  zeigeHinweis('');
}

for (const r of REGLER) {
  if (r.art === 'check') {
    r.input.addEventListener('change', () => setze(r.id, r.input.checked));
  } else {
    r.input.addEventListener('input', () => {
      const v = +r.input.value;
      r.zahl.value = wertText(r, v);
      loescheFehler(r);
      setze(r.id, v);
    });
    if (r.tastenschritt) {
      r.input.addEventListener('keydown', e => {
        const schritte = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
        if (!schritte || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        loescheFehler(r);
        setze(r.id, aufRaster(r, p[r.id] + schritte * r.tastenschritt));
      });
    }
    const uebernimm = () => {
      const ungueltig = r.zahl.getAttribute('aria-invalid') === 'true';
      // Enter und Verlassen melden dieselbe Eingabe zweimal: beim zweiten Mal nichts tun.
      if (!ungueltig && r.zahl.value === wertText(r, p[r.id])) return;
      const v = leseZahl(r, r.zahl.value);
      if (!Number.isFinite(v)) {
        zeigeFehler(r, `Bitte eine Zahl eingeben. Es gilt weiter ${wertMitEinheit(r, p[r.id])}.`, true);
        return;
      }
      const passend = aufRaster(r, v);
      if (v < r.min || v > r.max) zeigeFehler(r, `Möglich sind ${wertMitEinheit(r, r.min)} bis ${wertMitEinheit(r, r.max)}. Eingestellt: ${wertMitEinheit(r, passend)}.`);
      else if (!gleich(passend, v)) zeigeFehler(r, `Gerundet auf ${wertMitEinheit(r, passend)}, feiner lässt sich das hier nicht einstellen.`);
      else loescheFehler(r);
      r.zahl.value = wertText(r, passend);
      setze(r.id, passend);
    };
    r.zahl.addEventListener('change', uebernimm);
    r.zahl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); uebernimm(); } });
    r.zahl.addEventListener('focus', () => r.zahl.select());
  }
  r.alt.addEventListener('click', () => {
    loescheFehler(r);
    setze(r.id, SQ[r.id]);
    sage(`${r.label} zurückgesetzt auf ${wertMitEinheit(r, SQ[r.id])}.`);
    r.input.focus();
  });
}

function ladePaket(k) {
  raeumeAuf();
  p = bereinige({ ...SQ, ...PRESETS[k] });
  basis = k;
  zeichne();
  sage(`${PAKET_NAMEN[k]} geladen.`);
}
$$('[data-paket]').forEach(b => b.addEventListener('click', () => ladePaket(b.dataset.paket)));
$('#zuruecksetzen').addEventListener('click', () => {
  raeumeAuf();
  p = { ...SQ };
  basis = 'status_quo';
  zeichne();
  sage('Alles auf den Status quo 2026 zurückgesetzt.');
  // Der Knopf verschwindet gleich: Fokus an eine Stelle geben, die bleibt.
  requestAnimationFrame(() => {
    const ziel = [$('#zu-paketen'), griff].find(el => el.offsetParent);
    ziel?.focus({ preventScroll: true });
  });
});

// Euro / Prozent
const massKnoepfe = $$('.umschalter [role="radio"]');
function setzeMass(m, fokus = false) {
  mass = m;
  massKnoepfe.forEach(b => {
    const an = b.dataset.mass === m;
    b.setAttribute('aria-checked', String(an));
    b.tabIndex = an ? 0 : -1;
    if (an && fokus) b.focus();
  });
  zeichneAchse();
}
massKnoepfe.forEach(b => {
  b.addEventListener('click', () => setzeMass(b.dataset.mass));
  b.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    setzeMass(mass === 'euro' ? 'prozent' : 'euro', true);
  });
});

// Gruppe antippen: Steckbrief
zeilen.forEach((li, i) => {
  $('.gruppe-knopf', li).addEventListener('click', () => {
    const war = offen;
    if (war !== null) {
      zeilen[war].classList.remove('ist-offen');
      $('.gruppe-knopf', zeilen[war]).setAttribute('aria-expanded', 'false');
      $('.steckbrief', zeilen[war]).hidden = true;
    }
    offen = war === i ? null : i;
    if (offen !== null) {
      li.classList.add('ist-offen');
      $('.gruppe-knopf', li).setAttribute('aria-expanded', 'true');
      zeichneSteckbrief(li, i);
      $('.steckbrief', li).hidden = false;
    }
    achse.classList.toggle('hat-fokus', offen !== null);
  });
});

// ── Schublade und Reiter ──────────────────────────────────────
const schublade = $('#schublade');
const griff = $('#griff');
const breit = matchMedia('(min-width: 760px)');
function setzeSchublade(auf) {
  const war = schublade.dataset.offen === 'true';
  schublade.dataset.offen = String(auf);
  griff.setAttribute('aria-expanded', String(auf));
  document.body.dataset.lade = auf ? 'offen' : 'zu';
  // Am Handy: beim Öffnen die Achse unter das Band schieben, damit die Wirkung sichtbar bleibt.
  if (auf && !war && !breit.matches) {
    requestAnimationFrame(() => {
      const band = $('.band').offsetHeight;
      const ziel = achse.getBoundingClientRect().top + scrollY - band - 4;
      if (Math.abs(scrollY - ziel) > 8) scrollTo({ top: ziel, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }
}
griff.addEventListener('click', () => setzeSchublade(schublade.dataset.offen !== 'true'));
// Band- und Schubladenhöhe messen, damit nichts unter ihnen verschwindet.
const wurzel = document.documentElement.style;
const hoehen = new ResizeObserver(() => {
  wurzel.setProperty('--band-h', $('.band').offsetHeight + 'px');
  wurzel.setProperty('--lade-ist', (breit.matches ? 0 : schublade.offsetHeight) + 'px');
  if (!breit.matches && schublade.dataset.offen !== 'true') wurzel.setProperty('--lade-h', schublade.offsetHeight + 'px');
});
[$('.band'), schublade, document.body].forEach(el => hoehen.observe(el));
schublade.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !breit.matches && schublade.dataset.offen === 'true') {
    setzeSchublade(false);
    griff.focus();
  }
});

const tabs = $$('.reiter [role="tab"]');
const ganzBreit = matchMedia('(min-width: 1180px)');
$('#zu-paketen').addEventListener('click', () => {
  if (ganzBreit.matches) { $('#pakete-rechts .paket')?.focus(); return; }
  waehleReiter($('#tab-pakete'), true);
  if (!breit.matches) setzeSchublade(true);
});
function waehleReiter(tab, fokus = false) {
  tabs.forEach(t => {
    const an = t === tab;
    t.setAttribute('aria-selected', String(an));
    t.tabIndex = an ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !an;
  });
  if (fokus) tab.focus();
  tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('#tafeln').scrollTop = 0;
}
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    waehleReiter(tab);
    if (!breit.matches) setzeSchublade(true);
  });
  tab.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // Der Reiter „Pakete“ ist auf breiten Bildschirmen ausgeblendet, darum nur sichtbare zählen.
    const da = tabs.filter(t => t.offsetParent);
    const i = da.indexOf(tab);
    const ziel = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: da.length - 1 }[e.key];
    if (ziel === undefined) return;
    e.preventDefault();
    waehleReiter(da[(ziel + da.length) % da.length], true);
  });
});
ganzBreit.addEventListener('change', () => {
  if (ganzBreit.matches && $('#tab-pakete').getAttribute('aria-selected') === 'true') waehleReiter($('#tab-est'));
});

// ── Vergleich A/B ─────────────────────────────────────────────
function halteA() {
  fassungA = { p: { ...p }, name: nameVon(p), basis, erg: rechne(p) };
  zeichne();
  sage(`${fassungA.name} als Fassung A festgehalten.`);
}
$('#a-merken').addEventListener('click', () => { halteA(); $('#a-weg').focus(); });
$('#a-neu').addEventListener('click', halteA);
$('#a-laden').addEventListener('click', () => {
  raeumeAuf();
  p = { ...fassungA.p };
  basis = fassungA.basis;
  zeichne();
  sage(`Zurück bei Fassung A: ${fassungA.name}.`);
});
$('#a-weg').addEventListener('click', () => {
  fassungA = null;
  zeichne();
  $('#a-merken').focus();
  sage('Vergleich beendet.');
});

// ── Teilen: Bild und Link ─────────────────────────────────────
const FARBE = { himmel: '#7CC0EA', tinte: '#0F2C45', tinte2: '#3D5870', gewinn: '#1F7A4A', verlust: '#A85200', verlustFlaeche: '#D9741C', silber: '#C5CCD3' };
const SCHRIFT = '"Hanken Grotesk", system-ui, sans-serif';

async function zeichneBild() {
  try { await Promise.all([document.fonts.load(`800 40px ${SCHRIFT}`), document.fonts.load(`400 26px ${SCHRIFT}`)]); } catch { /* Systemschrift */ }
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = FARBE.himmel; g.fillRect(0, 0, W, 330);
  g.fillStyle = FARBE.tinte;
  g.textBaseline = 'alphabetic';
  g.font = `800 40px ${SCHRIFT}`; g.fillText('Kassensturz', 64, 92);
  const name = nameVon(p);
  g.font = `800 60px ${SCHRIFT}`; g.fillText(kuerze(g, name, W - 128), 64, 186);
  g.font = `600 30px ${SCHRIFT}`;
  const kasseText = Math.abs(erg.saldoDelta) < 0.05
    ? `Staatskasse 2026: ${mrd(erg.saldo)}`
    : `Staatskasse 2026: ${mrd(erg.saldo)}, ${nf(Math.abs(erg.saldoDelta), 1)} Mrd. € ${erg.saldoDelta < 0 ? 'weniger' : 'mehr'} als heute`;
  g.fillText(kuerze(g, kasseText, W - 128), 64, 270);

  g.font = `800 42px ${SCHRIFT}`; g.fillText('Wer gewinnt, wer verliert', 64, 410);
  g.fillStyle = FARBE.tinte2; g.font = `400 26px ${SCHRIFT}`;
  g.fillText('Netto mehr oder weniger pro Haushalt und Jahr', 64, 452);

  const s = (() => { const merk = mass; mass = 'euro'; const x = massstab(); mass = merk; return x; })();
  const top = 500, hoehe = 58, mitte = 600, halb = 250, balkenH = 24;
  const muster = (() => {
    const m = document.createElement('canvas'); m.width = 10; m.height = 10;
    const mg = m.getContext('2d'); mg.strokeStyle = FARBE.verlustFlaeche; mg.lineWidth = 3;
    mg.beginPath(); mg.moveTo(-2, 12); mg.lineTo(12, -2); mg.moveTo(8, 12); mg.lineTo(12, 8); mg.moveTo(-2, 2); mg.lineTo(2, -2); mg.stroke();
    return g.createPattern(m, 'repeat');
  })();
  const namen = zeilen.map(li => $('.gruppe-name', li).textContent);
  erg.delta.forEach((v, i) => {
    const y = top + i * hoehe;
    g.fillStyle = FARBE.tinte; g.font = `400 28px ${SCHRIFT}`;
    g.textAlign = 'left'; g.fillText(namen[i], 64, y + 34);
    const laenge = Math.min(Math.abs(v) / s, 1) * halb;
    if (Math.abs(v) >= 0.5) {
      if (v > 0) { g.fillStyle = FARBE.gewinn; g.fillRect(mitte + 2, y + 16, laenge, balkenH); }
      else {
        g.fillStyle = muster; g.fillRect(mitte - 2 - laenge, y + 16, laenge, balkenH);
        g.strokeStyle = FARBE.verlust; g.lineWidth = 3; g.strokeRect(mitte - 2 - laenge + 1.5, y + 17.5, laenge - 3, balkenH - 3);
      }
      if (Math.abs(v) > s) {
        g.fillStyle = '#fff';
        const bx = v > 0 ? mitte + 2 + laenge * 0.9 : mitte - 2 - laenge * 0.9;
        g.beginPath(); g.moveTo(bx - 4, y + 44); g.lineTo(bx + 4, y + 44); g.lineTo(bx + 12, y + 12); g.lineTo(bx + 4, y + 12); g.closePath(); g.fill();
      }
    }
    g.textAlign = 'right'; g.font = `700 28px ${SCHRIFT}`;
    g.fillStyle = Math.abs(v) < 0.5 ? FARBE.tinte2 : v > 0 ? FARBE.gewinn : FARBE.verlust;
    g.fillText(euroDelta(v), W - 64, y + 34);
  });
  g.fillStyle = FARBE.tinte; g.fillRect(mitte - 1.5, top - 10, 3, hoehe * 12 + 10);
  g.textAlign = 'left'; g.fillStyle = FARBE.tinte2; g.font = `400 24px ${SCHRIFT}`;
  g.fillText(`Skala: ${euroDelta(-s)} bis ${euroDelta(s)}`, 64, top + hoehe * 12 + 36);
  g.fillStyle = FARBE.tinte; g.fillRect(64, H - 96, W - 128, 3);
  g.font = `800 28px ${SCHRIFT}`; g.fillText('kassensturz.org', 64, H - 48);
  g.textAlign = 'right'; g.font = `400 24px ${SCHRIFT}`; g.fillStyle = FARBE.tinte2;
  g.fillText('Modellrechnung, Vergleich mit Status quo 2026', W - 64, H - 48);
  return new Promise(res => c.toBlob(res, 'image/png'));
}
function kuerze(g, text, breite) {
  if (g.measureText(text).width <= breite) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + '…').width > breite) t = t.slice(0, -1);
  return t + '…';
}

const feld = $('#teilen-feld');
const kannPopover = typeof feld.showPopover === 'function';
if (!kannPopover) feld.hidden = true;
let bildDaten = '';
const alsDaten = blob => new Promise(fertig => {
  const leser = new FileReader();
  leser.onload = () => fertig(leser.result);
  leser.onerror = () => fertig('');
  leser.readAsDataURL(blob);
});
function zeigeFeld(auf) {
  if (kannPopover) { if (auf) feld.showPopover({ source: $('#teilen') }); else feld.hidePopover(); }
  else feld.hidden = !auf;
}
if (kannPopover) {
  // Zurück zum Teilen-Knopf, außer der Fokus ist schon woanders (Klick daneben, weiter mit Tab).
  feld.addEventListener('toggle', e => {
    const da = document.activeElement;
    if (e.newState === 'closed' && (!da || da === document.body || feld.contains(da))) $('#teilen').focus();
  });
  feld.addEventListener('focusout', e => {
    if (e.relatedTarget && !feld.contains(e.relatedTarget) && feld.matches(':popover-open')) feld.hidePopover();
  });
}

// Kein „disabled“ während das Bild entsteht: sonst verliert die Tastatur den Fokus.
let bildEntsteht = false;
$('#teilen').addEventListener('click', async () => {
  if (bildEntsteht) return;
  bildEntsteht = true;
  try {
    const name = nameVon(p);
    const url = linkFuer(p);
    const blob = await zeichneBild();
    const datei = blob && new File([blob], 'kassensturz.png', { type: 'image/png' });
    const text = `${name}: Wer gewinnt, wer verliert? ${url}`;
    if (datei && navigator.canShare && navigator.canShare({ files: [datei] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [datei], title: 'Kassensturz', text }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    // data: statt blob:, weil die Sicherheitsregeln der Seite nur Bilder von hier und data: erlauben.
    bildDaten = blob ? await alsDaten(blob) : '';
    let img = $('#teilen-bild');
    if (!img) { img = document.createElement('img'); img.id = 'teilen-bild'; $('#teilen-vorschau').append(img); }
    img.src = bildDaten;
    img.alt = `Vorschau des Bildes: ${name}, wer gewinnt und wer verliert`;
    img.hidden = !bildDaten;
    $('#bild-laden').href = bildDaten || '#';
    $('#bild-laden').hidden = !bildDaten;
    $('#teilen-link').value = url;
    $('#teilen-meldung').textContent = '';
    zeigeFeld(true);
    $('#link-kopieren').focus();
  } finally {
    bildEntsteht = false;
  }
});
$('#link-kopieren').addEventListener('click', async () => {
  const eingabe = $('#teilen-link');
  try { await navigator.clipboard.writeText(eingabe.value); $('#teilen-meldung').textContent = 'Link kopiert.'; }
  catch { eingabe.select(); $('#teilen-meldung').textContent = 'Link markiert: jetzt mit Strg+C oder ⌘+C kopieren.'; }
});
$('#teilen-zu').addEventListener('click', () => { zeigeFeld(false); $('#teilen').focus(); });

// ── Start und Links ───────────────────────────────────────────
function zeigeHinweis(text) {
  const h = $('#hinweis');
  if (h.textContent === text) return;
  h.textContent = text;
  h.hidden = !text;
}
// Hängt ein Chat-Programm Zeichen an den Link oder kodiert „=“ um, ist er trotzdem lesbar.
function leseLink(hash) {
  let roh = hash.slice(1);
  try { roh = decodeURIComponent(roh); } catch { /* so lassen */ }
  const obj = JSON.parse(atob(roh.replace(/[^A-Za-z0-9+/=][\s\S]*$/, '')));
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('kein Reformlink');
  const bericht = { genommen: 0, angepasst: 0 };
  const werteAusLink = bereinige(obj, bericht);
  if (Object.keys(obj).length && !bericht.genommen) throw new Error('keine passenden Werte');
  return { werteAusLink, angepasst: bericht.angepasst > 0 };
}
const istSprungziel = hash => hash.length > 1 && !!document.getElementById(hash.slice(1));

function ladeAusLink() {
  try {
    const { werteAusLink, angepasst } = leseLink(location.hash);
    p = werteAusLink;
    basis = paketVon(p) || 'status_quo';
    return angepasst ? 'Einzelne Werte in diesem Link waren nicht möglich und wurden angepasst.' : '';
  } catch {
    p = { ...SQ };
    basis = 'status_quo';
    history.replaceState(null, '', location.pathname + location.search);
    return 'Dieser Link ist unvollständig oder beschädigt. Du siehst darum den Status quo 2026.';
  }
}
function meldeHinweis(text) {
  zeigeHinweis(text);
  if (text) setTimeout(() => sage(text), 300);
}

function start() {
  const such = new URLSearchParams(location.search).get('preset');
  let hinweis = '';
  if (such && Object.hasOwn(PRESETS, such)) {
    p = bereinige({ ...SQ, ...PRESETS[such] });
    basis = such;
  } else if (location.hash.length > 1 && !istSprungziel(location.hash)) {
    hinweis = ladeAusLink();
  } else if (such) {
    hinweis = 'Dieses Reformpaket gibt es nicht. Du siehst darum den Status quo 2026.';
  } else {
    try {
      const alt = localStorage.getItem(LS_KEY);
      if (alt) { p = bereinige(JSON.parse(alt)); basis = paketVon(p) || 'status_quo'; }
    } catch { /* ohne Speicher */ }
  }
  setzeSchublade(false);
  zeichne();
  meldeHinweis(hinweis);
}
start();

// Ein Link, der in einen schon offenen Tab eingefügt wird, lädt die Seite nicht neu.
window.addEventListener('hashchange', () => {
  if (istSprungziel(location.hash)) return;
  raeumeAuf();
  let hinweis = '';
  if (location.hash.length > 1) hinweis = ladeAusLink();
  else { p = { ...SQ }; basis = 'status_quo'; }
  zeichne();
  meldeHinweis(hinweis);
});

// Sprunglinks setzen nur den Fokus und lassen die Reform in der Adresse stehen.
$$('.springen').forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  if (a.hash === '#schublade') tabs.find(t => t.tabIndex === 0)?.focus();
  else document.getElementById(a.hash.slice(1)).focus();
}));
