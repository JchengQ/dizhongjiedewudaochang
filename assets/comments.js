/* 全站评论区（Twikoo，Netlify 函数 + MongoDB）。
   生效条件：下面 ENV_ID 填好（https://<站点>.netlify.app/.netlify/functions/twikoo）；
   留空则整块不显示、不拖任何请求。
   分页：默认按 pathname；/strategy/ 按小类 ?cat= 分开（同一小类共用一个评论区）。 */
(function () {
  'use strict';
  var ENV_ID = 'https://twikoo-netlify-1p2c.netlify.app/.netlify/functions/twikoo';

  // 供其他页面按任意 path 挂评论区（如 /top/ 每位玩家一个评论区）；返回是否真的挂上了
  window.SiteComments = {
    envId: ENV_ID,
    init: function (sel, path) {
      if (!ENV_ID || !window.twikoo || !window.twikoo.init) return false;
      if (!document.querySelector(sel)) return false;
      window.twikoo.init({ envId: ENV_ID, el: sel, path: path });
      return true;
    }
  };

  var box = document.getElementById('site-cmt');
  if (!box || !ENV_ID || !/^https?:/.test(location.protocol)) return;

  // 评论区固定用浅色卡片：Twikoo 自带样式是浅色系，深色页面上也能读。
  var st = document.createElement('style');
  st.textContent = [
    '.cmt-wrap{max-width:860px;margin:26px auto 0;padding:0 18px calc(48px + env(safe-area-inset-bottom))}',
    '.cmt-hd{font-size:14px;font-weight:600;color:var(--ink,#1f2430);margin:0 0 10px;display:flex;align-items:center;gap:8px}',
    '.cmt-hd::before{content:"";display:inline-block;width:3px;height:14px;border-radius:2px;background:var(--accent,#2563eb)}',
    '#twikoo{background:#fff;color:#1f2430;border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:14px 16px}',
    'html[data-theme="dark"] #twikoo{border-color:#2a313c}',
    '@media (max-width:600px){.cmt-wrap{padding:0 12px calc(40px + env(safe-area-inset-bottom))}#twikoo{padding:12px}}'
  ].join('');
  document.head.appendChild(st);
  box.hidden = false;

  function cmtPath() {
    var p = location.pathname.replace(/\/index\.html?$/, '/');
    if (p.replace(/\/$/, '').indexOf('/strategy') >= 0) {
      var cat = '';
      try { cat = (new URLSearchParams(location.search).get('cat') || '').trim(); } catch (e) {}
      return p + (cat ? '?cat=' + encodeURIComponent(cat) : '');
    }
    return p;
  }

  // 前排卡组页：评论按「展开的玩家」分页（top_web.html 内联挂载），底部整页评论区不显示
  var perPlayer = location.pathname.replace(/\/index\.html?$/, '/').replace(/\/$/, '') === '/top' ||
                  /(^|\/)top\/(index\.html?)?$/.test(location.pathname);

  var cur = '';
  function mount() {
    var path = cmtPath();
    if (perPlayer) { cur = path; box.hidden = true; return; }
    if (path === cur) return;
    cur = path;
    var el = document.getElementById('twikoo');
    if (!el) { el = document.createElement('div'); el.id = 'twikoo'; box.appendChild(el); }
    el.innerHTML = '';
    if (!window.twikoo || !window.twikoo.init) return;
    window.twikoo.init({ envId: ENV_ID, el: '#twikoo', path: path });
  }

  document.addEventListener('site:urlchange', mount);
  window.addEventListener('popstate', mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
