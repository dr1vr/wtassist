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
  var TAGS = { release: 'Release', guide: 'Guide', help: 'Help', bug: 'Bug', build: 'Build' };
  function splitTitle(title) {
    var m = String(title || '').match(/^\s*\[(release|guide|help|bug|build)\]\s*/i);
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

  var KNOWN = {
    announcements: { name: 'Announcements', description: 'Releases, updates and status notes.' },
    support: { name: 'Support & Bug Reports', description: 'Something broken? Post your Mac, macOS version, build and what happened.' },
    guides: { name: 'Guides & Tips', description: 'Setups, aim points, shell choices and map tricks.' },
    general: { name: 'General', description: 'Anything War Thunder, tanks and gunnery.' },
    insiders: { name: 'The Insider Lounge', description: 'Customers only. Builds, beta tests and the roadmap. Unlocks with your licence key.' }
  };
  var STAFF = { wtassist: 'admin', ren: 'mod' };

  /* ---------- state + api ---------- */
  var state = { token: null, user: null, timer: null, seq: 0, home: null, filter: 'All', pendingUnlock: false };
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
    announcements: '<svg class="ico" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="M9 1h2v9H9zM6 3h3v5H6zM1 4h5v3H1zM2 7h2v4H2z"/></svg>',
    support: '<svg class="ico" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="M4 3h4v7H4zM5 1h2v2H5zM1 3h1v2h2v1H1zM10 3h1v3H8V5h2zM1 7h3v1H1zM8 7h3v1H8zM2 9h2v1H3v1H2zM8 9h2v2H9v-1H8z"/></svg>',
    guides: '<svg class="ico" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 1h4v1h2V1h4v9H7v1H5v-1H1zM2 3h3v1H2zM2 5h3v1H2zM7 3h3v1H7zM7 5h3v1H7z"/></svg>',
    general: '<svg class="ico" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path fill-rule="evenodd" d="M1 1h10v7H6v1H5v1H4v1H3V8H1zM3 4v1h1V4zM5.5 4v1h1V4zM8 4v1h1V4z"/></svg>',
    insiders: '<svg class="ico" viewBox="0 0 12 12" shape-rendering="crispEdges" role="img" aria-label="Locked"><path fill-rule="evenodd" d="M4 1h4v1h1v3h1v6H2V5h1V2h1zM5 3v2h2V3zM5.5 7v2h1V7z"/></svg>'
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
  var ART = [
    '           \\   |   /',
    '            \\  |  /',
    '         ----( + )----',
    '            /  |  \\',
    '           /   |   \\',
    '        .--------------.',
    '        |  T-72B  620m |',
    "        '--------------'",
    '         DROP +2.4m  CLEAR'
  ].join('\n');
  function artHTML() {
    return esc(ART).replace('( + )', '(<b> + </b>)').replace('T-72B', '<b>T-72B</b>').replace('CLEAR', '<b>CLEAR</b>');
  }
  function latestTags(list) {
    var seen = {}, tags = [];
    list.forEach(function (t) { var g = splitTitle(t.title).tag; if (g && !seen[g]) { seen[g] = 1; tags.push(g); } });
    return tags;
  }
  function latestRows(list, filter) {
    var rows = list.filter(function (t) { return filter === 'All' || splitTitle(t.title).tag === filter; });
    if (!rows.length) return '<tr><td class="tt" colspan="4"><span class="dim">No threads with this tag yet.</span></td></tr>';
    return rows.map(function (t) {
      return '<tr><td class="tt">' + tagHTML(t.title) +
        '<a href="#/t/' + t.id + '">' + esc(splitTitle(t.title).text) + '</a>' +
        '<span class="dim">' + esc(t.author) + ' in ' + esc(t.category_name) + '</span></td>' +
        '<td class="n">' + num(t.replies) + '</td><td class="n views">' + num(t.views) + '</td>' +
        '<td class="lastcol">' + esc(ago(t.last_post_at || t.created_at)) + ' <span class="dim">by ' + esc(t.last_post_by || t.author) + '</span></td></tr>';
    }).join('');
  }
  function paintLatest() {
    var d = state.home; if (!d) return;
    var list = d.latest_threads || [], tags = ['All'].concat(latestTags(list)), f = state.filter;
    if (tags.indexOf(f) < 0) { f = state.filter = 'All'; }
    var tabs = $('#latest-tabs'), body = $('#latest-body');
    if (tabs) tabs.innerHTML = tags.map(function (g) {
      return '<button type="button" data-filter="' + g + '" aria-pressed="' + (g === f) + '">' + g + '</button>';
    }).join('');
    if (body) body.innerHTML = latestRows(list, f);
  }
  function homeHTML(d) {
    var cats = d.categories || [], pub = [], priv = [];
    cats.forEach(function (c) { (c.is_private ? priv : pub).push(c); });
    var vip = isVip(), boards = '';
    pub.concat(priv).forEach(function (c) {
      var locked = !!c.is_private && !vip, lp = c.last_post, count = num(c.threads) + ' threads, ' + num(c.posts) + ' posts';
      var meta = locked ? ((state.user ? 'Locked · verified customers only' : 'Locked · ' + num(c.threads) + ' threads inside') ) : count;
      var action = '';
      if (c.is_private) action = vip ? '<a class="fbtn sm" href="#/c/' + esc(c.slug) + '">Open board</a>' : '<button type="button" class="fbtn sm" data-act="unlock">Unlock with licence key</button>';
      var last = lp
        ? '<a href="#/t/' + lp.thread_id + '">' + esc(lp.thread_title || 'Open thread') + '</a><p class="dim">' + esc(lp.author || '') + ', ' + esc(ago(lp.created_at)) + '</p>'
        : (action ? '<p class="dim">' + (vip ? 'No threads yet' : 'Unlocks with your licence key') + '</p>' : '');
      boards += '<li' + (locked ? ' class="lock"' : '') + '>' + (ICONS[c.slug] || ICONS.general) +
        '<div><h3><a href="#/c/' + esc(c.slug) + '">' + esc(c.name) + '</a></h3><p>' + esc(c.description) + '</p><p class="meta">' + meta + '</p></div>' +
        '<div class="last">' + last + action + '</div></li>';
    });
    var online = d.online || [], staff = [], seen = {}, members = [];
    function isStaffRole(r) { return r === 'admin' || r === 'mod'; }
    Object.keys(STAFF).forEach(function (n) {
      var hit = null;
      online.forEach(function (u) { if (!hit && String(u.username).toLowerCase() === n) hit = u; });
      if (hit) { staff.push({ username: hit.username, role: hit.role || STAFF[n], away: false }); seen[n] = 1; }
      else staff.push({ username: n, role: STAFF[n], away: true });
    });
    online.forEach(function (u) {
      if (isStaffRole(u.role) && !seen[String(u.username).toLowerCase()]) staff.push({ username: u.username, role: u.role, away: false });
      else if (!isStaffRole(u.role)) members.push(u);
    });
    var staffHTML = staff.map(function (u) {
      return '<li' + (u.away ? ' class="away"' : '') + '><span class="dot"></span><span class="nm">' + esc(u.username) + (u.away ? ' <span class="dim">(away)</span>' : '') + '</span>' +
        '<span class="role ' + (u.role === 'admin' ? 'or' : 'dim') + '">' + (u.role === 'admin' ? 'admin' : 'moderator') + '</span></li>';
    }).join('');
    var also = members.length
      ? 'Also here: ' + members.map(function (u) { return esc(u.username) + (u.vip ? ' (VIP)' : ''); }).join(', ')
      : 'No other members online right now.';
    var s = d.stats || {}, nm = s.newest_member || {};
    return '<section class="win hero" aria-labelledby="heroTitle"><div class="hero-in"><div>' +
      '<p class="cmd"><span class="o">$</span> cat /etc/motd</p>' +
      '<h1 id="heroTitle">Reports, guides and builds. No noise.</h1>' +
      '<p>The WT Assist board for War Thunder on macOS. Ask, answer, share a setup or file what broke.</p>' +
      '<p class="dim">Ground Battles · Apple Silicon · overlay, ballistics and fire control</p>' +
      '<p class="hlinks"><a href="index.html">← Back to wtassist.net</a><a href="guide.html">Field guide</a><a href="index.html#pricing">Plans</a></p>' +
      '</div><pre class="art" aria-hidden="true">' + artHTML() + '</pre></div></section>' +
      '<div class="cols"><div class="main">' +
      '<section class="win boards" aria-labelledby="boardsH"><div class="whead"><h2 id="boardsH">boards</h2></div><ul>' + (boards || '<li><p class="loading">No boards returned.</p></li>') + '</ul></section>' +
      '<section class="win" aria-labelledby="latestH"><div class="whead"><h2 id="latestH">latest threads</h2></div>' +
      '<div class="ftabs" id="latest-tabs" role="group" aria-label="Filter threads by tag"></div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>Thread</th><th class="n">Replies</th><th class="n">Views</th><th>Last post</th></tr></thead><tbody id="latest-body"></tbody></table></div></section>' +
      '</div><div class="side">' +
      '<section class="win staff" aria-labelledby="staffH"><div class="whead"><h2 id="staffH">staff online</h2></div><div class="pad"><ul>' + staffHTML + '</ul><p class="dim" style="margin-top:8px">' + esc(also) + '</p></div></section>' +
      '<section class="win stats" aria-labelledby="statsH"><div class="whead"><h2 id="statsH">forum stats</h2></div><div class="pad"><dl>' +
      '<div><dt>members</dt><dd>' + num(s.members) + '</dd></div><div><dt>posts</dt><dd>' + num(s.posts) + '</dd></div>' +
      '<div><dt>threads</dt><dd>' + num(s.threads) + '</dd></div><div><dt>online now</dt><dd class="or">' + num(online.length) + '</dd></div></dl>' +
      '<p class="newest"><span class="dim">Newest member:</span> <b>' + esc(nm.username || '—') + '</b>' + (nm.created_at ? ' <span class="dim">· ' + esc(ago(nm.created_at)) + '</span>' : '') + '</p></div></section>' +
      '</div></div>';
  }
  function paintHome(d) {
    if (!$('#app')) return;
    var y = window.scrollY; app.innerHTML = homeHTML(d); paintLatest();
    if (y) window.scrollTo(0, y);
  }
  function renderHome(seq, silent) {
    if (!silent) { app.innerHTML = loadingHTML('forum --home'); say('Loading the boards …', '0:home'); }
    api('/home').then(function (d) {
      if (seq !== state.seq || parseRoute().name !== 'home') return;
      state.home = d; paintHome(d); say(idleMsg(), '0:home');
      stopTimer();
      state.timer = setInterval(function () {
        if (document.visibilityState !== 'visible' || parseRoute().name !== 'home') return;
        api('/home').then(function (d2) { if (parseRoute().name === 'home' && state.home) { state.home = d2; paintHome(d2); } }).catch(function () {});
      }, 60000);
    }).catch(function (err) {
      if (seq !== state.seq) return;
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
      '<div class="row"><button class="fbtn o" type="submit">Post thread</button><span class="fmsg" role="status" data-msg></span></div></form>';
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
  function paintLockedCategory(slug) {
    var c = KNOWN[slug] || { name: slug, description: '' };
    app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }, { label: c.name }]) +
      '<section class="win"><div class="whead"><h2>board --' + esc(slug) + '</h2></div><div class="pad">' +
      (c.description ? '<p style="color:var(--soft);margin-bottom:12px">' + esc(c.description) + '</p>' : '') +
      unlockPanelHTML(slug) + '</div></section>';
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
        app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }, { label: 'Not found' }]) +
          '<section class="win"><div class="whead"><h2>board not found</h2></div><div class="pad"><p style="color:var(--soft)">No board named “' + esc(slug) + '”. <a href="#/" style="color:var(--orange)">Back to the forum home</a>.</p></div></section>';
        say('No such board.', '404'); return;
      }
      app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }]) + errorHTML(err, 'Reload board');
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
      return '<tr><td class="tt">' + (t.pinned ? '<span class="sticky-mark">[pinned]</span>' : '') + (t.locked ? '<span class="sticky-mark dim">[locked]</span>' : '') + tagHTML(t.title) +
        '<a href="#/t/' + t.id + '">' + esc(splitTitle(t.title).text) + '</a></td>' +
        '<td class="who-col">' + esc(t.author) + ' ' + badges(t.role, t.vip) + '</td>' +
        '<td class="n">' + num(t.replies) + '</td><td class="n views">' + num(t.views) + '</td>' +
        '<td class="lastcol">' + esc(ago(t.last_post_at || t.created_at)) + ' <span class="dim">by ' + esc(t.last_post_by || t.author) + '</span></td></tr>';
    }).join('') || '<tr><td class="tt" colspan="5"><span class="dim">No threads yet. ' + (canPost ? 'Start the first one.' : '') + '</span></td></tr>';
    var btn = '', composer = '';
    if (canPost) {
      btn = '<button type="button" class="fbtn o" data-act="toggle-composer" aria-expanded="' + (state.composerOpen ? 'true' : 'false') + '" aria-controls="composer">New thread</button>';
      composer = '<section class="win" id="composer"' + (state.composerOpen ? '' : ' hidden') + '><div class="whead"><h2>new thread --' + esc(slug) + '</h2></div>' + formHTML({ slug: slug, p: 'nc' }) + '</section>';
    } else if (!logged) {
      btn = '<button type="button" class="fbtn" data-act="login">Log in to post</button>';
    } else if (staffOnly) {
      composer = '<section class="win"><div class="whead"><h2>new thread --' + esc(slug) + '</h2></div><p class="loading">Announcements are posted by staff. Start a thread in <a href="#/c/support" style="color:var(--orange)">Support</a>, <a href="#/c/guides" style="color:var(--orange)">Guides</a> or <a href="#/c/general" style="color:var(--orange)">General</a> instead.</p></section>';
    }
    app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }, { label: name }]) +
      '<section class="win" aria-labelledby="catH"><div class="whead"><h2 id="catH">board --' + esc(slug) + '</h2><span class="dim" style="font-size:20px;margin-left:auto">' + num(total) + ' threads</span></div>' +
      '<div class="pad" style="display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line)"><p style="color:var(--soft)">' + esc(desc) +
      (c.is_private || slug === 'insiders' ? ' <span class="badge b-vip">VIP</span>' : '') + (staffOnly ? ' <span class="badge b-admin">staff threads</span>' : '') + '</p>' + btn + '</div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>Thread</th><th>Author</th><th class="n">Replies</th><th class="n">Views</th><th>Last post</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      pagerHTML(page, pages, function (p) { return '#/c/' + slug + (p > 1 ? '?page=' + p : ''); }) + '</section>' + composer;
    wireComposer($('#composer form', app), slug);
    if (canPost && state.composerOpen) { var ti = $('#ncTitle'); if (ti) ti.focus(); }
  }

  /* ---------- #/new ---------- */
  function renderNew(seq) {
    if (!state.user) {
      app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }, { label: 'New thread' }]) +
        '<section class="win"><div class="whead"><h2>new thread</h2></div><div class="pad"><p style="color:var(--soft);margin-bottom:10px">Log in to start a thread. Accounts are free: pick a username and a password.</p>' +
        '<button type="button" class="fbtn o" data-act="login">Login</button> <button type="button" class="fbtn" data-act="register">Register</button></div></section>';
      say('Log in to start a thread.', '0:new'); return;
    }
    var cats = ['support', 'guides', 'general'].concat(isVip() ? ['insiders'] : []);
    if (isStaff(state.user)) cats.unshift('announcements');
    var list = cats.map(function (s) { return { slug: s, name: KNOWN[s].name }; });
    var prefer = state.newCat && cats.indexOf(state.newCat) >= 0 ? state.newCat : (cats.indexOf('general') >= 0 ? 'general' : cats[0]);
    app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }, { label: 'New thread' }]) +
      '<section class="win" aria-labelledby="newH"><div class="whead"><h2 id="newH">new thread</h2></div>' +
      formHTML({ slug: '', cats: list, p: 'nt', note: isVip() ? 'The Insider Lounge is listed for VIP accounts.' : 'The Insider Lounge appears here once your account is unlocked with a licence key.' }) + '</section>';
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
      '<div class="acts"><button type="button" class="fbtn sm reply-btn" data-reply="' + esc(p.author) + '" aria-label="Reply to ' + esc(p.author) + '">Reply</button></div></div>' +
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
      foot = '<section class="win reply-win" aria-labelledby="replyH"><header><h2 id="replyH">Reply to this thread</h2></header>' +
        '<form class="reply-form" id="replyForm" novalidate>' +
        '<label for="replyBody">Your reply<span class="hint" id="replyHint">Reply as ' + esc(state.user.username) + ' ' + badges(state.user.role, state.user.vip) +
        ' · **bold**, *italic*, `code`, &gt; quotes, links · one post per 20 s</span></label>' +
        '<textarea id="replyBody" name="body" maxlength="' + REPLY_MAX + '" required placeholder="Ask a question or add a tip" aria-describedby="replyHint replyCount"></textarea>' +
        '<div class="send"><span class="dim" id="replyCount">' + REPLY_MAX + ' characters left</span><span class="fmsg" role="status" id="replyMsg"></span>' +
        '<button class="fbtn o" type="submit">Post reply</button></div></form></section>';
    } else {
      foot = '<section class="win login-note" aria-labelledby="loginH"><header><h2 id="loginH">Reply to this thread</h2></header>' +
        '<div class="note-in"><span>Log in to reply.</span><span class="note-acts"><button type="button" class="fbtn sm" data-act="login">Login</button>' +
        '<button type="button" class="fbtn sm o" data-act="register">Register</button></span></div></section>';
    }
    app.innerHTML = '<div class="thread-view">' +
      crumbs([{ label: 'Forum', href: '#/' }, { label: cname, href: slug ? '#/c/' + slug : '#/' }]) +
      '<div class="th-head"><h1 id="thH">' + titleHTML(t.title) + '</h1><p class="thread-meta"><span>by <b>' + esc(t.author || 'unknown') + '</b> ' + badges(t.role, t.vip) + '</span>' +
      '<span>' + num(t.replies) + (t.replies === 1 ? ' reply' : ' replies') + '</span><span>' + num(t.views) + (t.views === 1 ? ' view' : ' views') + '</span>' +
      '<span class="dim" title="' + esc(longTime(t.created_at)) + '">' + esc(ago(t.created_at)) + '</span>' +
      (t.pinned ? '<span class="or">[pinned]</span>' : '') + (t.locked ? '<span class="or">[locked]</span>' : '') + '</p></div>' +
      '<div class="posts">' + postsHTML + '</div>' +
      pagerHTML(page, pages, function (p) { return '#/t/' + id + (p > 1 ? '?page=' + p : ''); }) + foot + '</div>';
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
        app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }, { label: 'The Insider Lounge', href: '#/c/insiders' }, { label: 'Thread #' + id }]) +
          '<section class="win"><div class="whead"><h2>thread #' + id + '</h2></div><div class="pad">' + unlockPanelHTML('insiders') + '</div></section>';
        say('This thread is in The Insider Lounge. Unlock it with your licence key.', '0:home/insiders/t' + id + ' [locked]'); return;
      }
      app.innerHTML = crumbs([{ label: 'Forum home', href: '#/' }, { label: 'Thread #' + id }]) + errorHTML(err, 'Reload thread');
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
    var fl = t.closest('[data-filter]');
    if (fl) { state.filter = fl.dataset.filter; paintLatest(); var nb = document.querySelector('#latest-tabs [data-filter="' + state.filter + '"]'); if (nb) nb.focus(); return; }
    if (t.classList && t.classList.contains('modal')) closeModal();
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
      app.innerHTML = '<div class="win"><div class="whead"><h2>404</h2></div><div class="pad"><p>No such page in the forum. <a href="#/" style="color:var(--orange)">Back to the forum home</a>.</p></div></div>';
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
