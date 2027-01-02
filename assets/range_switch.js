/* range_switch.js — 榜单口径切换（前100 / 前200），三页共用 */
(function () {
  var KEY = 'dzjxbl.range', DEF = 200, VALS = [100, 200];
  var cur = (function () {
    var v = +(new URLSearchParams(location.search).get('n') || localStorage.getItem(KEY) || DEF);
    return VALS.indexOf(v) >= 0 ? v : DEF;
  })();
  window.rangeN = function () { return cur; };

  function syncUrl() {
    try {
      var p = new URLSearchParams(location.search);
      if (cur === DEF) p.delete('n'); else p.set('n', cur);
      history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p.toString() : '') + location.hash);
    } catch (e) {}
  }
  function boot() {
    var box = document.getElementById('rangeBox');
    if (!box) return;
    function paint() {
      box.innerHTML = VALS.map(function (n) {
        return '<button class="mini' + (n === cur ? ' on' : '') + '" data-n="' + n + '">前' + n + '</button>';
      }).join('');
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) {
        b.onclick = function () {
          var n = +b.dataset.n;
          if (n === cur) return;
          cur = n;
          try { localStorage.setItem(KEY, String(n)); } catch (e) {}
          syncUrl();
          paint();
          document.dispatchEvent(new CustomEvent('rangechange', { detail: { n: n } }));
        };
      });
    }
    paint();
    syncUrl();          /* 载入即规整 URL：清掉 ?n=101 这类非法值，防分享链接带脏参数 */
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
