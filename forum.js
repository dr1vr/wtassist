/* WT Assist forum SPA — light sage skin.
   Real API: https://api.wtassist.net/forum  (/home, /category, /thread, /login, /register, /logout, /me, /reply, /thread, /vip)
   Crawlable routes: forum.html, ?c=<slug>[&page=N], ?t=<id>[&page=N], ?new=1[&cat=<slug>], ?boards=1.
   Legacy hash links (#/t/1, #/c/general, #/new, #/boards) are redirected to the query form. */
(() => {
  'use strict';
  const API = 'https://api.wtassist.net/forum';
  const KEY = 'wta_token';
  const BASE = location.pathname.split('/').pop() || 'forum.html';
  const HOME_CANON = 'https://wtassist.net/forum.html';
  const MAX = 8000, TITLE_MAX = 110, PAGE_SIZE = 20, SPAN = 336;
  const STAFF = { admin: 'Staff', mod: 'Mod' };
  const $ = id => document.getElementById(id);
  const view = $('view');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const seg = encodeURIComponent;
  const qurl = qs => BASE + (qs ? '?' + qs : '');
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const repliesText = n => n ? plural(n, 'reply', 'replies') : 'No replies yet';
  const debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(fn, ms, ...a); }; d.cancel = () => clearTimeout(t); return d; };
  const isStaff = u => !!(u && STAFF[u.role]);
  const roleName = (role, vip) => STAFF[role] ? STAFF[role] : vip ? 'VIP member' : 'Member';

  /* ---------------- tiny helpers ---------------- */
  const say = m => { const t = $('toast'); t.textContent = m; clearTimeout(say.t); say.t = setTimeout(() => { t.textContent = ''; }, 4000); };
  const store = {
    get: k => { try { return JSON.parse(localStorage.getItem('wta-forum:' + k)); } catch { return null; } },
    set: (k, v) => { try { v ? localStorage.setItem('wta-forum:' + k, JSON.stringify(v)) : localStorage.removeItem('wta-forum:' + k); } catch {} }
  };
  /* API times are epoch seconds. */
  const ago = ts => {
    if (!ts) return '';
    const s = Math.max(0, Date.now() / 1000 - ts);
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    const d = Math.round(s / 86400);
    if (d === 1) return 'yesterday';
    if (d < 30) return d + ' days ago';
    return new Date(ts * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const time = ts => { if (!ts) return ''; const d = new Date(ts * 1000); return `<time datetime="${d.toISOString()}" title="${esc(d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}">${ago(ts)}</time>`; };
  const joinedOn = ts => ts ? new Date(ts * 1000).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
  const parseTag = title => {
    const m = /^\s*\[([A-Za-z]+)\]\s*/.exec(title || '');
    return m ? { tag: m[1], rest: String(title).slice(m[0].length) } : { tag: '', rest: title || '' };
  };
  const avatar = (name, role, small) => {
    const chars = [...String(name || '?')];
    const k = chars.reduce((a, c) => a + c.charCodeAt(0), 0) % 3;
    const cls = STAFF[role] ? 'staff' : 'c' + k;
    return `<span class="av ${small ? 's' : ''} ${cls}" aria-hidden="true">${esc(chars.slice(0, 2).join('').toUpperCase())}</span>`;
  };
  const icons = {
    pin: '<svg viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M4 0h6v1.6L9 2.4v3.2l2.5 2.2v1.6H7.8V14H6.2V9.4H2.5V7.8L5 5.6V2.4l-.8-.8z"/></svg>',
    lock: '<svg viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M1.5 6h11v8h-11z"/><path fill="none" stroke="currentColor" stroke-width="2" d="M4 6V4a3 3 0 0 1 6 0v2"/></svg>',
  };
  const badge = (icon, text) => `<span class="flag">${icons[icon] || ''}${esc(text)}</span>`;
  const stateBox = (kind, title, text, actions, h = 'h3') => `<div class="state ${kind}" ${kind === 'error' ? 'role="alert"' : ''}><${h} ${h === 'h1' ? 'tabindex="-1"' : ''}>${esc(title)}</${h}><p>${esc(text)}</p><div class="row">${actions}</div></div>`;
  const bar = (w, h) => `<i style="width:${w}${h ? `;height:${h}px` : ''}"></i>`;
  const skRows = n => Array.from({ length: n }, (_, i) => `<li class="thread sk" aria-hidden="true"><div class="count"></div><div class="t-main">${bar(i % 2 ? '46%' : '64%', 20)}${bar('34%')}</div></li>`).join('');
  const skBoards = n => `<div class="brd sk" aria-hidden="true"><div>${bar('52%', 24)}${bar('78%')}</div><div>${bar('100%', 44)}</div><div>${bar('100%', 44)}</div><div class="last">${bar('84%')}${bar('50%')}</div></div>`.repeat(n);
  const skPost = (n, first) => `<div class="post sk ${first ? 'first' : ''}" aria-hidden="true"><div class="author">${bar(first ? '88px' : '52px', first ? 88 : 52)}${bar('80%')}</div><div class="text">${bar('92%')}${bar('97%')}${bar('61%')}${first ? bar('74%') + bar('40%') : ''}</div></div>`.repeat(n);
  const skForm = `<div class="composer sk" aria-hidden="true" style="margin-top:0">${bar('30%', 28)}${bar('100%', 70)}${bar('100%', 52)}${bar('100%', 150)}</div>`;
  const crumbs = items => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items.map(([t, h]) => `<li>${h ? `<a href="${h}">${esc(t)}</a>` : `<span aria-current="page">${esc(t)}</span>`}</li>`).join('')}</ol></nav>`;

  /* Markdown-lite: **bold**, *italic*, `code`, ``` blocks, [label](https://...) and bare links, "> " quotes, lists. Everything is escaped first. */
  function md(src) {
    let text = esc(String(src || '').replace(/\r\n?/g, '\n'));
    const blocks = [], codes = [];
    text = text.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_m, lang, code) => {
      blocks.push('<pre><code>' + code.replace(/\n$/, '') + '</code></pre>');
      return '\u0000B' + (blocks.length - 1) + '\u0000';
    });
    function inline(s) {
      s = s.replace(/`([^`\n]+)`/g, (_m, c) => { codes.push('<code>' + c + '</code>'); return '\u0000C' + (codes.length - 1) + '\u0000'; });
      s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)<]+)\)/g, (_m, label, url) => `<a href="${url}" target="_blank" rel="noopener nofollow">${label}</a>`);
      s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_m, pre, url) => {
        let tail = ''; const m = /[.,;:!?]+$/.exec(url);
        if (m) { tail = m[0]; url = url.slice(0, -tail.length); }
        return `${pre}<a href="${url}" target="_blank" rel="noopener nofollow">${url}</a>${tail}`;
      });
      s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      s = s.replace(/(^|\s)@([A-Za-z0-9_-]{2,20})/g, '$1<span class="men">@$2</span>');
      return s;
    }
    const out = []; let para = [], list = null;
    const flush = () => {
      if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; }
      if (list) { out.push('<' + list.t + '>' + list.items.map(i => '<li>' + inline(i) + '</li>').join('') + '</' + list.t + '>'); list = null; }
    };
    for (const raw of text.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) { flush(); continue; }
      const b = /^\u0000B(\d+)\u0000$/.exec(line.trim());
      if (b) { flush(); out.push(blocks[+b[1]]); continue; }
      const q = /^&gt;\s?(.*)$/.exec(line);
      if (q) { flush(); out.push('<blockquote>' + inline(q[1]) + '</blockquote>'); continue; }
      const ul = /^\s*[-*]\s+(.*)$/.exec(line), ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (ul || ol) {
        if (para.length) flush();
        const t = ul ? 'ul' : 'ol', item = (ul || ol)[1];
        if (!list || list.t !== t) { if (list) flush(); list = { t, items: [] }; }
        list.items.push(item); continue;
      }
      if (list) flush();
      para.push(line);
    }
    flush();
    let html = out.join('\n');
    html = html.replace(/\u0000B(\d+)\u0000/g, (_m, i) => blocks[+i]).replace(/\u0000C(\d+)\u0000/g, (_m, i) => codes[+i]);
    return html;
  }
  const stripMd = s => String(s || '').replace(/```[\s\S]*?```/g, ' ').replace(/[`*>#_\[\]()]/g, ' ').replace(/\s+/g, ' ').trim();

  /* ---------------- API ---------------- */
  let token = '';
  try { token = localStorage.getItem(KEY) || ''; } catch {}
  class ApiError extends Error { constructor(status, message, data) { super(message || 'The forum could not complete that. Try again in a moment.'); this.status = status; this.data = data || {}; } }
  async function api(path, opts = {}) {
    const headers = { Accept: 'application/json' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (opts.auth !== false && token) headers.Authorization = 'Bearer ' + token;
    let r;
    try { r = await fetch(API + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined }); }
    catch { throw new ApiError(0, 'The forum could not be reached. Check your connection and try again.'); }
    const t = await r.text();
    let d = null; try { d = JSON.parse(t); } catch {}
    if (!d) d = { ok: false, code: 'HTTP_' + r.status, message: 'The forum server returned an error (' + r.status + ').' };
    d._status = r.status;
    if (r.status === 401 && d.code === 'BAD_TOKEN' && opts.auth !== false) { token = ''; try { localStorage.removeItem(KEY); } catch {} }
    if (!r.ok && d.ok !== false) d.ok = false;
    return d;
  }
  const handle = async (path, opts) => { const d = await api(path, opts); if (!d.ok) throw new ApiError(d._status, d.message, d); return d; };

  /* ---------------- app state ---------------- */
  let me = null, forum = null, ticket = 0, pendingJump = null;
  let state = { view: '', cat: '', catName: '', page: 1, rows: null, total: 0, pages: 1, filters: {} };
  const setView = (name, st) => { state.view = name; view.dataset.view = name; view.dataset.state = st; };
  const setMeta = (title, desc, canon, ogTitle) => {
    if (title) { document.title = title; const t = $('ogtitle'); if (t) t.setAttribute('content', ogTitle || title); }
    const d = $('desc'); if (d && desc) d.setAttribute('content', desc);
    const o = $('ogdesc'); if (o && desc) o.setAttribute('content', desc);
    const c = $('canon'); if (c && canon) c.setAttribute('href', canon);
    const u = $('ogurl'); if (u && canon) u.setAttribute('content', canon);
  };

  /* ---------------- account slot ---------------- */
  const drawAccount = () => document.querySelectorAll('[data-slot=account]').forEach(el => {
    el.innerHTML = me
      ? `<span class="me">${avatar(me.username, me.role, true)}<b>${esc(me.username)}</b></span>` +
        (me.vip ? '' : '<button class="plain" type="button" data-act="vip">Unlock VIP</button>') +
        '<button class="plain" type="button" data-act="logout">Log out</button>'
      : '<button class="plain" type="button" data-act="login">Log in</button><button class="btn alt" type="button" data-act="register">Register</button>';
  });

  /* ---------------- dialogs: auth + vip ---------------- */
  const dlg = id => $(id);
  function closeDialogs(except) {
    document.querySelectorAll('dialog[open]').forEach(d => { if (d.id !== except) d.close(); });
  }
  let mode = 'login', opener = null, afterAuth = null, authed = false;
  const FIELDS = ['username', 'password', 'confirm'];
  const val = k => { const v = $('f-' + k).value; return k === 'username' ? v.trim() : v; };
  const check = k => {
    const r = mode === 'register', v = val(k);
    if (k === 'username') return r ? (!v ? 'Choose a username.' : v.length < 3 || v.length > 20 ? 'Use 3 to 20 characters.' : /^[A-Za-z0-9_-]+$/.test(v) ? '' : 'Use letters, digits, _ or - only.') : (!v ? 'Enter your username.' : '');
    if (k === 'password') return !v ? (r ? 'Choose a password.' : 'Enter your password.') : r && v.length < 6 ? 'Use at least 6 characters.' : '';
    return !r ? '' : !v ? 'Type the password again.' : v === val('password') ? '' : 'The passwords do not match.';
  };
  const mark = (k, msg) => {
    const h = $('h-' + k), f = $('f-' + k);
    h.textContent = msg || (k === 'username' ? (mode === 'register' ? '3 to 20 characters: letters, digits, _ or -. This is the name others see.' : '') : k === 'password' && mode === 'register' ? 'At least 6 characters.' : '');
    h.className = msg ? 'err' : '';
    msg ? f.setAttribute('aria-invalid', 'true') : f.removeAttribute('aria-invalid');
  };
  const strength = p => {
    if (!p) return [0, '', 'At least 6 characters.'];
    if (p.length < 6) return [1, 'Too short', `${plural(6 - p.length, 'more character', 'more characters')} to go.`];
    const name = val('username').toLowerCase();
    if (/^(.)\1+$|password|12345|qwerty|letmein/i.test(p) || (name.length > 2 && p.toLowerCase().includes(name))) return [1, 'Weak', 'Easy to guess. Avoid your name and common patterns.'];
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter(x => x.test(p)).length, long = p.length >= 14;
    return p.length >= 20 || (long && kinds > 2) ? [4, 'Strong', ''] : long || kinds > 2 ? [3, 'Good', 'A few more characters make it strong.'] : [2, 'Fair', 'Make it longer. Three or four random words work well.'];
  };
  const drawMeter = () => { const [n, label, tip] = strength(val('password')); $('meter').dataset.score = n; $('meterText').innerHTML = (label ? `<b>${esc(label)}.</b> ` : '') + esc(tip); };
  const authError = msg => { $('authErr').hidden = !msg; $('authErr').textContent = msg || ''; };
  const peek = on => {
    $('f-password').type = $('f-confirm').type = on ? 'text' : 'password';
    const b = document.querySelector('#auth [data-act=peek]'); b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
  };
  const setMode = m => {
    mode = m; const r = m === 'register';
    $('authTitle').textContent = r ? 'Register' : 'Log in';
    $('authGo').textContent = r ? 'Create account' : 'Log in';
    document.querySelectorAll('#auth [data-only]').forEach(x => { x.hidden = x.dataset.only !== m; });
    $('f-password').autocomplete = r ? 'new-password' : 'current-password';
    document.querySelectorAll('#auth [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    FIELDS.forEach(k => mark(k)); authError(); drawMeter();
  };
  const openAuth = (m, then = null, from = null) => {
    opener = from || document.activeElement;
    closeDialogs('auth');
    afterAuth = then; authed = false; setMode(m);
    const d = dlg('auth'); if (!d.open) d.showModal();
    $('f-username').focus();
  };
  const seen = el => !!(el && el.isConnected && el.offsetParent !== null);
  dlg('auth').addEventListener('close', () => {
    const then = authed && afterAuth; afterAuth = null; authed = false;
    $('authForm').reset(); peek(false);
    if (then) { try { then(); } catch (e) { console.error(e); } return; }
    (seen(opener) ? opener : [...document.querySelectorAll('.nav [data-act=logout], #menuBtn')].find(seen))?.focus();
  });
  dlg('auth').addEventListener('click', e => { if (e.target === dlg('auth')) dlg('auth').close(); });
  $('authForm').addEventListener('focusout', e => { const k = e.target.name; if (FIELDS.includes(k) && val(k) && dlg('auth').open) mark(k, check(k)); });
  $('authForm').addEventListener('input', e => {
    const k = e.target.name; if (!FIELDS.includes(k)) return;
    if (e.target.hasAttribute('aria-invalid')) mark(k, check(k));
    if (k === 'password' && $('f-confirm').hasAttribute('aria-invalid')) mark('confirm', check('confirm'));
    if (k !== 'confirm') drawMeter();
    authError();
  });
  $('authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const r = mode === 'register';
    const show = get => { FIELDS.forEach(k => mark(k, get(k))); const f = FIELDS.find(k => get(k)); if (f) $('f-' + f).focus(); return f; };
    authError();
    if (show(check)) return;
    const b = $('authGo'); b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = r ? 'Creating account…' : 'Logging in…';
    try {
      const data = await handle(r ? '/register' : '/login', { method: 'POST', auth: false, body: { username: val('username'), password: val('password') } });
      token = data.token; me = data.user;
      try { localStorage.setItem(KEY, token); } catch {}
      authed = true; signedIn();
      say(r ? `Account created. Logged in as ${me.username}.` : `Logged in as ${me.username}.`);
      dlg('auth').close();
    } catch (x) {
      if (x.status === 409 || x.data.code === 'USERNAME_TAKEN') { if (!show(k => k === 'username' ? x.message : '')) authError(x.message); }
      else authError(x.message || (r ? 'Could not create the account.' : 'Wrong username or password.'));
    } finally { b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = r ? 'Create account' : 'Log in'; }
  });

  const vipError = msg => { $('vipErr').hidden = !msg; $('vipErr').textContent = msg || ''; };
  const openVip = () => {
    if (!me) { openAuth('login', openVip); return; }
    closeDialogs('vip'); $('vipForm').reset(); vipError();
    $('vipIntro').textContent = `Enter the licence key from your Gumroad receipt. It stays linked to ${me.username}.`;
    dlg('vip').showModal(); $('f-key').focus();
  };
  dlg('vip').addEventListener('click', e => { if (e.target === dlg('vip')) dlg('vip').close(); });
  $('vipForm').addEventListener('input', () => vipError());
  $('vipForm').addEventListener('submit', async e => {
    e.preventDefault();
    const k = $('f-key').value.trim(), b = $('vipGo');
    if (!k) { vipError('Paste your licence key first.'); $('f-key').focus(); return; }
    b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Checking…';
    try {
      const r = await handle('/vip', { method: 'POST', body: { license_key: k } });
      me = r.user || me; dlg('vip').close();
      say('Insider Lounge unlocked' + (r.plan ? ` (${r.plan})` : '') + '.');
      refreshForum(); route();
    } catch (x) {
      if (x.status === 401) { dlg('vip').close(); openAuth('login', openVip); return; }
      vipError(x.message || 'That key was not accepted. Use the licence key from your Gumroad receipt.');
    } finally { b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = 'Unlock'; }
  });

  /* ---------------- editor: shared by reply box and new thread ---------------- */
  const tools = {
    bold: ['Bold', 'B', '<path d="M5 3h5a3 3 0 0 1 0 6H5zM5 9h6a3.2 3.2 0 0 1 0 6.4H5z"/>'],
    italic: ['Italic', 'I', '<path d="M8 3h6M4 15h6M11 3 7 15"/>'],
    link: ['Link', 'K', '<path d="M7.5 10.5a3 3 0 0 0 4.3 0l3-3a3 3 0 0 0-4.3-4.3l-1 1M10.5 7.5a3 3 0 0 0-4.3 0l-3 3a3 3 0 0 0 4.3 4.3l1-1"/>'],
    quote: ['Quote', '', '<path d="M3 4v10M7 5h8M7 9h8M7 13h5"/>'],
    list: ['List', '', '<path d="M2.5 4.5h1M2.5 9h1M2.5 13.5h1M7 4.5h8M7 9h8M7 13.5h8"/>'],
    code: ['Code', '', '<path d="m6 4-4 5 4 5M12 4l4 5-4 5"/>']
  };
  const toolbar = `<div role="group" aria-label="Formatting" id="fmt">${Object.entries(tools).map(([k, [n, key, d]]) => `<button type="button" data-fmt="${k}" aria-label="${n}" title="${n}${key ? ` (Cmd ${key})` : ''}"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">${d}</svg></button>`).join('')}</div>`;
  const tabs = '<button type="button" data-tab="write" aria-pressed="true">Write</button><button type="button" data-tab="preview" aria-pressed="false">Preview</button>';
  const editor = (label, full) => `
    <div class="f">
      <label for="body">${label}</label>
      <div class="ed-bar">${full ? '' : `<div role="group" aria-label="Editor mode">${tabs}</div>`}${toolbar}</div>
      <textarea id="body" name="body" maxlength="${MAX}" aria-describedby="e-body bodyCount" placeholder="Markdown-lite: **bold**, *italic*, \`code\`, - lists, &gt; quotes, [links](https://…)"></textarea>
      <div class="pane md" id="pane" hidden></div>
      <div class="hint"><span id="e-body" class="err"></span><span id="bodyCount"></span></div>
    </div>`;
  const sendRow = (inn, out) => `<div class="send"><p class="err" id="sendErr" role="alert" hidden></p><button class="btn" id="send" type="submit" data-in="${inn}" data-out="${out}"></button><p id="sendNote"></p></div>`;
  const sendLabel = () => { const b = $('send'); if (!b) return; b.textContent = me ? b.dataset.in : b.dataset.out; $('sendNote').textContent = me ? 'Posting as ' + me.username : 'Your draft stays here while you log in.'; };
  const fieldError = (id, msg) => { const e = $('e-' + id), f = $(id); if (e) e.textContent = msg || ''; if (f) { if (msg) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid'); } };
  const formError = msg => { const e = $('sendErr'); if (e) { e.hidden = !msg; e.textContent = msg || ''; } };
  const drawCount = () => { const a = $('body'), c = $('bodyCount'); if (a && c) c.textContent = `${a.value.length} / ${MAX}`; };
  const put = (a, from, to, text) => {
    a.focus(); a.setSelectionRange(from, to);
    if (!text || !document.execCommand('insertText', false, text)) { a.setRangeText(text, from, to, 'end'); a.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  const WRAP = { bold: '**', italic: '*', code: '`' };
  const format = kind => {
    const a = $('body'); if (!a) return;
    const s = a.selectionStart, e = a.selectionEnd, v = a.value, sel = v.slice(s, e), m = WRAP[kind];
    if (m) {
      const n = m.length, on = s >= n && v.slice(s - n, s) === m && v.slice(e, e + n) === m;
      if (on) { put(a, s - n, e + n, sel); a.setSelectionRange(s - n, e - n); }
      else { put(a, s, e, m + sel + m); a.setSelectionRange(sel ? s + n : s + n, sel ? e + n : e + n); }
    } else if (kind === 'link') {
      const isUrl = /^https?:\/\/\S+$/.test(sel), label = isUrl || !sel ? 'link text' : sel;
      put(a, s, e, `[${label}](${isUrl ? sel : 'https://'})`);
      if (label === sel) a.setSelectionRange(s + label.length + 11, s + label.length + 11); else a.setSelectionRange(s + 1, s + 1 + label.length);
    } else {
      const mark = kind === 'quote' ? '> ' : '- ', from = s ? v.lastIndexOf('\n', s - 1) + 1 : 0, rows = v.slice(from, e).split('\n');
      const text = rows.every(x => x.startsWith(mark)) ? rows.map(x => x.slice(2)).join('\n') : rows.map(x => mark + x).join('\n');
      put(a, from, e, text); if (sel) a.setSelectionRange(from, from + text.length);
    }
    a.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const editorKeys = e => {
    const a = e.target, cmd = e.metaKey || e.ctrlKey;
    if (cmd && e.key === 'Enter' && a.form) { e.preventDefault(); return a.form.requestSubmit(); }
    if (a.id !== 'body') return;
    const kind = cmd && { b: 'bold', i: 'italic', k: 'link' }[e.key.toLowerCase()];
    if (kind) { e.preventDefault(); return format(kind); }
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || a.selectionStart !== a.selectionEnd) return;
    const at = a.selectionStart, from = at ? a.value.lastIndexOf('\n', at - 1) + 1 : 0, line = a.value.slice(from, at);
    if (line.startsWith('- ')) { e.preventDefault(); line === '- ' ? put(a, from, at, '') : put(a, at, at, '\n- '); }
  };
  const setTab = tab => {
    const a = $('body'); if (!a) return;
    const p = tab === 'preview', full = $('fullPreview');
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    if (full) { $('fields').hidden = p; full.hidden = !p; if (p) full.innerHTML = threadPreview(); }
    else { a.hidden = $('fmt').hidden = p; $('pane').hidden = !p; if (p) $('pane').innerHTML = md(a.value); }
  };
  /* Drafts are kept in localStorage so logging in never loses what was written. */
  const wireEditor = (key, form, extra) => {
    const save = () => {
      const a = $('body'); if (!a) return;
      const ex = extra ? extra() : {}, any = a.value.trim() || (ex.title || '').trim();
      store.set(key, any ? { body: a.value, ...ex } : null);
    };
    form.addEventListener('input', e => {
      if (e.target.id === 'body') { drawCount(); if (e.target.getAttribute('aria-invalid')) fieldError('body'); }
      if (e.target.id === 'title' && e.target.getAttribute('aria-invalid')) fieldError('title');
      if (e.target.name === 'cat') fieldError('cat');
      save();
    });
    form.addEventListener('keydown', editorKeys);
    drawCount();
    return save;
  };

  /* ---------------- list view: home and category ---------------- */
  const tagOf = t => parseTag(t.title).tag;
  const lastAt = t => t.last_post_at || t.created_at || 0;
  const currentCat = () => (forum && forum.categories || []).find(c => c.slug === state.cat) || null;
  const highlight = (text, q) => {
    const w = (q || '').split(/\s+/).filter(Boolean).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!w.length) return esc(text);
    return String(text).split(new RegExp(`(${w.join('|')})`, 'gi')).map((x, i) => i % 2 ? `<mark>${esc(x)}</mark>` : esc(x)).join('');
  };
  function listHref(patch = {}, page = state.page || 1) {
    const f = { ...state.filters, ...patch }, p = new URLSearchParams();
    if (state.cat) p.set('c', state.cat);
    if (page > 1) p.set('page', page);
    if (f.tag) p.set('tag', f.tag);
    if (f.q) p.set('q', f.q);
    if (f.show) p.set('show', f.show);
    if (f.sort) p.set('sort', f.sort);
    const s = p.toString(); return BASE + (s ? '?' + s : '');
  }
  function newHref() {
    const c = currentCat();
    return state.cat && !(c && c.staff_only_threads && !isStaff(me)) ? qurl('new=1&cat=' + seg(state.cat)) : qurl('new=1');
  }
  const listShellHTML = () => `
    <div class="top">
      <h1 tabindex="-1">Compare<br>notes.</h1>
      <div>
        <p>Get help with setup, share your HUD layout, or post a shot and find out why it missed.</p>
        <form class="find" id="search" role="search">
          <div class="q-box"><label class="sr" for="q">Search threads</label>
          <input id="q" type="search" placeholder="Search threads" autocomplete="off" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></div>
          <a class="btn" id="startThread" href="${qurl('new=1')}">Start a thread</a>
        </form>
      </div>
    </div>
    <section class="scale dark" id="scale" aria-labelledby="scaleTitle" hidden>
      <div class="scale-top"><h2 id="scaleTitle">Time since the last post</h2><p class="readout" id="readout"></p></div>
      <div class="plot" id="plot"></div><div class="ticks" id="ticks" aria-hidden="true"></div>
    </section>
    <div class="board" id="board">
      <nav class="cats dark" id="cats" aria-label="Forum sections"></nav>
      <section aria-labelledby="listTitle">
        <div class="list-head"><h2 id="listTitle">Latest threads</h2></div>
        <div class="tools">
          <div class="seg" role="group" aria-label="Filter threads">
            <button type="button" data-show="" aria-pressed="true">All</button>
            <button type="button" data-show="open" aria-pressed="false">No replies yet</button>
          </div>
          <label class="sort" for="sort">Sort by <select id="sort"><option value="">Latest activity</option><option value="new">Newest thread</option><option value="replies">Most replies</option><option value="views">Most views</option></select></label>
        </div>
        <div class="active" id="active" hidden></div>
        <p class="sr" id="listStatus" role="status"></p>
        <ul class="threads" id="list" data-state="loading"></ul>
        <div id="listState"></div>
        <div class="more" id="more" hidden></div>
      </section>
      <aside class="side" id="side" aria-label="About this forum"></aside>
    </div>`;

  function drawRail() {
    const box = $('cats'); if (!box || !forum) return;
    const cats = forum.categories || [], st = forum.stats || {};
    const on = state.view === 'boards' ? '@boards' : state.cat || '';
    const link = (id, href, name, about, count) => `<a href="${href}" data-cat="${esc(id)}"${id === on ? ' aria-current="page"' : ''}><strong>${esc(name)} <span>${count}</span></strong><small>${esc(about)}</small></a>`;
    box.innerHTML = link('', qurl(''), 'Latest threads', 'The newest threads across every board', st.threads || 0) +
      link('@boards', qurl('boards=1'), 'Categories', 'Counts and last post for each board', cats.length) +
      cats.map(c => link(c.slug, qurl('c=' + seg(c.slug)), c.name, c.description || '', c.threads || 0)).join('');
    const cur = box.querySelector('[aria-current]');
    if (cur && box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, cur.offsetLeft - 40);
  }
  function drawSide() {
    const box = $('side'); if (!box || !forum) return;
    const s = forum.stats || {}, online = forum.online || [], nm = s.newest_member;
    box.innerHTML = `
      <section><h2>Forum stats</h2><dl class="stats">
        <div><dt>Threads</dt><dd data-stat="threads">${s.threads || 0}</dd></div>
        <div><dt>Posts</dt><dd data-stat="posts">${s.posts || 0}</dd></div>
        <div><dt>Members</dt><dd data-stat="members">${s.members || 0}</dd></div>
        ${nm ? `<div><dt>Newest member</dt><dd data-stat="newest">${esc(nm.username)}</dd></div>` : ''}
      </dl></section>
      <section><h2>Members online</h2>${online.length ? `<ul class="online" id="online">${online.map(u => `<li>${avatar(u.username, u.role, true)}${esc(u.username)}${me && u.username === me.username ? '<small>You</small>' : ''}</li>`).join('')}</ul>` : '<p>Nobody is online right now.</p>'}</section>
      <section><h2>House rules</h2><ol class="rules">
        <li>Keep it about WT Assist, War Thunder and gunnery.</li>
        <li>Criticise the shot, not the person who took it.</li>
        <li>Asking for help? Include your Mac, macOS version and build.</li>
        <li>One topic per thread, with a title that says what it is.</li>
      </ol></section>`;
    drawScale();
  }
  /* Activity chart: the threads loaded from /home, placed by time since their last post. Bar height is the reply count. */
  const readout = text => { const r = $('readout'); if (r) r.textContent = text || 'Placed by time since the last post. Taller means more replies. Red has none yet.'; };
  function drawScale() {
    const box = $('plot'), sec = $('scale'); if (!box || !sec || !forum) return;
    const at = h => Math.log1p(h) / Math.log1p(SPAN) * 100;
    const now = Date.now();
    const rows = (forum.latest_threads || []).map(t => ({ id: t.id, title: t.title, replies: t.replies || 0, ms: lastAt(t) * 1000 }))
      .map(a => ({ ...a, h: Math.max(0, (now - a.ms) / 36e5) })).filter(a => a.h <= SPAN).sort((a, b) => b.ms - a.ms);
    sec.hidden = !rows.length; if (!rows.length) return;
    const w = box.clientWidth || 600, step = 28, fit = rows.slice(0, Math.max(1, Math.floor(w / step))), top = Math.max(4, ...fit.map(a => a.replies));
    const xs = fit.map(a => at(a.h) / 100 * w);
    xs.forEach((x, i) => { xs[i] = Math.max(i ? xs[i - 1] + step : 13, x); });
    for (let i = xs.length - 1, max = w - 13; i >= 0; i--, max -= step) xs[i] = Math.min(xs[i], max);
    box.innerHTML = fit.map((a, i) => `<a href="${qurl('t=' + seg(a.id))}" class="${a.replies ? '' : 'open'}" style="left:${(xs[i] / w * 100).toFixed(2)}%;--h:${14 + a.replies / top * 76}%" data-read="${esc(a.title)} — ${esc(repliesText(a.replies))}, last post ${esc(ago(a.ms / 1000))}" aria-label="${esc(a.title)}, ${esc(repliesText(a.replies))}, last post ${esc(ago(a.ms / 1000))}"></a>`).join('');
    $('ticks').innerHTML = [[0, 'Now'], [1, '1 h'], [6, '6 h'], [24, '1 day'], [72, '3 days'], [168, '1 week'], [SPAN, '2 weeks']].map(([h, l]) => `<span style="left:${at(h)}%">${l}</span>`).join('');
    readout();
  }

  function markFilters() {
    const c = currentCat(), f = state.filters;
    if ($('listTitle')) $('listTitle').textContent = c ? c.name : 'Latest threads';
    if ($('startThread')) $('startThread').setAttribute('href', newHref());
    document.querySelectorAll('[data-show]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === (f.show || ''))));
    if ($('sort')) $('sort').value = f.sort || '';
    if ($('q') && document.activeElement !== $('q')) $('q').value = f.q || '';
    const bits = [f.q && `Matching “${f.q}”`, f.tag && `Tagged [${f.tag}]`, f.show && 'No replies yet'].filter(Boolean);
    if ($('active')) {
      $('active').hidden = !bits.length;
      $('active').innerHTML = bits.map(b => `<span>${esc(b)}</span>`).join('') + (bits.length ? '<button class="plain" type="button" data-act="clear">Clear</button>' : '');
    }
    drawRail();
    if (c) setMeta(`${c.name} — WT Assist Forum`, `${c.description || c.name} — WT Assist forum board.`, HOME_CANON + '?c=' + seg(c.slug) + (state.page > 1 ? '&page=' + state.page : ''));
    else setMeta('Forum — WT Assist', 'WT Assist community forum: release notes, support and bug reports, guides and tips, general talk, and the private Insider Lounge for licence holders.', HOME_CANON);
  }

  function filteredRows() {
    const f = state.filters, words = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
    const hay = t => [t.title, t.author, t.category_name, t.last_post_by, tagOf(t)].join(' ').toLowerCase();
    const rows = (state.rows || []).filter(t => (!f.tag || tagOf(t) === f.tag) && (f.show !== 'open' || !t.replies) && words.every(w => hay(t).includes(w)));
    const by = {
      '': (a, b) => lastAt(b) - lastAt(a),
      new: (a, b) => (b.created_at || 0) - (a.created_at || 0) || lastAt(b) - lastAt(a),
      replies: (a, b) => (b.replies || 0) - (a.replies || 0) || lastAt(b) - lastAt(a),
      views: (a, b) => (b.views || 0) - (a.views || 0) || lastAt(b) - lastAt(a)
    }[f.sort || ''];
    return rows.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || by(a, b));
  }
  function rowHtml(t) {
    const p = parseTag(t.title), n = t.replies || 0;
    const count = n ? `<div class="count"><b>${n}</b>${n === 1 ? 'reply' : 'replies'}</div>` : `<div class="count ${t.pinned ? '' : 'open'}">${t.pinned ? '<b>0</b>replies' : 'No reply yet'}</div>`;
    const tag = p.tag ? `<a class="tag" href="${listHref({ tag: p.tag }, 1)}" data-tag="${esc(p.tag)}"${p.tag === state.filters.tag ? ' aria-current="true"' : ''}>[${esc(p.tag)}]</a>` : '';
    return `<li class="thread ${t.pinned ? 'pinned' : ''}">
      ${count}
      <div class="t-main">
        <h3><a class="go" href="${qurl('t=' + seg(t.id))}">${highlight(p.rest, state.filters.q)}</a></h3>
        <div class="t-sub">${t.pinned ? badge('pin', 'Pinned') : ''}${t.locked ? badge('lock', 'Locked') : ''}
          <span>${esc(t.author || '')}${t.category_name ? ' in ' + esc(t.category_name) : ''}</span>${tag}
          ${t.views ? `<span>${t.views} views</span>` : ''}</div>
      </div>
      <div class="t-last"><b>${esc(t.last_post_by || t.author || '')}</b> ${time(lastAt(t))}</div></li>`;
  }
  function drawRows() {
    const list = $('list'); if (!list || state.rows === null) return;
    const f = state.filters, rows = filteredRows(), narrowed = !!(f.q || f.tag || f.show);
    list.innerHTML = rows.map(rowHtml).join('');
    list.dataset.state = view.dataset.state = rows.length ? 'ready' : 'empty';
    list.removeAttribute('aria-busy');
    $('listStatus').textContent = `${plural(rows.length, 'thread', 'threads')} shown`;
    if (!state.rows.length) {
      const c = currentCat(), staffOnly = c && c.staff_only_threads && !isStaff(me);
      $('listState').innerHTML = staffOnly
        ? stateBox('empty', 'No threads here yet', 'Staff start threads in this board. Replies are open to everyone.', `<a class="btn alt" href="${qurl('')}">Show latest threads</a>`)
        : stateBox('empty', 'No threads here yet', 'Ask a question or share a tip, and it will show up here for everyone.', `<a class="btn" href="${newHref()}">Start the first thread</a>`);
    } else if (!rows.length) {
      $('listState').innerHTML = stateBox('empty', 'No threads match', f.q ? 'Try fewer or different words, or start the thread yourself.' : f.show ? 'Every thread here has at least one reply.' : 'No thread here carries that tag yet.', '<button class="btn alt" type="button" data-act="clear">Show all threads</button>');
    } else $('listState').innerHTML = '';
    const more = $('more');
    if (!state.rows.length) { more.hidden = true; return; }
    more.hidden = false;
    if (state.cat) {
      const nav = state.pages > 1 ? `<nav aria-label="Pages">${state.page > 1 ? `<a class="btn alt" href="${listHref({}, state.page - 1)}" rel="prev">← Previous</a>` : ''}<span>Page ${state.page} of ${state.pages}</span>${state.page < state.pages ? `<a class="btn alt" href="${listHref({}, state.page + 1)}" rel="next">Next →</a>` : ''}</nav>` : '';
      more.innerHTML = `<span>${narrowed ? `Showing ${rows.length} of ${state.rows.length} threads on this page` : plural(state.total, 'thread', 'threads')}${narrowed && state.pages > 1 ? ` · ${state.total} in total` : ''}</span>${nav}`;
    } else {
      more.innerHTML = `<span>${narrowed ? `Showing ${rows.length} of the ${state.rows.length} latest threads` : `The ${state.rows.length} latest threads from the forum, out of ${plural(state.total, 'thread', 'threads')} in total`}. Search, filters and sorting run in your browser.</span>`;
    }
  }
  const typing = debounce(() => { if ($('q')) refine({ q: $('q').value.trim() }); }, 260);
  const refine = patch => {
    typing.cancel();
    state.filters = { ...state.filters, ...patch };
    try { history.replaceState(history.state, '', listHref()); } catch {}
    markFilters(); drawRows();
  };

  async function loadForum(fresh) {
    if (fresh || !forum) {
      const d = await handle('/home');
      if (!d.categories || !d.stats) throw new ApiError(500, 'The forum returned an unexpected answer.');
      forum = d; drawRail(); drawSide();
    }
    return forum;
  }
  const refreshForum = () => loadForum(true).catch(() => {});

  async function showList(cat, qs, page) {
    const mine = ++ticket;
    const filters = { tag: qs.get('tag') || '', q: qs.get('q') || '', show: qs.get('show') === 'open' ? 'open' : '', sort: ['new', 'replies', 'views'].includes(qs.get('sort')) ? qs.get('sort') : '' };
    state = { view: 'list', cat, catName: '', page, filters, rows: null, total: 0, pages: 1 };
    setView('list', 'loading');
    view.innerHTML = listShellHTML();
    markFilters(); drawSide();
    const list = $('list'); list.innerHTML = skRows(6); list.setAttribute('aria-busy', 'true');
    try {
      if (cat) {
        const [r] = await Promise.all([api('/category?slug=' + seg(cat) + '&page=' + page), loadForum().catch(() => null)]);
        if (mine !== ticket) return;
        if (!r.ok) {
          if (r.code === 'VIP_REQUIRED') { state.cat = cat; return renderVipWall(cat, r.message); }
          if (r._status === 404 || r.code === 'CATEGORY_NOT_FOUND') return missing('Board not found', r.message || 'There is no board at this address.');
          throw new ApiError(r._status, r.message, r);
        }
        state.catName = r.category.name; state.rows = r.threads || []; state.total = r.total ?? state.rows.length; state.pages = Math.max(1, r.pages || 1); state.page = Math.max(1, r.page || page);
        if (state.page > state.pages) { state.page = state.pages; }
      } else {
        const f = await loadForum(true); if (mine !== ticket) return;
        state.rows = f.latest_threads || []; state.total = (f.stats && f.stats.threads) || state.rows.length;
      }
      drawRail(); drawSide(); markFilters(); drawRows();
      if (state.page !== page) { try { history.replaceState(null, '', listHref()); } catch {} }
    } catch (e) {
      if (mine !== ticket) return;
      list.innerHTML = ''; list.removeAttribute('aria-busy'); $('more').hidden = true;
      view.dataset.state = 'error';
      $('listState').innerHTML = stateBox('error', 'Threads did not load', e.message || 'The forum could not be reached.', '<button class="btn" type="button" data-act="reload">Try again</button>');
    }
  }

  /* ---------------- categories view ---------------- */
  const boardRow = c => {
    const lp = c.last_post, locked = c.is_private && !(me && (me.vip || isStaff(me)));
    const last = locked ? 'Visible to members' : lp
      ? `<a href="${qurl('t=' + seg(lp.thread_id))}">${esc(parseTag(lp.thread_title).rest)}</a>${esc(lp.author || '')}, ${time(lp.created_at)}`
      : 'No posts yet';
    const note = c.is_private ? `<span class="lock">${icons.lock}${locked ? 'Private board' : 'Unlocked for you'}</span>` : c.staff_only_threads ? '<span class="lock">Staff start threads</span>' : '';
    return `<li class="brd" data-category="${esc(c.slug)}">
      <div><h2><a class="go" href="${qurl('c=' + seg(c.slug))}">${esc(c.name)}</a></h2><p>${esc(c.description || '')}</p>${note}</div>
      <div class="num"><b>${c.threads || 0}</b>${(c.threads || 0) === 1 ? 'thread' : 'threads'}</div>
      <div class="num"><b>${c.posts || 0}</b>${(c.posts || 0) === 1 ? 'post' : 'posts'}</div>
      <div class="last">${last}</div></li>`;
  };
  async function showBoards() {
    const mine = ++ticket;
    state = { view: 'boards', cat: '', catName: 'Categories', page: 1, filters: {}, rows: null, total: 0, pages: 1 };
    setView('boards', 'loading');
    setMeta('Categories — WT Assist Forum', 'Every WT Assist forum board: releases, support, guides, general talk and the Insider Lounge for licence holders.', HOME_CANON + '?boards=1');
    view.innerHTML = `<div class="page-head">${crumbs([['Forum', qurl('')], ['Categories']])}<h1 tabindex="-1">Categories</h1><p>Find the right place for your question, or see where the talking is.</p></div>
      <div class="board duo"><nav class="cats dark" id="cats" aria-label="Forum sections"></nav><section aria-label="Categories"><ul class="boards" id="boards" aria-busy="true">${skBoards(5)}</ul><div id="boardState"></div></section></div>`;
    drawRail();
    try {
      const f = await loadForum(true); if (mine !== ticket) return;
      drawRail();
      const list = f.categories || [];
      $('boards').innerHTML = list.map(boardRow).join('');
      if (!list.length) $('boardState').innerHTML = stateBox('empty', 'No categories yet', 'No boards have been opened. Threads still show in the latest list.', `<a class="btn alt" href="${qurl('')}">Show latest threads</a>`);
      view.dataset.state = list.length ? 'ready' : 'empty';
    } catch (e) {
      if (mine !== ticket) return;
      $('boards').innerHTML = ''; view.dataset.state = 'error';
      $('boardState').innerHTML = stateBox('error', 'Categories did not load', e.message || 'The forum could not be reached.', '<button class="btn" type="button" data-act="reload">Try again</button>');
    }
    const b = $('boards'); if (b) b.removeAttribute('aria-busy');
  }
  function missing(title, text) {
    ticket++;
    setView('missing', 'error');
    setMeta(`${title} — WT Assist Forum`, text, HOME_CANON);
    view.innerHTML = `<div class="wrap">${crumbs([['Forum', qurl('')], [title]])}<div class="wrap-head"><h1 tabindex="-1">${esc(title)}</h1></div><p class="meta">${esc(text)}</p><a class="btn" href="${qurl('')}">See latest threads</a></div>`;
  }
  function renderVipWall(slug, msg) {
    ticket++;
    const c = (forum && (forum.categories || []).find(x => x.slug === slug)) || null;
    const name = (c && c.name) || (slug === 'insiders' ? 'The Insider Lounge' : slug || 'The Insider Lounge');
    const text = msg || 'Customers only. Sign in and unlock this board with the licence key from your Gumroad receipt.';
    setView('wall', 'ready');
    setMeta(`${name} — WT Assist Forum`, text, HOME_CANON + '?c=' + seg(slug || 'insiders'));
    view.innerHTML = `<div class="wrap">${crumbs([['Forum', qurl('')], [name]])}
      <div class="wall dark"><h2>${esc(name)}</h2><p>${esc(text)}</p>
      <div class="acts">${me
        ? '<button class="btn" type="button" data-act="vip">Unlock with licence key</button>'
        : '<button class="btn" type="button" data-act="login">Log in</button><button class="btn alt" type="button" data-act="register">Register</button>'}
        <a class="plain" href="${qurl('')}">Back to latest threads</a></div></div></div>`;
  }

  /* ---------------- thread view ---------------- */
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const postHref = p => qurl('t=' + seg(state.thread.t.id) + (state.thread.page > 1 ? '&page=' + state.thread.page : '')) + '#post-' + p.id;
  const authorCol = (u, starter) => `<div class="author">${avatar(u.author, u.role)}<div><b>${esc(u.author)}</b><span class="role">${esc(roleName(u.role, u.vip))}</span>${starter ? '<span>Started the thread</span>' : ''}</div>
    ${u.author_posts != null ? `<dl><div><dt>Posts</dt><dd>${u.author_posts}</dd></div></dl>` : ''}</div>`;
  function postHtml(post, i) {
    const st = state.thread, t = st.t, first = st.page === 1 && i === 0, num = (st.page - 1) * PAGE_SIZE + i + 1, p = parseTag(t.title);
    return `<article class="post ${first ? 'first' : ''}" id="post-${post.id}" data-post-id="${post.id}" tabindex="-1" aria-label="Post ${num} by ${esc(post.author)}">
      ${authorCol(post, first)}
      <div class="text">
        <div class="post-top"><span>${time(post.created_at)}${post.edited_at ? ` · edited ${time(post.edited_at)}` : ''}</span><a class="no" href="${postHref(post)}" data-jump="${post.id}" aria-label="Link to post ${num}">#${num}</a></div>
        <div class="md">${md(post.body)}</div>
        ${first && p.tag ? `<div class="tag-row"><a class="tag" href="${qurl('tag=' + seg(p.tag))}" data-tag="${esc(p.tag)}">[${esc(p.tag)}]</a></div>` : ''}
        <div class="foot-row">
          ${t.locked ? '' : `<button class="act" type="button" data-act="quote" data-quote="${post.id}" aria-label="Quote ${esc(post.author)}">Quote</button>`}
          <button class="act" type="button" data-act="copy" data-post="${post.id}" aria-label="Copy link to post ${num}">Copy link</button>
        </div>
      </div></article>`;
  }
  function drawPosts() {
    const st = state.thread, t = st.t, p = parseTag(t.title);
    $('posts').innerHTML = st.posts.map(postHtml).join('');
    const tag = p.tag ? `<a class="tag" href="${qurl('tag=' + seg(p.tag))}" data-tag="${esc(p.tag)}">[${esc(p.tag)}]</a>` : '';
    $('meta').innerHTML = `${tag}${t.pinned ? badge('pin', 'Pinned') : ''}${t.locked ? badge('lock', 'Locked') : ''}<span>${esc(repliesText(t.replies || 0))}</span><span>${t.views || 0} views</span><span>Started by ${esc(t.author)}</span>`;
    $('toc').innerHTML = `<div class="toc-top">In this thread <span id="tocPos"></span></div><ol>${st.posts.map((post, i) => { const num = (st.page - 1) * PAGE_SIZE + i + 1; return `<li><a href="${postHref(post)}" data-jump="${post.id}" aria-label="Post ${num} by ${esc(post.author)}"><b>${num}</b><span class="n">${esc(post.author)}</span></a></li>`; }).join('')}${t.locked ? '' : '<li><a href="#reply" data-jump="reply"><span class="n">Your reply</span></a></li>'}</ol>`;
    markToc();
  }
  function markToc() {
    const toc = $('toc'), posts = $('posts'); if (!toc || !posts || !posts.children.length || state.view !== 'thread') return;
    const stops = [...posts.children, $('reply')].filter(Boolean), line = 200, n = posts.children.length;
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    let i = 0;
    if (end) i = stops.length - 1;
    else for (let k = stops.length - 1; k >= 0; k--) { if (stops[k].getBoundingClientRect().top <= line) { i = k; break; } }
    if ($('tocPos')) $('tocPos').textContent = `${Math.min(i + 1, n)} of ${n}`;
    toc.querySelectorAll('a').forEach((a, k) => {
      if (k !== i) return a.removeAttribute('aria-current');
      if (a.hasAttribute('aria-current')) return;
      a.setAttribute('aria-current', 'true');
      const box = a.closest('ol'), r = a.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (box.scrollWidth > box.clientWidth) box.scrollLeft += r.left - b.left - b.width / 2 + r.width / 2;
      if (box.scrollHeight > box.clientHeight) box.scrollTop += r.top - b.top - b.height / 2 + r.height / 2;
    });
  }
  function jumpTo(id, smooth) {
    const behavior = smooth && !calm.matches ? 'smooth' : 'auto';
    if (id === 'reply') { const r = $('reply'), a = $('body'); if (r) r.scrollIntoView({ block: 'start', behavior }); if (a) a.focus({ preventScroll: true }); return true; }
    const el = $('post-' + id); if (!el) return false;
    el.classList.remove('target'); void el.offsetWidth; el.classList.add('target');
    el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start', behavior });
    return true;
  }
  async function showThread(id, page) {
    const mine = ++ticket;
    state = { view: 'thread', cat: '', catName: '', page, filters: {}, rows: null, total: 0, pages: 1, thread: null };
    setView('thread', 'loading');
    setMeta('Thread — WT Assist Forum', 'Thread on the WT Assist forum.', HOME_CANON + '?t=' + seg(id) + (page > 1 ? '&page=' + page : ''));
    const hash = /^#post-(\d+)$/.exec(location.hash);
    view.innerHTML = `<div class="wrap">${crumbs([['Forum', qurl('')], ['Loading thread']])}<div class="wrap-head sk"><h1 tabindex="-1" class="sr">Loading thread</h1><br>${bar('min(78%,760px)', 54)}${bar('min(50%,470px)', 54)}<br></div><div class="cols"><div style="display:grid;gap:12px">${skPost(1, true)}${skPost(2)}</div></div></div>`;
    try {
      const d = await api('/thread?id=' + seg(id) + '&page=' + page);
      if (mine !== ticket) return;
      if (!d.ok) {
        if (d.code === 'VIP_REQUIRED') return renderVipWall('insiders', d.message);
        if (d._status === 404 || d.code === 'THREAD_NOT_FOUND') return missing('Thread not found', d.message || 'It may have been removed, or the link is incomplete.');
        throw new ApiError(d._status, d.message, d);
      }
      const t = d.thread, posts = d.posts || [], p = parseTag(t.title), pages = Math.max(1, d.pages || 1), pg = Math.max(1, d.page || page);
      state.thread = { t, posts, page: pg, pages };
      const metaDesc = stripMd(posts[0] && posts[0].body).slice(0, 155) || 'Thread on the WT Assist forum.';
      setMeta(`${p.rest} — WT Assist Forum`, metaDesc, HOME_CANON + '?t=' + seg(t.id) + (pg > 1 ? '&page=' + pg : ''));
      const pager = pages > 1 ? `<div class="more"><nav aria-label="Pages">${pg > 1 ? `<a class="btn alt" href="${qurl('t=' + seg(t.id) + '&page=' + (pg - 1))}" rel="prev">← Previous</a>` : ''}<span>Page ${pg} of ${pages}</span>${pg < pages ? `<a class="btn alt" href="${qurl('t=' + seg(t.id) + '&page=' + (pg + 1))}" rel="next">Next →</a>` : ''}</nav></div>` : '';
      const composer = t.locked
        ? `<p class="closed">This thread is locked to new replies. <a href="${qurl('new=1')}">Start a thread</a> if you have a question.</p>`
        : `<form class="composer dark" id="reply" novalidate><h2>Reply</h2>${editor('Your message')}${sendRow('Post reply', 'Log in to reply')}</form>`;
      view.innerHTML = `<div class="wrap">
        ${crumbs([['Forum', qurl('')], [t.category_name || t.category_slug, qurl('c=' + seg(t.category_slug))], [t.title]])}
        <div class="wrap-head"><h1 tabindex="-1">${esc(p.rest)}</h1><div class="meta" id="meta"></div></div>
        <div class="cols thread-cols">
          <div class="col"><div id="posts"></div>${pager}${composer}</div>
          <aside class="aside" aria-label="Thread tools">
            <div class="acts">${t.locked ? '' : '<button class="btn" type="button" data-act="jump">Write a reply</button>'}
              <button class="plain" type="button" data-act="copy">Copy thread link</button></div>
            <nav class="toc dark" id="toc" aria-label="Posts in this thread"></nav>
          </aside>
        </div></div>`;
      drawPosts();
      if (!t.locked) {
        const key = 'reply-' + t.id, form = $('reply'), draft = store.get(key);
        if (draft && draft.body) $('body').value = draft.body;
        wireEditor(key, form); drawCount(); sendLabel();
        form.addEventListener('submit', e => { e.preventDefault(); sendReply(); });
      }
      if (pendingJump && pg === Math.max(1, Math.ceil(((t.replies || 0) + 1) / PAGE_SIZE)) || (pendingJump && $('post-' + pendingJump))) { const j = pendingJump; pendingJump = null; jumpTo(j); }
      else if (hash && $('post-' + hash[1])) jumpTo(hash[1]);
    } catch (e) {
      if (mine !== ticket) return;
      view.dataset.state = 'error';
      view.innerHTML = `<div class="wrap">${crumbs([['Forum', qurl('')], ['Thread']])}<br>${stateBox('error', 'This thread did not load', e.message || 'The forum could not be reached.', '<button class="btn" type="button" data-act="reload">Try again</button><a class="plain" href="' + qurl('') + '">See latest threads</a>', 'h1')}</div>`;
    }
  }
  async function sendReply() {
    const st = state.thread; if (!st) return;
    const a = $('body'), body = a ? a.value.trim() : '';
    if (!body) { setTab('write'); fieldError('body', 'Write a message first.'); if (a) a.focus(); return; }
    if (!me) return openAuth('login', sendReply);
    const b = $('send'); formError('');
    if (b) { b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Posting…'; }
    try {
      const r = await api('/reply', { method: 'POST', body: { thread_id: st.t.id, body } });
      if (r.ok) {
        store.set('reply-' + st.t.id, null); pendingJump = r.post_id; say('Reply posted.');
        const lastPage = Math.max(1, Math.ceil(((st.t.replies || 0) + 2) / PAGE_SIZE));
        refreshForum(); go('t=' + seg(st.t.id) + (lastPage > 1 ? '&page=' + lastPage : '')); return;
      }
      if (r._status === 401) { openAuth('login', sendReply); formError(r.message || 'Log in to reply.'); return; }
      formError(r.message || 'Could not post the reply.');
    } catch (e) { formError(e.message || 'Could not reach the forum server.'); }
    if (b && b.isConnected) { b.disabled = false; b.removeAttribute('aria-busy'); sendLabel(); }
  }

  /* ---------------- new-thread view ---------------- */
  const TIPS = {
    announcements: ['What changed, and which build it affects', 'A link to the release notes or guide', 'Keep replies about the release in its thread'],
    support: ['Your Mac model and macOS version', 'The overlay build shown in the launcher', 'What you expected, and what happened instead'],
    guides: ['What the setup is for: labels, aiming or both', 'The vehicle, shell or range it applies to', 'Which settings you changed from default'],
    general: ['A title that says what the thread is about', 'Enough detail for a stranger to follow', 'One topic, so replies stay easy to find']
  };
  const getCat = () => document.querySelector('#newThread [name=cat]:checked')?.value || '';
  const threadPreview = () => {
    const who = me ? { author: me.username, role: me.role, vip: me.vip, author_posts: me.post_count } : { author: 'You', role: 'member', vip: 0 };
    const c = (forum && forum.categories || []).find(x => x.slug === getCat());
    const text = $('body') ? $('body').value : '';
    return `<p style="color:var(--soft)">${esc(c ? c.name : 'No board chosen')}</p><h2>${esc(($('title').value || '').trim() || 'Untitled thread')}</h2>
      <article class="post first">${authorCol(who, false)}<div class="text"><div class="md">${md(text) || '<p>Nothing written yet.</p>'}</div></div></article>`;
  };
  async function showNew(catSlug) {
    const mine = ++ticket;
    state = { view: 'new', cat: catSlug || '', catName: 'New thread', page: 1, filters: {}, rows: null, total: 0, pages: 1 };
    setView('new', 'loading');
    setMeta('New thread — WT Assist Forum', 'Start a new thread on the WT Assist forum.', HOME_CANON + '?new=1');
    view.innerHTML = `<div class="wrap">${crumbs([['Forum', qurl('')], ['Start a thread']])}<div class="wrap-head"><h1 tabindex="-1">Start a thread</h1></div><div id="newBox">${skForm}</div></div>`;
    try { await loadForum(true); }
    catch (e) { if (mine === ticket) { view.dataset.state = 'error'; $('newBox').innerHTML = stateBox('error', 'The form did not load', e.message || 'The forum could not be reached.', '<button class="btn" type="button" data-act="reload">Try again</button>'); } return; }
    if (mine !== ticket) return;
    const open = (forum.categories || []).filter(c => (!c.staff_only_threads || isStaff(me)) && (!c.is_private || (me && (me.vip || isStaff(me)))));
    const draft = store.get('new') || {};
    const sel = [catSlug, draft.cat].find(s => s && open.some(c => c.slug === s)) || (open[0] && open[0].slug) || '';
    $('newBox').innerHTML = `<div class="cols">
      <form class="composer dark" id="newThread" style="margin-top:0" novalidate>
        <div class="comp-top"><h2>Your thread</h2><div class="seg" role="group" aria-label="Write or preview">${tabs}</div></div>
        <div id="fields">
          <fieldset class="f" id="cat" aria-describedby="e-cat"><legend>Board</legend>
            <div class="cat-cards">${open.map(c => `<label><input type="radio" name="cat" value="${esc(c.slug)}"${c.slug === sel ? ' checked' : ''}><span>${esc(c.name)}<small>${esc(c.description || '')}</small></span></label>`).join('')}</div>
            <div class="hint"><span id="e-cat" class="err"></span></div></fieldset>
          <div class="f"><label for="title">Title</label><input id="title" name="title" type="text" maxlength="${TITLE_MAX}" autocomplete="off" placeholder="[Help] A short, specific title" aria-describedby="e-title titleCount"><div class="hint"><span id="e-title" class="err"></span><span id="titleCount"></span></div></div>
          ${editor('Your message', true)}
        </div>
        <div class="full" id="fullPreview" hidden></div>
        ${sendRow('Post thread', 'Log in to post')}
      </form>
      <aside class="aside" aria-labelledby="tipsTitle"><section><h2 id="tipsTitle">Worth including</h2><ul class="tips" id="tips"></ul></section></aside></div>`;
    view.dataset.state = 'ready';
    const form = $('newThread'), title = $('title'), body = $('body');
    title.value = draft.title || ''; body.value = draft.body || '';
    const sync = () => {
      if ($('titleCount')) $('titleCount').textContent = `${title.value.length} / ${TITLE_MAX}`;
      if ($('tips')) $('tips').innerHTML = (TIPS[getCat()] || TIPS.general).map(x => `<li>${x}</li>`).join('');
    };
    wireEditor('new', form, () => ({ title: title.value, cat: getCat() }));
    form.addEventListener('input', sync);
    form.addEventListener('submit', e => { e.preventDefault(); submitNew(); });
    sync(); drawCount(); sendLabel();
  }
  async function submitNew() {
    const form = $('newThread'); if (!form) return;
    const title = $('title').value.trim(), body = $('body').value.trim(), c = getCat();
    const bad = { cat: c ? '' : 'Choose a board.', title: !title ? 'Add a title.' : title.length < 3 ? 'Use at least 3 characters, so people know what it is about.' : '', body: body ? '' : 'Write a message first.' };
    Object.keys(bad).forEach(k => fieldError(k, bad[k]));
    const first = Object.keys(bad).find(k => bad[k]);
    if (first) { setTab('write'); return (first === 'cat' ? form.querySelector('[name=cat]') : $(first))?.focus(); }
    if (!me) return openAuth('login', submitNew);
    const b = $('send'); formError('');
    if (b) { b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Posting…'; }
    try {
      const r = await api('/thread', { method: 'POST', body: { category_slug: c, title, body } });
      if (r.ok) { store.set('new', null); say('Thread posted.'); refreshForum(); go('t=' + seg(r.thread_id)); return; }
      if (r._status === 401) { openAuth('login', submitNew); formError(r.message || 'Log in to post.'); return; }
      formError(r.message || 'Could not post the thread.');
      if (r.code === 'STAFF_ONLY' || r.code === 'VIP_REQUIRED') fieldError('cat', r.message || 'Pick another board.');
    } catch (e) { formError(e.message || 'Could not reach the forum server.'); }
    if (b && b.isConnected) { b.disabled = false; b.removeAttribute('aria-busy'); sendLabel(); }
  }

  /* ---------------- routing ---------------- */
  function legacyHash() {
    if (!location.hash || location.hash.indexOf('#/') !== 0) return null;
    const h = location.hash.replace(/^#\/?/, ''), parts = h.split('?'), path = parts[0] || '', p = new URLSearchParams(parts[1] || ''), q = new URLSearchParams();
    const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
    if (path.indexOf('c/') === 0) q.set('c', dec(path.slice(2)));
    else if (path.indexOf('t/') === 0) q.set('t', dec(path.slice(2)));
    else if (path === 'new' || path.indexOf('new/') === 0) { q.set('new', '1'); const cat = dec(path.slice(4).replace(/^\//, '')); if (cat) q.set('cat', cat); }
    else if (path === 'boards' || path === 'categories') q.set('boards', '1');
    else if (path) return { missing: true };
    const page = p.get('page'); if (page && page !== '1') q.set('page', page);
    return q.toString();
  }
  function go(qs, replace, hash) {
    const u = BASE + (qs ? '?' + qs : '') + (hash || '');
    try { history[replace ? 'replaceState' : 'pushState'](null, '', u); route(); } catch { location.href = u; }
  }
  function route() {
    const legacy = legacyHash();
    if (legacy !== null) {
      if (legacy.missing) return missing('Page not found', 'There is nothing at this address.');
      return go(legacy, true);
    }
    const qs = new URLSearchParams(location.search);
    const page = Math.max(1, parseInt(qs.get('page'), 10) || 1);
    closeDialogs();
    window.scrollTo(0, 0);
    if (qs.get('t')) showThread(qs.get('t'), page);
    else if (qs.get('c')) showList(qs.get('c'), qs, page);
    else if (qs.has('new')) showNew(qs.get('cat') || '');
    else if (qs.has('boards')) showBoards();
    else showList('', qs, 1);
  }

  /* ---------------- actions + events ---------------- */
  const copyText = async (text, okMsg) => {
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch {}
    if (!ok) { try { const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove(); } catch {} }
    say(ok ? okMsg : 'Copying is blocked here. Copy the address bar instead.');
  };
  const findPost = id => state.thread ? state.thread.posts.find(p => String(p.id) === String(id)) : null;
  const actions = {
    menu: () => { const d = $('menu'); if (!d.open) d.showModal(); },
    close: (el) => { const d = el.closest('dialog'); if (d) d.close(); },
    skip: () => { closeDialogs(); view.focus(); },
    clear: () => { if ($('q')) $('q').value = ''; refine({ q: '', tag: '', show: '' }); },
    login: (el) => openAuth('login', null, el),
    register: (el) => openAuth('register', null, el),
    logout: async () => {
      try { await api('/logout', { method: 'POST', body: {} }); } catch {}
      token = ''; me = null; try { localStorage.removeItem(KEY); } catch {}
      closeDialogs(); say('Logged out.'); drawAccount(); route();
    },
    vip: () => openVip(),
    peek: () => peek($('f-password').type === 'password'),
    reload: () => route(),
    jump: () => jumpTo('reply'),
    copy: (el, post) => {
      const base = location.href.split('#')[0];
      if (post) return copyText(base + '#post-' + post.id, 'Link to post copied.');
      if (state.view === 'thread' && state.thread) return copyText(base, 'Thread link copied.');
    },
    quote: (el, post) => {
      if (!post) return;
      const a = $('body'); if (!a) return;
      setTab('write');
      const text = String(post.body || '').split('\n').filter(x => !/^>/.test(x)).join('\n').trim();
      const block = `${post.author} wrote:\n${text}`.replace(/^/gm, '> ');
      const next = (a.value.trim() ? a.value.replace(/\s+$/, '') + '\n\n' : '') + block + '\n\n';
      a.value = next.slice(0, MAX); a.dispatchEvent(new Event('input', { bubbles: true }));
      jumpTo('reply'); a.setSelectionRange(a.value.length, a.value.length); a.scrollTop = a.scrollHeight;
    }
  };
  document.addEventListener('click', e => {
    if (e.target.matches && e.target.matches('dialog')) { e.target.close(); return; }
    const link = e.target.closest('[data-jump]');
    if (link) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (link.dataset.jump !== 'reply') { try { history.replaceState(history.state, '', link.getAttribute('href')); } catch {} }
      return jumpTo(link.dataset.jump, true);
    }
    if (e.target.closest('.menu nav a, .menu > .btn')) { const m = $('menu'); if (m.open) m.close(); }
    const el = e.target.closest('[data-act],[data-show],[data-mode],[data-tab],[data-fmt],[data-tag]');
    if (!el) return;
    const d = el.dataset;
    if (el.hasAttribute('data-show')) return refine({ show: d.show });
    if (d.mode) return setMode(d.mode);
    if (d.tab) return setTab(d.tab);
    if (d.fmt) return format(d.fmt);
    if (d.tag && state.view === 'list' && el.classList.contains('tag')) { e.preventDefault(); return refine({ tag: state.filters.tag === d.tag ? '' : d.tag }); }
    if (d.act === 'skip') e.preventDefault();
    if (!d.act || !actions[d.act]) return;
    const post = el.closest('[data-post-id]')?.dataset.postId;
    actions[d.act](el, post ? findPost(post) : null);
  });
  /* Same-page links stay in the SPA; everything else is a normal link. */
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]'); if (!a || a.hasAttribute('data-jump') || a.target === '_blank') return;
    let u; try { u = new URL(a.getAttribute('href'), location.href); } catch { return; }
    if (u.origin !== location.origin || u.pathname !== location.pathname) return;
    if (u.hash.indexOf('#/') === 0) return;
    if (!u.search && u.hash) return;
    e.preventDefault(); go(u.search.replace(/^\?/, ''), false, u.hash);
  });
  view.addEventListener('input', e => { if (e.target.id === 'q') typing(); });
  view.addEventListener('change', e => { if (e.target.id === 'sort') refine({ sort: e.target.value }); });
  view.addEventListener('submit', e => { if (e.target.id === 'search') { e.preventDefault(); refine({ q: $('q').value.trim() }); } });
  ['pointerover', 'focusin'].forEach(n => view.addEventListener(n, e => { const a = e.target.closest && e.target.closest('[data-read]'); if (a) readout(a.dataset.read); else if ($('readout') && !view.contains(e.target.closest?.('[data-read]'))) readout(); }));
  view.addEventListener('pointerout', e => { if (e.target.closest && e.target.closest('[data-read]')) readout(); });
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || (e.target.closest && e.target.closest('input,textarea,select'))) return;
    e.preventDefault();
    if ($('q')) { $('q').focus(); $('q').select(); } else go('', false);
  });
  let raf = 0;
  addEventListener('scroll', () => { $('nav').classList.toggle('stuck', scrollY > 8); if (!raf) raf = requestAnimationFrame(() => { raf = 0; markToc(); }); }, { passive: true });
  addEventListener('resize', debounce(() => { if ($('plot')) drawScale(); markToc(); }, 120));
  addEventListener('popstate', route);
  addEventListener('hashchange', () => { if (location.hash.indexOf('#/') === 0) route(); else { const h = /^#post-(\d+)$/.exec(location.hash); if (h) jumpTo(h[1]); } });

  function signedIn() {
    drawAccount(); sendLabel(); refreshForum();
    if (state.view === 'wall') route();
  }

  /* ---------------- start ---------------- */
  function boot() {
    drawAccount(); route();
    if (!token) return;
    api('/me').then(r => {
      if (r && r.ok && r.user) { me = r.user; signedIn(); }
      else if (r && r._status === 401) { drawAccount(); if (state.view === 'thread') sendLabel(); }
    }).catch(() => {});
  }
  boot();
})();
