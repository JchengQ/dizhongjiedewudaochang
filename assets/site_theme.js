/* 全站统一的日夜按钮：四个页面都由本文件注入右下角同一个圆形按钮（#themeToggle），
   点一下切 light/dark 并写入 localStorage['site-theme']；没记录时跟随系统。
   页面只负责配色：:root 给 --bg/--card(或 --paper)/--ink/--mute/--line/--accent，
   html[data-theme="dark"] 里给深色值；需要跟着重画的东西监听 document 的 themechange。 */
(function () {
  var KEY = 'site-theme';
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function read() {
    try { var v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : ''; }
    catch (e) { return ''; }
  }
  function auto() { return mq && mq.matches ? 'dark' : 'light'; }
  // ?theme=dark|light 只影响本次显示（截图、分享深色视图用），不写回偏好
  function forced() {
    var m = /[?&]theme=(dark|light)\b/.exec(location.search);
    return m ? m[1] : '';
  }

  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#0f1216' : '#f6f7f9');
    var b = document.getElementById('themeToggle');
    if (b) {
      var label = t === 'dark' ? '切到白天' : '切到夜间';
      b.textContent = t === 'dark' ? '日' : '夜';   // 按钮上写的是"点了会去哪"
      b.title = label;
      b.setAttribute('aria-label', label);
      b.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
    }
    document.dispatchEvent(new CustomEvent('themechange', { detail: t }));
  }

  function set(t, keep) {
    apply(t);
    if (keep) { try { localStorage.setItem(KEY, t); } catch (e) {} }
  }

  function mount() {
    if (!document.getElementById('themeToggle')) {
      // 配色只用 CSS 变量，笔记页没有 --card 时退到 --paper，深浅两套都能自动适配
      var css = '#themeToggle{position:fixed;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));' +
        'z-index:90;width:38px;height:38px;padding:0;border-radius:50%;border:1px solid var(--line,#e5e7eb);' +
        'background:var(--card,var(--paper,#fff));color:var(--ink,#1f2430);' +
        'font:13px/1 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;cursor:pointer;' +
        'box-shadow:0 2px 10px rgba(0,0,0,.14);opacity:.92;-webkit-appearance:none;appearance:none;' +
        '-webkit-tap-highlight-color:transparent}' +
        '#themeToggle:hover{opacity:1}' +
        '#themeToggle:active{transform:scale(.95)}';
      var st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
      var b = document.createElement('button');
      b.id = 'themeToggle';
      b.type = 'button';
      b.addEventListener('click', function () {
        set(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
      });
      document.body.appendChild(b);
    }
    apply(root.getAttribute('data-theme') || forced() || read() || auto());
  }

  apply(forced() || read() || auto());   // 先落主题，避免首屏闪白
  if (mq && mq.addEventListener) {
    mq.addEventListener('change', function (e) {
      if (!read()) apply(e.matches ? 'dark' : 'light');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  window.SiteTheme = { get: function () { return root.getAttribute('data-theme'); }, set: set };
})();
