/* WT Assist — live support chat widget. Vanilla JS, no backend, works from file:// and static hosting.
   Include once per page: <link rel="stylesheet" href="support.css"><script src="support.js" defer></script> */
(function () {
  'use strict';
  if (window.WTSupport) return;

  var BEACON = 'https://api.wtassist.net/hit?p=support';
  var GUIDE = 'guide.html';
  var ISSUES = 'https://github.com/dr1vr/wtassist/issues';
  var MONTHLY = 'https://simcolabs.gumroad.com/l/wt-assist-monthly';
  var YEARLY = 'https://simcolabs.gumroad.com/l/wt-assist-yearly';
  var LIFETIME = 'https://simcolabs.gumroad.com/l/wt-assist-lifetime';
  var ZIP = 'https://github.com/dr1vr/wtassist/releases/download/v1.0.0/WTAssist-macOS.zip';

  function ext(href, label) {
    return '<a href="' + href + '" target="_blank" rel="noopener">' + label + '</a>';
  }
  var A_MONTH = ext(MONTHLY, 'Monthly — $19.99 (30 days)');
  var A_YEAR = ext(YEARLY, 'Yearly — $89.99 (365 days, best value)');
  var A_LIFE = ext(LIFETIME, 'Lifetime — $179.99 (one payment)');
  var A_ISSUES = ext(ISSUES, 'github.com/dr1vr/wtassist/issues');
  var A_ZIP = ext(ZIP, 'Download the launcher zip');

  var HUMAN_HTML =
    '<p>Leave a message for a human: ' + A_ISSUES + ' (we reply within a day).</p>' +
    '<p>For a technical issue, include your Mac model, macOS version and the exact error. The <a href="' + GUIDE + '">field guide</a> covers install, controls, tuning and fixes in the meantime.</p>';

  /* Knowledge base. Order matters only for ties: earlier entries win. */
  var KB = [
    { id: 'human', chip: null, keys: ['human', 'agent', 'real person', 'person', 'someone', 'representative', 'talk to', 'speak to', 'contact', 'email', 'support', 'github', 'issue', 'issues', 'leave a message', 'message a human'], html: HUMAN_HTML },

    { id: 'hello', chip: null, keys: ['hello', 'hi', 'hey', 'yo', 'hi there', 'hello there', 'good morning', 'good afternoon', 'good evening', 'anyone here'], html:
      '<p>Hello. Ask about pricing, install, Mac requirements, licenses, safety or trial keys — or pick a topic below.</p>' },

    { id: 'thanks', chip: null, keys: ['thanks', 'thank you', 'thx', 'cheers'], html:
      '<p>Any time. If you need a human, leave a message at ' + A_ISSUES + ' (we reply within a day).</p>' },

    { id: 'what', chip: null, keys: ['what is wt assist', 'whats wt assist', 'what does it do', 'what is it', 'what is this', 'how does it work', 'wt assist', 'feature', 'features', 'esp', 'overlay', 'rage', 'aim control', 'aimbot', 'wallhack', 'about', 'explain', 'tell me more'], html:
      '<p>WT Assist is a macOS ESP and aim-control overlay for War Thunder Ground Battles, built for Apple Silicon. It boxes every enemy in 3D — even unspotted ones in Realistic — with range, reload and breech timers, solves drop and lead for the shell you have loaded, checks terrain line of sight on 164 maps, and can hold the lock and fire with optional RAGE fire control.</p>' +
      '<p>It runs external and read-only: nothing is written to the game. <a href="' + GUIDE + '#overview">What WT Assist is and isn\'t</a></p>' },

    { id: 'pricing', chip: 'Pricing', keys: ['price', 'prices', 'pricing', 'cost', 'costs', 'how much', 'plan', 'plans', 'buy', 'purchase', 'order', 'get access', 'get a key', 'yearly', 'monthly', 'lifetime', 'subscription', 'term', 'terms', 'discount', 'cheap', 'gumroad', 'how to buy', 'where to buy'], html:
      '<p>Three terms, same full system. Prices in USD, license key delivered instantly by Gumroad:</p>' +
      '<p>' + A_MONTH + '<br>' + A_YEAR + '<br>' + A_LIFE + '</p>' +
      '<p>No free version. 24-hour trial keys are on request. <a href="index.html#pricing">Compare plans</a></p>' },

    { id: 'requirements', chip: 'Mac requirements', keys: ['requirements', 'mac requirements', 'mac', 'macs', 'macbook', 'imac', 'mac mini', 'mac studio', 'apple silicon', 'm1', 'm2', 'm3', 'm4', 'macos', 'sonoma', 'system', 'specs', 'spec', 'intel', 'windows', 'linux', 'pc', 'war thunder', 'steam', 'standalone', 'game', 'ground battles', 'ground battle', 'realistic', 'arcade', 'fullscreen', 'windowed', 'mode', 'modes', 'plane', 'planes', 'naval', 'ship', 'ships', 'tank', 'tanks'], html:
      '<p>macOS 14 (Sonoma) or newer on Apple Silicon — M1, M2, M3 or M4. No Intel, Windows or Linux build.</p>' +
      '<p>Game: War Thunder Ground Battles through Steam or the standalone launcher, Realistic or Arcade. Windowed and fullscreen both work. <a href="' + GUIDE + '#requirements">System requirements</a></p>' },

    { id: 'install', chip: 'How to install', keys: ['install', 'installing', 'installation', 'download', 'launcher', 'zip', 'unzip', 'terminal', 'bash', 'command', 'setup', 'set up', 'get started', 'first time', 'python', 'deps', 'register', 'registration', 'how to start', 'how do i start'], html:
      '<p>Three steps:</p>' +
      '<p><strong>1.</strong> ' + A_ZIP + ' and unzip it.<br>' +
      '<strong>2.</strong> Open Terminal in that folder and run:<br><code>bash install.sh https://api.wtassist.net --with-deps</code><br>It installs the dependencies and puts WT Assist.app on your Desktop.<br>' +
      '<strong>3.</strong> Open WT Assist.app, choose Register and paste your license key. Start War Thunder and accept the macOS password prompt for the read-only reader.</p>' +
      '<p><code>INSERT</code> opens the menu, <code>F8</code> toggles ESP, <code>END</code> quits. <a href="' + GUIDE + '#install">Full install guide</a></p>' },

    { id: 'license', chip: null, keys: ['hwid', 'license', 'licence', 'license key', 'licence key', 'my key', 'the key', 'key work', 'bind', 'binds', 'bound', 'device', 'device reset', 'reset', 'transfer', 'another mac', 'new mac', 'second mac', 'two macs', '2 macs', 'one mac', '1 mac', 'per mac', 'mac per key', 'one key', 'one license', 'one licence', 'same key', 'hardware id', 'hardware', 'move mac', 'moved mac', 'switch mac', 'use it on'], html:
      '<p>One key covers one Mac. It binds to your Mac\'s hardware ID (HWID) at first registration; reinstalling on the same Mac is fine.</p>' +
      '<p>Moving to another Mac? Support resets the device once, free — open an issue at ' + A_ISSUES + ', then log in again through the launcher. No new purchase needed.</p>' },

    { id: 'updates', chip: null, keys: ['update', 'updates', 'updated', 'updating', 'upgrade', 'new version', 'latest version', 'version', 'changelog', 'patch', 'game update', 'reinstall', 'auto update', 'auto-update'], html:
      '<p>Updates come through the launcher: each start checks for the current build, downloads it, verifies it and runs it. No reinstall and no manual patches. The current version is v1.0.8.</p>' +
      '<p>Release notes are in the <a href="index.html#changelog">changelog</a>.</p>' },

    { id: 'safety', chip: 'Is it safe?', keys: ['ban', 'banned', 'bans', 'ban risk', 'ban wave', 'hwid ban', 'get banned', 'get me banned', 'safe', 'safety', 'risk', 'risky', 'detect', 'detected', 'detection', 'undetected', 'anti-cheat', 'anticheat', 'battleye', 'easy anti-cheat', 'eac', 'read-only', 'read only', 'inject', 'injection', 'hook', 'hooks', 'external', 'writes', 'caught'], html:
      '<p>WT Assist is external and read-only: it reads War Thunder from outside, writes nothing, injects nothing, hooks nothing, and aims with ordinary macOS mouse events. That keeps the footprint small.</p>' +
      '<p>No tool can promise zero ban risk — any third-party tool carries some. Use it at your own risk. <a href="' + GUIDE + '#overview">How it works</a></p>' },

    { id: 'trial', chip: 'Trial key', keys: ['free', 'trial', 'trial key', 'trials', 'demo', 'try', 'try it', 'sample', '24 hour', '24-hour', '24h', 'test key', 'free version', 'free tier', 'no free'], html:
      '<p>No free tier or cut-down demo — every paid plan ships the complete system. 24-hour trial keys are on request: open an issue at ' + A_ISSUES + ' and ask for one.</p>' +
      '<p>Plans: ' + ext(MONTHLY, 'Monthly $19.99') + ' · ' + ext(YEARLY, 'Yearly $89.99') + ' · ' + ext(LIFETIME, 'Lifetime $179.99') + '</p>' },

    { id: 'controls', chip: null, keys: ['control', 'controls', 'hotkey', 'hotkeys', 'keybind', 'keybinds', 'shortcut', 'shortcuts', 'insert', 'f8', 'end', 'aim key', 'aim button', 'menu', 'quit', 'toggle', 'keyboard', 'which keys', 'what keys', 'key mapping'], html:
      '<p><code>INSERT</code> — open or close the live menu (arrow keys move, Enter changes a setting).<br>' +
      '<strong>Aim key (hold)</strong> — lock the target and run RAGE. X by default; the HUD shows the live binding, and you can change it under Aimbot Key.<br>' +
      '<code>F8</code> — show or hide the ESP overlay.<br>' +
      '<code>END</code> — quit WT Assist.</p>' +
      '<p><a href="' + GUIDE + '#controls">Controls and menu reference</a></p>' },

    { id: 'views', chip: null, keys: ['scope', 'scopes', 'third person', 'third-person', '3rd person', 'sniper', 'zoom', 'gunner', 'binocular', 'binoculars', 'view', 'views', 'camera', 'perspective', 'first person', 'first-person'], html:
      '<p>Both work, with no per-view calibration. Aim is projected through War Thunder\'s live camera matrices at 250 Hz, so the lock carries from third person into the gunner scope (up to 10.4× zoom).</p>' +
      '<p>Third person is best for spotting and choosing a target; the gunner scope is best for long-range and weak-spot shots. Terrain line of sight follows your current view, so switch views if a ridge blocks the shot. <a href="' + GUIDE + '#aim-points">Aim points and views</a></p>' },

    { id: 'refunds', chip: null, keys: ['refund', 'refunds', 'money back', 'money-back', 'guarantee', 'cancel', 'chargeback', 'doesnt work', 'does not work', 'not working', 'wont run', 'wont start', 'broken', 'crash', 'crashes', 'error', 'stuck', 'troubleshoot', 'troubleshooting'], html:
      '<p>If the launcher cannot run on your Mac and support cannot fix it, a refund is offered within 24 hours. Open an issue at ' + A_ISSUES + ' with your Mac model, macOS version and the exact error.</p>' +
      '<p>Checkout and key delivery are handled by Gumroad.</p>' },

    { id: 'expiry', chip: null, keys: ['expire', 'expires', 'expired', 'expiry', 'lapse', 'lapses', 'auto-renew', 'auto renew', 'renew', 'renews', 'renewal', 'stack', 'stacks', 'remaining time', 'time left', 'when does it end', 'when plan ends', 'plan ends', 'after it ends'], html:
      '<p>Monthly and yearly simply lapse — nothing auto-renews. Your account and settings stay. Buy a new key, apply it to the same account in the launcher, and remaining time stacks on top. Lifetime never expires.</p>' +
      '<p><a href="index.html#pricing">Plans and prices</a></p>' },

    { id: 'compare', chip: null, keys: ['difference', 'differences', 'compare', 'comparison', 'included', 'include', 'includes', 'what do i get', 'which plan', 'best value', 'best plan', 'best deal', 'same features', 'all features', 'everything included'], html:
      '<p>All three plans include the complete system: 3D ESP for every enemy (unspotted included), shell-aware drop and lead, RAGE fire control, 164-map terrain line of sight, the live menu and launcher updates. The only difference is the term.</p>' +
      '<p>' + ext(MONTHLY, 'Monthly $19.99') + ' · ' + ext(YEARLY, 'Yearly $89.99 — best value') + ' · ' + ext(LIFETIME, 'Lifetime $179.99') + '</p>' },

    { id: 'payment', chip: null, keys: ['pay', 'payment', 'payments', 'paypal', 'card', 'cards', 'checkout', 'receipt', 'delivery', 'delivered', 'instant', 'instantly', 'receive key', 'receive my key', 'get my key', 'where is my key', 'currency', 'usd', 'dollars', 'credit'], html:
      '<p>Checkout, payment and key delivery are handled by Gumroad. As soon as payment clears, your license key is on the receipt and in your Gumroad library — nothing else to wait for.</p>' +
      '<p>Apply it in the launcher under Register. <a href="' + GUIDE + '#install">Install steps</a></p>' }
  ];

  var FALLBACK = { id: 'fallback', html:
    '<p>No scripted answer for that one. Leave a message for a human: ' + A_ISSUES + ' (we reply within a day).</p>' +
    '<p>The <a href="' + GUIDE + '">field guide</a> may answer it faster — or pick a topic below.</p>' };

  var GREETING = 'WT Assist support. Ask about pricing, install, Mac requirements, licenses, safety or trial keys — or pick a topic below.';
  var CHIPS = KB.filter(function (e) { return e.chip; });

  /* ---------- matching ---------- */
  function norm(s) {
    return (' ' + String(s).toLowerCase().replace(/[\u2018\u2019']/g, '').replace(/[^a-z0-9$+.\- ]+/g, ' ').replace(/\s+/g, ' ') + ' ');
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var cache = {};
  function keyRegex(key) {
    if (cache[key]) return cache[key];
    var parts = key.split(/[ -]+/).map(esc);
    var core = parts.join('[- ]?');
    var isPhrase = parts.length > 1 || /[^a-z]/.test(key) || key.length <= 3;
    var re;
    if (isPhrase) re = new RegExp('(^|[^a-z0-9])' + core + '([^a-z0-9]|$)');
    else if (key.length >= 5) re = new RegExp('(^|[^a-z0-9])' + core + '[a-z]{0,4}([^a-z0-9]|$)');
    else re = new RegExp('(^|[^a-z0-9])' + core + '([^a-z0-9]|$)');
    cache[key] = re;
    return re;
  }
  function match(text) {
    var t = norm(text), best = null, bestScore = 0;
    for (var i = 0; i < KB.length; i++) {
      var entry = KB[i], score = 0;
      for (var j = 0; j < entry.keys.length; j++) {
        var key = entry.keys[j];
        if (!keyRegex(key).test(t)) continue;
        score += key.indexOf(' ') > -1 ? 6 : (key.length >= 5 ? 4 : 3);
      }
      if (score > bestScore) { bestScore = score; best = entry; }
    }
    return bestScore >= 3 ? best : FALLBACK;
  }
  function byId(id) { for (var i = 0; i < KB.length; i++) if (KB[i].id === id) return KB[i]; return null; }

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
          '<p class="wtc-status"><span class="wtc-dot" aria-hidden="true"></span><span>Online — usually replies within minutes</span></p>' +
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
      '<p class="wtc-foot">Scripted answers, instant. Human reply via GitHub within a day.</p>' +
    '</section>';
  document.body.appendChild(root);

  var $ = function (id) { return document.getElementById(id); };
  var launcher = $('wtc-launcher'), panel = $('wtc-panel'), closeBtn = $('wtc-close'), log = $('wtc-log'),
      quick = $('wtc-quick'), form = $('wtc-form'), input = $('wtc-input'), sendBtn = $('wtc-send');
  var opened = false, greeted = false, delay = 420, busy = false, queue = [];

  CHIPS.forEach(function (entry) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'wtc-chip'; b.textContent = entry.chip; b.setAttribute('data-topic', entry.id);
    b.addEventListener('click', function () { track(); submit(entry.chip, entry.id, true); });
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
  function botBubble(html) {
    var el = bubble('bot', html);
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
    var answer = item.id ? byId(item.id) : match(item.text);
    var typing = typingBubble();
    window.setTimeout(function () {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      botBubble((answer || FALLBACK).html);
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
      botBubble('<p>' + GREETING + '</p>');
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
    pick: function (id) { open(); var en = byId(id); if (en) submit(en.chip || en.id, en.id, true); },
    match: function (text) { return match(text).id; },
    topics: KB.map(function (e) { return e.id; }),
    setDelay: function (ms) { delay = Number(ms) || 0; },
    isOpen: function () { return opened; },
    isTracked: function () { return tracked; }
  };
})();
