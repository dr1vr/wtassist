/* WT Assist — live support chat widget. Vanilla JS, no backend, works from file:// and static hosting.
   Include once per page: <link rel="stylesheet" href="support.css"><script src="support.js" defer></script> */
(function () {
  'use strict';
  if (window.WTSupport) return;

  var BEACON = 'https://api.wtassist.net/hit?p=support';
  var GUIDE = 'guide.html';
  var ISSUES = 'https://wtassist.net/forum.html#/c/support';
  var MONTHLY = 'https://simcolabs.gumroad.com/l/wt-assist-monthly';
  var YEARLY = 'https://simcolabs.gumroad.com/l/wt-assist-yearly';
  var LIFETIME = 'https://simcolabs.gumroad.com/l/wt-assist-lifetime';
  var ZIP = 'https://wtassist.net/download/WTAssist-macOS.zip';

  function ext(href, label) {
    return '<a href="' + href + '" target="_blank" rel="noopener">' + label + '</a>';
  }
  var A_MONTH = ext(MONTHLY, 'Monthly — $19.99 (30 days)');
  var A_YEAR = ext(YEARLY, 'Yearly — $89.99 (365 days, best value)');
  var A_LIFE = ext(LIFETIME, 'Lifetime — $179.99 (one payment)');
  var A_ISSUES = ext(ISSUES, 'wtassist.net/forum');
  var A_ZIP = ext(ZIP, 'Download the launcher zip');

  /* The one honest line about reaching a person. Used everywhere a human is mentioned. */
  var HUMAN_LINE = 'A human answers on the forum (' + A_ISSUES + ' → Support &amp; Bug Reports) — usually within a day.';
  var HUMAN_HTML =
    '<p>' + HUMAN_LINE + '</p>' +
    '<p>For a technical issue, include your Mac model, macOS version and the exact error. The <a href="' + GUIDE + '">field guide</a> covers install, controls, tuning and fixes in the meantime.</p>';

  /* ---------------------------------------------------------------------------------------------
     Knowledge base: one object per topic — { id, chip?, keywords, answer }.
     keywords: words or phrases. A plain word is STRONG (1 point); prefix it with "~" to make it
     WEAK (0.5 point). Phrases score by length (2 words = 2.5, 3+ words = 3.5).
     Matching is prefix/stem based ("cost" hits costs, costing; "pay" hits paypal, paying).
     A topic wins with 1 point (one strong keyword, or two weak ones); the best score wins and
     ties go to the earlier topic. Add synonyms as phrases/words right here — no other edits needed.
     --------------------------------------------------------------------------------------------- */
  var TOPICS = [
    { id: 'hello', keywords: ['hello', 'hi', 'hey', 'yo', 'hi there', 'hello there', 'hey there', 'good morning', 'good afternoon', 'good evening', 'howdy', 'greetings', 'anyone here', 'anyone around'], answer:
      '<p>Hello. Ask about pricing, install, Mac requirements, licenses, safety or trial keys — or pick a topic below.</p>' },

    { id: 'thanks', keywords: ['thanks', 'thank you', 'thank u', 'thx', 'cheers', 'appreciate it', 'much appreciated'], answer:
      '<p>Any time. ' + HUMAN_LINE + '</p>' },

    { id: 'what', keywords: ['what is wt assist', 'whats wt assist', 'what is wtassist', 'what does wt assist do', 'what does it do', 'what is it', 'what is this', 'how does it work', 'what can it do', 'wt assist', 'wtassist', 'feature', 'features', 'esp', 'overlay', 'rage', 'aim control', 'aimbot', 'wallhack', 'about', 'explain', 'tell me more', 'more info', 'overview'], answer:
      '<p>WT Assist is a macOS ESP and aim-control overlay for War Thunder Ground Battles, built for Apple Silicon. It boxes every enemy in 3D — even unspotted ones in Realistic — with range, reload and breech timers, solves drop and lead for the shell you have loaded, checks terrain line of sight on 164 maps, and can hold the lock and fire with optional RAGE fire control.</p>' +
      '<p>It runs external and read-only: nothing is written to the game. <a href="' + GUIDE + '#overview">What WT Assist is and isn\'t</a></p>' },

    { id: 'pricing', chip: 'Pricing', keywords: ['price', 'prices', 'pricing', 'cost', 'costs', 'how much', 'how much money', 'how much is it', 'how much does it cost', 'what does it cost', 'money', 'plan', 'plans', 'buy', 'purchase', 'order', 'get access', 'get a key', 'yearly', 'monthly', 'lifetime', 'subscription', 'subscribe', 'term', 'terms', 'discount', 'cheap', 'dollars', 'usd', 'fee', 'fees', 'rate', 'rates', 'gumroad', 'how to buy', 'where to buy', '~deal', '~offer', '~sale', '~tier', 'preis', 'kosten', 'wie viel'], answer:
      '<p>Three terms, same full system. Prices in USD, license key delivered instantly by Gumroad:</p>' +
      '<p>' + A_MONTH + '<br>' + A_YEAR + '<br>' + A_LIFE + '</p>' +
      '<p>No free version. 24-hour trial keys are on request in the forum. <a href="index.html#pricing">Compare plans</a></p>' },

    { id: 'requirements', chip: 'Mac requirements', keywords: ['requirements', 'requirement', 'mac requirements', 'system requirements', 'mac', 'macs', 'macbook', 'imac', 'mac mini', 'mac studio', 'mac pro', 'apple silicon', 'm1', 'm2', 'm3', 'm4', 'macos', 'sonoma', 'sequoia', 'specs', 'specifications', 'intel', 'windows', 'linux', 'pc', 'windows support', 'work on windows', 'works on windows', 'does it work on windows', 'war thunder', 'steam', 'standalone', 'ground battles', 'ground battle', 'ground rb', 'realistic', 'arcade', 'fullscreen', 'windowed', 'compatible', 'compatibility', 'work on mac', 'works on mac', 'apple', '~spec', '~system', '~game', '~mode', '~modes', '~plane', '~planes', '~naval', '~ship', '~ships', '~tank', '~tanks', '~need', '~needs', '~pc', '~display', '~resolution'], answer:
      '<p>macOS 14 (Sonoma) or newer on Apple Silicon — M1, M2, M3 or M4. No Intel, Windows or Linux build.</p>' +
      '<p>Game: War Thunder Ground Battles through Steam or the standalone launcher, Realistic or Arcade. Windowed and fullscreen both work. <a href="' + GUIDE + '#requirements">System requirements</a></p>' },

    { id: 'install', chip: 'How to install', keywords: ['install', 'installing', 'installation', 'installer', 'download', 'launcher', 'zip', 'unzip', 'terminal', 'bash', 'command', 'setup', 'set up', 'get started', 'getting started', 'first time', 'python', 'deps', 'dependencies', 'register', 'registration', 'activate', 'activation', 'how to start', 'how do i start', 'how to install', 'how to download', 'how to set up', 'where to download', 'how to register', 'how to run', 'step by step'], answer:
      '<p>Three steps:</p>' +
      '<p><strong>1.</strong> ' + A_ZIP + ' and unzip it.<br>' +
      '<strong>2.</strong> Open Terminal in that folder and run:<br><code>bash install.sh https://api.wtassist.net --with-deps</code><br>It installs the dependencies and puts WT Assist.app on your Desktop.<br>' +
      '<strong>3.</strong> Open WT Assist.app, choose Register and paste your license key. Start War Thunder and accept the macOS password prompt for the read-only reader.</p>' +
      '<p><code>INSERT</code> opens the menu, <code>F8</code> toggles ESP, <code>END</code> quits. <a href="' + GUIDE + '#install">Full install guide</a></p>' },

    { id: 'license', keywords: ['hwid', 'license', 'licence', 'license key', 'licence key', 'my key', 'the key', 'key work', 'how does the license work', 'how does the licence work', 'how does license work', 'how does licence work', 'how do licenses work', 'bind', 'binds', 'bound', 'binding', 'device', 'devices', 'device reset', 'reset', 'transfer', 'another mac', 'other mac', 'different mac', 'new mac', 'second mac', 'next mac', 'two macs', '2 macs', 'one mac', '1 mac', 'per mac', 'mac per key', 'one key', 'one license', 'one licence', 'same key', 'hardware id', 'hardware', 'move mac', 'moved mac', 'switch mac', 'use it on', 'use on another', 'another computer', 'another laptop', 'reinstall', 'reinstalling', 'key', 'keys', 'one computer', 'two computers', 'another pc'], answer:
      '<p>One key covers one Mac. It binds to your Mac\'s hardware ID (HWID) at first registration; reinstalling on the same Mac is fine.</p>' +
      '<p>Moving to another Mac? Support resets the device once, free — post in Support &amp; Bug Reports at ' + A_ISSUES + ', then log in again through the launcher. No new purchase needed.</p>' },

    { id: 'updates', keywords: ['update', 'updates', 'updated', 'updating', 'upgrade', 'upgrades', 'new version', 'latest version', 'latest build', 'version', 'versions', 'changelog', 'change log', 'release notes', 'patch', 'patches', 'auto update', 'auto-update', 'new build', 'current version', 'what version', 'new update', 'game update'], answer:
      '<p>Updates come through the launcher: each start checks for the current build, downloads it, verifies it and runs it. No reinstall and no manual patches. The current version is v1.0.11.</p>' +
      '<p>Release notes are in the <a href="index.html#changelog">changelog</a>.</p>' },

    { id: 'safety', chip: 'Is it safe?', keywords: ['ban', 'banned', 'bans', 'ban risk', 'ban wave', 'ban chance', 'hwid ban', 'get banned', 'get me banned', 'get ban', 'will i get banned', 'will i be banned', 'can i get banned', 'safe', 'safety', 'risk', 'risky', 'detect', 'detected', 'detection', 'undetected', 'is it detected', 'anti-cheat', 'anticheat', 'anti cheat', 'battleye', 'easy anti-cheat', 'eac', 'read-only', 'read only', 'inject', 'injection', 'hook', 'hooks', 'external', 'writes', 'caught', 'legit', 'allowed', 'against the rules', 'tos', 'vac'], answer:
      '<p>WT Assist is external and read-only: it reads War Thunder from outside, writes nothing, injects nothing, hooks nothing, and aims with ordinary macOS mouse events. That keeps the footprint small.</p>' +
      '<p>No tool can promise zero ban risk — any third-party tool carries some. Use it at your own risk. <a href="' + GUIDE + '#overview">How it works</a></p>' },

    { id: 'trial', chip: 'Trial key', keywords: ['free', 'trial', 'trial key', 'trial keys', 'trials', 'demo', 'try', 'try it', 'try before you buy', 'sample', '24 hour', '24h', '24 h', 'test key', 'test it', 'free version', 'free tier', 'no free', 'free trial', 'tester', 'kostenlos', 'gratis'], answer:
      '<p>No free tier or cut-down demo — every paid plan ships the complete system. 24-hour trial keys are on request: ask in the forum\'s Support &amp; Bug Reports board at ' + A_ISSUES + '.</p>' +
      '<p>Plans: ' + ext(MONTHLY, 'Monthly $19.99') + ' · ' + ext(YEARLY, 'Yearly $89.99') + ' · ' + ext(LIFETIME, 'Lifetime $179.99') + '</p>' },

    { id: 'controls', keywords: ['control', 'controls', 'hotkey', 'hotkeys', 'keybind', 'keybinds', 'key binding', 'key bindings', 'bindings', 'shortcut', 'shortcuts', 'insert', 'f8', 'end', 'aim key', 'aim button', 'aim bind', 'menu', 'quit', 'toggle', 'keyboard', 'which keys', 'what keys', 'key mapping', 'how to aim', 'how do i aim', 'how to shoot', 'how to fire', 'how to lock', 'buttons'], answer:
      '<p><code>INSERT</code> — open or close the live menu (arrow keys move, Enter changes a setting).<br>' +
      '<strong>Aim key (hold)</strong> — lock the target and run RAGE. X by default; the HUD shows the live binding, and you can change it under Aimbot Key.<br>' +
      '<code>F8</code> — show or hide the ESP overlay.<br>' +
      '<code>END</code> — quit WT Assist.</p>' +
      '<p><a href="' + GUIDE + '#controls">Controls and menu reference</a></p>' },

    { id: 'views', keywords: ['scope', 'scopes', 'third person', '3rd person', 'sniper', 'zoom', 'zooming', 'gunner', 'binocular', 'binoculars', 'view', 'views', 'camera', 'perspective', 'first person', 'gunner scope', 'sniper scope', 'zoom in'], answer:
      '<p>Both work, with no per-view calibration. Aim is projected through War Thunder\'s live camera matrices at 250 Hz, so the lock carries from third person into the gunner scope (up to 10.4× zoom).</p>' +
      '<p>Third person is best for spotting and choosing a target; the gunner scope is best for long-range and weak-spot shots. Terrain line of sight follows your current view, so switch views if a ridge blocks the shot. <a href="' + GUIDE + '#aim-points">Aim points and views</a></p>' },

    { id: 'refunds', keywords: ['refund', 'refunds', 'refunded', 'money back', 'guarantee', 'cancel', 'cancellation', 'chargeback', 'charge back', 'doesnt work', 'does not work', 'not working', 'wont run', 'wont start', 'wont open', 'wont launch', 'broken', 'crash', 'crashes', 'crashing', 'error', 'errors', 'stuck', 'troubleshoot', 'troubleshooting', 'fix', 'fixes', 'problem', 'problems', 'failed', 'fails', 'failing', 'bug', 'bugs', 'not launching', 'not starting'], answer:
      '<p>If the launcher cannot run on your Mac and support cannot fix it, a refund is offered within 24 hours. Post in Support &amp; Bug Reports at ' + A_ISSUES + ' with your Mac model, macOS version and the exact error.</p>' +
      '<p>Checkout and key delivery are handled by Gumroad.</p>' },

    { id: 'expiry', keywords: ['expire', 'expires', 'expired', 'expiry', 'expiration', 'lapse', 'lapses', 'auto-renew', 'auto renew', 'renew', 'renews', 'renewal', 'renewals', 'stack', 'stacks', 'stacking', 'remaining time', 'time left', 'when does it end', 'when plan ends', 'plan ends', 'after it ends', 'runs out', 'run out', 'end of plan', 'how long does it last', 'how long is the license', 'how long is the licence', 'how long is the key', 'valid for'], answer:
      '<p>Monthly and yearly simply lapse — nothing auto-renews. Your account and settings stay. Buy a new key, apply it to the same account in the launcher, and remaining time stacks on top. Lifetime never expires.</p>' +
      '<p><a href="index.html#pricing">Plans and prices</a></p>' },

    { id: 'compare', keywords: ['difference', 'differences', 'different', 'compare', 'comparison', 'included', 'include', 'includes', 'what do i get', 'which plan', 'which plans', 'which should i buy', 'best value', 'best plan', 'best deal', 'best option', 'same features', 'all features', 'everything included', 'what is included', 'whats included', 'plan comparison', 'vs', 'versus'], answer:
      '<p>All three plans include the complete system: 3D ESP for every enemy (unspotted included), shell-aware drop and lead, RAGE fire control, 164-map terrain line of sight, the live menu and launcher updates. The only difference is the term.</p>' +
      '<p>' + ext(MONTHLY, 'Monthly $19.99') + ' · ' + ext(YEARLY, 'Yearly $89.99 — best value') + ' · ' + ext(LIFETIME, 'Lifetime $179.99') + '</p>' },

    { id: 'payment', keywords: ['pay', 'paying', 'payed', 'paid', 'payment', 'payments', 'paypal', 'pay pal', 'card', 'cards', 'credit card', 'debit card', 'credit', 'visa', 'mastercard', 'amex', 'apple pay', 'google pay', 'checkout', 'receipt', 'delivery', 'delivered', 'instant', 'instantly', 'receive key', 'receive my key', 'get my key', 'where is my key', 'currency', 'pay with', 'pay by', 'pay using', 'pay with paypal', 'pay with card', 'pay by card', 'payment method', 'payment methods', 'how do i pay', 'how to pay', 'can i pay', 'billing', 'charged', 'charge', 'kreditkarte', 'bezahlen', 'zahlen'], answer:
      '<p>Checkout, payment and key delivery are handled by Gumroad. As soon as payment clears, your license key is on the receipt and in your Gumroad library — nothing else to wait for.</p>' +
      '<p>Apply it in the launcher under Register. <a href="' + GUIDE + '#install">Install steps</a></p>' },

    { id: 'human', keywords: ['human', 'real person', 'live person', 'person', 'someone', 'talk to someone', 'talk to a human', 'speak to someone', 'speak to a human', 'talk to a person', 'contact', 'contact you', 'contact support', 'support', 'agent', 'representative', 'customer service', 'email', 'e-mail', 'github', 'github issues', 'issue', 'issues', 'open an issue', 'leave a message', 'message a human', 'forum', 'forums', 'support forum', 'support board', 'bug report', 'bug reports', 'report a bug'], answer: HUMAN_HTML }
  ];

  /* Chips: the five most-asked topics (used in the quick bar and in the "not sure" reply). */
  var CHIP_IDS = ['pricing', 'install', 'requirements', 'safety', 'trial'];
  var CHIPS = CHIP_IDS.map(function (id) { return byId(id); }).filter(Boolean);
  var CHIP_LABEL = {};
  CHIPS.forEach(function (t) { CHIP_LABEL[t.id] = t.chip; });

  var GREETING = 'WT Assist support. Ask about pricing, install, Mac requirements, licenses, safety or trial keys — or pick a topic below.';

  /* ---------- matching ---------- */
  function norm(s) {
    var t = String(s == null ? '' : s).toLowerCase().replace(/ß/g, 'ss');
    if (t.normalize) t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); /* strip umlauts / accents */
    return t.replace(/[\u2018\u2019\u02bc\u00b4`]/g, '').replace(/[^a-z0-9$]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* One regex per keyword: words get stem/prefix matching, phrases allow one filler word and
     score by length, "~" marks a weak keyword. */
  function compile(key) {
    var weak = key.charAt(0) === '~';
    var raw = norm(weak ? key.slice(1) : key);
    var parts = raw.split(' ').filter(Boolean);
    var re;
    if (parts.length > 1) {
      var body = parts.map(esc).join('(?: [a-z0-9]+){0,1} ');
      re = new RegExp('(?:^| )' + body + '(?= |$)');
    } else {
      var w = parts[0] || '';
      if (w.length >= 4) re = new RegExp('(?:^| )' + esc(w) + '[a-z0-9]{0,4}(?= |$)');
      else if (w.length === 3) re = new RegExp('(?:^| )' + esc(w) + '(?:s|es|ing|ed|ning|ned)?(?= |$)');
      else re = new RegExp('(?:^| )' + esc(w) + '(?= |$)');
    }
    var weight = weak ? 0.5 : (parts.length >= 3 ? 3.5 : (parts.length === 2 ? 2.5 : 1));
    return { raw: raw, re: re, weight: weight };
  }
  TOPICS.forEach(function (t) {
    t._keys = t.keywords.map(compile);
    t._byKey = {};
    t._keys.forEach(function (k) { t._byKey[k.raw] = k.weight; });
  });

  function scoreAll(text) {
    var t = norm(text);
    if (!t) return null;
    var padded = ' ' + t + ' ';
    var best = null, bestScore = 0, list = [];
    for (var i = 0; i < TOPICS.length; i++) {
      var entry = TOPICS[i], score = 0, hits = [];
      for (var j = 0; j < entry._keys.length; j++) {
        var k = entry._keys[j];
        if (k.re.test(padded)) { score += k.weight; hits.push(k.raw); }
      }
      if (score > 0) list.push({ id: entry.id, score: score, hits: hits });
      if (score > bestScore + 1e-9) { bestScore = score; best = entry; }
    }
    return { topic: bestScore >= 1 ? best : null, score: bestScore, ranking: list.sort(function (a, b) { return b.score - a.score; }) };
  }
  function match(text) { var r = scoreAll(text); return r && r.topic ? r.topic : null; }

  /* Score a single keyword the way a message would be scored (used by the test panel). */
  function matchWord(word) {
    var t = norm(word), padded = ' ' + t + ' ';
    for (var i = 0; i < TOPICS.length; i++) {
      var ks = TOPICS[i]._keys;
      for (var j = 0; j < ks.length; j++) if (ks[j].re.test(padded)) return { id: TOPICS[i].id, weight: ks[j].weight };
    }
    return null;
  }
  function byId(id) { for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i]; return null; }

  /* ---------- tracking ---------- */
  var tracked = false;
  function track() {
    if (tracked) return;
    tracked = true;
    try {
      var img = document.createElement('img');
      img.src = BEACON; img.alt = ''; img.width = 1; img.height = 1;
      img.setAttribute('aria-hidden', 'true');
      img.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
      document.body.appendChild(img);
    } catch (e) { /* tracking must never break the chat */ }
  }

  /* ---------- fallback replies ---------- */
  var misses = 0;
  function chipButtons() {
    return '<div class="wtc-inline-chips">' + CHIPS.map(function (t) {
      return '<button type="button" class="wtc-chip" data-topic="' + t.id + '">' + t.chip + '</button>';
    }).join('') + '</div>';
  }
  function fallbackHtml(withHuman) {
    return '<p>I\'m not sure about that one. Here are the 5 most asked things — tap one:</p>' + chipButtons() +
      (withHuman ? '<p>Still stuck? ' + HUMAN_LINE + '</p>' : '');
  }
  function answerFor(item) {
    if (item.id) { var en = byId(item.id); if (en) return en.answer; }
    var t = match(item.text);
    if (t) { return t.answer; }
    misses++;
    return fallbackHtml(misses >= 2);
  }

  /* ---------- UI ---------- */
  var root = document.createElement('div');
  root.className = 'wtc-root';
  root.innerHTML =
    '<button type="button" class="wtc-btn" id="wtc-launcher" aria-haspopup="dialog" aria-expanded="false" aria-controls="wtc-panel">' +
      '<span class="wtc-btn-ico" aria-hidden="true">&gt;_</span><span>Support</span><span class="wtc-dot" aria-hidden="true"></span>' +
    '</button>' +
    '<section class="wtc-panel" id="wtc-panel" role="dialog" aria-label="WT Assist support chat" hidden>' +
      '<header class="wtc-head">' +
        '<span class="wtc-ava" aria-hidden="true">&gt;_</span>' +
        '<div class="wtc-id">' +
          '<h2 class="wtc-title">Support <span class="wtc-tag">WT Assist</span></h2>' +
          '<p class="wtc-status"><span class="wtc-dot" aria-hidden="true"></span><span>Instant scripted answers</span></p>' +
        '</div>' +
        '<button type="button" class="wtc-x" id="wtc-close" aria-label="Close support chat">&times;</button>' +
      '</header>' +
      '<div class="wtc-log" id="wtc-log" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation"></div>' +
      '<div class="wtc-quick" id="wtc-quick" role="group" aria-label="Quick topics"></div>' +
      '<form class="wtc-form" id="wtc-form" autocomplete="off" novalidate>' +
        '<label class="sr-only" for="wtc-input" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">Your question</label>' +
        '<input class="wtc-input" id="wtc-input" name="q" type="text" inputmode="text" enterkeyhint="send" maxlength="400" placeholder="Type a question…" autocomplete="off" autocapitalize="sentences" spellcheck="false">' +
        '<button type="submit" class="wtc-send" id="wtc-send">Send</button>' +
      '</form>' +
      '<p class="wtc-foot">Scripted answers, instant. A human answers on the forum within a day.</p>' +
    '</section>';
  document.body.appendChild(root);

  var $ = function (id) { return document.getElementById(id); };
  var launcher = $('wtc-launcher'), panel = $('wtc-panel'), closeBtn = $('wtc-close'), log = $('wtc-log'),
      quick = $('wtc-quick'), form = $('wtc-form'), input = $('wtc-input'), sendBtn = $('wtc-send');
  var opened = false, greeted = false, delay = 420, busy = false, queue = [];

  function pickChip(id, label) { track(); submit(label, id, true); }
  CHIPS.forEach(function (entry) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'wtc-chip'; b.textContent = entry.chip; b.setAttribute('data-topic', entry.id);
    b.addEventListener('click', function () { pickChip(entry.id, entry.chip); });
    quick.appendChild(b);
  });

  function clock() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function bubble(who, html, label) {
    var el = document.createElement('div');
    el.className = 'wtc-msg ' + who;
    var meta = document.createElement('span');
    meta.className = 'wtc-meta';
    meta.textContent = (label || (who === 'user' ? 'You' : 'Support')) + ' · ' + clock();
    el.appendChild(meta);
    var body = document.createElement('div');
    if (who === 'user') { var p = document.createElement('p'); p.textContent = html; body.appendChild(p); }
    else body.innerHTML = html; /* static strings from the knowledge base only */
    el.appendChild(body);
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function userBubble(text) { bubble('user', text); }
  function wireChips(el) {
    var btns = el.querySelectorAll('button[data-topic]');
    for (var i = 0; i < btns.length; i++) (function (b) {
      b.addEventListener('click', function () { var id = b.getAttribute('data-topic'), en = byId(id); if (en) pickChip(id, CHIP_LABEL[id] || en.chip || id); });
    })(btns[i]);
  }
  function botBubble(html, topicId) {
    var el = bubble('bot', html);
    el.setAttribute('data-topic-id', topicId || 'fallback');
    wireChips(el);
    /* long answers: start reading at the top of the reply; short ones: keep the latest exchange in view */
    var lr = log.getBoundingClientRect(), br = el.getBoundingClientRect();
    if (br.height > lr.height - 36) log.scrollTop += (br.top - lr.top) - 10;
    else log.scrollTop = log.scrollHeight;
    return el;
  }
  function typingBubble() {
    var el = document.createElement('div');
    el.className = 'wtc-msg bot wtc-typing-msg';
    el.innerHTML = '<span class="wtc-typing" aria-label="Support is typing">Support is typing <i></i><i></i><i></i></span>';
    log.appendChild(el); log.scrollTop = log.scrollHeight;
    return el;
  }

  function pump() {
    if (busy || !queue.length) return;
    busy = true;
    var item = queue.shift();
    var t = item.id ? null : match(item.text);
    var id = item.id || (t ? t.id : 'fallback');
    var typing = typingBubble();
    window.setTimeout(function () {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      botBubble(answerFor(item), id);
      busy = false;
      pump();
    }, Math.max(0, delay));
  }
  function submit(text, id, fromChip) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (fromChip) track();
    userBubble(text);
    queue.push({ text: text, id: id || null });
    pump();
  }

  function open() {
    if (opened) return;
    opened = true;
    track();
    panel.hidden = false;
    document.body.classList.add('wtc-open');
    launcher.setAttribute('aria-expanded', 'true');
    if (!greeted) {
      greeted = true;
      botBubble('<p>' + GREETING + '</p>', 'greeting');
    }
    log.scrollTop = log.scrollHeight;
    window.setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } }, 30);
  }
  function close() {
    if (!opened) return;
    opened = false;
    panel.hidden = true;
    document.body.classList.remove('wtc-open');
    launcher.setAttribute('aria-expanded', 'false');
    try { launcher.focus({ preventScroll: true }); } catch (e) { launcher.focus(); }
  }

  launcher.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value;
    if (!text.trim()) return;
    input.value = '';
    submit(text, null, false);
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.key === 'Esc') && opened) close();
  });

  window.WTSupport = {
    open: open, close: close,
    ask: function (text) { open(); submit(text, null, false); },
    pick: function (id) { open(); var en = byId(id); if (en) submit(CHIP_LABEL[id] || en.chip || en.id, en.id, true); },
    match: function (text) { var t = match(text); return t ? t.id : 'fallback'; },
    matchWord: matchWord,
    explain: function (text) { var r = scoreAll(text); return { id: r && r.topic ? r.topic.id : 'fallback', score: r ? r.score : 0, ranking: r ? r.ranking : [] }; },
    topics: TOPICS.map(function (e) { return e.id; }),
    chips: CHIP_IDS.slice(),
    setDelay: function (ms) { delay = Number(ms) || 0; },
    isOpen: function () { return opened; },
    isTracked: function () { return tracked; }
  };
})();
