/* meta_pie_switch.js — /meta/ 彩图「换判据卡」重绘层（12-02）
 *
 * 用户的诉求是 QQ `卡组彩图 <卡名>` 那一套：换卡以后**中心卡图、内环紫条、每个大类的
 * N/M、底部占比全部按新卡重算**，不是只把中间那张图换掉。
 *
 * 静态站没法现渲染，所以这里只做「会变的部分」：
 *   · 饼体（扇区里的代表卡卡图、白缝、外圈）与判据卡无关 ⇒ 直接复用线上那张 webp，
 *     按环带 r∈[hole,R] 裁出来画，**逐像素等于 QQ 出图**（不重画、不缩图、不糊）；
 *   · 内环紫条 / 中心孔 / 标题 / 标签 / 底部统计 ⇒ 全部按当前判据卡现算现画。
 * 几何常量与文字口径都从 PIE_DATA 来（Python 侧唯一源：card_pie_renderer 的
 * CANVAS/CENTER/R_OUT/HOLE_R/IN_OUT/IN_IN/PAD_PURPLE + center_title/center_note）。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;  // 护栏用 node 验文字口径
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', api.boot);
    else api.boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TAU = Math.PI * 2, DEG = Math.PI / 180;
  var FONT = '"Microsoft YaHei","PingFang SC","Hiragino Sans GB",system-ui,sans-serif';
  var PURPLE = '#a86fc9', INK = '#2f4138', HIT_INK = '#7a3b9e';
  var CDN = 'https://cdn.233.momobako.com/ygopro/pics/';
  function defNote(name) {
    return '天梯前 100 名玩家当前卡组大类 · 每块贴该类代表卡 · 内环紫条 = 该类带「'
      + name + '」的占比';
  }

  // ---------------- 文字口径（与 tools/card_pie_renderer.py 同字） ----------------
  function shortName(s) {
    s = String(s == null ? '' : s);
    return s.length <= 14 ? s : s.slice(0, 13) + '…';
  }
  // Python 的 f"{x:.0f}" 是「四舍六入五取偶」，Math.round 是「五入」⇒ 手写一份对齐
  function pyRound(x) {
    var f = Math.floor(x), d = x - f;
    if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
    return Math.round(x);
  }
  function titleText(n, isDef, name) {
    if (isDef) {
      return '天梯前 ' + n + ' 大类分布 · 内环紫条＝该类带混沌的占比（越厚越高）'
        + '· 中心＝判据卡「光与暗的仪式」';
    }
    var sh = shortName(name);
    return '天梯前 ' + n + ' 大类分布 · 内环紫条＝该类带「' + sh + '」的占比（越厚越高）'
      + '· 中心＝判据卡「' + sh + '」';
  }
  function noteText(o) {
    var s = '有档案 ' + o.have + '/' + o.current + ' 人';
    if (o.no_deck) {
      s += o.isDef ? '（' + o.no_deck + ' 人无牌表，无法判混沌）'
        : '（' + o.no_deck + ' 人无牌表，无法判是否带该卡）';
    }
    s += o.isDef
      ? '　带混沌占比 ' + pyRound(o.pct) + '%（' + o.hit + '/' + o.base + '）'
      : '　带「' + shortName(o.name) + '」占比 ' + pyRound(o.pct) + '%（' + o.hit + '/' + o.base + '）';
    return s + '　共 ' + o.nCats + ' 个大类';
  }

  // ---------------- 标签排布（_draw_labels / _spread / _spread_pairs 的同款算法） ----------------
  function spread(pos, gap, lo, hi) {
    var out = pos.slice(), i;
    if (!out.length) return out;
    for (i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap);
    if (out[out.length - 1] > hi) {
      out[out.length - 1] = hi;
      for (i = out.length - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] - gap);
    }
    if (out[0] < lo) {
      out[0] = lo;
      for (i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap);
    }
    return out;
  }
  function spreadPairs(pos, gaps, lo, hi) {
    var out = pos.slice(), i;
    if (!out.length) return out;
    for (i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gaps[i - 1]);
    if (out[out.length - 1] > hi) {
      out[out.length - 1] = hi;
      for (i = out.length - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] - gaps[i]);
    }
    if (out[0] < lo) {
      out[0] = lo;
      for (i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gaps[i - 1]);
    }
    return out;
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------------- 画一张图 ----------------
  // opt = {cats, hits, total, geo, img, art, name, title, note}
  function drawFigure(cv, opt) {
    var g = opt.geo, ctx = cv.getContext('2d'), i;
    var cx = g.cx, cy = g.cy;
    if (cv.width !== g.w) cv.width = g.w;
    if (cv.height !== g.h) cv.height = g.h;
    ctx.clearRect(0, 0, g.w, g.h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, g.w, g.h);

    // 1) 标题
    ctx.fillStyle = '#173529';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '30px ' + FONT;
    ctx.fillText(opt.title, 40, 34);

    // 2) 饼体：只抠环带，等价于原图（扇区=代表卡卡图，与判据卡无关）
    if (opt.img && opt.img.complete !== false && opt.img.naturalWidth) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, g.r + 3, 0, TAU, false);
      ctx.arc(cx, cy, g.hole - 3, 0, TAU, true);
      ctx.clip();
      ctx.drawImage(opt.img, 0, 0, g.w, g.h);
      ctx.restore();
    }

    // 3) 内环底 + 紫条：角宽=该类整段，径向厚度∝该类带卡比例
    ctx.beginPath(); ctx.arc(cx, cy, g.io, 0, TAU);
    ctx.fillStyle = '#f6f8f6'; ctx.fill();
    var ang = -90;
    for (i = 0; i < opt.cats.length; i++) {
      var c = opt.cats[i];
      var span = c.players / opt.total * 360, start = ang, end = ang + span;
      ang = end;
      var hit = opt.hits[i] || 0;
      if (!c.players || !hit) continue;
      var th = Math.max(9, Math.min(1, hit / c.players) * g.pad);
      var rEdge = g.ii + 4 + th;
      var gap = Math.min(0.9, span * 0.16) * DEG;
      ctx.beginPath();
      ctx.arc(cx, cy, rEdge - th / 2, start * DEG + gap, end * DEG - gap);
      ctx.lineWidth = th;
      ctx.strokeStyle = PURPLE;
      ctx.stroke();
    }

    // 4) 内外缘 + 与扇区对齐的白色分野线
    ctx.lineWidth = 2; ctx.strokeStyle = '#d7ded9';
    ctx.beginPath(); ctx.arc(cx, cy, g.io, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, g.ii, 0, TAU); ctx.stroke();
    ang = -90; ctx.strokeStyle = '#fff';
    for (i = 0; i < opt.cats.length; i++) {
      var sp = opt.cats[i].players / opt.total * 360, a = ang * DEG;
      ang += sp;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * g.ii, cy + Math.sin(a) * g.ii);
      ctx.lineTo(cx + Math.cos(a) * g.io, cy + Math.sin(a) * g.io);
      ctx.stroke();
    }

    // 5) 中心孔：白底 + 判据卡整卡（四角落进圆内，不压内环）
    ctx.beginPath(); ctx.arc(cx, cy, g.ii, 0, TAU);
    ctx.fillStyle = '#fff'; ctx.fill();
    if (opt.art && opt.art.naturalWidth) {
      var ratio = opt.art.naturalWidth / opt.art.naturalHeight;
      var corner = 0.5 * Math.sqrt(ratio * ratio + 1);
      var ch = Math.min((g.ii - 6) / corner, 2 * g.ii - 8), cw = ch * ratio;
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, g.ii, 0, TAU); ctx.clip();
      ctx.drawImage(opt.art, cx - cw / 2, cy - ch / 2, cw, ch);
      ctx.restore();
    } else if (opt.name) {
      // 卡图取不到就写卡名：不假装有图
      ctx.fillStyle = '#9aa5b1';
      ctx.font = '15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var lines = [], s = opt.name;
      while (s.length > 6) { lines.push(s.slice(0, 6)); s = s.slice(6); }
      if (s) lines.push(s);
      lines = lines.slice(0, 3);
      for (i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], cx, cy + (i - (lines.length - 1) / 2) * 19);
      }
    }
    ctx.beginPath(); ctx.arc(cx, cy, g.ii, 0, TAU);
    ctx.lineWidth = 2; ctx.strokeStyle = '#d7ded9'; ctx.stroke();

    // 6) 外圈标签
    var labels = [];
    ang = -90;
    for (i = 0; i < opt.cats.length; i++) {
      var cat = opt.cats[i];
      var sp2 = cat.players / opt.total * 360, mid = (ang + sp2 / 2) * DEG;
      ang += sp2;
      var h2 = opt.hits[i] || 0;
      labels.push({
        ang: mid,
        color: h2 > 0 ? HIT_INK : INK,
        // 小数位与 Python f"{percent}%" 一致（1.0 → 1.0%，不是 1%）
        text: cat.name + '  ' + Number(cat.percent).toFixed(1) + '%'
          + (h2 > 0 ? ' ·' + h2 + '/' + cat.players : '')
      });
    }
    drawLabels(ctx, labels, g);

    // 7) 底部统计
    ctx.fillStyle = '#4a5e52';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '17px ' + FONT;
    ctx.fillText(opt.note, 40, g.h - 46);
  }

  function drawLabels(ctx, labels, g) {
    var cx = g.cx, cy = g.cy, R = g.r, W = g.w, H = g.h;
    var groups = { up: [], down: [], left: [], right: [] }, i;
    for (i = 0; i < labels.length; i++) {
      var it = labels[i], co = Math.cos(it.ang), si = Math.sin(it.ang);
      if (Math.abs(co) < 0.30) groups[si > 0 ? 'down' : 'up'].push(it);
      else if (co >= 0) groups.right.push(it);
      else groups.left.push(it);
    }
    function edge(it, pad) {
      return [cx + Math.cos(it.ang) * (R + pad), cy + Math.sin(it.ang) * (R + pad)];
    }
    function line(x1, y1, x2, y2, color, w) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
    }
    function dot(x, y) {
      ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU);
      ctx.fillStyle = '#8b9a8d'; ctx.fill();
    }
    function put(x, y, text, color, align, back) {
      ctx.font = '16px ' + FONT;
      ctx.textAlign = align === 'mm' ? 'center' : (align === 'rm' ? 'right' : 'left');
      ctx.textBaseline = 'middle';
      var w = ctx.measureText(text).width, h = 17;
      if (back) {
        var tx = align === 'mm' ? x - w / 2 : (align === 'rm' ? x - w : x);
        roundRect(ctx, tx - 6, y - h / 2 - 3, w + 12, h + 6, 5);
        ctx.fillStyle = '#fff'; ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = '#e2e9e3'; ctx.stroke();
      }
      ctx.fillStyle = color; ctx.fillText(text, x, y);
    }

    // 上/下：横排，引线竖直且短；≥4 个时按奇偶分两行错开
    ['up', 'down'].forEach(function (side) {
      var sign = side === 'up' ? -1 : 1, rows = groups[side];
      if (!rows.length) return;
      rows.sort(function (a, b) { return Math.cos(a.ang) - Math.cos(b.ang); });
      var y0 = cy + sign * (R + 42);
      y0 = sign < 0 ? Math.max(100, y0) : Math.min(H - 64, y0);
      var nat = rows.map(function (it) { return cx + Math.cos(it.ang) * R * 0.94; });
      var widths = rows.map(function (it) { return ctx.measureText(it.text).width; });
      var lanes = rows.length >= 4 ? [0, 1] : [0];
      lanes.forEach(function (lane) {
        var idx = [];
        for (var k = 0; k < rows.length; k++) if (k % lanes.length === lane) idx.push(k);
        if (!idx.length) return;
        var y = lanes.length === 1 ? y0 : y0 + sign * (lane === 0 ? 24 : -24);
        var pos = idx.map(function (k) { return nat[k]; });
        var gaps = [];
        for (var j = 0; j < idx.length - 1; j++) {
          gaps.push((widths[idx[j]] + widths[idx[j + 1]]) / 2 + 22);
        }
        var xs = spreadPairs(pos, gaps, 60, W - 60);
        idx.forEach(function (k, n) {
          var it = rows[k], x = xs[n], e = edge(it, 3);
          line(e[0], e[1], x, y - sign * 13, '#c2cec5', 1);
          dot(e[0], e[1]);
          put(x, y, it.text, it.color, 'mm', true);
        });
      });
    });

    // 左/右：x 紧贴饼缘，引线短斜线 + 横杠
    ['right', 'left'].forEach(function (side) {
      var sign = side === 'right' ? 1 : -1, rows = groups[side];
      if (!rows.length) return;
      rows.sort(function (a, b) { return Math.sin(a.ang) - Math.sin(b.ang); });
      var spacing = Math.min(28, Math.max(20, (H - 220) / Math.max(1, rows.length)));
      var nat = rows.map(function (it) { return cy + Math.sin(it.ang) * R * 0.96; });
      var ys = spread(nat, spacing, 112, H - 72);
      var x = cx + sign * (R + 30), bar = 16;
      rows.forEach(function (it, k) {
        var y = ys[k], e = edge(it, 3);
        var bx0 = side === 'right' ? x - bar : x, bx1 = side === 'right' ? x : x + bar;
        line(e[0], e[1], side === 'left' ? bx1 : bx0, y, '#c2cec5', 1);
        line(bx0, y, bx1, y, '#5d7266', 3);
        dot(e[0], e[1]);
        put(x + (side === 'right' ? 7 : -7), y, it.text, it.color,
          side === 'right' ? 'lm' : 'rm', false);
      });
    });
  }

  // ---------------- 页面接线 ----------------
  function boot() {
    var PD = typeof window !== 'undefined' ? window.PIE_DATA : null;
    if (!PD || !PD.cats || !PD.cards) return;          // 数据没就位：保留整图原样
    var $ = function (id) { return document.getElementById(id); };
    var img = $('pieImg'), cv = $('pieCv'), box = $('pieBox'), cap = $('pieCap');
    if (!img || !cv || !box || !cap) return;
    var dir = box.dataset.center || 'data/center/';
    var cats = PD.cats, geo = PD.geo, total = PD.total, base = PD.base;
    var artCache = {}, cur = null, curNm = '';

    function esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
    function card(code) { return PD.cards[String(code)] || null; }
    function hitsOf(code) {
      var hits = new Array(cats.length), i;
      for (i = 0; i < hits.length; i++) hits[i] = 0;
      var c = card(code);
      if (c) for (i = 0; i < c.c.length; i++) hits[c.c[i][0]] = c.c[i][1];
      return hits;
    }
    function sum(arr) { var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i]; return s; }

    function loadArt(code) {
      if (artCache[code] !== undefined) return Promise.resolve(artCache[code]);
      var c = card(code);
      if (!c) return Promise.resolve(null);
      // 本地预置图（常用卡）优先；其余按规范卡号去 CDN 取一张，取不到就写卡名
      var srcs = c.l ? [dir + c.art + '.webp'] : [CDN + c.art + '.jpg'];
      return new Promise(function (res) {
        var i = 0;
        (function next() {
          if (i >= srcs.length) { artCache[code] = null; return res(null); }
          var im = new Image();
          im.referrerPolicy = 'no-referrer';
          im.onload = function () { artCache[code] = im; res(im); };
          im.onerror = function () { i += 1; next(); };
          im.src = srcs[i];
        })();
      });
    }

    function capHTML(hit) {
      var pct = base ? pyRound(hit / base * 100) : 0;
      return '判据卡：<b>' + esc(curNm) + '</b> · 前百带卡 ' + hit + '/' + base + ' 人（' + pct + '%）'
        + ' · 内环紫条、类名后的 N/M、底部占比都按这张卡重算';
    }

    function reset() {
      cur = null; curNm = '';
      cv.hidden = true;
      img.style.display = '';
      cap.textContent = defNote(PD.def.name);
      markChips();
      $('critReset').hidden = true;
      $('cardQ').value = '';
      $('sugg').hidden = true;
    }

    function apply(code) {
      code = +code;
      if (!card(code) || code === PD.def.code) { reset(); return; }
      var hits = hitsOf(code), hit = sum(hits);
      curNm = card(code).nm;
      var pct = base ? hit / base * 100 : 0;
      var go = function (art) {
        drawFigure(cv, {
          cats: cats, hits: hits, total: total, geo: geo, img: img, art: art, name: curNm,
          title: titleText(PD.n, false, curNm),
          note: noteText({
            isDef: false, have: PD.have, current: PD.current, no_deck: PD.no_deck,
            pct: pct, hit: hit, base: base, nCats: cats.length, name: curNm
          })
        });
        cv.hidden = false;
        img.style.display = 'none';
        cap.innerHTML = capHTML(hit);
        cur = code;
        $('cardQ').value = curNm;
        $('sugg').hidden = true;
        $('critReset').hidden = false;
        markChips();
      };
      if (img.complete === false && img.decode) {
        img.decode().then(function () { loadArt(code).then(go); }, function () {
          loadArt(code).then(go);
        });
      } else {
        loadArt(code).then(go);
      }
    }

    // 搜索：前百里出现过这张卡才判得出来，所以候选只给这 760 种
    var ALL = Object.keys(PD.cards).map(function (k) {
      var c = PD.cards[k];
      return { code: +k, nm: c.nm, n: sum(c.c.map(function (p) { return p[1]; })) };
    }).sort(function (a, b) { return (b.n - a.n) || (a.code - b.code); });

    var q = $('cardQ'), sugg = $('sugg');
    function renderSugg() {
      var s = (q.value || '').trim().toLowerCase();
      if (!s) { sugg.hidden = true; sugg.innerHTML = ''; return; }
      var hit = ALL.filter(function (x) { return x.nm.toLowerCase().indexOf(s) >= 0; }).slice(0, 12);
      if (!hit.length) {
        sugg.innerHTML = '<div class="sg-none">前百牌表里没有这张卡，判据算不出来</div>';
        sugg.hidden = false;
        return;
      }
      sugg.innerHTML = hit.map(function (x) {
        return '<button class="sg" data-code="' + x.code + '"><span>' + esc(x.nm)
          + '</span><i>' + x.n + '/' + base + '</i></button>';
      }).join('');
      sugg.hidden = false;
      Array.prototype.forEach.call(sugg.querySelectorAll('button.sg'), function (b) {
        b.onclick = function () { apply(b.dataset.code); };
      });
    }
    q.addEventListener('input', renderSugg);
    q.addEventListener('focus', renderSugg);
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var first = sugg.querySelector('button.sg');
        if (first) apply(first.dataset.code);
        else renderSugg();
      } else if (e.key === 'Escape') {
        sugg.hidden = true;
      }
    });
    document.addEventListener('click', function (e) {
      if (!sugg.contains(e.target) && e.target !== q) sugg.hidden = true;
    });
    $('critReset').onclick = reset;

    // 常用判据卡：前百带卡人数最多的那些，点一下出图
    var chips = $('centers');
    (function () {
      var lbl = document.createElement('span');
      lbl.className = 'lbl';
      lbl.textContent = '常用';
      chips.appendChild(lbl);
      PD.picks.forEach(function (code) {
        var c = card(code);
        if (!c) return;
        var b = document.createElement('button');
        b.textContent = c.nm;
        b.dataset.code = code;
        b.title = '前百 ' + sum(c.c.map(function (p) { return p[1]; })) + '/' + base + ' 人带这张卡';
        b.onclick = function () { apply(code); };
        chips.appendChild(b);
      });
    })();

    function markChips() {
      Array.prototype.forEach.call(chips.querySelectorAll('button'), function (b) {
        b.classList.toggle('on', +b.dataset.code === cur);
      });
    }

    cap.textContent = defNote(PD.def.name);

    // ?card=14558127 / ?card=灰流丽：直接带着某张判据卡打开（分享/自测都用它）
    try {
      var want = new URLSearchParams(location.search).get('card');
      if (want) {
        want = want.trim();
        var code = /^\d+$/.test(want) ? +want : null;
        if (code === null) {
          var m = ALL.filter(function (x) { return x.nm === want; });
          code = m.length ? m[0].code : null;
        }
        if (code !== null && card(code)) apply(code);
      }
    } catch (e) { /* 老浏览器没有 URLSearchParams：忽略即可 */ }
  }

  return {
    boot: boot,
    drawFigure: drawFigure,
    shortName: shortName,
    pyRound: pyRound,
    titleText: titleText,
    noteText: noteText,
    spread: spread,
    spreadPairs: spreadPairs,
    defNote: defNote
  };
});
