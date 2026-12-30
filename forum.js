/* WT Assist forum SPA — RAVENSIGHT skin. Crawlable routes: ?c=<slug>&page=N, ?t=<id>&page=N, ?new=1&cat=<slug>.
   Old hash links (#/t/1, #/c/guide) are converted to the query form. Per-view title, description and canonical. */
(function () {
  'use strict';
  var API = 'https://api.wtassist.net/forum';
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app');
  var KEY = 'wta_token';
  var me = null, token = '';
  var STAFF = { admin: 'Staff', mod: 'Mod' };
  var BASE = (location.pathname.split('/').pop() || 'forum.html');
  var HOME_CANON = 'https://wtassist.net/forum.html';
  function qurl(qs) { return BASE + (qs ? '?' + qs : ''); }
  function go(qs, replace) {
    var u = qurl(qs);
    try { history[replace ? 'replaceState' : 'pushState'](null, '', u); route(); } catch (e) { location.href = u; }
  }
  function setMeta(title, desc, canon) {
    if (title) document.title = title;
    var d = $('desc'); if (d && desc) d.setAttribute('content', desc);
    var c = $('canon'); if (c && canon) c.setAttribute('href', canon);
  }

  try { token = localStorage.getItem(KEY) || ''; } catch (e) {}

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ago(ts) {
    if (!ts) return '';
    var d = Math.max(0, Date.now() / 1000 - ts);
    if (d < 90) return 'just now';
    if (d < 3600) return Math.round(d / 60) + 'm ago';
    if (d < 86400) return Math.round(d / 3600) + 'h ago';
    if (d < 86400 * 7) return Math.round(d / 86400) + 'd ago';
    var t = new Date(ts * 1000);
    return t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  function parseTag(title) {
    var m = /^\s*\[([A-Za-z]+)\]\s*/.exec(title || '');
    if (!m) return { tag: '', rest: title || '' };
    return { tag: m[1], rest: String(title).slice(m[0].length) };
  }
  function tagSpan(tag) {
    if (!tag) return '';
    return '<span class="tg ' + esc(tag) + '">[' + esc(tag) + ']</span>';
  }
  function badge(role, vip) {
    var r = String(role || 'member');
    if (STAFF[r]) return '<span class="badge staff">' + STAFF[r] + '</span>';
    if (vip) return '<span class="badge vip">VIP</span>';
    return '<span class="badge">Member</span>';
  }
  function avatar(name, role) {
    if (role === 'admin') return '<span class="av" aria-hidden="true"><svg><use href="#raven"/></svg></span>';
    return '<span class="av" aria-hidden="true">' + esc(String(name || '?').charAt(0).toUpperCase()) + '</span>';
  }
  function md(src) {
    var text = esc(String(src || '').replace(/\r\n?/g, '\n'));
    var blocks = [], codes = [];
    text = text.replace(/```([\w-]*)\n([\s\S]*?)```/g, function (_m, lang, code) {
      blocks.push('<pre><code>' + code.replace(/\n$/, '') + '</code></pre>');
      return '\u0000B' + (blocks.length - 1) + '\u0000';
    });
    var lines = text.split('\n'), out = [], para = [], list = null;
    function inline(s) {
      s = s.replace(/`([^`\n]+)`/g, function (_m, c) { codes.push('<code>' + c + '</code>'); return '\u0000C' + (codes.length - 1) + '\u0000'; });
      s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener nofollow">$2</a>');
      s = s.replace(/(^|\s)@([A-Za-z0-9_-]{2,20})/g, '$1<span class="men">@$2</span>');
      return s;
    }
    function flush() {
      if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; }
      if (list) { out.push('<' + list.t + '>' + list.items.map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</' + list.t + '>'); list = null; }
    }
    lines.forEach(function (raw) {
      var line = raw.replace(/\s+$/, '');
      if (!line.trim()) { flush(); return; }
      var b = /^\u0000B(\d+)\u0000$/.exec(line.trim());
      if (b) { flush(); out.push(blocks[+b[1]]); return; }
      var q = /^&gt;\s?(.*)$/.exec(line);
      if (q) { flush(); out.push('<blockquote>' + inline(q[1]) + '</blockquote>'); return; }
      var ul = /^\s*[-*]\s+(.*)$/.exec(line), ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (ul || ol) {
        if (para.length) flush();
        var t = ul ? 'ul' : 'ol', item = (ul || ol)[1];
        if (!list || list.t !== t) { if (list) flush(); list = { t: t, items: [] }; }
        list.items.push(item); return;
      }
      if (list) flush();
      para.push(line);
    });
    flush();
    var html = out.join('\n');
    html = html.replace(/\u0000B(\d+)\u0000/g, function (_m, i) { return blocks[+i]; });
    html = html.replace(/\u0000C(\d+)\u0000/g, function (_m, i) { return codes[+i]; });
    return html;
  }

  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._h);
    toast._h = setTimeout(function () { t.hidden = true; }, 3800);
  }

  function api(path, opts) {
    opts = opts || {};
    var headers = { 'Accept': 'application/json' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (opts.auth !== false && token) headers['Authorization'] = 'Bearer ' + token;
    return fetch(API + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        return r.text().then(function (t) {
          var d = null; try { d = JSON.parse(t); } catch (e) {}
          if (!d) d = { ok: false, code: 'HTTP_' + r.status, message: 'The forum server returned an error (' + r.status + ').' };
          d._status = r.status;
          if (r.status === 401 && d.code === 'BAD_TOKEN' && opts.auth !== false) { token = ''; me = null; try { localStorage.removeItem(KEY); } catch (e) {} }
          return d;
        });
      });
  }

  function currentUser() { return me; }
  function userBar() {
    if (me) {
      return '<span class="who">' + esc(me.username) + '</span>' + badge(me.role, me.vip) +
        '<span class="sp"></span>' +
        (me.vip ? '' : '<button class="btn sm" data-act="vip">Unlock VIP</button>') +
        '<a class="btn sm go" href="' + qurl('new=1') + '">New thread</a>' +
        '<button class="btn sm" data-act="logout">Log out</button>';
    }
    return '<span>Browsing as guest.</span><span class="sp"></span>' +
      '<a class="btn sm go" href="index.html#pricing">Get access</a>' +
      '<button class="btn sm" data-act="login">Log in</button>' +
      '<button class="btn sm" data-act="register">Register</button>';
  }

  /* ---------------- modals ---------------- */
  function closeModal() { var ov = $('ov'); if (ov) ov.hidden = true; }
  function openModal(html, focusSel) {
    var ov = $('ov'); $('win').innerHTML = html; ov.hidden = false;
    var f = focusSel ? $('win').querySelector(focusSel) : $('win').querySelector('input,textarea,button');
    if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function loginModal(mode) {
    var reg = mode === 'register';
    openModal(
      '<h2 id="mt">' + (reg ? 'Create an account' : 'Log in') + '</h2>' +
      '<p class="dim">' + (reg ? 'Pick a username and password. An account is free; a licence key unlocks the Insider Lounge.' : 'Use the username and password you registered on this forum.') + '</p>' +
      '<form id="authf" novalidate>' +
      '<div class="field"><label for="au">Username</label><input id="au" type="text" autocomplete="username" maxlength="20" required></div>' +
      '<div class="field"><label for="ap">Password</label><input id="ap" type="password" autocomplete="' + (reg ? 'new-password' : 'current-password') + '" minlength="6" required></div>' +
      '<p class="form-msg" id="am" role="alert"></p>' +
      '<div class="row"><button type="button" class="btn" data-act="close">Cancel</button><button type="submit" class="btn go">' + (reg ? 'Create account' : 'Log in') + '</button></div>' +
      '<p class="alt">' + (reg ? 'Already registered?' : 'No account yet?') + ' <button type="button" data-act="' + (reg ? 'login' : 'register') + '" data-top="1">' + (reg ? 'Log in' : 'Register') + '</button></p>' +
      '</form>');
  }
  function vipModal() {
    if (!me) { loginModal('login'); toast('Log in first, then unlock the Insider Lounge with your licence key.'); return; }
    openModal(
      '<h2 id="mt">Unlock the Insider Lounge</h2>' +
      '<p class="dim">Enter the licence key from your Gumroad receipt. It stays linked to <b>' + esc(me.username) + '</b>.</p>' +
      '<form id="vipf" novalidate><div class="field"><label for="vk">Licence key</label><input id="vk" type="text" autocomplete="off" spellcheck="false" placeholder="XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX" required></div>' +
      '<p class="form-msg" id="vm" role="alert"></p>' +
      '<div class="row"><button type="button" class="btn" data-act="close">Cancel</button><button type="submit" class="btn go">Unlock</button></div></form>', '#vk');
  }

  /* ---------------- views ---------------- */
  function setMain(html) { app.innerHTML = html; }

  function renderHome() {
    api('/home').then(function (d) {
      if (!d.ok) { setMain('<div class="w intro"><h1>Forum</h1><p>' + esc(d.message || 'Could not load the forum.') + '</p></div>'); return; }
      setMeta('Forum — WT Assist', 'WT Assist community forum: release notes, support and bug reports, guides and tips, general talk, and the private Insider Lounge for licence holders.', HOME_CANON);
      var cats = d.categories || [], latest = d.latest_threads || [], st = d.stats || {}, online = d.online || [];
      var boards = cats.map(function (c) {
        var lp = c.last_post;
        var last = c.is_private ? (me && me.vip ? (lp ? '<b>' + esc(parseTag(lp.thread_title).rest) + '</b>' + esc(lp.author || '') + ', ' + ago(lp.created_at) : 'Visible to members') : 'Members only') : (lp ? '<b>' + esc(parseTag(lp.thread_title).rest) + '</b>' + esc(lp.author || '') + ', ' + ago(lp.created_at) : 'No threads yet');
        var open = c.is_private && !(me && me.vip);
        return '<tr' + (c.is_private ? ' class="locked"' : '') + '><td>' +
          '<button class="bt" data-slug="' + esc(c.slug) + '" data-private="' + (c.is_private ? '1' : '0') + '"><strong>' + esc(c.name) +
          (c.is_private ? '<svg role="img" aria-label="Private board"><use href="#lock"/></svg>' : '') + '</strong>' + esc(c.description || '') + '</button></td>' +
          '<td class="n">' + (c.threads || 0) + '</td><td class="n">' + (c.posts || 0) + '</td><td class="last">' + last +
          (open ? '<br><button class="unl" data-act="vip">Unlock with licence key</button>' : '') + '</td></tr>';
      }).join('');
      var tags = ['All'];
      latest.forEach(function (t) { var tg = parseTag(t.title).tag; if (tg && tags.indexOf(tg) < 0 && (tg === 'Release' || tg === 'Guide' || tg === 'Help' || tg === 'Status')) tags.push(tg); });
      var onlineHtml = online.length ? online.map(function (u) { return '<li class="' + (STAFF[u.role] ? 'st' : '') + '">' + esc(u.username) + (STAFF[u.role] ? ' <small>' + STAFF[u.role] + '</small>' : '') + '</li>'; }).join('') : '<li>wtassist <small>Staff</small></li><li>ren <small>Mod</small></li>';
      setMain(
        '<div class="w intro"><h1>Forum</h1><p>Releases, help and range practice — from the people who use it.</p><div class="ubar">' + userBar() + '</div></div>' +
        '<div class="w forum"><div>' +
        '<table class="boards" aria-label="Boards"><thead><tr><th>Board</th><th class="n">Threads</th><th class="n">Posts</th><th>Last post</th></tr></thead><tbody>' + boards + '</tbody></table>' +
        '<div class="head" id="latest"><h2>Latest threads</h2><div class="tabs" id="tabs" role="group" aria-label="Filter threads by tag">' +
        tags.map(function (t, i) { return '<button data-tag="' + esc(t) + '" aria-pressed="' + (i === 0) + '">' + esc(t) + '</button>'; }).join('') + '</div></div>' +
        '<table class="threads" aria-label="Latest threads"><thead><tr><th>Thread</th><th>Author</th><th class="n">Replies</th><th class="n">Views</th><th class="n">Last post</th></tr></thead><tbody id="rows"></tbody></table>' +
        '</div><aside aria-label="Community">' +
        '<div><h3>Online now</h3><ul class="on">' + onlineHtml + '</ul><p style="margin-top:10px"><small>Staff names are shown in orange.</small></p></div>' +
        '<div><h3>Community stats</h3><dl><div><dt>Members</dt><dd>' + (st.members || 0) + '</dd></div><div><dt>Threads</dt><dd>' + (st.threads || 0) + '</dd></div><div><dt>Posts</dt><dd>' + (st.posts || 0) + '</dd></div>' + (st.newest_member ? '<div><dt>Newest member</dt><dd>' + esc(st.newest_member.username) + '</dd></div>' : '') + '</dl></div>' +
        '<div class="shout"><h3>Shoutbox</h3><ul>' +
        '<li><time>13:31</time><b>wtassist</b> 1.0.12 is out — faster lobbies, missile cadence fixed.</li>' +
        '<li><time>13:24</time><b>ren</b> LOCK label guide is up in Guides &amp; Tips.</li>' +
        '<li><time>13:02</time><b>kestrel</b> The shells table is handy for HEAT vs APFSDS.</li>' +
        '<li><time>12:40</time><b>brick</b> Anyone tried RAGE in Arcade?</li></ul>' +
        '<p style="margin-top:14px"><small>Counts come from the forum and move as it grows.</small></p></div>' +
        '</aside></div>');

      var cur = 'All';
      function draw() {
        var rows = latest.filter(function (t) { return cur === 'All' || parseTag(t.title).tag === cur; });
        $('rows').innerHTML = rows.length ? rows.map(function (t) {
          var p = parseTag(t.title);
          return '<tr><td>' + tagSpan(p.tag) + '<a class="tt" href="' + qurl('t=' + t.id) + '">' + esc(p.rest) + '</a></td><td>' + esc(t.author) + '</td><td class="n">' + (t.replies || 0) + '</td><td class="n">' + (t.views || 0) + '</td><td class="n">' + ago(t.last_post_at || t.created_at) + '</td></tr>';
        }).join('') : '<tr><td colspan="5" class="empty">No ' + esc(cur) + ' threads yet.</td></tr>';
        Array.prototype.forEach.call($('tabs').children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tag') === cur); });
      }
      draw();
      $('tabs').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-tag]'); if (!b) return; cur = b.getAttribute('data-tag'); draw();
      });
    }).catch(function (err) {
      if (window.console && console.error) console.error('forum home failed', err);
      setMain('<div class="w intro"><h1>Forum</h1><p>Could not reach the forum server. <button class="btn sm" data-act="reload">Try again</button></p></div>');
    });
  }

  function renderVipWall(slug) {
    setMeta('The Insider Lounge — WT Assist Forum', 'The private WT Assist board for licence holders: unlock it with the licence key from your Gumroad receipt.', 'https://wtassist.net/forum.html?c=' + encodeURIComponent(slug || 'insiders'));
    setMain('<div class="w"><div class="crumbs"><a href="' + qurl('') + '">Forum</a><span aria-hidden="true">/</span><span>The Insider Lounge</span></div>' +
      '<div class="vipwall"><h2>The Insider Lounge</h2><p>Members only. Sign in with your forum account and unlock the board with the licence key from your Gumroad receipt.</p>' +
      '<div class="acts">' + (me ? '<button class="btn go" data-act="vip">Unlock with licence key</button>' : '<button class="btn go" data-act="login">Log in</button><button class="btn" data-act="register">Register</button>') + '</div></div></div>');
  }

  function renderCategory(slug, page) {
    api('/category?slug=' + encodeURIComponent(slug) + '&page=' + page).then(function (d) {
      if (!d.ok) {
        if (d.code === 'VIP_REQUIRED') { renderVipWall(slug); return; }
        setMain('<div class="w"><div class="crumbs"><a href="' + qurl('') + '">Forum</a><span aria-hidden="true">/</span><span>' + esc(slug) + '</span></div><p class="empty">' + esc(d.message || 'Board not found.') + '</p></div>'); return;
      }
      var c = d.category, rows = d.threads || [], pages = d.pages || 1;
      setMeta(c.name + ' — WT Assist Forum', (c.description || c.name) + ' — WT Assist forum board.', 'https://wtassist.net/forum.html?c=' + encodeURIComponent(slug) + (page > 1 ? '&page=' + page : ''));
      var canPost = !c.staff_only_threads || (me && STAFF[me.role]);
      var table = rows.length ? rows.map(function (t) {
        var p = parseTag(t.title);
        return '<tr><td>' + tagSpan(p.tag) + '<a class="tt" href="' + qurl('t=' + t.id) + '">' + esc(p.rest) + '</a>' + (t.pinned ? '<span class="pin">pinned</span>' : '') + '</td><td>' + esc(t.author) + '</td><td class="n">' + (t.replies || 0) + '</td><td class="n l">' + (t.views || 0) + '</td><td class="n l">' + ago(t.last_post_at || t.created_at) + ' · ' + esc(t.last_post_by || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">No threads in this board yet.' + (c.staff_only_threads ? '' : ' Start the first one.') + '</td></tr>';
      setMain(
        '<div class="w"><nav class="crumbs" aria-label="Breadcrumb"><a href="' + qurl('') + '">Forum</a><span aria-hidden="true">/</span><span>' + esc(c.name) + '</span></nav>' +
        '<div class="cathead"><h1>' + esc(c.name) + '</h1><p>' + esc(c.description || '') + '</p></div>' +
        '<div class="cattools"><span class="dim">' + (c.threads || 0) + ' threads · ' + (c.posts || 0) + ' posts' + (c.is_private ? ' · private board' : '') + '</span>' +
        (canPost ? '<a class="btn go" href="' + qurl('new=1&cat=' + encodeURIComponent(slug)) + '">New thread</a>' : (c.staff_only_threads ? '<span class="dim">Staff start threads here — replies are open to all.</span>' : '')) + '</div>' +
        '<table class="threads" aria-label="Threads"><thead><tr><th>Thread</th><th>Author</th><th class="n">Replies</th><th class="n">Views</th><th class="n">Last post</th></tr></thead><tbody>' + table + '</tbody></table>' +
        pager(slug, page, pages) + '</div>');
    });
  }

  function pager(slug, page, pages) {
    if (pages <= 1) return '';
    var h = '<div class="pager">';
    if (page > 1) h += '<a class="btn sm" href="' + qurl('c=' + encodeURIComponent(slug) + '&page=' + (page - 1)) + '">← Previous</a>';
    h += '<span>Page ' + page + ' of ' + pages + '</span>';
    if (page < pages) h += '<a class="btn sm" href="' + qurl('c=' + encodeURIComponent(slug) + '&page=' + (page + 1)) + '">Next →</a>';
    return h + '</div>';
  }

  function renderThread(id, page) {
    api('/thread?id=' + encodeURIComponent(id) + '&page=' + page).then(function (d) {
      if (!d.ok) {
        if (d.code === 'VIP_REQUIRED') { renderVipWall('insiders'); return; }
        setMain('<div class="w"><div class="crumbs"><a href="' + qurl('') + '">Forum</a><span aria-hidden="true">/</span><span>Thread</span></div><p class="empty">' + esc(d.message || 'Thread not found.') + '</p></div>'); return;
      }
      var t = d.thread, posts = d.posts || [], p = parseTag(t.title), pages = d.pages || 1;
      var metaDesc = String((posts[0] || {}).body || '').replace(/\s+/g, ' ').trim().slice(0, 150);
      setMeta(p.rest + ' — WT Assist Forum', metaDesc || 'Thread on the WT Assist forum.', 'https://wtassist.net/forum.html?t=' + encodeURIComponent(t.id) + (page > 1 ? '&page=' + page : ''));
      var html = posts.map(function (post, i) {
        var num = (page - 1) * 20 + i + 1;
        return '<li class="post" id="p' + post.id + '"><div class="who">' + avatar(post.author, post.role) +
          '<b>' + esc(post.author) + '</b>' + badge(post.role, post.vip) +
          (post.author_posts ? '<span class="pc">' + post.author_posts + ' posts</span>' : '') +
          '<time datetime="' + new Date(post.created_at * 1000).toISOString() + '">' + ago(post.created_at) + (post.edited_at ? ' · edited' : '') + '</time></div>' +
          '<div class="body">' + md(post.body) + '</div>' +
          (t.locked ? '' : '<div style="margin-top:12px"><button class="btn sm" data-quote="' + esc(post.author) + '">Reply</button></div>') + '</li>';
      }).join('');
      var reply;
      if (t.locked) reply = '<p class="note">This thread is locked. New replies are closed.</p>';
      else if (me) reply = '<form id="rf" class="replybox"><h2>Reply to this thread</h2>' +
        '<label class="sr" for="reply">Your reply (Markdown-lite: **bold**, *italic*, `code`, - lists, &gt; quotes, links)</label>' +
        '<textarea id="reply" maxlength="2000" aria-describedby="count said" placeholder="Ask a question or add a tip."></textarea>' +
        '<div class="send"><span id="count">0 / 2,000</span><button class="btn go" id="post" type="submit" disabled>Post reply</button></div>' +
        '<p id="said" class="form-msg" role="status"></p></form>';
      else reply = '<div class="note">Log in to reply. <button class="btn sm" data-act="login">Log in</button> <button class="btn sm" data-act="register">Register</button></div>';
      var pageLinks = pages > 1 ? '<div class="pager">' + (page > 1 ? '<a class="btn sm" href="' + qurl('t=' + t.id + '&page=' + (page - 1)) + '">← Previous</a>' : '') + '<span>Page ' + page + ' of ' + pages + '</span>' + (page < pages ? '<a class="btn sm" href="' + qurl('t=' + t.id + '&page=' + (page + 1)) + '">Next →</a>' : '') + '</div>' : '';
      setMain(
        '<div class="w"><nav class="crumbs" aria-label="Breadcrumb"><a href="' + qurl('') + '">Forum</a><span aria-hidden="true">/</span><a href="' + qurl('c=' + encodeURIComponent(t.category_slug)) + '">' + esc(t.category_name) + '</a></nav></div>' +
        '<section class="thread"><div class="w"><div class="about">' + tagSpan(p.tag) + '<h1>' + esc(p.rest) + '</h1>' +
        '<dl><div><dt>Board</dt><dd><a href="' + qurl('c=' + encodeURIComponent(t.category_slug)) + '">' + esc(t.category_name) + '</a></dd></div><div><dt>Started by</dt><dd>' + esc(t.author) + '</dd></div><div><dt>Replies</dt><dd>' + (t.replies || 0) + '</dd></div><div><dt>Views</dt><dd>' + (t.views || 0) + '</dd></div>' + (t.pinned ? '<div><dt>Status</dt><dd>pinned</dd></div>' : '') + (t.locked ? '<div><dt>Status</dt><dd>locked</dd></div>' : '') + '</dl></div>' +
        '<div><ol id="posts">' + html + '</ol>' + pageLinks + reply + '</div></div></section>');
      var box = $('reply');
      if (box) {
        var cnt = $('count'), btn = $('post');
        var upd = function () {
          var n = box.value.length;
          cnt.textContent = n.toLocaleString('en') + ' / 2,000';
          btn.disabled = !box.value.trim();
        };
        box.addEventListener('input', upd);
        $('rf').addEventListener('submit', function (e) {
          e.preventDefault();
          if (btn.disabled) return;
          btn.disabled = true; $('said').textContent = 'Posting…';
          api('/reply', { method: 'POST', body: { thread_id: t.id, body: box.value.trim() } }).then(function (r) {
            if (r.ok) { toast('Reply posted.'); renderThread(id, page); }
            else { $('said').textContent = r.message || 'Could not post the reply.'; btn.disabled = false; }
          }).catch(function () { $('said').textContent = 'Could not reach the forum server.'; btn.disabled = false; });
        });
      }
    });
  }

  function renderNew(cat) {
    setMeta('New thread — WT Assist Forum', 'Start a new thread on the WT Assist forum.', HOME_CANON);
    if (!me) { loginModal('login'); toast('Log in to start a thread.'); go('', true); return; }
    api('/home').then(function (d) {
      var cats = (d.categories || []).filter(function (c) { return !c.staff_only_threads || STAFF[me.role]; });
      var sel = cat || (cats[0] && cats[0].slug) || 'general';
      setMain('<div class="w"><nav class="crumbs" aria-label="Breadcrumb"><a href="' + qurl('') + '">Forum</a><span aria-hidden="true">/</span><span>New thread</span></nav>' +
        '<div class="cathead"><h1>New thread</h1><p>Short title, then the details. For a bug report include your Mac, macOS version, build and what you saw.</p></div>' +
        '<form id="nf" class="newform" novalidate>' +
        '<div class="field"><label for="nb">Board</label><select id="nb">' + cats.map(function (c) { return '<option value="' + esc(c.slug) + '"' + (c.slug === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="nt">Title</label><input id="nt" type="text" maxlength="110" placeholder="[Guide] A short, specific title" required></div>' +
        '<div class="field"><label for="nbody">Body</label><textarea id="nbody" maxlength="8000" placeholder="What is it about?" required></textarea></div>' +
        '<p class="form-msg" id="nm" role="alert"></p>' +
        '<div class="row" style="display:flex;gap:10px;justify-content:flex-end"><a class="btn" href="' + qurl('') + '">Cancel</a><button class="btn go" type="submit">Post thread</button></div></form></div>');
      $('nf').addEventListener('submit', function (e) {
        e.preventDefault();
        var t = $('nt').value.trim(), b = $('nbody').value.trim(), c = $('nb').value;
        if (t.length < 3 || !b) { $('nm').textContent = 'Add a title and a body first.'; return; }
        $('nm').textContent = 'Posting…';
        api('/thread', { method: 'POST', body: { category_slug: c, title: t, body: b } }).then(function (r) {
          if (r.ok) { toast('Thread posted.'); go('t=' + r.thread_id); }
          else $('nm').textContent = r.message || 'Could not post the thread.';
        }).catch(function () { $('nm').textContent = 'Could not reach the forum server.'; });
      });
    });
  }

  /* ---------------- routing ---------------- */
  function parseQuery() {
    var out = {};
    try { new URLSearchParams(location.search).forEach(function (v, k) { out[k] = v; }); } catch (e) {}
    return out;
  }
  function legacyHash() {
    if (!location.hash || location.hash.indexOf('#/') !== 0) return null;
    var h = location.hash.replace(/^#\/?/, '');
    var q = {}, parts = h.split('?'), path = parts[0] || '';
    if (path.indexOf('c/') === 0) q.c = path.slice(2);
    else if (path.indexOf('t/') === 0) q.t = path.slice(2);
    else if (path === 'new') q.new = '1';
    (parts[1] || '').split('&').forEach(function (kv) { if (!kv) return; var a = kv.split('='); var k = decodeURIComponent(a[0]), v = decodeURIComponent(a[1] || ''); if (k === 'page') q.page = v; if (k === 'cat') q.cat = v; });
    return q;
  }
  function route() {
    var legacy = legacyHash();
    if (legacy) {
      var qs = [];
      if (legacy.t) qs.push('t=' + encodeURIComponent(legacy.t));
      else if (legacy.c) qs.push('c=' + encodeURIComponent(legacy.c));
      else if (legacy.page && legacy.page !== '1') qs.push('page=' + encodeURIComponent(legacy.page));
      go(qs.join('&'), true);
      return;
    }
    var q = parseQuery(), page = Math.max(1, parseInt(q.page, 10) || 1);
    closeModal();
    if (q.t) renderThread(q.t, page);
    else if (q.c) renderCategory(q.c, page);
    else if (q.new) renderNew(q.cat);
    else renderHome();
    if ((q.t || q.c || q.new) && app && window.scrollY > 120) window.scrollTo(0, 0);
  }

  /* ---------------- global events ---------------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (b) {
      var act = b.getAttribute('data-act');
      if (act === 'login') { loginModal('login'); return; }
      if (act === 'register') { loginModal('register'); return; }
      if (act === 'vip') { vipModal(); return; }
      if (act === 'close') { closeModal(); return; }
      if (act === 'reload') { route(); return; }
      if (act === 'logout') {
        api('/logout', { method: 'POST', body: {} }).catch(function () {}).then(function () {
          token = ''; me = null; try { localStorage.removeItem(KEY); } catch (e) {}
          toast('Logged out.'); route();
        });
        return;
      }
    }
    var sb = e.target.closest('button[data-slug]');
    if (sb) {
      var slug = sb.getAttribute('data-slug'), priv = sb.getAttribute('data-private') === '1';
      if (priv && !(me && me.vip)) { if (me) vipModal(); else { loginModal('login'); toast('Log in first, then unlock the Insider Lounge with your licence key.'); } return; }
      go('c=' + encodeURIComponent(slug)); return;
    }
    var qb = e.target.closest('button[data-quote]');
    if (qb) {
      var ta = $('reply'); if (!ta) return;
      var pre = '@' + qb.getAttribute('data-quote') + ' ';
      if (ta.value.indexOf(pre) !== 0) { ta.value = (pre + ta.value).slice(0, 2000); }
      ta.focus(); ta.dispatchEvent(new Event('input')); ta.scrollIntoView({ block: 'center' });
    }
    if (e.target.id === 'ov') closeModal();
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.id === 'authf') {
      e.preventDefault();
      var reg = /Create account/.test(f.querySelector('button[type=submit]').textContent);
      var u = $('au').value.trim(), p = $('ap').value;
      if (u.length < 3 || p.length < 6) { $('am').textContent = 'Username: 3–20 characters. Password: at least 6 characters.'; return; }
      $('am').textContent = 'Please wait…';
      api(reg ? '/register' : '/login', { method: 'POST', body: { username: u, password: p }, auth: false }).then(function (r) {
        if (r.ok) {
          token = r.token; me = r.user; try { localStorage.setItem(KEY, token); } catch (err) {}
          closeModal(); toast(reg ? 'Account created. Welcome, ' + me.username + '.' : 'Logged in as ' + me.username + '.');
          route();
        } else $('am').textContent = r.message || (reg ? 'Could not create the account.' : 'Wrong username or password.');
      }).catch(function () { $('am').textContent = 'Could not reach the forum server.'; });
    } else if (f.id === 'vipf') {
      e.preventDefault();
      var k = $('vk').value.trim();
      if (!k) { $('vm').textContent = 'Paste your licence key first.'; return; }
      $('vm').textContent = 'Checking the key…';
      api('/vip', { method: 'POST', body: { license_key: k } }).then(function (r) {
        if (r.ok) { me = r.user || me; closeModal(); toast('Insider Lounge unlocked (' + (r.plan || 'licence') + ').'); route(); }
        else $('vm').textContent = r.message || 'That key was not accepted. Use the licence key from your Gumroad receipt.';
      }).catch(function () { $('vm').textContent = 'Could not reach the forum server.'; });
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  var menuBtn = $('menu'), nav = $('nav');
  function setMenu(open) { if (!nav || !menuBtn) return; nav.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', String(open)); }
  if (menuBtn) menuBtn.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
  if (nav) nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', function () { if (location.hash.indexOf('#/') === 0) route(); });

  /* ---------------- start ---------------- */
  function boot() {
    if (!token) { route(); return; }
    api('/me').then(function (r) { me = (r && r.ok) ? r.user : null; route(); }).catch(function () { route(); });
  }
  boot();
})();
