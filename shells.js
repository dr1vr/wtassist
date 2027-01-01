/* shells.js — range, drop and lead calculator for shells.html.
   Flat-fire model, same as Holdover: k = 0.00013 /m (no 1,000 m speed in the shell data).
   v(x) = v0*e^(-kx); t = (e^(kR) - 1)/(k*v0); drop = g/(4k^2*v0^2)*(e^(2kR) - 1 - 2kR); lead = v*t*sin(aspect). */
(function () {
  'use strict';
  var SHELLS = [
  {name:"3UBM22",kind:"APFSDS",velocity:1500.0},
  {name:"3UO8",kind:"HE",velocity:1000.0},
  {name:"BR-240SP",kind:"APBC",velocity:760.0},
  {name:"BR-240",kind:"APHEBC",velocity:760.0},
  {name:"OF-243",kind:"HE",velocity:343.0},
  {name:"3BM42",kind:"APFSDS",velocity:1700.0},
  {name:"3BM46",kind:"APFSDS",velocity:1700.0},
  {name:"3BK18M",kind:"HEATFS",velocity:905.0},
  {name:"3BM60",kind:"APFSDS",velocity:1660.0},
  {name:"3OF26",kind:"HE",velocity:850.0},
  {name:"DM23",kind:"APFSDS",velocity:1650.0},
  {name:"DM33",kind:"APFSDS",velocity:1650.0},
  {name:"M774",kind:"APFSDS",velocity:1501.0},
  {name:"M829A1",kind:"APFSDS",velocity:1670.0},
  {name:"M830A1",kind:"HEAT-MP",velocity:1410.0},
  {name:"9M37M",kind:"SAM",velocity:550.0},
  {name:"9M33M3",kind:"SAM",velocity:600.0}
];
  var G = 9.81, K = 0.00013;
  var $ = function (id) { return document.getElementById(id); };
  var nf = function (n, d) { return n.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d }); };

  function model(v0, R) {
    var x = K * R;
    if (x < 1e-7) return { t: R / v0, drop: 0.5 * G * (R / v0) * (R / v0) };
    return {
      t: (Math.exp(x) - 1) / (K * v0),
      drop: G / (4 * K * K * v0 * v0) * (Math.exp(2 * x) - 1 - 2 * x)
    };
  }

  function calc() {
    var sel = $('sh'), p = null;
    for (var i = 0; i < SHELLS.length; i++) if (SHELLS[i].name === sel.value) p = SHELLS[i];
    if (!p) p = SHELLS[0];
    var raw = ['R', 'sp', 'aa'].map(function (id) { return $(id).value.trim(); });
    var R = Number(raw[0]), sp = Number(raw[1]), aa = Number(raw[2]);
    var clear = function (msg) {
      ['ot', 'od', 'om', 'ol'].forEach(function (id) { $(id).textContent = '—'; });
      $('say').textContent = '';
      $('w').textContent = msg;
    };
    if (raw.some(function (v) { return v === ''; })) return clear('Enter a target distance, a target speed and an aspect angle.');
    if (!(R >= 50 && R <= 3000)) return clear('Target distance runs from 50 to 3,000 m.');
    if (!(sp >= 0 && sp <= 300)) return clear('Target speed runs from 0 to 300 km/h.');
    if (!(aa >= 0 && aa <= 180)) return clear('Aspect angle runs from 0° (head-on) to 180° (moving away).');
    $('w').textContent = '';
    if ($('pvName')) $('pvName').textContent = p.name + ' · ' + p.kind + ' · ' + nf(p.velocity, 0) + ' m/s';

    var m = model(p.velocity, R), t = m.t, drop = m.drop;
    var vt = sp / 3.6, lead = vt * t * Math.sin(aa * Math.PI / 180);
    var mild = drop / R * 1000, ang = Math.atan2(lead, R) * 180 / Math.PI;
    $('ot').textContent = nf(t, 2);
    $('od').textContent = nf(drop, 2);
    $('om').textContent = nf(mild, 1);
    $('ol').textContent = lead < 0.05 ? '0' : nf(lead, 2);

    var h;
    if (p.kind === 'SAM') {
      h = '<b>Guided missile (SAM).</b> Flies to the crosshair, so no lead is needed. Figures shown are the flat-fire model for reference. Flight time ' + nf(t, 2) + ' s.';
    } else if (lead < 0.05) {
      var tag = aa <= 0.05 ? 'Head-on' : aa >= 179.95 ? 'Tail-chase' : 'No lead needed';
      h = '<b>' + tag + '.</b> Aim at the target, ' + nf(drop, 2) + ' m above it at ' + nf(R, 0) + ' m — a hold over of ' + nf(mild, 1) + ' mils. Flight time ' + nf(t, 2) + ' s.';
    } else {
      h = '<b>How to use:</b> aim ' + nf(lead, 2) + ' m ahead of the target, on the side it is moving towards — ' + nf(ang, ang < 10 ? 2 : 1) + '° off its current position from your sight' +
        (Math.abs(aa - 90) < 0.05 ? ', straight along its path' : '') + '. Hold over ' + nf(mild, 1) + ' mils at ' + nf(R, 0) + ' m. Flight time ' + nf(t, 2) + ' s.';
    }
    $('say').innerHTML = h;
  }

  ['sh', 'R', 'sp', 'aa'].forEach(function (id) {
    $(id).addEventListener('input', calc);
    $(id).addEventListener('change', calc);
  });
  calc();
})();

/* shells.js — table search and type filter for shells.html. */
(function () {
  'use strict';
  var q = document.getElementById('fs');
  var kinds = document.getElementById('kinds');
  var body = document.getElementById('srows');
  var count = document.getElementById('count');
  var none = document.getElementById('none');
  if (!q || !kinds || !body) return;
  var rows = Array.prototype.slice.call(body.rows);
  var kind = 'all';
  var sh = document.getElementById('sh');

  rows.forEach(function (r) {
    var cell = r.cells[0], name = cell.textContent;
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    cell.textContent = '';
    cell.appendChild(b);
  });

  function mark(tr) {
    rows.forEach(function (r) {
      var on = r === tr;
      r.classList.toggle('on', on);
      if (on) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current');
    });
  }

  function sync() {
    if (!sh) return;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].cells[0].textContent.trim() === sh.value) { mark(rows[i]); return; }
    }
    mark(null);
  }

  body.addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (!tr || !sh) return;
    var name = tr.cells[0].textContent.trim();
    mark(tr);
    sh.value = name;
    sh.dispatchEvent(new Event('input', { bubbles: true }));
  });
  if (sh) {
    sh.addEventListener('change', sync);
    sh.addEventListener('input', sync);
  }

  function apply() {
    var term = q.value.trim().toLowerCase();
    var shown = 0;
    rows.forEach(function (r) {
      var label = (r.cells[0].textContent + ' ' + r.cells[1].textContent).toLowerCase();
      var show = (kind === 'all' || r.getAttribute('data-kind') === kind) &&
        (!term || label.indexOf(term) !== -1);
      r.hidden = !show;
      if (show) shown++;
    });
    if (none) none.hidden = shown !== 0;
    if (count) count.textContent = shown + ' of ' + rows.length + ' shells';
  }

  q.addEventListener('input', apply);
  kinds.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-kind]');
    if (!b) return;
    kind = b.getAttribute('data-kind');
    Array.prototype.forEach.call(kinds.querySelectorAll('button'), function (x) {
      x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
    });
    apply();
  });
  apply();
  sync();
})();
