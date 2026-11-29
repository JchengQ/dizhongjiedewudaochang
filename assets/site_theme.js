/* 全站日夜主题：localStorage['site-theme'] 记 light/dark，没记录时跟随系统。
   页面只要在 :root 定义 --bg/--card/--ink/--mute/--line/--accent 并在
   html[data-theme="dark"] 里给深色值，本文件负责切档、记住、注入圆形按钮。
   自带 #themeBtn 的页面（地中笔记）不注入按钮，只用它的同名状态同步。 */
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
      b.textContent = t === 'dark' ? '日' : '夜';
      b.title = label;
      b.setAttribute('aria-label', label);
    }
    document.dispatchEvent(new CustomEvent('themechange', { detail: t }));
  }

  function set(t, keep) {
    apply(t);
    if (keep) { try { localStorage.setItem(KEY, t); } catch (e) {} }
  }

  function mount() {
    if (!document.getElementById('themeToggle') && !document.getElementById('themeBtn')) {
      var css = '#themeToggle{position:fixed;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));' +
        'z-index:80;width:38px;height:38px;border-radius:50%;border:1px solid var(--line,#e5e7eb);' +
        'background:var(--card,#fff);color:var(--ink,#1f2430);font:13px/1 -apple-system,"Segoe UI",' +
        '"Microsoft YaHei",sans-serif;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.14);' +
        'opacity:.92;-webkit-tap-highlight-color:transparent}' +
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
