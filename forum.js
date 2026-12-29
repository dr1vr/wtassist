/* WT Assist — community forum client (vanilla JS, no build step, works from file://).
   API contract: https://api.wtassist.net/forum/* — see /tmp/wta_forum_api.md.
   Loaded by forum.html (full forum) and index.html (only renders #forum-strip if present). */
(function () {
  'use strict';
  var API = 'https://api.wtassist.net/forum';
  var TOKEN_KEY = 'wta_forum_token', USER_KEY = 'wta_forum_user';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var app = $('#app');
  if (!app && !$('#forum-strip')) return;

  /* ---------- tiny helpers ---------- */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function ago(ts) {
    if (!ts) return '';
    var s = Math.floor(Date.now() / 1000) - ts;
    if (s < 45) return 'just now';
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago';
    if (s < 86400) return Math.round(s / 3600) + 'h ago';
    if (s < 7 * 86400) return Math.round(s / 86400) + 'd ago';
    var d = new Date(ts * 1000), o = { day: 'numeric', month: 'short' };
    if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
    return d.toLocaleDateString('en-GB', o);
  }
  function longTime(ts) {
    return new Date(ts * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function expiry(ts) {
    if (!ts) return 'no expiry';
    var d = new Date(ts * 1000), o = { day: 'numeric', month: 'short', year: 'numeric' };
    return 'until ' + d.toLocaleDateString('en-GB', o);
  }

  /* ---------- markdown-lite (escape first; paragraphs, **bold**, *italic*, `code`, links, > quotes, fences) ---------- */
  function trimUrl(u) {
    var tail = '', c, open, close;
    for (;;) {
      c = u.slice(-1);
      if ('.,;:!?'.indexOf(c) >= 0) { tail = c + tail; u = u.slice(0, -1); continue; }
      if (c === ')') {
        open = (u.match(/\(/g) || []).length; close = (u.match(/\)/g) || []).length;
        if (close > open) { tail = c + tail; u = u.slice(0, -1); continue; }
      }
      break;
    }
    return [u, tail];
  }
  function inlineMd(raw) {
    var slots = [];
    function keep(html) { slots.push(html); return '\u0002' + (slots.length - 1) + '\u0003'; }
    var s = esc(raw);
    s = s.replace(/`([^`\n]+)`/g, function (m, c) { return keep('<code>' + c + '</code>'); });
    s = s.replace(/https?:\/\/[^\s<>"']+/g, function (m) {
      var p = trimUrl(m), url = p[0];
      if (url.length < 9) return m;
      return keep('<a href="' + url + '" target="_blank" rel="noopener nofollow ugc">' + url + '</a>') + p[1];
    });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[\s(])@([A-Za-z0-9_-]{3,20})(?![A-Za-z0-9_-])/g, '$1<span class="mention">@$2</span>');
    s = s.replace(/\u0002(\d+)\u0003/g, function (m, i) { return slots[+i]; });
    return s;
  }
  function md(raw) {
    var src = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n');
    var blocks = [];
    var text = src.replace(/```[a-z0-9_-]*\n?([\s\S]*?)```/gi, function (m, code) {
      blocks.push('<pre><code>' + esc(code.replace(/\n$/, '')) + '</code></pre>');
      return '\u0002' + (blocks.length - 1) + '\u0003';
    });
    var out = [], para = [], quote = [], list = null, m;
    function flushPara() { if (para.length) { out.push('<p>' + para.map(inlineMd).join('<br>') + '</p>'); para = []; } }
    function flushQuote() { if (quote.length) { out.push('<blockquote>' + quote.map(inlineMd).join('<br>') + '</blockquote>'); quote = []; } }
    function flushList() {
      if (!list) return;
      out.push('<' + list.tag + '>' + list.items.map(function (it) { return '<li>' + inlineMd(it) + '</li>'; }).join('') + '</' + list.tag + '>');
      list = null;
    }
    function flushAll() { flushPara(); flushQuote(); flushList(); }
    text.split('\n').forEach(function (line) {
      if (/^\s*$/.test(line)) { flushAll(); return; }
      if ((m = line.match(/^\s*\u0002(\d+)\u0003\s*$/))) { flushAll(); out.push(blocks[+m[1]]); return; }
      if ((m = line.match(/^\s*>\s?(.*)$/))) { flushPara(); flushList(); quote.push(m[1]); return; }
      if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) {
        flushPara(); flushQuote();
        if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; }
        list.items.push(m[1]); return;
      }
      if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
        flushPara(); flushQuote();
        if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; }
        list.items.push(m[1]); return;
      }
      flushQuote(); flushList(); para.push(line);
    });
    flushAll();
    return out.join('');
  }

  /* ---------- title prefixes, badges ---------- */
  var TAGS = { release: 'Release', guide: 'Guide', help: 'Help', bug: 'Bug', build: 'Build', status: 'Status' };
  var FILTERS = ['All', 'Release', 'Guide', 'Help', 'Status'];
  function splitTitle(title) {
    var m = String(title || '').match(/^\s*\[(release|guide|help|bug|build|status)\]\s*/i);
    if (!m) return { tag: '', text: String(title || '') };
    return { tag: TAGS[m[1].toLowerCase()], text: String(title).slice(m[0].length) };
  }
  function tagHTML(title) { var t = splitTitle(title); return t.tag ? '<span class="tag ' + t.tag + '">[' + t.tag + ']</span>' : ''; }
  function titleHTML(title) { var t = splitTitle(title); return tagHTML(title) + esc(t.text); }
  function badges(role, vip) {
    var h = '';
    if (role === 'admin') h += '<span class="badge b-admin">admin</span> ';
    else if (role === 'mod') h += '<span class="badge b-mod">mod</span> ';
    if (vip) h += '<span class="badge b-vip">VIP</span>';
    return h;
  }
  function isStaff(u) { return !!u && (u.role === 'admin' || u.role === 'mod'); }
  function isVip() { return !!state.user && (state.user.vip === 1 || state.user.vip === true || isStaff(state.user)); }
  /* thread-view role badge: admin filled orange, mod orange, everyone else member green; VIP added on top */
  function postBadges(role, vip) {
    var h = role === 'admin' ? '<span class="badge b-admin">admin</span>'
      : role === 'mod' ? '<span class="badge b-mod">mod</span>'
      : '<span class="badge b-member">member</span>';
    return h + (vip ? '<span class="badge b-vip">VIP</span>' : '');
  }
  /* mirrored 8x8 pixel identicon seeded by username (same algorithm as Claude's thread-view mockup) */
  function identicon(username) {
    var s = String(username || ''), h = 2166136261, g = '', o = '', i, x, y, v, d;
    for (i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    for (y = 1; y < 7; y++) for (x = 1; x < 4; x++) {
      h = Math.imul(h ^ (h >>> 13), 1540483477); v = (h >>> 9) & 7;
      if (v < 4) { d = 'M' + x + ' ' + y + 'h1v1h-1zM' + (7 - x) + ' ' + y + 'h1v1h-1z'; if (v) g += d; else o += d; }
    }
    return '<svg class="face" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true" focusable="false">' +
      (g ? '<path class="fg" d="' + g + '"/>' : '') + (o ? '<path class="fo" d="' + o + '"/>' : '') + '</svg>';
  }
  /* small sidebar identicon (hack-site style: one colour picked from the palette, 6x3 mirrored cells) */
  function avatar(name) {
    var s = String(name || ''), h = 7, k = ['#a8ff1e', '#f4b41a', '#ff6a4a', '#dce1d5'], r = '', x, y, c;
    for (c = 0; c < s.length; c++) h = (h * 31 + s.charCodeAt(c)) >>> 0;
    var col = k[h % 4];
    for (y = 0; y < 6; y++) for (x = 0; x < 3; x++) {
      h = (h * 1103515245 + 12345) >>> 0;
      if ((h >> 16) & 1) r += '<path d="M' + (x + 1) + ' ' + (y + 1) + 'h1v1h-1zM' + (6 - x) + ' ' + (y + 1) + 'h1v1h-1z"/>';
    }
    return '<svg class="av" viewBox="0 0 8 8" fill="' + col + '" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path d="M0 0h8v8H0z" fill="#000"/>' + r + '</svg>';
  }

  var KNOWN = {
    announcements: { name: 'Announcements', description: 'Releases, updates and status notes.' },
    support: { name: 'Support & Bug Reports', description: 'Something broken? Post your Mac, macOS version, build and what happened.' },
    guides: { name: 'Guides & Tips', description: 'Setups, aim points, shell choices and map tricks.' },
    general: { name: 'General', description: 'Anything War Thunder, tanks and gunnery.' },
    insiders: { name: 'The Insider Lounge', description: 'Customers only. Builds, beta tests and the roadmap. Unlocks with your licence key.' }
  };
  var STAFF = { wtassist: 'admin', ren: 'mod' };

  /* ---------- state + api ---------- */
  var state = { token: null, user: null, timer: null, seq: 0, home: null, filter: 'All', query: '', shouts: [], shoutDraft: '', pendingUnlock: false };
  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function loadSession() {
    try {
      state.token = localStorage.getItem(TOKEN_KEY) || null;
      state.user = state.token ? JSON.parse(localStorage.getItem(USER_KEY) || 'null') : null;
      if (state.user && !state.user.username) state.user = null;
    } catch (e) { state.token = null; state.user = null; }
  }
  function setSession(token, user) { state.token = token; state.user = user; store(TOKEN_KEY, token); store(USER_KEY, JSON.stringify(user)); }
  function clearSession() { state.token = null; state.user = null; store(TOKEN_KEY, null); store(USER_KEY, null); }

  function api(path, opts) {
    opts = opts || {};
    var headers = {}, t = state.token;
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (t && opts.auth !== false) headers['Authorization'] = 'Bearer ' + t;
    return fetch(API + path, {
      method: opts.method || 'GET', headers: headers, cache: 'no-store',
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!res.ok || !data || data.ok === false) {
          var err = new Error((data && data.message) || ('Request failed (' + res.status + ')'));
          err.code = (data && data.code) || ('HTTP_' + res.status); err.status = res.status; throw err;
        }
        return data;
      });
    }, function () {
      var err = new Error('Could not reach the forum server. Check your connection and try again.');
      err.code = 'NETWORK'; throw err;
    });
  }

  /* ---------- toast + status bar ---------- */
  var toastTimer;
  function toast(msg, warn) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.className = 'toast' + (warn ? ' warn' : ''); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, warn ? 5200 : 3800);
  }
  function say(msg, routeLabel) {
    var b = $('#bar-route'), m = $('#bar-msg');
    if (b && routeLabel) b.textContent = '[forum] ' + routeLabel;
    if (m && msg) m.textContent = msg;
  }
  var guestMsg = 'Browsing as guest. Log in to post.';
  function idleMsg() { return state.user ? 'Signed in as ' + state.user.username + (isVip() ? ' (VIP).' : '.') : guestMsg; }

  /* ---------- modals ---------- */
  var modalReturn = null;
  function openModal(id, focusSel) {
    var m = $(id); if (!m) return;
    if (!m.hidden && modalReturn) { var f0 = $(focusSel || 'input,select,textarea,button', m); if (f0) f0.focus(); return; }
    document.querySelectorAll('.modal').forEach(function (x) { if (x !== m) x.hidden = true; });
    modalReturn = document.activeElement; m.hidden = false;
    setTimeout(function () { var f = $(focusSel || 'input:not([type=hidden]),select,textarea,button', m); if (f) f.focus(); }, 30);
  }
  function closeModal(keepReturn) {
    var any = false;
    document.querySelectorAll('.modal').forEach(function (m) { if (!m.hidden) { m.hidden = true; any = true; } });
    if (any && !keepReturn && modalReturn) { try { modalReturn.focus(); } catch (e) {} }
    if (!keepReturn) modalReturn = null;
  }
  function setMsg(el, text, ok) { if (!el) return; el.textContent = text || ''; el.className = 'fmsg' + (ok ? ' ok' : ''); }

  function authMsg(code, fallback) {
    switch (code) {
      case 'USERNAME_TAKEN': return 'That username is taken. Pick another.';
      case 'BAD_LOGIN': return 'Wrong username or password.';
      case 'BAD_TOKEN': return 'Your session expired. Log in again.';
      case 'SLOW_DOWN': return 'Slow down: wait about 20 seconds between posts.';
      case 'KEY_INVALID': return 'That key was not accepted. Use the licence key from your Gumroad receipt.';
      case 'KEYCHECK_FAILED': return 'The licence server did not answer. Try again in a minute.';
      case 'NETWORK': return 'Could not reach the forum server. Check your connection and try again.';
      default: return fallback || 'Something went wrong. Try again.';
    }
  }

  /* ---------- header (prompt bar) ---------- */
  function updateWho() {
    var u = state.user, who = $('#who'), prompt = $('#tprompt');
    if (!who) return;
    if (prompt) prompt.innerHTML = u ? '<b>' + esc(u.username) + '</b>@wtassist:~ <i>#</i>' : 'guest@wtassist:~ <i>#</i>';
    if (u) {
      who.innerHTML = '<span class="me">' + esc(u.username) + ' ' + badges(u.role, u.vip) + '</span>' +
        (isVip() ? '' : '<button type="button" class="fbtn sm" data-act="unlock">Unlock VIP</button>') +
        '<a class="fbtn sm o" href="#/new">New thread</a>' +
        '<button type="button" class="fbtn sm" data-act="logout">Logout</button>';
    } else {
      who.innerHTML = '<button type="button" class="fbtn sm" data-act="login">Login</button>' +
        '<button type="button" class="fbtn sm o" data-act="register">Register</button>';
    }
  }
  function openAuth(tab, note) {
    showAuthTab(tab || 'login');
    var n = $('#authNote'); if (n) { n.textContent = note || ''; n.hidden = !note; }
    ['#loginMsg', '#regMsg'].forEach(function (s) { setMsg($(s), ''); });
    openModal('#authModal', tab === 'register' ? '#regUser' : '#loginUser');
  }
  function showAuthTab(tab) {
    var reg = tab === 'register';
    document.querySelectorAll('#authModal [role=tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); });
    $('#loginForm').hidden = reg; $('#registerForm').hidden = !reg;
  }
  function openUnlock() {
    if (!state.user) {
      openAuth('login', 'Log in or create an account first, then enter your licence key to unlock The Insider Lounge.');
      state.pendingUnlock = true; return;
    }
    if (isVip()) { toast('Your account is already unlocked.'); return; }
    setMsg($('#unlockMsg'), '');
    var who = $('#unlockWho');
    if (who) who.textContent = 'Signed in as ' + state.user.username + '. The key stays tied to this account.';
    openModal('#unlockModal', '#keyInput');
  }
  function onAuthed(data, msg) {
    setSession(data.token, data.user);
    updateWho();
    closeModal();
    toast(msg);
    if (state.pendingUnlock) { state.pendingUnlock = false; setTimeout(openUnlock, 120); }
    route(true);
  }
  function doLogout() {
    var p = state.token ? api('/logout', { method: 'POST', body: {} }).catch(function () {}) : Promise.resolve();
    p.then(function () { clearSession(); updateWho(); toast('Logged out.'); route(true); });
  }

  /* ---------- shared fragments ---------- */
  var ICONS = {
    announcements: '<svg class="ico" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 10v6h5l9 5V5l-9 5z"/></svg>',
    support: '<svg class="ico" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 9a4 4 0 1 1 5 4c-1 .5-1 1-1 3M13 20v1"/></svg>',
    guides: '<svg class="ico" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h13l3 3v15H5zM9 11h8M9 15h8"/></svg>',
    general: '<svg class="ico" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5h18v12H12l-5 5v-5H4z"/></svg>',
    insiders: '<svg class="ico" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="Locked"><path d="M5 12h16v11H5zM8 12V8a5 5 0 0 1 10 0v4M13 16v3"/></svg>'
  };
  function unlockPanelHTML(slug) {
    var c = KNOWN[slug] || { name: slug };
    var logged = !!state.user;
    var btn = logged ? '<button type="button" class="fbtn o" data-act="unlock">Unlock with licence key</button>'
      : '<button type="button" class="fbtn o" data-act="unlock">Log in and unlock</button>';
    return '<section class="unlock" aria-labelledby="unlock-title">' +
      '<h3 id="unlock-title">' + esc(c.name) + ' is for verified customers</h3>' +
      '<p>This board is for verified customers. Unlock it with your licence key. ' + (logged ? '' : 'Log in first, or create a free account, then enter the key from your Gumroad receipt.') + '</p>' +
      '<p class="dim">Inside: release builds, beta tests and roadmap notes. A valid Monthly, Yearly or Lifetime key opens it for as long as the plan runs.</p>' +
      btn + '</section>';
  }
  function pagerHTML(page, pages, hrefFor) {
    if (!pages || pages <= 1) return '';
    var h = '<nav class="pager" aria-label="Pages"><span class="pginfo">Page ' + page + ' of ' + pages + '</span>';
    if (page > 1) h += '<a class="fbtn sm" href="' + hrefFor(page - 1) + '" rel="prev">← Prev</a>';
    for (var i = 1; i <= pages; i++) {
      if (pages > 7 && i > 2 && i < pages - 1 && Math.abs(i - page) > 1) { if (i === 3 || i === pages - 2) h += '<span class="dim">…</span>'; continue; }
      h += i === page ? '<span class="fbtn sm" aria-current="page">' + i + '</span>' : '<a class="fbtn sm" href="' + hrefFor(i) + '">' + i + '</a>';
    }
    if (page < pages) h += '<a class="fbtn sm" href="' + hrefFor(page + 1) + '" rel="next">Next →</a>';
    return h + '</nav>';
  }
  function crumbs(items) {
    var h = '<nav class="crumbs" aria-label="Breadcrumb">';
    items.forEach(function (it, i) {
      if (i) h += '<span aria-hidden="true">/</span>';
      h += it.href ? '<a href="' + it.href + '">' + esc(it.label) + '</a>' : '<span aria-current="page">' + esc(it.label) + '</span>';
    });
    return h + '</nav>';
  }
  function loadingHTML(what) {
    return '<div class="win"><div class="whead"><h2>' + esc(what || 'loading') + '</h2></div><p class="loading">Fetching data from api.wtassist.net … <span class="cur" aria-hidden="true"></span></p></div>';
  }
  function errorHTML(err, retryLabel) {
    var code = err && err.code ? err.code : 'ERROR';
    var msg = err && err.message ? err.message : 'Request failed.';
    if (code === 'NETWORK') msg = 'Could not reach the forum server. Check your connection and try again.';
    return '<div class="win"><div class="whead"><h2>error ' + esc(code) + '</h2></div><div class="err"><p>' + esc(msg) + '</p>' +
      '<button type="button" class="fbtn" data-act="retry">' + esc(retryLabel || 'Try again') + '</button></div></div>';
  }
  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

  /* ---------- routing ---------- */
  function parseRoute() {
    var raw = (location.hash || '#/').replace(/^#/, '');
    var q = raw.indexOf('?') >= 0 ? raw.slice(raw.indexOf('?') + 1) : '';
    var pm = q.match(/(?:^|&)page=(\d+)/), page = pm ? Math.max(1, parseInt(pm[1], 10) || 1) : 1;
    var path = raw.split('?')[0], m;
    if ((m = path.match(/^\/c\/([A-Za-z0-9_-]+)\/?$/))) return { name: 'category', slug: m[1].toLowerCase(), page: page };
    if ((m = path.match(/^\/t\/(\d+)\/?$/))) return { name: 'thread', id: parseInt(m[1], 10), page: page };
    if (/^\/new\/?$/.test(path)) return { name: 'new' };
    if (/^\/?$/.test(path)) return { name: 'home' };
    return { name: 'unknown' };
  }

  /* ---------- home ---------- */
  var SHOUTS = [
    ['wtassist', '1.0.12 is out. Read the notes before asking.'],
    ['ren', 'LOCK label guide is up in Guides & Tips.'],
    ['kestrel', 'HEAT or dart? Tried both, the guide is right.'],
    ['brick', 'loader stuck at "waiting for game" again.'],
    ['ren', 'check the install step in the guide. it is always the install step.'],
    ['wtassist', 'reminder: never paste your licence key in here.'],
    ['kestrel', '...'],
    ['wtassist', 'key revoked, new one sent. carry on.']
  ];
  function shoutsHTML() {
    return SHOUTS.map(function (s) { return [s[0], s[1], false]; })
      .concat(state.shouts.map(function (m) { return ['guest', m, true]; }))
      .map(function (s) { return '<li><b' + (s[2] ? ' class="a"' : '') + '>' + esc(s[0]) + ':</b> ' + esc(s[1]) + '</li>'; }).join('');
  }
  function filterTabsHTML() {
    return FILTERS.map(function (g) {
      return '<button type="button" data-filter="' + g + '" aria-pressed="' + (g === state.filter) + '">' + g + '</button>';
    }).join('') + '<input id="latest-q" type="search" placeholder="Title or author" aria-label="Filter threads by title or author" autocomplete="off" value="' + esc(state.query) + '">';
  }
  function latestRows(list) {
    var f = state.filter, q = String(state.query || '').trim().toLowerCase();
    var rows = list.filter(function (t) {
      var tag = splitTitle(t.title).tag;
      if (f !== 'All' && tag !== f) return false;
      if (!q) return true;
      return (t.title + ' ' + t.author + ' ' + (t.last_post_by || '') + ' ' + (t.category_name || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (!rows.length) return '<tr class="emptyrow"><td class="empty-cell" colspan="5"><span class="dim">No thread matches. Press All or try another word.</span></td></tr>';
    return rows.map(function (t) {
      var sp = splitTitle(t.title);
      return '<tr class="on">' +
        '<td class="tagcol">' + (sp.tag ? '<span class="lbl tag ' + sp.tag + '">[' + sp.tag + ']</span>' : '<span class="d">—</span>') + '</td>' +
        '<td class="tt"><a href="#/t/' + t.id + '">' + esc(sp.text) + '</a>' +
        '<span class="by">' + (t.pinned ? '<span class="pin">pinned</span> ' : '') + '<span class="catname">in ' + esc(t.category_name || '') + '</span><span class="m">by ' + esc(t.author) + '</span></span></td>' +
        '<td class="author">' + esc(t.author) + '</td>' +
        '<td class="n a rp">' + num(t.replies) + '</td>' +
        '<td class="last">' + esc(ago(t.last_post_at || t.created_at)) + '<em>' + esc(t.last_post_by || t.author) + '</em></td></tr>';
    }).join('');
  }
  function paintLatest() {
    var d = state.home; if (!d) return;
    var list = d.latest_threads || [], body = $('#latest-body'), tabs = $('#latest-tabs');
    if (tabs) tabs.querySelectorAll('[data-filter]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter)); });
    if (body) body.innerHTML = latestRows(list);
    var count = $('#latest-count');
    if (count) {
      var shown = body ? body.querySelectorAll('tr.on').length : 0;
      var filtered = state.filter !== 'All' || String(state.query || '').trim();
      count.textContent = shown + ' shown' + (filtered ? ' of ' + list.length : '');
    }
  }
  function homeHTML(d) {
    var cats = d.categories || [], pub = [], priv = [];
    cats.forEach(function (c) { (c.is_private ? priv : pub).push(c); });
    var vip = isVip(), boards = '';
    pub.concat(priv).forEach(function (c) {
      var locked = !!c.is_private && !vip, lp = c.last_post, slug = esc(c.slug);
      var action = '', last = '';
      if (c.is_private && !vip) action = '<button type="button" class="unl" data-act="unlock">Unlock with licence key</button>';
      else if (c.is_private) action = '<a class="unl solid" href="#/c/' + slug + '">Open board</a>';
      if (!locked) {
        last = lp
          ? '<a class="lpt" href="#/t/' + lp.thread_id + '"><em>' + esc(lp.thread_title || 'Open thread') + '</em></a><span class="lpm">' + esc(ago(lp.created_at)) + ', ' + esc(lp.author || '') + '</span>'
          : (c.is_private ? '<span class="lpm">No threads yet</span>' : '');
      }
      boards += '<li class="' + (locked ? 'lock' : 'on') + '">' + (ICONS[c.slug] || ICONS.general) +
        '<div class="bi"><h3><a class="bn" href="#/c/' + slug + '">' + esc(c.name) + '</a></h3>' +
        '<span class="by">' + esc(c.description || '') + '</span>' +
        '<span class="sr">' + num(c.threads) + (locked ? ' threads inside, ' : ' threads, ') + num(c.posts) + ' posts</span></div>' +
        '<span class="n bc">' + num(c.threads) + '</span>' +
        '<span class="n pc">' + num(c.posts) + '</span>' +
        '<div class="last">' + last + action + '</div></li>';
    });
    var online = d.online || [], staff = [], seen = {}, members = [];
    function isStaffRole(r) { return r === 'admin' || r === 'mod'; }
    Object.keys(STAFF).forEach(function (n) {
      var hit = null;
      online.forEach(function (u) { if (!hit && String(u.username).toLowerCase() === n) hit = u; });
      if (hit) { staff.push({ username: hit.username, role: hit.role || STAFF[n], on: true }); seen[n] = 1; }
      else staff.push({ username: n, role: STAFF[n], on: false });
    });
    online.forEach(function (u) {
      var k = String(u.username).toLowerCase();
      if (isStaffRole(u.role)) { if (!seen[k]) { staff.push({ username: u.username, role: u.role, on: true }); seen[k] = 1; } }
      else members.push(u);
    });
    var staffOn = staff.filter(function (u) { return u.on; }).length;
    var staffHTML = staff.map(function (u) {
      var label = u.role === 'admin' ? 'admin · core dev' : 'moderator · guides';
      return '<div class="row">' + avatar(u.username) + '<div><b>' + esc(u.username) + '</b><small>' + label + '</small></div>' +
        '<span class="' + (u.on ? 'g' : 'd') + '">' + (u.on ? 'online' : 'offline') + '</span></div>';
    }).join('');
    var also = members.length
      ? 'Also here: ' + members.map(function (u) { return esc(u.username) + (u.vip ? ' (VIP)' : ''); }).join(', ')
      : 'No other members online right now.';
    var s = d.stats || {}, nm = s.newest_member || {};
    return '<section class="top"><div class="w topin"><h1>Forum</h1><div>' +
      '<p class="tag">Search first, bring your log, and never paste your key.</p>' +
      '<p class="d sub">WT Assist community board for War Thunder on macOS. Releases, install help, guides and builds. Free account to post; The Insider Lounge opens with your licence key.</p></div></div></section>' +
      '<main class="w hub"><div class="col">' +
      '<section class="panel boards" id="boards" aria-labelledby="boardsH">' +
      '<div class="whead bar"><h2 id="boardsH">Boards</h2><span>pick a board to open it</span></div>' +
      '<div class="thead" aria-hidden="true"><span>Board</span><span class="n">Threads</span><span class="n">Posts</span><span>Last post</span></div>' +
      '<ul class="boards-list">' + (boards || '<li class="on"><span class="by">No boards returned.</span></li>') + '</ul></section>' +
      '<section class="panel" id="threads" aria-labelledby="latestH">' +
      '<div class="whead bar"><h2 id="latestH">Latest threads</h2><span id="latest-count" role="status"></span></div>' +
      '<div class="tools" id="latest-tabs" role="group" aria-label="Filter threads by tag">' + filterTabsHTML() + '</div>' +
      '<div class="tblwrap"><table class="tbl latest"><colgroup><col><col><col><col><col></colgroup>' +
      '<thead><tr><th>Tag</th><th>Thread</th><th>Author</th><th class="n">Replies</th><th>Last post</th></tr></thead>' +
      '<tbody id="latest-body"></tbody></table></div></section>' +
      '</div><aside class="col side" aria-label="Forum sidebar">' +
      '<section class="panel staff" aria-labelledby="staffH"><div class="whead bar"><h3 id="staffH">Staff online</h3><span class="' + (staffOn ? 'g' : 'd') + '">' + staffOn + ' of ' + staff.length + ' online</span></div>' +
      staffHTML + '<p class="also">' + esc(also) + '</p></section>' +
      '<section class="panel stats" aria-labelledby="statsH"><div class="whead bar"><h3 id="statsH">Forum stats</h3><span>' + num(online.length) + ' online</span></div><dl class="st">' +
      '<div class="cell"><dt>members</dt><dd>' + num(s.members) + '</dd></div>' +
      '<div class="cell"><dt>threads</dt><dd>' + num(s.threads) + '</dd></div>' +
      '<div class="cell"><dt>posts</dt><dd>' + num(s.posts) + '</dd></div>' +
      '<div class="cell online"><dt>online now</dt><dd>' + num(online.length) + '</dd></div>' +
      '<div class="newest"><dt>Newest member:</dt><dd>' + esc(nm.username || '—') + (nm.created_at ? ' <span class="d">· ' + esc(ago(nm.created_at)) + '</span>' : '') + '</dd></div></dl></section>' +
      '<section class="panel sh" aria-labelledby="shoutH"><div class="whead bar"><h3 id="shoutH">Shoutbox</h3><span>be brief</span></div>' +
      '<ul id="sb" tabindex="0" aria-label="Shoutbox messages">' + shoutsHTML() + '</ul>' +
      '<form class="say" id="sf"><input id="shout" maxlength="120" autocomplete="off" placeholder="Say something" aria-label="Your shout" value="' + esc(state.shoutDraft) + '"><button type="submit">Send</button></form></section>' +
      '</aside></main>';
  }
  function paintHome(d, keep) {
    if (!$('#app')) return;
    var y = window.scrollY, active = keep ? document.activeElement : null;
    var fid = active && active.id && app.contains(active) ? active.id : '';
    var sel = fid && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    app.innerHTML = homeHTML(d); paintLatest();
    var sb = $('#sb'); if (sb) sb.scrollTop = sb.scrollHeight;
    if (fid) {
      var el = document.getElementById(fid);
      if (el) { try { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) el.setSelectionRange(sel[0], sel[1]); } catch (e) {} }
    }
    if (y || keep) window.scrollTo(0, y);
    if (state.scrollTo === 'boards') {
      state.scrollTo = null; var b = $('#boards'); if (b) { try { b.scrollIntoView({ block: 'start' }); } catch (e) {} }
    }
  }
  function renderHome(seq, silent) {
    if (!silent) { app.innerHTML = loadingHTML('forum --home'); say('Loading the boards …', '0:home'); }
    api('/home').then(function (d) {
      if (seq !== state.seq || parseRoute().name !== 'home') return;
      var first = !state.home; state.home = d; paintHome(d, !first); say(idleMsg(), '0:home');
      stopTimer();
      state.timer = setInterval(function () {
        if (document.visibilityState !== 'visible' || parseRoute().name !== 'home') return;
        api('/home').then(function (d2) { if (parseRoute().name === 'home' && state.home) { state.home = d2; paintHome(d2, true); } }).catch(function () {});
      }, 60000);
    }).catch(function (err) {
      if (seq !== state.seq) return;
      state.home = null;
      app.innerHTML = errorHTML(err, 'Reload home'); say('Could not load the forum. ' + err.message, '0:home');
    });
  }
  /* ---------- composer (shared by category view and #/new) ---------- */
  function formHTML(o) {
    var sel = '';
    if (!o.slug) {
      sel = '<label for="' + o.p + 'Cat">Board<span class="hint">' + esc(o.note || 'Pick the closest board.') + '</span></label>' +
        '<select class="inp" id="' + o.p + 'Cat" name="category_slug" required>' +
        o.cats.map(function (c) { return '<option value="' + esc(c.slug) + '">' + esc(c.name) + '</option>'; }).join('') + '</select>';
    }
    return '<form class="form" data-composer="' + esc(o.slug || '') + '" novalidate>' + sel +
      '<label for="' + o.p + 'Title">Title<span class="hint">3–110 characters. Start with [Release], [Guide], [Help], [Bug] or [Build] to get a badge.</span></label>' +
      '<input class="inp" id="' + o.p + 'Title" name="title" type="text" maxlength="110" required autocomplete="off" placeholder="[Help] Turret timer missing on the M1 Abrams">' +
      '<label for="' + o.p + 'Body">Body<span class="hint">1–8000 characters. Plain text with **bold**, *italic*, `code`, &gt; quotes and links.</span></label>' +
      '<textarea class="inp" id="' + o.p + 'Body" name="body" maxlength="8000" required placeholder="Mac model, macOS version, build and what happened."></textarea>' +
      '<div class="row"><button class="btn go" type="submit">Post thread</button><span class="fmsg" role="status" data-msg></span></div></form>';
  }
  function wireComposer(form, fixedSlug) {
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('[data-msg]', form), btn = $('button[type=submit]', form);
      var ti = form.elements.title, bo = form.elements.body, ca = form.elements.category_slug;
      var title = (ti.value || '').trim(), body = (bo.value || '').trim(), slug = fixedSlug || (ca && ca.value) || '';
      if (title.length < 3 || title.length > 110) { setMsg(msg, 'Title needs 3 to 110 characters.'); ti.focus(); return; }
      if (body.length < 1) { setMsg(msg, 'Write a body first.'); bo.focus(); return; }
      if (body.length > 8000) { setMsg(msg, 'Body is over 8000 characters.'); bo.focus(); return; }
      if (!slug) { setMsg(msg, 'Pick a board first.'); return; }
      btn.disabled = true; setMsg(msg, 'Posting …', true);
      api('/thread', { method: 'POST', body: { category_slug: slug, title: title, body: body } }).then(function (d) {
        toast('Thread posted.');
        state.composerOpen = false;
        var next = '#/t/' + d.thread_id;
        if (location.hash === next) route(); else location.hash = next;
      }).catch(function (err) {
        var m;
        if (err.code === 'SLOW_DOWN') m = authMsg('SLOW_DOWN');
        else if (slug === 'announcements' && (err.code === 'FORBIDDEN' || err.status === 403)) m = 'Only staff can start threads in Announcements. Post in Support, Guides or General instead.';
        else if (err.code === 'VIP_REQUIRED') m = 'This board is for verified customers. Unlock it with your licence key.';
        else m = authMsg(err.code, err.message);
        setMsg(msg, m); toast(m, true); btn.disabled = false;
      });
    });
  }

  /* ---------- category view ---------- */
  function bandHTML(crumbsHTML, titleHTMLStr, desc, metaHTML, actionsHTML) {
    return '<section class="band"><div class="w">' + crumbsHTML +
      '<div class="boardline"><div><h1 class="big">' + titleHTMLStr + '</h1>' +
      (desc ? '<p class="desc">' + esc(desc) + '</p>' : '') +
      (metaHTML ? '<p class="meta">' + metaHTML + '</p>' : '') + '</div>' +
      (actionsHTML ? '<div class="board-act">' + actionsHTML + '</div>' : '') + '</div></div></section>';
  }
  function paintLockedCategory(slug) {
    var c = KNOWN[slug] || { name: slug, description: '' };
    app.innerHTML = bandHTML(crumbs([{ label: 'Forum home', href: '#/' }, { label: c.name }]),
        esc(c.name) + ' <span class="badge b-vip">VIP</span>', c.description, '<span>Licence holders only</span>', '') +
      '<div class="w pagecol"><section class="win"><div class="whead bar"><h2>board --' + esc(slug) + '</h2><span>private board</span></div>' +
      '<div class="pad">' + unlockPanelHTML(slug) + '</div></section></div>';
    say(state.user ? 'The Insider Lounge needs a licence key. Unlock it on this page.' : 'The Insider Lounge is locked. Log in first, then enter your licence key.', '0:home/' + slug + ' [locked]');
  }
  function renderCategory(slug, page, seq) {
    app.innerHTML = loadingHTML('board --' + slug); say('Loading the board …', '0:home/' + slug);
    api('/category?slug=' + encodeURIComponent(slug) + '&page=' + page).then(function (d) {
      if (seq !== state.seq) return;
      paintCategory(d, slug, page);
      say(idleMsg(), '0:home/' + slug + (page > 1 ? '?page=' + page : ''));
    }).catch(function (err) {
      if (seq !== state.seq) return;
      if (err.code === 'VIP_REQUIRED' || (slug === 'insiders' && !isVip() && err.status === 403)) { paintLockedCategory(slug); return; }
      if (err.status === 404 || err.code === 'NOT_FOUND') {
        app.innerHTML = '<div class="w pagecol">' + crumbs([{ label: 'Forum home', href: '#/' }, { label: 'Not found' }]) +
          '<section class="win"><div class="whead bar"><h2>board not found</h2></div><div class="pad"><p>No board named “' + esc(slug) + '”. <a class="g" href="#/">Back to the forum home</a>.</p></div></section></div>';
        say('No such board.', '404'); return;
      }
      app.innerHTML = '<div class="w pagecol">' + crumbs([{ label: 'Forum home', href: '#/' }]) + errorHTML(err, 'Reload board') + '</div>';
      say('Could not load the board. ' + err.message, 'error');
    });
  }
  function paintCategory(d, slugArg, pageArg) {
    var c = d.category || {}, k = KNOWN[c.slug || slugArg] || {}, slug = c.slug || slugArg;
    var name = c.name || k.name || slug, desc = c.description || k.description || '';
    var threads = d.threads || [], pages = d.pages || 1, page = d.page || pageArg || 1, total = d.total || 0;
    var staff = isStaff(state.user), logged = !!state.user, vip = isVip();
    var staffOnly = !!(c.staff_only_threads != null ? c.staff_only_threads : (slug === 'announcements'));
    var canPost = logged && (!staffOnly || staff) && (!c.is_private || vip);
    if (staffOnly && !staff && c.staff_only_threads == null) canPost = false;
    var rows = threads.map(function (t) {
      var sp = splitTitle(t.title);
      var flags = (t.pinned ? '<span class="pin">pinned</span> ' : '') + (t.locked ? '<span class="pin dim">locked</span> ' : '');
      return '<tr class="on">' +
        '<td class="tagcol">' + (sp.tag ? '<span class="lbl tag ' + sp.tag + '">[' + sp.tag + ']</span>' : '<span class="d">—</span>') + '</td>' +
        '<td class="tt"><a href="#/t/' + t.id + '">' + esc(sp.text) + '</a>' +
        (flags || true ? '<span class="by">' + flags + '<span class="m">by ' + esc(t.author) + '</span></span>' : '') + '</td>' +
        '<td class="author">' + esc(t.author) + ' ' + badges(t.role, t.vip) + '</td>' +
        '<td class="n rp">' + num(t.replies) + '</td>' +
        '<td class="n views">' + num(t.views) + '</td>' +
        '<td class="last">' + esc(ago(t.last_post_at || t.created_at)) + '<em>' + esc(t.last_post_by || t.author) + '</em></td></tr>';
    }).join('') || '<tr class="emptyrow"><td class="empty-cell" colspan="6"><span class="dim">No threads yet. ' + (canPost ? 'Start the first one.' : '') + '</span></td></tr>';
    var btn = '', composer = '';
    if (canPost) {
      btn = '<button type="button" class="fbtn o" data-act="toggle-composer" aria-expanded="' + (state.composerOpen ? 'true' : 'false') + '" aria-controls="composer">New thread</button>';
      composer = '<section class="win panel" id="composer"' + (state.composerOpen ? '' : ' hidden') + '><div class="whead bar"><h2>new thread --' + esc(slug) + '</h2><span>title, body, post</span></div>' + formHTML({ slug: slug, p: 'nc' }) + '</section>';
    } else if (!logged) {
      btn = '<button type="button" class="fbtn o" data-act="login">Log in to post</button>';
    } else if (staffOnly) {
      composer = '<section class="win panel"><div class="whead bar"><h2>new thread --' + esc(slug) + '</h2><span>staff only</span></div><p class="loading">Announcements are posted by staff. Start a thread in <a class="g" href="#/c/support">Support</a>, <a class="g" href="#/c/guides">Guides</a> or <a class="g" href="#/c/general">General</a> instead.</p></section>';
    }
    var tags = (c.is_private || slug === 'insiders' ? ' <span class="badge b-vip">VIP</span>' : '') + (staffOnly ? ' <span class="badge b-admin">staff threads</span>' : '');
    app.innerHTML = bandHTML(crumbs([{ label: 'Forum home', href: '#/' }, { label: name }]),
        esc(name) + tags, desc, '<span class="a">' + num(total) + ' threads</span>' + (pages > 1 ? '<span>Page ' + page + ' of ' + pages + '</span>' : ''), btn) +
      '<div class="w pagecol"><section class="panel" aria-labelledby="catH">' +
      '<div class="whead bar"><h2 id="catH">Threads</h2><span>newest activity first</span></div>' +
      '<div class="tblwrap"><table class="tbl cat"><colgroup><col><col><col><col><col><col></colgroup>' +
      '<thead><tr><th>Tag</th><th>Thread</th><th>Author</th><th class="n">Replies</th><th class="n">Views</th><th>Last post</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      pagerHTML(page, pages, function (p) { return '#/c/' + slug + (p > 1 ? '?page=' + p : ''); }) + '</section>' + composer + '</div>';
    wireComposer($('#composer form', app), slug);
    if (canPost && state.composerOpen) { var ti = $('#ncTitle'); if (ti) ti.focus(); }
  }

  /* ---------- #/new ---------- */
  function renderNew(seq) {
    if (!state.user) {
      app.innerHTML = bandHTML(crumbs([{ label: 'Forum home', href: '#/' }, { label: 'New thread' }]), 'New thread', 'Start a thread on the WT Assist board.', '<span>Free account</span>', '') +
        '<div class="w pagecol"><section class="win"><div class="whead bar"><h2>new thread</h2><span>login required</span></div><div class="pad">' +
        '<p class="lead">Log in to start a thread. Accounts are free: pick a username and a password.</p>' +
        '<div class="board-act"><button type="button" class="fbtn o" data-act="login">Login</button> <button type="button" class="fbtn" data-act="register">Register</button></div></div></section></div>';
      say('Log in to start a thread.', '0:new'); return;
    }
    var cats = ['support', 'guides', 'general'].concat(isVip() ? ['insiders'] : []);
    if (isStaff(state.user)) cats.unshift('announcements');
    var list = cats.map(function (s) { return { slug: s, name: KNOWN[s].name }; });
    var prefer = state.newCat && cats.indexOf(state.newCat) >= 0 ? state.newCat : (cats.indexOf('general') >= 0 ? 'general' : cats[0]);
    app.innerHTML = bandHTML(crumbs([{ label: 'Forum home', href: '#/' }, { label: 'New thread' }]), 'New thread',
        'Pick a board, write a title and bring the details: Mac, macOS version, build, what happened.',
        '<span>' + (isVip() ? '<span class="a">VIP account</span> · The Insider Lounge is available' : 'Free account · The Insider Lounge appears here once your account is unlocked with a licence key') + '</span>', '') +
      '<div class="w pagecol"><section class="win panel" aria-labelledby="newH"><div class="whead bar"><h2 id="newH">new thread</h2><span>title + body</span></div>' +
      formHTML({ slug: '', cats: list, p: 'nt', note: isVip() ? 'The Insider Lounge is listed for VIP accounts.' : 'The Insider Lounge appears here once your account is unlocked with a licence key.' }) + '</section></div>';
    var form = $('#app form[data-composer]');
    if (form && form.elements.category_slug) form.elements.category_slug.value = prefer;
    wireComposer(form, '');
    say(idleMsg(), '0:new');
  }
  /* ---------- thread view (window-card posts, identicon author column, reply window) ---------- */
  var REPLY_MAX = 2000;
  function threadPostHTML(p, n, logged, page) {
    var mine = logged && p.author === state.user.username;
    var staff = p.role === 'admin' || p.role === 'mod';
    return '<article class="win post' + (staff ? ' mod' : '') + (n === 1 && page === 1 ? ' op' : '') + '" id="p' + p.id + '">' +
      '<header class="pmeta"><h2>#' + n + ', <time title="' + esc(longTime(p.created_at)) + '">' + esc(ago(p.created_at)) + '</time>' +
      (p.edited_at ? ' <span class="editnote" title="' + esc(longTime(p.edited_at)) + '">· edited ' + esc(ago(p.edited_at)) + '</span>' : '') + '</h2></header>' +
      '<div class="pbody">' +
      '<div class="pa">' + identicon(p.author) +
      '<div class="who-txt"><span class="nm">' + esc(p.author) + (mine ? ' <span class="badge b-you">you</span>' : '') + '</span>' +
      '<span class="pbadges">' + postBadges(p.role, p.vip) + '</span></div>' +
      '<span class="meta">' + num(p.author_posts) + (p.author_posts === 1 ? ' post' : ' posts') + '</span></div>' +
      '<div class="pb"><div class="body md">' + md(p.body) + '</div>' +
      '<div class="acts"><button type="button" class="reply-btn" data-reply="' + esc(p.author) + '" aria-label="Reply to ' + esc(p.author) + '">Reply</button></div></div>' +
      '</div></article>';
  }
  /* per-post Reply button: quote the author in the reply box (when logged in) and bring it into view */
  function replyTo(name) {
    var ta = $('#replyBody', app);
    if (ta) {
      var mention = '@' + name + ' ', v = ta.value, sep = v && !/\s$/.test(v) ? '\n' : '';
      if (v.indexOf(mention) < 0) {
        if (v.length + sep.length + mention.length <= REPLY_MAX) ta.value = v + sep + mention;
        else if (v.length + mention.length <= REPLY_MAX) ta.value = v + mention;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      try { ta.scrollIntoView({ block: 'center' }); } catch (e) {}
      ta.focus({ preventScroll: true });
      return;
    }
    var box = $('.login-note', app) || $('.locked-note', app);
    if (!box) return;
    try { box.scrollIntoView({ block: 'center' }); } catch (e) {}
    var f = $('button, a', box); if (f) f.focus({ preventScroll: true });
  }
  function paintThread(d, id, pageArg) {
    var t = d.thread || {}, posts = d.posts || [], pages = d.pages || 1, page = d.page || pageArg || 1;
    var slug = t.category_slug || '', cname = t.category_name || (KNOWN[slug] && KNOWN[slug].name) || slug || 'Board';
    var logged = !!state.user, base = (page - 1) * 20;
    var postsHTML = posts.map(function (p, i) { return threadPostHTML(p, base + i + 1, logged, page); }).join('') ||
      '<div class="win"><p class="loading">No posts in this thread yet.</p></div>';
    var foot;
    if (t.locked) {
      foot = '<div class="win locked-note"><span class="or">[locked]</span><span>This thread is locked. New replies are closed.</span></div>';
    } else if (logged) {
      foot = '<section class="win rep reply-win" aria-labelledby="replyH">' +
        '<form class="reply-form" id="replyForm" novalidate>' +
        '<div class="bar"><h2 id="replyH">reply.txt</h2><span class="rwho">reply as <b>' + esc(state.user.username) + '</b> ' + badges(state.user.role, state.user.vip) + '</span></div>' +
        '<label class="sr" for="replyBody">Your reply</label>' +
        '<textarea id="replyBody" name="body" maxlength="' + REPLY_MAX + '" required placeholder="Say what you tried and what the log says. **bold**, *italic*, `code`, &gt; quotes, links. One post per 20 s." aria-describedby="replyCount replyMsg"></textarea>' +
        '<div class="foot send"><span class="d" id="replyCount">' + REPLY_MAX + ' characters left</span><span class="rhint d">**bold** *italic* `code` · &gt; quotes · @mention · one post per 20 s</span><span class="fmsg" role="status" id="replyMsg"></span>' +
        '<button class="btn go" type="submit">Post reply</button></div></form></section>';
    } else {
      foot = '<section class="win login-note" aria-labelledby="loginH"><div class="bar"><h2 id="loginH">reply.txt</h2><span>posting as guest</span></div>' +
        '<div class="note-in"><span>Log in to reply. Accounts are free: pick a username and a password.</span><span class="note-acts"><button type="button" class="fbtn sm" data-act="login">Login</button>' +
        '<button type="button" class="fbtn sm o" data-act="register">Register</button></span></div></section>';
    }
    app.innerHTML = '<div class="thread-view">' +
      '<section class="band"><div class="w">' +
      crumbs([{ label: 'Forum', href: '#/' }, { label: cname, href: slug ? '#/c/' + slug : '#/' }]) +
      '<div class="th-head"><h1 class="big" id="thH">' + titleHTML(t.title) + '</h1><p class="thread-meta meta">' +
      '<span>Started by <b>' + esc(t.author || 'unknown') + '</b> ' + badges(t.role, t.vip) + '</span>' +
      '<span>' + num(t.replies) + (t.replies === 1 ? ' reply' : ' replies') + '</span><span>' + num(t.views) + (t.views === 1 ? ' view' : ' views') + '</span>' +
      '<span title="' + esc(longTime(t.created_at)) + '">' + esc(ago(t.created_at)) + '</span>' +
      (t.pinned ? '<span class="a">[pinned]</span>' : '') + (t.locked ? '<span class="a">[locked]</span>' : '') + '</p></div></div></section>' +
      '<div class="w"><div class="posts">' + postsHTML + '</div>' +
      pagerHTML(page, pages, function (p) { return '#/t/' + id + (p > 1 ? '?page=' + p : ''); }) + foot + '</div></div>';
    say(idleMsg(), '1:thread*');
    var form = $('#replyForm', app), ta = $('#replyBody', app), count = $('#replyCount', app);
    if (ta && count) {
      var left = function () { count.textContent = Math.max(0, REPLY_MAX - ta.value.length) + ' characters left'; };
      ta.addEventListener('input', left); left();
    }
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#replyMsg', form), btn = $('button[type=submit]', form), body = ta.value.trim();
      if (!body) { setMsg(msg, 'Write a reply first.'); ta.focus(); return; }
      if (body.length > REPLY_MAX) { setMsg(msg, 'Replies are limited to ' + REPLY_MAX + ' characters.'); ta.focus(); return; }
      btn.disabled = true; setMsg(msg, 'Posting …', true);
      api('/reply', { method: 'POST', body: { thread_id: id, body: body } }).then(function (r) {
        toast('Reply posted.');
        state.scrollPost = r.post_id;
        var next = posts.length >= 20 ? page + 1 : page, target = '#/t/' + id + (next > 1 ? '?page=' + next : '');
        if (location.hash === target) route(); else location.hash = target;
      }).catch(function (err) {
        var m = err.code === 'THREAD_LOCKED' || err.code === 'LOCKED' ? 'This thread is locked.' : authMsg(err.code, err.message);
        if (err.code === 'BAD_TOKEN') {
          // Session is gone: drop it and re-render so the page switches to "Log in to reply".
          clearSession(); updateWho(); toast(m, true); route(); return;
        }
        setMsg(msg, m); toast(m, true); btn.disabled = false;
      });
    });
    if (state.scrollPost) {
      var el = $('#p' + state.scrollPost); state.scrollPost = null;
      if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} }
    }
  }
  function renderThread(id, page, seq) {
    if (!state.threadId || state.threadId !== id) { app.innerHTML = loadingHTML('thread #' + id); say('Loading the thread …', '1:thread*'); }
    state.threadId = id;
    api('/thread?id=' + id + '&page=' + page).then(function (d) {
      if (seq !== state.seq) return;
      paintThread(d, id, page);
    }).catch(function (err) {
      if (seq !== state.seq) return;
      if (err.code === 'VIP_REQUIRED') {
        app.innerHTML = bandHTML(crumbs([{ label: 'Forum home', href: '#/' }, { label: 'The Insider Lounge', href: '#/c/insiders' }, { label: 'Thread #' + id }]),
            'Thread #' + id + ' <span class="badge b-vip">VIP</span>', '', '<span>This thread is in The Insider Lounge. Unlock it with your licence key.</span>', '') +
          '<div class="w pagecol"><section class="win"><div class="pad">' + unlockPanelHTML('insiders') + '</div></section></div>';
        say('This thread is in The Insider Lounge. Unlock it with your licence key.', '0:home/insiders/t' + id + ' [locked]'); return;
      }
      app.innerHTML = '<div class="w pagecol">' + crumbs([{ label: 'Forum home', href: '#/' }, { label: 'Thread #' + id }]) + errorHTML(err, 'Reload thread') + '</div>';
      say('Could not load the thread. ' + err.message, 'error');
    });
  }

  /* ---------- events ---------- */
  function act(name, el) {
    if (name === 'login') { state.pendingUnlock = false; openAuth('login'); }
    else if (name === 'register') { state.pendingUnlock = false; openAuth('register'); }
    else if (name === 'logout') doLogout();
    else if (name === 'unlock') openUnlock();
    else if (name === 'retry') route();
    else if (name === 'close-modal') closeModal();
    else if (name === 'toggle-composer') {
      state.composerOpen = !state.composerOpen;
      var c = $('#composer'); if (c) c.hidden = !state.composerOpen;
      if (el && el.getAttribute('aria-controls') === 'composer') el.setAttribute('aria-expanded', String(state.composerOpen));
      if (state.composerOpen) { var ti = $('#ncTitle'); if (ti) { ti.focus(); try { ti.scrollIntoView({ block: 'center' }); } catch (e) {} } }
    }
  }
  function onClick(e) {
    var t = e.target; if (!t || !t.closest) return;
    var a = t.closest('[data-act]'); if (a) { act(a.dataset.act, a); return; }
    var rp = t.closest('[data-reply]'); if (rp) { replyTo(rp.dataset.reply); return; }
    var sw = t.closest('[data-switch]');
    if (sw) { showAuthTab(sw.dataset.switch); setMsg($('#loginMsg'), ''); setMsg($('#regMsg'), ''); var sf = $(sw.dataset.switch === 'register' ? '#regUser' : '#loginUser'); if (sf) sf.focus(); return; }
    var tab = t.closest('#authModal [role=tab]');
    if (tab) { showAuthTab(tab.dataset.tab); setMsg($('#loginMsg'), ''); setMsg($('#regMsg'), ''); var f = $(tab.dataset.tab === 'register' ? '#regUser' : '#loginUser'); if (f) f.focus(); return; }
    var sc = t.closest('[data-scroll]');
    if (sc) {
      var target = sc.dataset.scroll, here = parseRoute().name === 'home';
      if (target === 'top' && here) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      if (target === 'boards' && here) { e.preventDefault(); var bb = $('#boards'); if (bb) { try { bb.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (er) {} } return; }
      if (target === 'boards') { state.scrollTo = 'boards'; return; }
      return;
    }
    var fl = t.closest('[data-filter]');
    if (fl) { state.filter = fl.dataset.filter; paintLatest(); var nb = document.querySelector('#latest-tabs [data-filter="' + state.filter + '"]'); if (nb) nb.focus(); return; }
    if (t.classList && t.classList.contains('modal')) closeModal();
  }
  /* live search on the home table + local shoutbox (delegated: both are re-rendered by the 60 s refresh) */
  function onInput(e) {
    var t = e.target; if (!t || !t.id) return;
    if (t.id === 'latest-q') { state.query = t.value; paintLatest(); }
    else if (t.id === 'shout') { state.shoutDraft = t.value; }
  }
  function onSubmit(e) {
    var f = e.target; if (!f || f.id !== 'sf') return;
    e.preventDefault();
    var inp = $('#shout', f); if (!inp) return;
    var m = inp.value.trim(); if (!m) return;
    state.shouts.push(m); state.shoutDraft = ''; inp.value = '';
    var sb = $('#sb');
    if (sb) { sb.innerHTML = shoutsHTML(); while (sb.children.length > 80) sb.firstChild.remove(); sb.scrollTop = sb.scrollHeight; }
  }
  function wireForms() {
    var lf = $('#loginForm');
    if (!lf) return;
    lf.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = $('#loginUser').value.trim(), p = $('#loginPass').value, btn = $('button[type=submit]', lf), msg = $('#loginMsg');
      if (!u || !p) { setMsg(msg, 'Enter your username and password.'); return; }
      btn.disabled = true; setMsg(msg, 'Checking …', true);
      api('/login', { method: 'POST', body: { username: u, password: p }, auth: false }).then(function (d) {
        $('#loginPass').value = '';
        onAuthed(d, 'Welcome back, ' + d.user.username + '.');
      }).catch(function (err) { setMsg(msg, authMsg(err.code, err.message)); btn.disabled = false; });
    });
    var rf = $('#registerForm');
    rf.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = $('#regUser').value.trim(), p = $('#regPass').value, p2 = $('#regPass2').value, btn = $('button[type=submit]', rf), msg = $('#regMsg');
      if (!/^[A-Za-z0-9_-]{3,20}$/.test(u)) { setMsg(msg, 'Username: 3–20 characters, letters, numbers, _ or - only.'); $('#regUser').focus(); return; }
      if (p.length < 6) { setMsg(msg, 'Password needs at least 6 characters.'); $('#regPass').focus(); return; }
      if (p !== p2) { setMsg(msg, 'Passwords do not match.'); $('#regPass2').focus(); return; }
      btn.disabled = true; setMsg(msg, 'Creating account …', true);
      api('/register', { method: 'POST', body: { username: u, password: p }, auth: false }).then(function (d) {
        $('#regPass').value = ''; $('#regPass2').value = '';
        onAuthed(d, 'Account created. Signed in as ' + d.user.username + '.');
      }).catch(function (err) { setMsg(msg, authMsg(err.code, err.message)); btn.disabled = false; });
    });
    var uf = $('#unlockForm');
    uf.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = $('#keyInput'), key = inp.value.trim(), msg = $('#unlockMsg'), btn = $('button[type=submit]', uf);
      if (!state.token) { setMsg(msg, 'Log in first, then enter your licence key.'); return; }
      if (!key) { setMsg(msg, 'Paste the licence key from your Gumroad receipt.'); inp.focus(); return; }
      btn.disabled = true; setMsg(msg, 'Checking the key …', true);
      api('/vip', { method: 'POST', body: { license_key: key } }).then(function (d) {
        // Trust the server's user: an accepted key for an expired plan comes back with vip = 0.
        var u = d.user || state.user || {};
        if (!d.user) { u.vip = 1; if (d.plan) u.vip_plan = d.plan; if (d.expires !== undefined) u.vip_expires = d.expires; }
        if (state.token) setSession(state.token, u);
        updateWho(); inp.value = ''; setMsg(msg, ''); closeModal();
        var plan = d.plan || u.vip_plan || 'customer';
        var until = d.expires !== undefined ? d.expires : u.vip_expires;
        if (isVip()) toast('Unlocked: ' + plan + ' plan, ' + expiry(until) + '. Opening The Insider Lounge.');
        else toast('Key accepted (' + plan + '), but this plan expired ' + expiry(until).replace('until ', 'on ') + '. Renew it to open The Insider Lounge.', true);
        var to = '#/c/insiders';
        if (location.hash === to) route(); else location.hash = to;
      }).catch(function (err) {
        if (err.code === 'BAD_TOKEN' || err.status === 401) {
          clearSession(); updateWho(); state.pendingUnlock = true;
          setMsg(msg, 'Your session expired. Log in again, then enter the licence key.');
          setTimeout(function () { openAuth('login', 'Log in again, then enter your licence key.'); }, 900); return;
        }
        setMsg(msg, err.code === 'KEY_INVALID' ? 'That key was not accepted. Use the licence key from your Gumroad receipt.' : authMsg(err.code, err.message));
        btn.disabled = false;
      });
    });
  }

  /* ---------- router + boot ---------- */
  function route() {
    stopTimer();
    var r = parseRoute(), seq = ++state.seq;
    if (!app) return;
    if (r.name === 'home') renderHome(seq);
    else if (r.name === 'category') renderCategory(r.slug, r.page, seq);
    else if (r.name === 'thread') renderThread(r.id, r.page, seq);
    else if (r.name === 'new') renderNew(seq);
    else {
      app.innerHTML = '<div class="w pagecol"><section class="win"><div class="whead bar"><h2>404</h2><span>no such page</span></div><div class="pad"><p>No such page in the forum. <a class="g" href="#/">Back to the forum home</a>.</p></div></section></div>';
      say('Page not found.', '404');
    }
    updateWho();
  }

  /* ---------- index.html community strip ---------- */
  function initStrip() {
    var box = $('#forum-strip');
    if (!box) return;
    var list = $('#strip-list', box), cnt = $('#strip-counts', box), st = $('#strip-state', box);
    api('/home', { auth: false }).then(function (d) {
      var th = (d.latest_threads || []).filter(function (t) { return t.category_slug !== 'insiders'; }).slice(0, 3);
      if (!th.length) return;
      list.innerHTML = th.map(function (t) {
        var reps = t.replies ? num(t.replies) + (t.replies === 1 ? ' reply' : ' replies') : 'no replies';
        return '<li><span>' + tagHTML(t.title) + '<a href="forum.html#/t/' + t.id + '">' + esc(splitTitle(t.title).text) + '</a></span>' +
          '<span class="sm">' + reps + ' · ' + esc(ago(t.last_post_at || t.created_at)) + ' · ' + esc(t.author) + '</span></li>';
      }).join('');
      var s = d.stats || {};
      if (cnt) cnt.innerHTML = '<b>' + num(s.members) + '</b> ' + (s.members === 1 ? 'member' : 'members') + ' · <b>' + num(s.posts) + '</b> ' + (s.posts === 1 ? 'post' : 'posts') + ' · <b>' + num(s.threads) + '</b> ' + (s.threads === 1 ? 'thread' : 'threads') + ' · newest: <b>' + esc((s.newest_member && s.newest_member.username) || '—') + '</b>';
      if (st) st.textContent = 'live from the forum';
      box.setAttribute('data-live', '1');
    }).catch(function () { if (st) st.textContent = 'saved threads · live feed offline'; });
  }

  function init() {
    loadSession();
    if (app) {
      updateWho(); wireForms();
      window.addEventListener('hashchange', function () { closeModal(); state.composerOpen = false; route(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.querySelector('.modal:not([hidden])')) closeModal(); });
      document.addEventListener('click', onClick);
      document.addEventListener('input', onInput);
      document.addEventListener('submit', onSubmit);
      var tk = $('#tk'); if (tk) tk.innerHTML = tk.innerHTML.repeat(12);
      if (!location.hash || location.hash === '#') { try { history.replaceState(null, '', '#/'); } catch (e) {} }
      var ready = state.token ? api('/me').then(function (d) {
        if (d.user) { state.user = d.user; store(USER_KEY, JSON.stringify(d.user)); }
      }).catch(function (err) {
        if (err.code === 'BAD_TOKEN' || err.status === 401) { clearSession(); toast('Session expired. Log in again.', true); }
      }) : Promise.resolve();
      ready.then(function () { updateWho(); route(); });
    } else {
      initStrip();
    }
  }
  init();
})();
