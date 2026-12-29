/* ==========================================================================
   main.js · 南充文旅主题站公共脚本
   说明：原生 JavaScript 实现，无任何第三方库。
        所有模块均先检测元素是否存在，便于多页面共用同一份脚本。
   模块：
     01 移动端导航
     02 导航滚动状态 + 阅读进度
     03 返回顶部
     04 首页焦点图轮播
     05 滚动入场与数字增长
     06 选项卡
     07 手风琴
     08 图集灯箱
     09 背景音乐开关
     10 图片淡入
     11 表单校验
     12 内页锚点导航高亮
     13 页脚年份
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) {
    return Array.prototype.slice.call((ctx || document).querySelectorAll(sel));
  };

  /* ---------------------------------------------------------------- 01 移动端导航 */
  var burger = $('.burger');
  var nav = $('.nav');
  if (burger && nav) {
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    // 点击导航项后收起菜单
    $$('.nav a').forEach(function (a) {
      a.addEventListener('click', function () {
        nav.classList.remove('open');
        burger.classList.remove('open');
      });
    });
  }

  /* ------------------------------------------- 02 导航滚动状态 + 顶部阅读进度 */
  var topbar = $('.topbar');
  var progress = $('.read-progress');
  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop;
    if (topbar) topbar.classList.toggle('scrolled', y > 60);
    if (progress) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (h > 0 ? (y / h) * 100 : 0) + '%';
    }
    var backTop = $('#backTop');
    if (backTop) backTop.classList.toggle('show', y > 480);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------------------------------------------------------------- 03 返回顶部 */
  var backTopBtn = $('#backTop');
  if (backTopBtn) {
    backTopBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ------------------------------------------------------------ 04 焦点图轮播 */
  (function heroSlider() {
    var hero = $('#hero');
    if (!hero) return;

    var slides = $$('.slide', hero);
    var dots = $$('.hero-pager li', hero);
    var prev = $('#heroPrev', hero);
    var next = $('#heroNext', hero);
    var bar = $('#heroBar i', hero);
    var DURATION = 8000;
    var index = 0;
    var timer = null;

    function render(i) {
      index = (i + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.classList.toggle('active', k === index); });
      dots.forEach(function (d, k) { d.classList.toggle('active', k === index); });
      // 重新触发进度条动画
      if (bar) {
        bar.classList.remove('run');
        void bar.offsetWidth;
        bar.classList.add('run');
      }
    }

    function play() {
      stop();
      timer = window.setInterval(function () { render(index + 1); }, DURATION);
    }
    function stop() {
      if (timer) { window.clearInterval(timer); timer = null; }
    }

    if (prev) prev.addEventListener('click', function () { render(index - 1); play(); });
    if (next) next.addEventListener('click', function () { render(index + 1); play(); });
    dots.forEach(function (dot, k) {
      dot.addEventListener('click', function () { render(k); play(); });
    });

    // 鼠标悬停暂停、键盘左右切换、标签页隐藏暂停
    hero.addEventListener('mouseenter', stop);
    hero.addEventListener('mouseleave', play);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { render(index - 1); play(); }
      if (e.key === 'ArrowRight') { render(index + 1); play(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stop(); } else { play(); }
    });

    // 触摸滑动
    var startX = null;
    hero.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    hero.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) { render(dx > 0 ? index - 1 : index + 1); play(); }
      startX = null;
    });

    render(0);
    play();
  })();

  /* ------------------------------------------------------ 05 滚动入场与数字增长 */
  var revealItems = $$('.reveal');
  if (revealItems.length) {
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add('in');
            io.unobserve(en.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      revealItems.forEach(function (el) { io.observe(el); });
    } else {
      revealItems.forEach(function (el) { el.classList.add('in'); });
    }
  }

  // 数字增长（data-count 目标值，data-suffix 单位，data-decimal 小数位）
  var counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        cio.unobserve(el);
        var target = parseFloat(el.getAttribute('data-count'));
        var decimals = parseInt(el.getAttribute('data-decimal') || '0', 10);
        var suffix = el.getAttribute('data-suffix') || '';
        var startTs = null;
        var DUR = 1400;
        function step(ts) {
          if (startTs === null) startTs = ts;
          var p = Math.min((ts - startTs) / DUR, 1);
          var eased = 1 - Math.pow(1 - p, 3);      // easeOutCubic
          el.textContent = (target * eased).toFixed(decimals) + suffix;
          if (p < 1) window.requestAnimationFrame(step);
        }
        window.requestAnimationFrame(step);
      });
    }, { threshold: 0.4 });
    counters.forEach(function (el) { cio.observe(el); });
  }

  /* --------------------------------------------------------------- 06 选项卡 */
  $$('[data-tabs]').forEach(function (group) {
    var buttons = $$('.tabs button', group);
    var panels = $$('.tab-panel', group);
    buttons.forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        buttons.forEach(function (b) { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
        panels.forEach(function (p) { p.classList.remove('active'); });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        if (panels[i]) panels[i].classList.add('active');
      });
    });
  });

  /* --------------------------------------------------------------- 07 手风琴 */
  $$('.accordion').forEach(function (acc) {
    var items = $$('.item', acc);

    function openItem(item) {
      var panel = $('.panel', item);
      if (!panel) return;
      item.classList.add('open');
      // 先量出内容高度并过渡，动画结束后放开高度，避免文字被裁切
      panel.style.maxHeight = panel.scrollHeight + 'px';
      panel.addEventListener('transitionend', function handler(e) {
        if (e.propertyName !== 'max-height') return;
        if (item.classList.contains('open')) panel.style.maxHeight = 'none';
        panel.removeEventListener('transitionend', handler);
      });
    }

    function closeItem(item) {
      var panel = $('.panel', item);
      if (!panel) return;
      panel.style.maxHeight = panel.scrollHeight + 'px';
      void panel.offsetHeight;                 // 强制重排，保证从实际高度过渡到 0
      item.classList.remove('open');
      panel.style.maxHeight = '0px';
    }

    items.forEach(function (item) {
      var head = $('.head', item);
      if (!head || !$('.panel', item)) return;
      head.addEventListener('click', function () {
        var isOpen = item.classList.contains('open');
        items.forEach(function (other) {
          if (other !== item) closeItem(other);
        });
        if (isOpen) { closeItem(item); } else { openItem(item); }
      });
    });

    // 默认展开第一项
    if (items[0]) openItem(items[0]);
  });

  /* --------------------------------------------------------------- 08 图集灯箱 */
  (function lightbox() {
    var box = $('#lightbox');
    if (!box) return;
    var img = $('img', box);
    var cap = $('.lb-cap', box);
    var closeBtn = $('.lb-close', box);

    function open(src, text) {
      img.src = src;
      img.alt = text || '';
      cap.textContent = text || '';
      box.classList.add('show');
      document.body.style.overflow = 'hidden';
      if (closeBtn) closeBtn.focus();
    }
    function close() {
      box.classList.remove('show');
      document.body.style.overflow = '';
    }
    $$('.gallery figure').forEach(function (fig) {
      fig.addEventListener('click', function () {
        var im = $('img', fig);
        var c = $('figcaption', fig);
        if (im) open(im.getAttribute('data-full') || im.src, c ? c.textContent : '');
      });
    });
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target === closeBtn) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
    });
  })();

  /* ----------------------------------------------------------- 09 背景音乐开关 */
  (function bgm() {
    var audio = $('#bgm');
    var btn = $('#musicBtn');
    if (!audio || !btn) return;
    var label = $('.txt', btn);

    function sync(playing) {
      btn.classList.toggle('paused', !playing);
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      if (label) label.textContent = playing ? '音乐播放中' : '点此听国风配乐';
    }

    btn.addEventListener('click', function () {
      if (audio.paused) {
        audio.volume = 0.45;
        audio.play().then(function () { sync(true); }).catch(function () { sync(false); });
      } else {
        audio.pause();
        sync(false);
      }
    });
    audio.addEventListener('pause', function () { sync(false); });
    audio.addEventListener('play', function () { sync(true); });
    sync(false);
  })();

  /* ---------------------------------------------------------------- 10 图片淡入 */
  $$('img.lazy').forEach(function (im) {
    if (im.complete) {
      im.classList.add('loaded');
    } else {
      im.addEventListener('load', function () { im.classList.add('loaded'); });
      im.addEventListener('error', function () { im.classList.add('loaded'); });
    }
  });

  /* ---------------------------------------------------------------- 11 表单校验 */
  (function contactForm() {
    var form = $('#msgForm');
    if (!form) return;
    var msg = $('.form-msg', form);

    function show(text, isError) {
      if (!msg) return;
      msg.textContent = text;
      msg.classList.toggle('error', !!isError);
      msg.classList.add('show');
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();                       // 纯前端演示，不真实提交
      var name = form.elements['name'];
      var email = form.elements['email'];
      var content = form.elements['content'];

      if (!name.value.trim()) { name.focus(); return show('请填写您的称呼，方便我们回复。', true); }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        email.focus();
        return show('邮箱格式似乎不正确，请检查后再提交。', true);
      }
      if (content.value.trim().length < 8) {
        content.focus();
        return show('留言内容太短啦，至少写 8 个字吧。', true);
      }
      show('提交成功，感谢 ' + name.value.trim() + ' 的建议！本页为教学演示，数据不会上传。', false);
      form.reset();
    });
  })();

  /* -------------------------------------------------------- 12 内页锚点导航高亮 */
  (function subnavHighlight() {
    var links = $$('.subnav a');
    if (!links.length || !('IntersectionObserver' in window)) return;
    var map = {};
    links.forEach(function (a) {
      var id = a.getAttribute('href').replace('#', '');
      var sec = document.getElementById(id);
      if (sec) map[id] = a;
    });
    var sio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('active'); });
        var cur = map[en.target.id];
        if (cur) cur.classList.add('active');
      });
    }, { rootMargin: '-30% 0px -60% 0px' });
    Object.keys(map).forEach(function (id) { sio.observe(document.getElementById(id)); });
  })();

  /* ---------------------------------------------------------------- 13 页脚年份 */
  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
})();
