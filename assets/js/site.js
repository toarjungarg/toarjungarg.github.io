// Shared code for every section:
// - loads site-data.json (the list of entries and photos Jekyll makes on every push)
// - builds photo/video galleries
// - the pieces every entry is built from (role line, bullets, photo column) and new-tab links
// - motion timings read from style.css (Site.motion, Site.time)
// - the little "nothing there" shake
window.Site = (function () {
  'use strict';

  var IMAGE = /\.(jpe?g|png|webp|gif|avif)$/i;
  var VIDEO = /\.(mp4|webm|mov)$/i;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ----- Data -----

  var data = fetch('site-data.json', { cache: 'no-cache' })
    .then(function (r) { return r.json(); })
    .then(function (raw) {
      var entries = raw.entries.map(function (e) {
        var dir = e.path.replace(/[^/]+$/, '');               // "content/experience/midnight-sun/"
        var parts = dir.split('/');
        var doc = new DOMParser().parseFromString(e.html || '', 'text/html');
        return {
          path: e.path,
          dir: dir,
          section: parts.length > 3 ? parts[1] : '',          // "experience", "projects", or "" for files like songs.md
          slug: parts.length > 3 ? parts[2] : '',
          meta: e.meta || {},
          bullets: Array.prototype.map.call(doc.querySelectorAll('li'), function (li) { return li.innerHTML.trim(); }),
          paragraphs: Array.prototype.map.call(doc.querySelectorAll('p'), function (p) { return p.innerHTML.trim(); }),
          // Photos and videos in the entry's photos/ folder, or right next to its .md (trip folders)
          media: raw.files.filter(function (f) {
            return f.indexOf('/' + dir) === 0 && /^(photos\/)?[^/]+$/.test(f.slice(dir.length + 1)) &&
              (IMAGE.test(f) || VIDEO.test(f));
          }).sort()
        };
      });
      return {
        entries: entries,
        section: function (name) {
          return entries.filter(function (e) { return e.section === name; })
            .sort(function (a, b) { return (a.meta.order || 99) - (b.meta.order || 99); });
        },
        file: function (path) {
          return entries.filter(function (e) { return e.path === path; })[0];
        }
      };
    });

  // Sections fill in after the page loads, so a link like /#projects needs a second jump once they have
  data.then(function () {
    setTimeout(function () {
      var target = location.hash && document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView({ behavior: 'instant' });
    }, 60);
  });

  // ----- Small helpers -----

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  // A link that opens in a new tab
  function link(href, cls, text) {
    var a = el('a', cls);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    if (text != null) a.textContent = text;
    return a;
  }

  // ----- Pieces every entry (experience or project) is built from -----

  // The line under an entry's name: "Role (Month, Year - Month, Year)"
  function entrySub(label, meta) {
    var when = dates(meta), p = el('p', 'entry-sub');
    p.textContent = (label || '') + (when ? ' (' + when + ')' : '');
    return p;
  }

  // An entry's bullet points (each one already HTML from its about.md)
  function bullets(list) {
    var ul = el('ul', 'bullets');
    list.forEach(function (b) { ul.appendChild(el('li', null, b)); });
    return ul;
  }

  // The photos column beside an entry's text; with no photos the entry gets "no-photos" instead
  function photoColumn(into, e, label) {
    var g = gallery(e.media, label, e.meta.focus);
    if (!g) { into.classList.add('no-photos'); return; }
    var photos = el('div', 'xphotos');
    photos.appendChild(g);
    into.appendChild(photos);
  }

  // "Sep 2026" -> "Sept, 2026"; years on their own ("2016") and words ("Present") stay as they are
  var MONTHS = { Jan: 'Jan', Feb: 'Feb', Mar: 'Mar', Apr: 'Apr', May: 'May', Jun: 'June', June: 'June',
    Jul: 'July', July: 'July', Aug: 'Aug', Sep: 'Sept', Sept: 'Sept', Oct: 'Oct', Nov: 'Nov', Dec: 'Dec' };
  function fullDate(d) {
    var m = String(d || '').match(/^([A-Za-z]{3,4})\.?,?\s+(\d{4})$/);
    return m && MONTHS[m[1]] ? MONTHS[m[1]] + ', ' + m[2] : String(d || '');
  }

  // "Sept, 2026 - Present", or just "July, 2025" when there's no end
  function dates(meta) {
    var s = fullDate(meta.start || meta.period);
    return meta.end ? s + ' - ' + fullDate(meta.end) : s;
  }

  // Shake an arrow (and buzz the phone) when there's nothing in that direction
  function shake(node) {
    node.classList.remove('shake');
    void node.offsetWidth;
    node.classList.add('shake');
    if (navigator.vibrate) navigator.vibrate(40);
  }

  // Speed and curve for a JS animation, read from --<name>-time and --<name>-ease in style.css,
  // so CSS and JS animations change together. Duration is 0 when the visitor asks for less motion.
  function motion(name) {
    var css = getComputedStyle(document.documentElement);
    return {
      duration: reduced ? 0 : time(name),
      easing: css.getPropertyValue('--' + name + '-ease').trim() || 'ease'
    };
  }

  // A timing from style.css in ms (--<name>-time), always the real value (not 0 for less motion)
  function time(name) {
    var t = getComputedStyle(document.documentElement).getPropertyValue('--' + name + '-time').trim();
    return parseFloat(t) * (/ms$/.test(t) ? 1 : 1000) || 0;
  }

  // ----- Animated GIFs -----

  var GIF = /\.gif$/i;

  // How long one play of a GIF lasts, in ms, read from the file: every frame stores its own delay
  // (hundredths of a second, in the bytes 21 F9 04 <flags> <delay low> <delay high>).
  // Browsers show delays under 0.02s as 0.1s, so this does the same. Resolves 0 if it can't tell.
  var gifLengths = {};
  function gifLength(src) {
    if (!gifLengths[src]) {
      gifLengths[src] = fetch(src).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
        var b = new Uint8Array(buf), total = 0;
        for (var k = 0; k + 5 < b.length; k++) {
          if (b[k] === 0x21 && b[k + 1] === 0xF9 && b[k + 2] === 0x04) {
            var d = b[k + 4] | (b[k + 5] << 8);
            total += d < 2 ? 10 : d;
            k += 7;
          }
        }
        return total * 10;
      }).catch(function () { return 0; });
    }
    return gifLengths[src];
  }

  // ----- Gallery: cycles by itself, arrows show on hover -----
  // Photos show for --gallery-time and are cropped to the box. A GIF shows whole (class "whole")
  // and stays up for one full play, starting from its first frame each time it comes round.

  // focus (optional, from an about.md): { "file name": "x% y%" } aims a photo's crop in the box,
  // e.g. "50% 75%" shows more of the bottom of a tall photo. Without it, the middle shows.
  function gallery(media, alt, focus) {
    if (!media.length) return null;
    var box = el('div', 'gallery');
    var slides = media.map(function (src, i) {
      var s;
      if (VIDEO.test(src)) {
        s = el('video', 'slide');
        s.muted = true;
        s.loop = true;
        s.playsInline = true;
        s.preload = 'metadata';
        s.src = src;
      } else {
        s = el('img', GIF.test(src) ? 'slide whole' : 'slide');
        s.src = src;
        s.alt = alt + ' (photo ' + (i + 1) + ')';
        s.loading = 'lazy';
      }
      var name = src.split('/').pop();
      if (focus && focus[name]) s.style.objectPosition = focus[name];
      box.appendChild(s);
      return s;
    });
    var count = el('span', 'gcount');
    box.appendChild(count);

    var i = 0, timer = null, paused = false, hold = [], plays = 0;
    function show(n) {
      slides[i].classList.remove('on');
      if (slides[i].pause) slides[i].pause();
      i = (n + slides.length) % slides.length;
      slides[i].classList.add('on');
      if (slides[i].play) slides[i].play().catch(function () {});
      if (GIF.test(media[i]) && slides.length > 1) {
        var j = i;
        slides[j].src = media[j] + '#' + (++plays);           // a new address restarts the GIF at frame 1
        gifLength(media[j]).then(function (ms) { hold[j] = ms; if (i === j) tick(); });
      }
      count.textContent = slides.length > 1 ? (i + 1) + '/' + slides.length : '';
    }
    function tick() {
      clearTimeout(timer);
      if (slides.length < 2 || reduced) return;
      // only moves while it's on the page (hidden entries wait) and not hovered;
      // a GIF stays for one full play if that's longer than --gallery-time
      timer = setTimeout(function () { if (!paused && box.isConnected) show(i + 1); tick(); },
        Math.max(hold[i] || 0, time('gallery')));
    }

    if (slides.length > 1) {
      var prev = el('button', 'gbtn prev', '&lt;');
      var next = el('button', 'gbtn next', '&gt;');
      prev.type = next.type = 'button';
      prev.setAttribute('aria-label', 'Previous photo');
      next.setAttribute('aria-label', 'Next photo');
      prev.addEventListener('click', function () { show(i - 1); tick(); });
      next.addEventListener('click', function () { show(i + 1); tick(); });
      box.appendChild(prev);
      box.appendChild(next);
      box.addEventListener('mouseenter', function () { paused = true; });
      box.addEventListener('mouseleave', function () { paused = false; });
    }
    show(0);
    tick();
    return box;
  }

  return { data: data, el: el, link: link, entrySub: entrySub, bullets: bullets, photoColumn: photoColumn, dates: dates, shake: shake, gallery: gallery, motion: motion, time: time, reduced: reduced };
})();
