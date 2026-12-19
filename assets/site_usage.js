/* 页面使用量：只记"某页被打开多少次"，不设 cookie、不收集任何用户信息。
   计数走 abacus.jasoncameron.dev（免费、CORS 开放、支持 hit 自增 / get 只读）。
   服务不可达或本地打开时整块隐藏，页面其余功能不受影响。

   用法：<script src="assets/site_usage.js" data-page="winrate"></script>
   页面里放 [data-usage="both|total|today"] 的占位元素即自动填数；
   [data-hits="winrate"] 只读该页累计（目录页用来列各板块浏览数）。 */
(function () {
  var API = 'https://abacus.jasoncameron.dev';
  var NS = 'dzjxbl-de5net';
  var cur = document.currentScript;
  var page = (cur && cur.getAttribute('data-page')) || '';

  function local() {
    return !/^https?:$/.test(location.protocol) ||
      /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(location.hostname);
  }

  function call(kind, key) {
    var url = API + '/' + kind + '/' + NS + '/' + key;
    var opt = { cache: 'no-store' };
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) { opt.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, 6000); }
    return fetch(url, opt)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && typeof j.value === 'number' ? j.value : null; })
      .catch(function () { return null; });
  }

  function ymd() {
    var d = new Date();
    return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
  }

  function paint(total, today) {
    var els = document.querySelectorAll('[data-usage]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], kind = el.getAttribute('data-usage'), txt = '';
      if ((kind === 'total' || kind === 'both') && total != null) txt += '累计 ' + total;
      if ((kind === 'today' || kind === 'both') && today != null) txt += (txt ? ' · ' : '') + '今日 ' + today;
      if (txt) { el.textContent = txt; el.hidden = false; }
    }
  }

  function perPage() {
    var els = document.querySelectorAll('[data-hits]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        var key = el.getAttribute('data-hits');
        if (!key) return;
        call('get', key).then(function (v) {
          if (v == null) return;
          el.textContent = '浏览 ' + v;
          el.hidden = false;
        });
      })(els[i]);
    }
  }

  window.SiteUsage = { get: function (k) { return call('get', k); }, page: page };

  if (!page) return;
  if (local()) { paint(null, null); return; }   // 本地预览不计数，也不显示
  Promise.all([call('hit', page), call('hit', page + '-d' + ymd())])
    .then(function (r) { paint(r[0], r[1]); });
  perPage();
})();
