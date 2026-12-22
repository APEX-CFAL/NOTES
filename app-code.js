// Apex — everything the app does (contents, notes viewer, AI, study session, reports, admin, print).
// The notes are in notes-list.js + notes/<chapter>.js (made by the notes factory, do not edit by hand).
(function(){
'use strict';
var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches: false};
var N = window.APEX_NOTES || {data: [], css: '', kit: '', rows: ''};
var DATA = N.data, CSS = N.css, KIT = N.kit, ROWS = N.rows;
var fontLink = document.querySelector('link[href*="fonts.googleapis.com/css"]');   /* notes pages get the same web fonts */
var FONTS = fontLink ? '<link rel="stylesheet" href="' + fontLink.href.replace(/"/g, '&quot;') + '">' : '';
var $ = function(id){ return document.getElementById(id); };
/* for wiring handlers: if the page and this script ever disagree (an old cached copy of one of them), a missing element
   gets a harmless stand-in instead of stopping the whole app */
var NOEL = document.createElement('div');
var $w = function(id){ var e = document.getElementById(id); if (!e && window.console) console.warn('Apex: #' + id + ' is missing from the page'); return e || NOEL; };
var esc = function(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
var frame = $('frame'), view = $('view'), shell = $('shell'), cache = {};
var byTopic = {}, byChap = {};
DATA.forEach(function(c){ byChap[c.key] = c; c.topics.forEach(function(t){ byTopic[t.id] = {t:t, c:c}; }); });
var subjects = []; DATA.forEach(function(c){ if (subjects.indexOf(c.subject) < 0) subjects.push(c.subject); });
var total = 0; DATA.forEach(function(c){ total += c.topics.length; });
$w('count').textContent = total + ' topics · ' + DATA.length + ' chapters';
var store = {get:function(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
             set:function(k, v){ try { localStorage.setItem(k, v); } catch(e){} }};
/* Student data and settings all live behind `store` under fixed key names (a server sync comes later):
   nvStudent {name, cls, exam, …} · nvSubject · nvTheme light|dark|auto (nvDark mirrors the result for the other pages)
   nvTextSize s|m|l · nvSsMode timer|topics|both · nvSsFocus · nvSsPomo · nvSsOpts · nvReadPos {topic: 0..1} · nvTips {feature: 1} · progress: nvReviewed, nvStHist, nvStudy, nvStBan */
var subj = store.get('nvSubject') || '';
function segDraw(id, v){ var el = $(id); if (el) [].forEach.call(el.children, function(b){ var on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); }
/* a tip never shows over an open pop-up (planner, settings, welcome…): it waits until they are closed */
function tipToast(msg, n){
  setTimeout(function(){
    if (document.querySelector('.st-modal.show,.st-lock.show')) return (n || 0) < 40 && tipToast(msg, (n || 0) + 1);
    toast(msg);
  }, 1500);
}
function tipOnce(k){ var t = {}; try { t = JSON.parse(store.get('nvTips') || '{}') || {}; } catch(e){} if (t[k]) return false; t[k] = 1; store.set('nvTips', JSON.stringify(t)); return true; }

/* look: light, dark or "match my device" (follows the system setting live) */
var theme = store.get('nvTheme') || (store.get('nvDark') === '1' ? 'dark' : 'light'), dark = false;
var darkMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyDark(){
  dark = theme === 'auto' ? !!(darkMQ && darkMQ.matches) : theme === 'dark';
  store.set('nvDark', dark ? '1' : '0');            /* Practice-Questions.html and stand-alone notes read this */
  document.body.classList.toggle('dark-mode', dark);
  segDraw('themeSeg', theme);
  try { frame.contentDocument.body.classList.toggle('dark-mode', dark); } catch(e){}
}
if (darkMQ){ var onScheme = function(){ if (theme === 'auto') applyDark(); }; if (darkMQ.addEventListener) darkMQ.addEventListener('change', onScheme); else if (darkMQ.addListener) darkMQ.addListener(onScheme); }
$w('themeSeg').onclick = function(e){ var b = e.target.closest('button[data-v]'); if (!b) return; theme = b.dataset.v; store.set('nvTheme', theme); applyDark(); };
/* text size: three steps, for the notes (the whole page scales) and the chapter list and AI replies */
var TS = {s: 0.9, m: 1, l: 1.15}, tsize = TS[store.get('nvTextSize')] ? store.get('nvTextSize') : 'm';
function applySize(){
  document.body.setAttribute('data-ts', tsize); segDraw('sizeSeg', tsize);
  try { frame.contentDocument.documentElement.style.zoom = tsize === 'm' ? '' : TS[tsize]; } catch(e){}
}
$w('sizeSeg').onclick = function(e){ var b = e.target.closest('button[data-v]'); if (!b) return; tsize = b.dataset.v; store.set('nvTextSize', tsize); applySize(); };
/* the subjects for the student's exam: JEE drops Biology, NEET drops Maths; Physics and Chemistry always */
var SUBJ_ORDER = ['Physics', 'Chemistry', 'Maths', 'Biology'];
function mySubjects(){
  var ex = me && me.exam, drop = ex === 'JEE' ? 'Biology' : ex === 'NEET' ? 'Maths' : '';
  var rank = function(s){ var i = SUBJ_ORDER.indexOf(s); return i < 0 ? 9 : i; };
  return subjects.filter(function(s){ return s !== drop; }).sort(function(a, b){ return rank(a) - rank(b); });
}
function fixSubj(){ var v = mySubjects(); if (v.indexOf(subj) < 0) subj = v[0]; }

/* ---- full screen ---- */
var root = document.documentElement, reqFS = root.requestFullscreen || root.webkitRequestFullscreen;
function inFS(){ return !!(document.fullscreenElement || document.webkitFullscreenElement); }
/* full screen lives in one place: the study session's Focus mode (the old Settings "Always use full screen", key
   nvFSAlways, now only sets Focus mode on by default for people who had it on) */
function fsGo(){ if (!reqFS || inFS()) return; var r = reqFS.call(root); if (r && r.catch) r.catch(function(){}); }

/* ---- the Chapters menu ---- */
/* the menu has two views: the subjects (cards) and one subject's chapters */
var SJ_ART = {
  Physics: ['#FFA8C8', '<circle cx="12" cy="12" r="1.6" fill="currentColor"/><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(35 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-35 12 12)"/>'],
  Chemistry: ['#B9A9FF', '<path d="M9 3h6M10 3v6L4.8 18.2A2 2 0 0 0 6.6 21h10.8a2 2 0 0 0 1.8-2.8L14 9V3"/><path d="M7.5 15h9"/>'],
  Maths: ['#FBD27A', '<path d="M4 20L20 4M7 4v6M4 7h6M14 17h6"/>'],
  Biology: ['#8FE6CF', '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8"/>']
};
var paneV = 'subj';
function paneShow(v){ paneV = v; paneHead(); if (v === 'subj') tabs(); }
function paneHead(){
  var q = $('find').value.trim(), v = q ? 'find' : paneV, my = mySubjects(), nc = 0, nt = 0;
  DATA.forEach(function(c){ if (v === 'list' ? c.subject === subj : my.indexOf(c.subject) >= 0){ nc++; nt += c.topics.length; } });
  if ($('pane').dataset.v !== v) $('pane').dataset.v = v;
  $('paneT').textContent = v === 'find' ? 'Search' : v === 'list' ? subj : 'Subjects';
  $('count').textContent = nc + ' chapters · ' + nt + ' topics';
}
function tabs(){
  fixSubj();
  $('tabs').innerHTML = mySubjects().map(function(s){
    var n = 0, t = 0, d = 0, art = SJ_ART[s] || ['#B9A9FF', ''];
    DATA.forEach(function(c){ if (c.subject === s){ n++; t += c.topics.length; d += doneIn(c); } });
    return '<button type="button" class="sj" data-s="' + esc(s) + '" style="--c:' + art[0] + '"><span><b>' + esc(s) + '</b><small>' + n + ' chapters' + (d ? ' · ' + d + '/' + t + ' done' : '') + '</small></span>' +
           '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + art[1] + '</svg>' +
           (d ? '<i class="pb"><i style="width:' + Math.max(3, d / t * 100) + '%"></i></i>' : '') + '</button>';
  }).join('');
  paneHead();
}
function doneIn(c){ return c.topics.filter(function(t){ return reviewed && reviewed[t.id]; }).length; }
$w('tabs').onclick = function(e){
  var b = e.target.closest('[data-s]'); if (!b) return;
  subj = b.dataset.s; store.set('nvSubject', subj); paneShow('list'); list(); $('list').scrollTop = 0;
};
$w('subjBack').onclick = function(){ if ($('find').value) findShut(); else paneShow('subj'); };
function findShut(){ if ($('find').value){ $('find').value = ''; list(); } paneHead(); }
/* search: every word of the query must match a word of the topic or chapter title. Short words (pH, SN2) match whole words
   only, longer ones may be the start of a word or have a small typo ("newtn"). The subject you are in comes first. */
function lev(a, b){
  if (Math.abs(a.length - b.length) > 2) return 9;
  var p = [], i, j;
  for (j = 0; j <= b.length; j++) p[j] = j;
  for (i = 1; i <= a.length; i++){ var prev = p[0]; p[0] = i; for (j = 1; j <= b.length; j++){ var t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, prev + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); prev = t; } }
  return p[b.length];
}
function words(s){ return String(s).toLowerCase().split(/[^a-z0-9À-ɏͰ-Ͽ]+/).filter(Boolean); }
function wordHit(tok, ws, exact){          // exact: no typo tolerance (used for the long lead / key-term lists)
  var best = 0;
  ws.forEach(function(w){
    var sc = 0, lim = tok.length >= 8 ? 2 : 1;
    if (w === tok) sc = 3;
    else if (tok.length >= 3 && w.indexOf(tok) === 0) sc = 2;
    else if (tok.length >= 4 && w.indexOf(tok) > 0) sc = 1.2;
    else if (!exact && tok.length >= 4 && (lev(tok, w) <= lim || (tok.length >= 5 && w.length > tok.length && lev(tok, w.slice(0, tok.length)) <= lim))) sc = 1;
    if (sc > best) best = sc;
  });
  return best;
}
/* each word of the search is looked for in: topic title (full weight), chapter title (0.7), the topic's lead line (0.5) and
   its key terms (kw: section headings first, then bold and defined terms, joined by " · "). In kw a term that starts an
   entry ("Avogadro constant") and comes early (headings) counts more than a passing mention late in the list.
   Typos (1-2 letters) are allowed in titles, and in lead/kw only for words of 6+ letters.
   Tiers: 100+ = every word in the title or chapter, 50+ = found through lead/kw, below 50 = one word missing (3+ word
   searches; or 2 words when the longer one is a whole word in the title or starts a kw entry; never the longest word). t._weak marks a topic that only matched through part of a word or a typo in
   lead/kw: those are dropped when better matches exist. */
function kwEntries(t){
  if (!t._kw) t._kw = String(t.kw || '').split(' · ').map(function(e){ return words(e); }).filter(function(e){ return e.length; });
  return t._kw;
}
function kwHit(tok, t){
  var E = kwEntries(t), best = 0, n = E.length;
  for (var i = 0; i < n; i++){
    var h = wordHit(tok, E[i], tok.length < 6); if (!h) continue;
    var v = h * (1.5 - i / n) * (E[i][0] === tok || (tok.length >= 3 && E[i][0].indexOf(tok) === 0) ? 1.5 : 1);
    if (v > best) best = v;
  }
  return best;
}
var commonMem = {};
function common(tok){              /* is this word in at least 5% of topics (whole word or word start)? */
  if (commonMem[tok] === undefined){
    var n = 0, all = 0;
    DATA.forEach(function(c){ c.topics.forEach(function(t){
      all++;
      if (!t._kwf) t._kwf = [].concat.apply([], kwEntries(t));
      if (wordHit(tok, words(t.title + ' ' + (t.lead || '')), true) >= 2 || wordHit(tok, t._kwf, true) >= 2) n++;
    }); });
    commonMem[tok] = n >= all * 0.05;
  }
  return commonMem[tok];
}
function findScore(toks, t, c){
  if (!t._w) t._w = [words(t.title), words(c.title), words(t.lead || '')];
  var w = t._w, sum = 0, strong = true, weak = false, miss = 0, longMiss = false, multi = toks.length > 1;
  var longest = toks.reduce(function(a, x){ return x.length > a.length ? x : a; }, '');
  for (var i = 0; i < toks.length; i++){
    var tk = toks[i], s = Math.max(wordHit(tk, w[0]), wordHit(tk, w[1]) * 0.7);
    if (!s){
      strong = false;
      if (!t._kwf) t._kwf = [].concat.apply([], kwEntries(t));
      var ld = wordHit(tk, w[2], tk.length < 6), kh = kwHit(tk, t), base = Math.max(ld, wordHit(tk, t._kwf, tk.length < 6));
      var wk = base > 0 && base < 2;       /* only part of a word, or a typo */
      if (wk) weak = true;
      if (multi && wk) ld = kh = 0;        /* several words: a partial/stem match in lead or kw does not count ("limiting reagent") */
      s = Math.max(ld * 0.5, kh * 0.4);
    }
    if (!s){ miss++; if (tk === longest) longMiss = true; } sum += s;
  }
  t._weak = weak;
  if (miss === 1 && toks.length === 2 && !longMiss){       /* "avogadro number": may miss the shorter word only if the other is a strong hit */
    var kept = toks[0] === longest ? toks[0] : toks[1], lost = toks[0] === longest ? toks[1] : toks[0];
    /* and only if the missed word is a common one (in 5%+ of topics, like "number"), never a telling one like "reagent" */
    if (common(lost) && (w[0].indexOf(kept) >= 0 || kwEntries(t).some(function(e){ return e[0] === kept; }))) return sum * 0.3;
    return 0;
  }
  if (miss) return miss === 1 && toks.length >= 3 && !longMiss && sum ? sum * 0.3 : 0;
  return sum + (strong ? 100 : 50);
}
function list(){
  var q = $('find').value.trim().toLowerCase(), cur = location.hash.slice(1), s = '', lastGrp = null, hits = 0;
  var curT = cur.indexOf('t/') === 0 ? cur.slice(2) : '', curC = cur.indexOf('c/') === 0 ? cur.slice(2) : (byTopic[curT] ? byTopic[curT].c.key : '');
  var vis = mySubjects(), toks = words(q), rows = [], solid = false;
  paneHead();
  DATA.forEach(function(c, ci){
    if (q ? vis.indexOf(c.subject) < 0 : c.subject !== subj) return;
    if (!q) return rows.push({c: c, tops: c.topics});
    var sc = {}, tops = c.topics.filter(function(t){ var v = sc[t.id] = findScore(toks, t, c); if (v > 0 && !t._weak) solid = true; return v > 0; });
    if (tops.length) rows.push({c: c, tops: tops, sc: sc, i: ci});
  });
  if (q){                                  /* drop partial-word / typo matches in lead or key terms when real matches exist */
    rows = rows.map(function(r){
      var tops = solid ? r.tops.filter(function(t){ return !t._weak || r.sc[t.id] >= 100; }) : r.tops;
      tops.sort(function(a, b){ return r.sc[b.id] - r.sc[a.id] || a.n - b.n; });   /* best match first inside the chapter */
      return {c: r.c, tops: tops, i: r.i, best: tops.length ? r.sc[tops[0].id] : 0};
    }).filter(function(r){ return r.tops.length; });
  }
  var tier = function(v){ return v >= 100 ? 2 : v >= 50 ? 1 : 0; };
  if (q) rows.sort(function(a, b){ return tier(b.best) - tier(a.best) || (b.c.subject === subj) - (a.c.subject === subj) || b.best - a.best || a.i - b.i; });
  rows.forEach(function(r){
    var c = r.c, tops = r.tops;
    hits += tops.length;
    var g = (q ? c.subject + (c.group ? ' · ' + c.group : '') : c.group);
    if (g !== lastGrp){ if (g) s += '<p class="grp">' + esc(g) + '</p>'; lastGrp = g; }
    var nRv = doneIn(c);
    s += '<details' + (q ? '' : ' name="chap"') + (q || c.key === curC ? ' open' : '') + '><summary><span class="cn">' + c.num + '</span><span class="ct">' + esc(c.title) + '</span>' +
         (nRv ? '<span class="rc" title="' + nRv + ' of ' + tp(c.topics.length) + ' reviewed">' + nRv + '/' + c.topics.length + '</span><i class="pb"><i style="width:' + nRv / c.topics.length * 100 + '%"></i></i>' : '') + '</summary><ul class="tl">' +
         '<li><a class="ov" href="#c/' + encodeURIComponent(c.key) + '">Chapter overview · ' + tp(c.topics.length) + '</a></li>' +
         tops.map(function(t){
           var goal = S && S.goal.indexOf(t.id) >= 0 && S.done.indexOf(t.id) < 0, cls = (t.id === curT ? 'now' : '') + (goal ? ' goal' : '');
           return '<li><a href="#t/' + t.id + '"' + (cls ? ' class="' + cls.trim() + '"' : '') + (t.id === curT ? ' aria-current="page"' : '') + '><span class="tn">' + t.n + '</span><span>' + esc(t.title) + '</span>' +
                  (goal ? '<span class="gl">goal</span>' : '') + (reviewed[t.id] ? '<span class="tk" title="Reviewed">' + TICK + '</span>' : '') + '</a></li>';
         }).join('') +
         '</ul></details>';
  });
  $('list').innerHTML = s || '<p class="none">No topic matches “' + esc(q) + '”.</p>';
  var now = $('list').querySelector('a.now'); if (now && !q) now.scrollIntoView({block:'nearest', behavior: calm.matches ? 'auto' : 'smooth'});
}
$w('find').addEventListener('input', list);
var phone = window.matchMedia('(max-width:860px)');
/* the Chapters button opens the menu over the page; picking a topic, clicking outside it or Esc closes it */
function menuSet(on){
  shell.classList.toggle('open', on); $('menu').setAttribute('aria-expanded', on ? 'true' : 'false');
  if (!on) return;
  var L = $('list'), now = L.querySelector('a.now');      /* open at the topic being read */
  if (now) L.scrollTo({top: L.scrollTop + now.getBoundingClientRect().top - L.getBoundingClientRect().top - L.clientHeight / 2, behavior: 'instant'});
  if (!phone.matches) $('find').focus({preventScroll: true});
}
/* one panel at a time (Settings, key nvOnePanel, on unless set to '0'): the page's Sections list and the AI tutor never
   sit open together on a laptop, so the notes get the whole width */
var onePanel = store.get('nvOnePanel') !== '0';
function railClose(){ try { var d = frame.contentDocument; if (d && d.body.classList.contains('rail-open')){ d.body.classList.remove('rail-open'); var b = d.querySelector('.rail-btn'); if (b) b.setAttribute('aria-expanded', 'false'); } } catch(e){} }
function topRoom(){ try { frame.contentDocument.body.classList.toggle('nv-top', !phone.matches); } catch(e){} }   /* room above the page for the Chapters button */
if (phone.addEventListener) phone.addEventListener('change', topRoom);
/* where the page has no empty margin (AI open, small windows) the two corner buttons would cover the text: they slip away
   while reading down and come back on the first scroll up */
function readHook(d){
  var w = d.defaultView, last = 0;
  var set = function(v){ shell.classList.toggle('reading', v); d.body.classList.toggle('nv-reading', v); };
  set(false);
  w.addEventListener('scroll', function(){
    var y = w.scrollY, up = y < last - 2, down = y > last + 2;
    if (y < 80 || w.innerWidth >= 1200 || up) set(false); else if (down) set(true);
    last = y;
  }, {passive: true});
  w.addEventListener('resize', function(){ if (w.innerWidth >= 1200) set(false); });
}
function railHook(d){
  d.body.classList.toggle('nv-one', onePanel); topRoom(); readHook(d);
  var b = d.querySelector('.rail-btn'); if (!b) return;
  b.addEventListener('click', function(){           // the notes' own handler has just opened or closed the list
    if (onePanel && d.body.classList.contains('rail-open') && !phone.matches && shell.classList.contains('ai-open')) aiCloseP();
  });
}
$w('menu').onclick = function(){ menuSet(!shell.classList.contains('open')); };
$w('close').onclick = $w('sideShade').onclick = function(){ menuSet(false); };
$w('find').addEventListener('keydown', function(e){ if (e.key === 'Escape' && $('find').value){ e.stopPropagation(); findShut(); } });
addEventListener('keydown', function(e){ if (e.key === 'Escape' && shell.classList.contains('open')){ menuSet(false); $('menu').focus(); } });
$('side').addEventListener('click', function(e){ if (e.target.closest('a[href],#setBtn')) menuSet(false); });     /* also when the topic picked is the one already open */

/* ---- pages ---- */
var topicMem = {};                 /* id -> promise of the unpacked page, so a topic is unpacked once */
var chapWait = {};                 /* chapter key -> {p: promise} while its notes file loads */
window.APEX_NOTES_CHAPTER = function(key, pages){   /* each notes/<chapter>.js calls this with {topic id: packed page} */
  var c = byChap[key]; if (!c) return;
  c.topics.forEach(function(t){ if (pages[t.id]) t.z = pages[t.id]; });
};
function loadChapter(c){           /* notes come one chapter at a time (a script, so it also works opened from Finder) */
  if (chapWait[c.key]) return chapWait[c.key].p;
  var w = chapWait[c.key] = {};
  w.p = new Promise(function(ok, no){
    var s = document.createElement('script');
    s.src = 'notes/' + c.file + (window.APEX_V ? '?v=' + window.APEX_V : '');   /* APEX_V: the release stamp set in Apex-App.html */
    s.onload = function(){ s.remove(); ok(); };
    s.onerror = function(){ s.remove(); delete chapWait[c.key]; no(new Error('notes file missing (' + c.file + ')')); };
    document.head.appendChild(s);
  });
  return w.p;
}
function topicText(t){
  if (topicMem[t.id]) return topicMem[t.id];
  var h = byTopic[t.id];
  var pr = (t.z || !h ? Promise.resolve() : loadChapter(h.c)).then(function(){
    if (!t.z) throw new Error('topic not found in its notes file');
    return unzip(t.z);
  });
  topicMem[t.id] = pr; pr.catch(function(){ delete topicMem[t.id]; });
  return pr;
}
function prefetchTopic(id){ var h = byTopic[id]; if (h && !topicMem[id]) topicText(h.t).catch(function(){}); }
function idle(fn){ (window.requestIdleCallback || function(f){ return setTimeout(f, 200); })(fn); }
function prefetchAround(id){      /* after a topic opens, quietly fetch the next few in its chapter */
  var h = byTopic[id]; if (!h) return;
  var ts = h.c.topics, i = ts.indexOf(h.t);
  idle(function(){ for (var k = i + 1; k <= i + 3 && k < ts.length; k++) prefetchTopic(ts[k].id); });
}
['mouseover', 'touchstart', 'focusin'].forEach(function(ev){
  document.addEventListener(ev, function(e){
    var a = e.target.closest && e.target.closest('a[href^="#t/"]');
    if (a) prefetchTopic(decodeURIComponent(a.getAttribute('href').slice(3)));
  }, {passive: true, capture: true});
});
function unzip(b64){
  var bin = atob(b64), u = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
var FRAME_CSS = '.nv .mode{display:none}' +
  /* one panel at a time, wide pages: the Sections list waits behind a button (top right) and the notes take its room */
  '@media (min-width:920px){' +
    'body.nv-one:not(.rail-open) .nv .page.has-rail{grid-template-columns:minmax(0,1fr);max-width:980px}' +
    'body.nv-one:not(.rail-open) .nv .rail{display:none}' +
    'body.nv-one .nv .rail-btn{display:flex!important;position:fixed;top:14px;right:16px;bottom:auto;z-index:41;height:40px;padding:0 14px 0 12px;border-radius:12px;box-shadow:0 2px 0 var(--line)}' +
    'body.nv-one.rail-open .nv .rail-btn{background:var(--vio);color:#fff;border-color:var(--line)}' +
  '}' +
  '@media screen{body.nv-top{padding-top:58px}}' +
  '.nv .rail-btn{transition:transform .25s ease,opacity .2s}body.nv-one.nv-reading:not(.rail-open) .nv .rail-btn:not(:focus-visible){transform:translateY(-64px);opacity:0;pointer-events:none}' +
  /* inside the app the Chapters menu does the moving around: no breadcrumb, no "topics in this chapter" row, no floating
     Sections button. "On this page" stays: a rail on wide screens, a card under the title on narrow ones */
  '.nv .crumbs,.nv .path,.nv .rail-btn,.nv .rail-x,.nv .rail-shade{display:none!important}' +
  '.nv .hero{padding-bottom:26px}' +
  '@media (max-width:919px){' +
    '.nv .page.has-rail{display:flex;flex-direction:column}' +
    '.nv .page.has-rail>.hero{order:0}.nv .page.has-rail>.rail{order:1}.nv .page.has-rail>.col{order:2}' +
    '.nv .rail,body.rail-open .nv .rail{display:block;position:static;width:auto;max-height:none;z-index:auto;padding:0;border:0;background:none;overflow:visible;animation:none}' +
    '.nv .rail .toc{background:var(--card);border:2px solid var(--line);border-radius:22px;padding:18px 20px;margin:0 0 18px;box-shadow:var(--pop)}' +
    '.nv .rail .toc-h{margin:0 0 10px}.nv .rail .toc ol{grid-template-columns:1fr 1fr;gap:6px 18px}.nv .rail .toc a{color:var(--ink)}' +
  '}' +
  '@media (max-width:700px){.nv .rail .toc ol{grid-template-columns:1fr}}' +
  /* "Study this chapter today?" sits under the title, in the page */
  '.nv .nv-ban{display:flex;align-items:center;gap:12px;margin:0 0 22px;padding:12px 14px 12px 16px;border:2px solid var(--line);border-radius:20px;background:var(--vio-s);color:var(--ink);box-shadow:var(--pop)}' +
  '.nv .nv-ban-ic{display:grid;color:var(--vio)}.nv .nv-ban-tx{flex:1;min-width:0}' +
  '.nv .nv-ban-tx b{display:block;font-family:var(--v2-font-display);font-size:17px;line-height:1.25}.nv .nv-ban-tx small{display:block;font-size:14px;color:var(--muted);font-weight:600}' +
  '.nv .nv-ban-go{flex:none;font:inherit;font-family:var(--v2-font-display);font-weight:800;font-size:15px;padding:9px 16px;border:2px solid #1B1530;border-radius:99px;background:#6A4CF5;color:#fff;cursor:pointer;box-shadow:0 4px 0 -1px #1B1530}' +
  '.nv .nv-ban-x{flex:none;width:36px;height:36px;display:grid;place-items:center;padding:0;border:2px solid var(--line);border-radius:99px;background:var(--card);color:var(--ink);cursor:pointer}.nv .nv-ban-x svg{width:15px;height:15px}' +
  '@media (max-width:560px){.nv .nv-ban{flex-wrap:wrap}.nv .nv-ban-go{order:3;width:100%}}' +
  '@media (max-width:760px){' +                       /* phones: wide tables scroll sideways, the last lines clear the floating buttons */
    'table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}' +
    'main.page{padding-bottom:calc(110px + env(safe-area-inset-bottom))}' +
    '.mode,.rail-btn{margin-bottom:env(safe-area-inset-bottom)}' +
    'img,svg,canvas,video{max-width:100%}' +
  '}' +
  '.nv-print-key{display:none}' +
  '@media print{' +
    '@page{size:A4;margin:0}' +   /* margin 0 = the browser prints no date, title, file path or page numbers */
    'html,body{background:#fff!important}' +
    'body{zoom:.68;margin:0!important;padding:13mm 15mm!important;-webkit-box-decoration-break:clone;box-decoration-break:clone}' +   /* the white edge comes back on every page */
    '.nv,.nv .page{background:#fff!important;color:#1B1530}' +
    '.nv .page{display:block!important;max-width:none!important;padding:0!important;margin:0!important}' +
    '.nv .page>.col{max-width:none!important;width:auto!important}' +
    '*{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-shadow:none!important;animation:none!important;transition:none!important}' +
    '.nv .rv-box,.nv .rail,.nv .rail-btn,.nv .rail-shade,.nv .progress,.nv .mode,.nv .pager,.nv .ctl,.nv .btn,.nv .slider,.nv input,.nv select,#nv-rv,.nv-hl-bar,.nv .why,#quiz-score,.nv .stagebar,.nv .hero-art,.nv .path,.nv .crumbs,.nv .toc{display:none!important}' +
    '.nv .hero{display:block!important;padding:0 0 8px!important;margin:0 0 10px!important;border:0!important;border-bottom:2px solid #1B1530!important;border-radius:0!important;background:none!important}' +
    '.nv .hero h1{font-size:52px!important;line-height:1.08!important;margin:0 0 8px!important}' +
    '.nv .hero .lead{font-size:15px!important;margin:0 0 8px!important}' +
    '.nv .meta{margin:0 0 6px!important}' +
    '.nv h2{font-size:26px!important;margin:34px 0 10px!important}' +
    '.nv h3{font-size:18px!important;margin:12px 0 6px!important}' +
    '.nv .sec{margin:0!important;padding:0!important}' +
    '.nv .sec+.sec{margin-top:30px!important}' +
    '.nv .sec-head{margin:34px 0 10px!important}' +
    '.nv p,.nv li{margin-top:0!important;margin-bottom:6px!important;line-height:1.45!important}' +
    '.nv .wex,.nv .def,.nv .cx,.nv .card,.nv .formula,.nv .sheet,.nv .goals,.nv figure{padding:16px 14px 10px!important;margin:16px 0 10px!important;border-width:1.5px!important;border-radius:12px!important}' +
    '.nv .wex-q{margin:0 0 8px!important}' +
    '.nv .steps{margin:0 0 8px!important}' +
    '.nv .steps li{min-height:0!important;margin:0 0 5px!important;padding:1px 0 0 32px!important}' +
    '.nv .steps li::before{width:22px!important;height:22px!important;border-radius:7px!important;font-size:12px!important}' +
    '.nv .ans{padding:7px 12px!important;border-radius:10px!important}' +
    '.nv figure svg,.nv figure canvas{display:block;width:auto!important;max-width:100%!important;max-height:330px!important;height:auto;margin:0 auto}' +
    '.nv .fig-label{margin:0 0 6px!important}' +
    '.nv figcaption{font-size:14px!important;margin-top:6px!important}' +
    '.nv .readout{padding:6px 10px!important;margin:6px 0 0!important;font-size:14px!important}' +
    '.nv table{font-size:14px!important}' +
    '.nv td,.nv th{padding:4px 8px!important}' +
    '.nv figure,.nv .q,.nv .ans,.nv .steps li,.nv .formula,.nv .def,.nv .cx,.nv .card,.nv .goals,.nv tr,.nv .lab{break-inside:avoid;page-break-inside:avoid}' +
    '.nv .formula>.lab,.nv .cx>.lab,.nv .def .lab,.nv .wex>.lab{position:static!important;transform:none!important;margin:0 0 8px!important}' +   /* labels sit inside their box, so a label never hangs onto the page before */
    '.nv .formula>.lab{display:table!important;margin:0 auto 8px!important}' +
    '.nv h2,.nv h3,.nv .sec-head,.nv .fig-label,.nv .wex-q{break-after:avoid;page-break-after:avoid}' +
    '.nv .q{margin:0 0 10px!important;padding:0!important;border:0!important;background:none!important}' +
    '.nv .opts{display:grid!important;grid-template-columns:1fr 1fr;gap:2px 18px}' +
    '.nv .opt{display:block;width:100%;text-align:left;background:none!important;color:#1B1530!important;border:0!important;padding:1px 0!important;margin:0!important;min-height:0!important}' +
    '.nv-print-key{display:block!important;margin-top:16px;padding-top:10px;border-top:2px solid #1B1530}' +
    '.nv-print-key h2{margin:0 0 8px!important}' +
    '.nv-print-key ol{margin:0;padding-left:22px;columns:2;column-gap:26px}' +
    '.nv-print-key li{margin:0 0 8px!important;break-inside:avoid;font-size:14px}' +
  '}' +
  '.nv .rv-box{display:flex;align-items:center;gap:14px;margin:48px 0 0;padding:18px 20px;border:2px solid var(--line);border-radius:20px;background:var(--card);box-shadow:var(--pop)}' +
  '.nv .rv-box.goal{border-color:var(--pink);box-shadow:3px 4px 0 var(--pink)}' +
  '.nv .rv-box.on{border-color:var(--mint-d);box-shadow:3px 4px 0 var(--mint-d)}' +
  '.nv .rv-box>div{flex:1;min-width:0}.nv .rv-box b{display:block;font-family:var(--v2-font-display);font-size:19px}' +
  '.nv .rv-box small{display:block;color:var(--muted);font-size:14.5px;margin-top:2px}' +
  '.nv .rv-ic{flex:none;width:40px;height:40px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;background:var(--mint);color:#1B1530}.nv .rv-ic svg{width:20px;height:20px}' +
  '.nv .rv-go{flex:none;display:inline-flex;align-items:center;gap:8px;font:inherit;font-family:var(--v2-font-display);font-weight:800;font-size:16px;padding:11px 18px;border:2px solid #1B1530;border-radius:99px;background:var(--mint);color:#1B1530;cursor:pointer;box-shadow:0 4px 0 -1px #1B1530}' +
  '.nv .rv-go:hover{transform:translateY(-1px)}' +
  '.nv .rv-undo{flex:none;font:inherit;font-size:14px;font-weight:700;padding:7px 14px;border:2px solid var(--line);border-radius:99px;background:var(--bg);color:var(--ink);cursor:pointer;box-shadow:0 4px 0 -1px var(--line)}' +
  '.nv .topic-row .rv-tag{display:inline-block;margin-left:8px;vertical-align:2px;font-style:normal;font-size:12px;font-weight:800;padding:1px 8px;border-radius:8px;background:var(--mint);color:#1B1530}' +
  '.nv mark.nv-hl{color:inherit;border-radius:4px;padding:1px 0;-webkit-box-decoration-break:clone;box-decoration-break:clone;cursor:pointer}' +
  '.nv mark.c-y{background:#FFE58A}.nv mark.c-g{background:#B5F0DE}.nv mark.c-p{background:#FFC6DA}.nv mark.c-b{background:#C5D8FF}' +
  '.dark-mode .nv mark.nv-hl,.dark-mode .nv mark.nv-hl *{color:#1B1530}' +
  '.nv-hl-off .nv mark.nv-hl{background:none;padding:0;cursor:auto}.dark-mode.nv-hl-off .nv mark.nv-hl,.dark-mode.nv-hl-off .nv mark.nv-hl *{color:inherit}' +
  '.nv-hl-bar{position:fixed;z-index:50;display:none;align-items:center;gap:8px;padding:7px 9px;border:2px solid #1B1530;border-radius:99px;background:#fff;box-shadow:3px 4px 0 #1B1530;font-family:var(--v2-font-body,sans-serif)}' +
  '.nv-hl-bar.show{display:flex}' +
  '.nv-hl-bar .hl-c{width:30px;height:30px;border-radius:50%;border:2px solid #1B1530;cursor:pointer;padding:0}' +
  '.nv-hl-bar .hl-c.on{box-shadow:0 0 0 3px #fff,0 0 0 5px #6A4CF5}' +
  '.nv-hl-bar .c-y{background:#FFE58A}.nv-hl-bar .c-g{background:#B5F0DE}.nv-hl-bar .c-p{background:#FFC6DA}.nv-hl-bar .c-b{background:#C5D8FF}' +
  '.nv-hl-bar .hl-x{display:none;align-items:center;gap:5px;font:inherit;font-size:14px;font-weight:700;padding:6px 10px;border:2px solid #1B1530;border-radius:99px;background:#fff;color:#1B1530;cursor:pointer}' +
  '.nv-hl-bar.edit .hl-x{display:inline-flex}' +
  '.nv-hl-bar .hl-ai{display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:14px;font-weight:800;padding:6px 10px;border:2px solid #1B1530;border-radius:99px;background:#6A4CF5;color:#fff;cursor:pointer}' +
  '.nv-ai-off .nv-hl-bar .hl-ai{display:none}' +
  '.nv-hl-bar .hl-rp{display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:14px;font-weight:800;padding:6px 10px;border:2px solid #1B1530;border-radius:99px;background:#fff;color:#1B1530;cursor:pointer}' +
  '@media (pointer:coarse){.nv-hl-bar .hl-rp{padding:9px 12px}}' +
  '.nv-seeme{outline:4px solid #F2C230!important;outline-offset:6px;border-radius:10px;animation:nvSee 1.6s ease-out 2}' +
  '@keyframes nvSee{0%{box-shadow:0 0 0 0 rgba(242,194,48,.75)}100%{box-shadow:0 0 0 18px rgba(242,194,48,0)}}' +
  '@media (pointer:coarse){.nv-hl-bar .hl-ai{padding:9px 12px}}' +
  '@media (pointer:coarse){.nv-hl-bar .hl-c{width:38px;height:38px}.nv-hl-bar .hl-x{padding:9px 12px}}' +
  '@media (max-width:560px){.nv .rv-box{flex-wrap:wrap}.nv .rv-go{width:100%;justify-content:center}}';
/* smooth wheel scrolling: a mouse wheel moves a page in sudden steps; here every wheel turn glides to its spot instead.
   Used on the notes page, the side list and the AI chat. Boxes inside the page that scroll on their own, sideways
   scrolling, pinch-zoom (ctrl) and "reduce motion" are left to the browser. Dragging the scroll bar or the keys stop a glide. */
function smoothWheel(box){
  var win = box.window === box, doc = win ? box.document : box.ownerDocument, el = win ? doc.scrollingElement : box;
  var goal = 0, raf = 0, last = 0, setY = -1;
  function to(y){ if (win) box.scrollTo({top: y, behavior: 'instant'}); else box.scrollTo({top: y, behavior: 'instant'}); setY = el.scrollTop; }
  function step(ts){
    var cur = el.scrollTop;
    if (setY >= 0 && Math.abs(cur - setY) > 2){ raf = 0; return; }            // something else moved the page: let it
    var dt = last ? Math.min(48, ts - last) : 16; last = ts;
    var nxt = cur + (goal - cur) * (1 - Math.exp(-dt / 85));                 // eases out: quick start, soft stop
    if (Math.abs(goal - nxt) < 0.6){ to(goal); raf = 0; return; }
    to(nxt); raf = (doc.defaultView || window).requestAnimationFrame(step);
  }
  (win ? doc : box).addEventListener('wheel', function(e){
    if (e.defaultPrevented || e.ctrlKey || calm.matches || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    var dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? el.clientHeight : 1);
    for (var n = e.target; n && n.nodeType === 1 && n !== el && n !== box && n !== doc.body; n = n.parentNode){
      var oy = (n.ownerDocument.defaultView || window).getComputedStyle(n).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return;   // its own little scroll box
    }
    var max = el.scrollHeight - el.clientHeight; if (max <= 0) return;
    e.preventDefault();
    if (!raf){ goal = el.scrollTop; last = 0; setY = -1; }
    goal = Math.max(0, Math.min(max, goal + dy));
    if (!raf) raf = (doc.defaultView || window).requestAnimationFrame(step);
  }, {passive: false});
}
function show(htmlText, after){
  frame.onload = function(){
    view.classList.remove('busy');
    var d = frame.contentDocument;
    frame.classList.remove('enter'); void frame.offsetWidth; frame.classList.add('enter');   /* the new page fades in */
    smoothWheel(d.defaultView);
    railHook(d);
    guardDoc(d);
    d.body.classList.toggle('dark-mode', dark);
    if (tsize !== 'm') d.documentElement.style.zoom = TS[tsize];
    d.addEventListener('click', function(e){
      var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
      var h = a.getAttribute('href');
      if (h.charAt(0) === '#'){ e.preventDefault(); var el = d.getElementById(h.slice(1)); if (el) el.scrollIntoView({behavior:'smooth'}); return; }
      if (/^https?:/.test(h)){ if (S){ e.preventDefault(); toast('Links outside the notes open after your study session.'); return; } a.target = '_blank'; a.rel = 'noopener'; return; }
      e.preventDefault();
      location.hash = h.indexOf('t/') === 0 || h.indexOf('c/') === 0 ? h : resolve(h);
    });
    if (after) after(d);
    rvBox(d);
    hlInit(d);
    aiHook(d);
    
    if (rpOn) rpPageChanged();
    banDraw();
    if (curTopic) readTrack(d, curTopic);
    if (curTopic && me && !$('welcome').classList.contains('show') && tipOnce('select')) tipToast('Tip: select any words to highlight them, ask the AI about them or report a problem.');
  };
  frame.srcdoc = htmlText;      // srcdoc keeps the page on this file's origin, so links and dark mode can be handled here
}
var curChap = null;
function resolve(file){          // a link inside a built page ("2-Torque.html", "index.html") -> a place in this file
  if (!curChap) return 'home';
  if (file === 'index.html') return 'c/' + encodeURIComponent(curChap.key);
  for (var i = 0; i < curChap.topics.length; i++) if (curChap.topics[i].file === file) return 't/' + curChap.topics[i].id;
  return 'c/' + encodeURIComponent(curChap.key);
}
function plainPage(title, inner){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(title) + '</title>' + FONTS +
    '<style>' + CSS + ROWS + FRAME_CSS + '</style></head><body><div class="nv"><main class="page">' + inner + '</main></div></body></html>';
}
function openTopic(id){
  var hit = byTopic[id]; if (!hit) return openHome();
  curChap = hit.c; curTopic = id;
  document.title = hit.t.title + ' · Apex Notes';
  view.classList.add('busy');
  (cache[id] ? Promise.resolve(cache[id]) : topicText(hit.t)).then(function(p){
    cache = {}; cache[id] = p;
    prefetchAround(id);
    p = p.replace('<!--NV-CSS-->', function(){ return '<style>\n' + CSS + FRAME_CSS + '\n</style>'; })
         .replace('<!--NV-KIT-->', function(){ return '<script>\n' + KIT + '\n</scr' + 'ipt>'; });
    show(p);
  }).catch(function(err){
    view.classList.remove('busy');
    show(plainPage('Could not open', '<h1>Could not open this topic</h1><p>This browser could not unpack the page (' + esc(err.message) + '). Please use an up-to-date Chrome, Edge, Safari or Firefox.</p>'));
  });
}
function openChapter(key){
  var c = byChap[key]; if (!c) return openHome();
  curChap = c; curTopic = null;
  document.title = c.title + ' · Apex Notes';
  var rows = c.topics.map(function(t){
    return '<a class="topic-row" href="t/' + t.id + '"><span class="tn">' + t.n + '</span><span><b>' + esc(t.title) + (reviewed[t.id] ? '<em class="rv-tag">Reviewed</em>' : '') + '</b><small>' + esc(t.lead.slice(0, 150)) + ' · about ' + t.min + ' min</small></span></a>';
  }).join('');
  var missing = c.total - c.topics.length;
  show(plainPage(c.title, '<p class="eyebrow">' + esc(c.subject) + (c.group && c.group.indexOf('Class') === 0 ? ' · ' + esc(c.group) : '') + ' · Chapter ' + c.num + '</p>' +
    '<h1 style="font-size:40px;margin:0 0 22px">' + esc(c.title) + '</h1>' + rows +
    (missing ? '<p class="small">' + missing + ' more topic' + (missing > 1 ? 's' : '') + ' in this chapter are being written.</p>' : '')));
}
function openHome(){
  curChap = null; curTopic = null;
  document.title = 'Apex Notes';
  var s = '<p class="eyebrow">Apex notes</p><h1 style="font-size:44px;margin:0 0 8px">All chapters</h1><p class="lead" style="margin:0 0 26px">' + total +
          ' topics in ' + DATA.length + ' chapters. Pick a chapter here, or open one from the chapter list.</p>'
  mySubjects().forEach(function(sj){
    var lastG = null;
    s += '<h2 style="margin:30px 0 12px">' + esc(sj) + '</h2>';
    DATA.forEach(function(c){
      if (c.subject !== sj) return;
      if (c.group !== lastG){ if (c.group) s += '<p class="eyebrow" style="margin:18px 0 8px">' + esc(c.group) + '</p>'; lastG = c.group; }
      s += '<a class="topic-row" href="c/' + encodeURIComponent(c.key) + '"><span class="tn">' + c.num + '</span><span><b>' + esc(c.title) + '</b><small>' +
           c.topics.length + ' topic' + (c.topics.length > 1 ? 's' : '') + (c.topics.length < c.total ? ' (more being written)' : '') + '</small></span></a>';
    });
  });
  show(plainPage('Apex Notes', s));
}
function route(){
  var h = decodeURIComponent(location.hash.slice(1));
  menuSet(false);
  if (h.indexOf('t/') === 0){
    var hit = byTopic[h.slice(2)];
    if (hit && hit.c.subject !== subj){ subj = hit.c.subject; store.set('nvSubject', subj); tabs(); }
    openTopic(h.slice(2));
  } else if (h.indexOf('c/') === 0){
    var c = byChap[h.slice(2)];
    if (c && c.subject !== subj){ subj = c.subject; store.set('nvSubject', subj); tabs(); }
    openChapter(h.slice(2));
  } else openHome();
  if (h) store.set('nvLast', h);
  paneShow(curTopic || curChap ? 'list' : 'subj');
  list();
}
/* ---- reviewed topics ---- */
var reviewed = {}; try { reviewed = JSON.parse(store.get('nvReviewed') || '{}') || {}; } catch(e){ reviewed = {}; }
function saveRv(){ store.set('nvReviewed', JSON.stringify(reviewed)); }
var curTopic = null;
/* how far down each topic has been read (0..1, the furthest point), key nvReadPos: lets the time's-up pop-up count only
   the unread part of a topic */
var readPos = {}; try { readPos = JSON.parse(store.get('nvReadPos') || '{}') || {}; } catch(e){ readPos = {}; }
var readSaveT = null;
function readTrack(d, id){
  var w = d.defaultView, upd = function(){
    var h = d.documentElement.scrollHeight - w.innerHeight, f = h > 0 ? Math.min(1, w.scrollY / h) : 1;
    if (f > (readPos[id] || 0) + 0.01){ readPos[id] = Math.round(f * 100) / 100; clearTimeout(readSaveT); readSaveT = setTimeout(function(){ store.set('nvReadPos', JSON.stringify(readPos)); }, 800); }
  };
  w.addEventListener('scroll', upd, {passive: true});
}
function unreadMin(id){ var h = byTopic[id]; return h ? h.t.min * (1 - Math.min(1, readPos[id] || 0)) : 0; }
var TICK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
var TARGET = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>';
var CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
function day(ts){ try { return new Date(ts).toLocaleDateString(undefined, {day:'numeric', month:'short'}); } catch(e){ return ''; } }
function rvBox(d){
  if (!curTopic || !d) return;
  var main = d.querySelector('main.page'); if (!main) return;
  var box = d.getElementById('nv-rv');
  if (!box){
    box = d.createElement('section'); box.id = 'nv-rv';
    var pager = d.querySelector('.pager');
    if (pager) pager.parentNode.insertBefore(box, pager); else main.appendChild(box);
  }
  var id = curTopic, ts = reviewed[id], inGoal = S && S.goal.indexOf(id) >= 0, doneNow = inGoal && S.done.indexOf(id) >= 0;
  if (ts && !(inGoal && !doneNow)){
    box.className = 'rv-box on';
    box.innerHTML = '<span class="rv-ic">' + TICK + '</span><div><b>Reviewed</b><small>You marked this topic on ' + day(ts) +
      (doneNow ? ' · it counts for this study session' : '') + '.</small></div><button type="button" class="rv-undo">Undo</button>';
    box.querySelector('.rv-undo').onclick = function(){
      delete reviewed[id]; saveRv();
      if (S){ S.done = S.done.filter(function(x){ return x !== id; }); saveS(); }
      rvBox(d); list(); draw();
    };
  } else {
    box.className = 'rv-box' + (inGoal ? ' goal' : '');
    box.innerHTML = '<div><b>' + (inGoal ? 'Part of your study goal' : 'Finished this topic?') + '</b><small>' +
      (inGoal ? (ts ? 'You reviewed it before on ' + day(ts) + '. Mark it again to count it for this session.' : 'Mark it when you have read it to count it for this session.')
              : 'Mark it as reviewed and it gets a tick in the chapter list.') +
      '</small></div><button type="button" class="rv-go">' + TICK + ' Mark as reviewed</button>';
    box.querySelector('.rv-go').onclick = function(){
      reviewed[id] = Date.now(); saveRv();
      if (inGoal && S.done.indexOf(id) < 0){ S.done.push(id); saveS(); afterMark(); }
      else toast('Marked as reviewed.');
      rvBox(d); list(); draw();
    };
  }
}
function refreshBox(){ try { rvBox(frame.contentDocument); } catch(e){} }

/* ---- highlighter: select text in a topic, pick a colour; tap a highlight to recolour or remove it ----
   saved per topic in localStorage 'nvHL' as text quotes (+ a little text before/after), so it survives page rebuilds */
var HL = {}; try { HL = JSON.parse(store.get('nvHL') || '{}') || {}; } catch(e){ HL = {}; }
function saveHL(){ store.set('nvHL', JSON.stringify(HL)); }
var hlOn = store.get('nvHLShow') !== '0';
function hlToggleDraw(){
  $('hlt').checked = hlOn;
  try { var fd = frame.contentDocument; fd.body.classList.toggle('nv-hl-off', !hlOn); if (!hlOn){ hlHide(fd); fd.getSelection().removeAllRanges(); } } catch(e){}
}
$('oneSw').checked = onePanel;
$w('oneSw').onchange = function(){
  onePanel = this.checked; store.set('nvOnePanel', onePanel ? '1' : '0');
  try { frame.contentDocument.body.classList.toggle('nv-one', onePanel); } catch(e){}
  if (onePanel && shell.classList.contains('ai-open')) railClose();
};
$w('hlt').onchange = function(){
  hlOn = this.checked; store.set('nvHLShow', hlOn ? '1' : '0'); hlToggleDraw();
  toast(hlOn ? 'Highlights shown. Select text in a topic to highlight it.' : 'Highlights hidden. Switch them back on to see or add highlights.');
};
hlToggleDraw();
var HL_COL = [['y', 'Yellow'], ['g', 'Green'], ['p', 'Pink'], ['b', 'Blue']];
var HL_SKIP = 'svg,script,style,button,input,textarea,select,label,canvas,.nv-hl-bar,#nv-rv,#nv-ban,.pager,[contenteditable]';
function hlTexts(d){            // text nodes of the topic, in order, with where each starts in the joined text
  var main = d.querySelector('main.page'); if (!main) return null;
  var w = d.createTreeWalker(main, NodeFilter.SHOW_TEXT, {acceptNode: function(n){
    var p = n.parentNode; return p && p.closest && p.closest(HL_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; }});
  var nodes = [], T = '', n;
  while ((n = w.nextNode())){ nodes.push({n: n, s: T.length}); T += n.nodeValue; }
  return {nodes: nodes, T: T};
}
function hlOffset(info, node, off){  // a (node, offset) boundary → position in the joined text
  for (var j = 0; j < info.nodes.length; j++) if (info.nodes[j].n === node) return info.nodes[j].s + Math.min(off, node.nodeValue.length);
  var r = node.ownerDocument.createRange(); r.setStart(node, off); r.collapse(true);
  for (var i = 0; i < info.nodes.length; i++) if (r.comparePoint(info.nodes[i].n, 0) >= 0) return info.nodes[i].s;
  return info.T.length;
}
function hlWrap(d, info, s, e, h){
  for (var i = 0; i < info.nodes.length; i++){
    var it = info.nodes[i], n = it.n, a = it.s, b = a + n.nodeValue.length;
    if (b <= s || a >= e) continue;
    var from = Math.max(s, a) - a, to = Math.min(e, b) - a;
    if (!n.nodeValue.slice(from, to).trim()) continue;
    var mid = n; if (from > 0) mid = n.splitText(from);
    if (to - from < mid.nodeValue.length) mid.splitText(to - from);
    var m = d.createElement('mark'); m.className = 'nv-hl c-' + h.c; m.dataset.h = h.id;
    mid.parentNode.insertBefore(m, mid); m.appendChild(mid);
  }
}
function hlFind(T, h){         // where a saved highlight sits now (best match of quote + the text around it)
  var at = -1, best = -1, k = T.indexOf(h.q);
  while (k >= 0){
    var sc = 0, pre = T.slice(Math.max(0, k - h.pre.length), k), suf = T.slice(k + h.q.length, k + h.q.length + h.suf.length);
    for (var i = 1; i <= pre.length && pre.charAt(pre.length - i) === h.pre.charAt(h.pre.length - i); i++) sc++;
    for (var j = 0; j < suf.length && suf.charAt(j) === h.suf.charAt(j); j++) sc++;
    if (sc > best){ best = sc; at = k; }
    k = T.indexOf(h.q, k + 1);
  }
  return at;
}
function hlUnwrap(d, id){
  [].forEach.call(d.querySelectorAll('mark.nv-hl[data-h="' + id + '"]'), function(m){
    var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize();
  });
}
function hlApply(d){
  var list = HL[curTopic]; if (!list || !list.length) return;
  list.forEach(function(h){
    var info = hlTexts(d); if (!info) return;
    var at = hlFind(info.T, h); if (at >= 0) hlWrap(d, info, at, at + h.q.length, h);
  });
}
function hlBar(d){
  var bar = d.querySelector('.nv-hl-bar');
  if (!bar){
    bar = d.createElement('div'); bar.className = 'nv-hl-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Highlight');
    bar.innerHTML = HL_COL.map(function(c){ return '<button type="button" class="hl-c c-' + c[0] + '" data-c="' + c[0] + '" aria-label="Highlight ' + c[1] + '" title="' + c[1] + '"></button>'; }).join('') +
      '<button type="button" class="hl-x" aria-label="Remove highlight" title="Remove highlight"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>Remove</button>' +
      '<button type="button" class="hl-ai" aria-label="Ask the AI tutor about this" title="Ask the AI tutor about this"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>Ask AI</button>' +
      '<button type="button" class="hl-rp" aria-label="Report a problem with this" title="Report a problem with this"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>Report</button>';
    d.body.appendChild(bar);
    bar.addEventListener('mousedown', function(e){ e.preventDefault(); });   // keep the text selected while choosing
    bar.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('hl-ai')){
        var sel = d.getSelection(), q = sel && !sel.isCollapsed ? sel.toString() : '';
        if (!q && bar.dataset.h) q = [].map.call(d.querySelectorAll('mark.nv-hl[data-h="' + bar.dataset.h + '"]'), function(m){ return m.textContent; }).join('');
        hlHide(d); if (sel) sel.removeAllRanges(); aiAsk(q); return;
      }
      if (b.classList.contains('hl-rp')){            // report the selected words: they come in already marked
        var sl = d.getSelection(), qq = '', rects = [], wv = d.defaultView;
        if (sl && !sl.isCollapsed && sl.rangeCount){ qq = sl.toString(); rects = [].slice.call(sl.getRangeAt(0).getClientRects()); }
        else if (bar.dataset.h){ [].forEach.call(d.querySelectorAll('mark.nv-hl[data-h="' + bar.dataset.h + '"]'), function(m){ qq += m.textContent; [].push.apply(rects, [].slice.call(m.getClientRects())); }); }
        var marks = rects.filter(function(r){ return r.width > 1 && r.height > 1; }).map(function(r){ return {x: r.left + wv.scrollX, y: r.top + wv.scrollY, w: r.width, h: r.height}; });
        hlHide(d); if (sl) sl.removeAllRanges();
        rpStart(qq, marks.length ? [{t: 'mark', r: marks.slice(0, 40)}] : []); return;
      }
      if (b.classList.contains('hl-x')) hlRemove(d, bar.dataset.h); else hlColour(d, b.dataset.c);
      hlHide(d);
    });
  }
  return bar;
}
function hlHide(d){ var bar = d && d.querySelector('.nv-hl-bar'); if (bar) bar.classList.remove('show'); }
function hlShow(d, rect, editId){
  var bar = hlBar(d), win = d.defaultView;
  bar.dataset.h = editId || '';
  bar.classList.toggle('edit', !!editId);
  var cur = editId && (HL[curTopic] || []).filter(function(h){ return h.id === editId; })[0];
  [].forEach.call(bar.querySelectorAll('.hl-c'), function(b){ b.classList.toggle('on', !!cur && cur.c === b.dataset.c); });
  bar.classList.add('show');
  var bw = bar.offsetWidth, bh = bar.offsetHeight, vw = win.innerWidth, vh = win.innerHeight;
  var top = rect.bottom + 10; if (top + bh > vh - 8) top = Math.max(8, rect.top - bh - 10);
  bar.style.top = top + 'px';
  bar.style.left = Math.max(8, Math.min(vw - bw - 8, rect.left + rect.width / 2 - bw / 2)) + 'px';
}
var hlPending = null;
function hlCheck(d){
  var sel = d.getSelection(); hlPending = null;
  if (!hlOn || !sel || sel.isCollapsed || !sel.rangeCount) return;
  var r = sel.getRangeAt(0), info = hlTexts(d); if (!info) return;
  var s = hlOffset(info, r.startContainer, r.startOffset), e = hlOffset(info, r.endContainer, r.endOffset);
  if (s === null || e === null || e <= s) return;
  var T = info.T, W = /[0-9A-Za-zÀ-ɏͰ-Ͽ]/;
  /* half snap: a word cut by the selection joins in if at least half of it is selected, otherwise it is left out */
  function wStart(i){ while (i > 0 && W.test(T.charAt(i - 1))) i--; return i; }
  function wEnd(i){ while (i < T.length && W.test(T.charAt(i))) i++; return i; }
  var inS = s > 0 && W.test(T.charAt(s - 1)) && W.test(T.charAt(s)), inE = e < T.length && W.test(T.charAt(e - 1)) && W.test(T.charAt(e));
  if (inS && inE && wStart(s) === wStart(e)){                      // both ends inside one word
    var a0 = wStart(s), b0 = wEnd(e);
    if ((e - s) * 2 >= b0 - a0){ s = a0; e = b0; } else return;
  } else {
    if (inS){ var a1 = wStart(s), b1 = wEnd(s); s = (b1 - s) * 2 >= b1 - a1 ? a1 : b1; }
    if (inE){ var a2 = wStart(e), b2 = wEnd(e); e = (e - a2) * 2 >= b2 - a2 ? b2 : a2; }
  }
  while (s < e && /\s/.test(T.charAt(s))) s++;
  while (e > s && /\s/.test(T.charAt(e - 1))) e--;
  if (e - s < 1 || e - s > 4000) return;
  hlPending = {s: s, e: e};
  var rects = r.getClientRects(), last = rects.length ? rects[rects.length - 1] : r.getBoundingClientRect();
  var first = rects.length ? rects[0] : last;
  hlShow(d, {top: first.top, bottom: last.bottom, left: last.left, width: last.width});
  var over = (HL[curTopic] || []).some(function(h){ var at = hlFind(T, h); return at >= 0 && at < e && at + h.q.length > s; });
  d.querySelector('.nv-hl-bar').classList.toggle('edit', over);    // Remove clears just the selected part
}
function hlColour(d, c){
  var list = HL[curTopic] || (HL[curTopic] = []), editId = d.querySelector('.nv-hl-bar').dataset.h;
  if (editId){
    list.forEach(function(h){ if (h.id === editId) h.c = c; });
    [].forEach.call(d.querySelectorAll('mark.nv-hl[data-h="' + editId + '"]'), function(m){ m.className = 'nv-hl c-' + c; });
    saveHL(); return;
  }
  if (!hlPending) return;
  var s = hlPending.s, e = hlPending.e, info = hlTexts(d);
  list.forEach(function(h){                   // same colour touching or overlapping: join into one highlight
    var at = hlFind(info.T, h); if (at < 0 || h.c !== c) return;
    if (at <= e && at + h.q.length >= s){ s = Math.min(s, at); e = Math.max(e, at + h.q.length); }
  });
  hlCut(d, s, e);                             // other colours keep the parts outside the new highlight
  hlAdd(d, s, e, c);
  d.getSelection().removeAllRanges(); hlPending = null;
  if (store.get('nvHLTip') !== '1'){ store.set('nvHLTip', '1'); toast('Highlighted. Tap a highlight to change its colour or remove it.'); }
}
function hlAdd(d, s, e, c, keepSpace){
  var info = hlTexts(d), T = info.T;
  if (!keepSpace){ while (s < e && /\s/.test(T.charAt(s))) s++; while (e > s && /\s/.test(T.charAt(e - 1))) e--; }
  if (e <= s || !T.slice(s, e).trim()) return;
  var h = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), c: c, q: T.slice(s, e),
           pre: T.slice(Math.max(0, s - 32), s), suf: T.slice(e, e + 32), at: Date.now()};
  (HL[curTopic] || (HL[curTopic] = [])).push(h); saveHL();
  hlWrap(d, info, s, e, h);
}
function hlCut(d, s, e){                      // clear [s, e) out of every highlight; what is left of each stays, same colour
  var list = HL[curTopic] || [], T = hlTexts(d).T, keep = [];
  list.slice().forEach(function(h){
    var at = hlFind(T, h); if (at < 0) return;
    var end = at + h.q.length; if (at >= e || end <= s) return;
    hlUnwrap(d, h.id); list.splice(list.indexOf(h), 1);
    if (at < s) keep.push([at, s, h.c]);
    if (end > e) keep.push([e, end, h.c]);
  });
  saveHL();
  keep.forEach(function(k){ hlAdd(d, k[0], k[1], k[2], true); });
}
function hlRemove(d, id){
  if (!id){ if (hlPending){ hlCut(d, hlPending.s, hlPending.e); d.getSelection().removeAllRanges(); hlPending = null; } return; }
  HL[curTopic] = (HL[curTopic] || []).filter(function(h){ return h.id !== id; });
  if (!HL[curTopic].length) delete HL[curTopic];
  saveHL(); hlUnwrap(d, id);
}
function hlInit(d){
  if (!curTopic || !d || !d.querySelector('main.page')) return;
  d.body.classList.toggle('nv-hl-off', !hlOn);
  hlApply(d);
  var t = null, later = function(ms){ clearTimeout(t); t = setTimeout(function(){ hlCheck(d); }, ms); };
  d.addEventListener('mouseup', function(e){ if (!(e.target.closest && e.target.closest('.nv-hl-bar'))) later(10); });
  d.addEventListener('keyup', function(e){ if (e.shiftKey) later(10); });
  d.addEventListener('selectionchange', function(){            // phones: wait until the handles stop moving
    var sel = d.getSelection(); if (!sel || sel.isCollapsed){ if (!(d.querySelector('.nv-hl-bar.edit.show'))) hlHide(d); return; }
    later(450);
  });
  d.addEventListener('click', function(e){
    var m = e.target.closest && e.target.closest('mark.nv-hl');
    var sel = d.getSelection();
    if (m && hlOn && (!sel || sel.isCollapsed)){
      var ms = d.querySelectorAll('mark.nv-hl[data-h="' + m.dataset.h + '"]'), a = ms[0].getBoundingClientRect(), z = ms[ms.length - 1].getBoundingClientRect();
      hlShow(d, {top: a.top, bottom: z.bottom, left: z.left, width: z.width}, m.dataset.h);
    } else if (!(e.target.closest && e.target.closest('.nv-hl-bar')) && (!sel || sel.isCollapsed)) hlHide(d);
  });
  d.defaultView.addEventListener('scroll', function(){ hlHide(d); }, {passive: true});
  d.addEventListener('keydown', function(e){ if (e.key === 'Escape') hlHide(d); });
}

/* ---- study session ---- */
var S = null; try { S = JSON.parse(store.get('nvStudy') || 'null'); } catch(e){ S = null; }
if (S && !(S.goal instanceof Array)) S = null;
function saveS(){ store.set('nvStudy', S ? JSON.stringify(S) : ''); }
function fmt(ms){ var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); s %= 60;
  return (h ? h + ':' + (m < 10 ? '0' : '') + m : m) + ':' + (s < 10 ? '0' : '') + s; }
function mins(ms){ var m = Math.round(ms / 60000); return m < 1 ? 'under a minute' : m + ' min'; }
var asking = !!S;
/* the clock runs while the page is in front; with Focus mode on it also needs full screen; never during a 25/5 break */
function live(){ return !asking && !(S && (S.brk || S.over)) && (!(S && S.focus) || !reqFS || inFS()) && document.visibilityState === 'visible' && document.hasFocus(); }
function goalMet(){ return S.goal.every(function(id){ return S.done.indexOf(id) >= 0; }); }
function timeMet(){ return !S.total || S.left <= 0; }
var toastT = null;
function toast(msg){ if (tour) return; var t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function(){ t.classList.remove('show'); }, 3800); }
function afterMark(){
  var left = S.goal.length - S.done.length;
  if (left <= 0) return finish();
  toast('Nice! ' + S.done.length + ' of ' + S.goal.length + ' done. ' + left + ' to go.');
}
function goalRows(){
  return S.goal.map(function(id){
    var h = byTopic[id]; if (!h) return '';
    var ok = S.done.indexOf(id) >= 0;
    return '<a class="st-row' + (ok ? ' ok' : '') + '" href="#t/' + id + '"><i>' + (ok ? TICK : '') + '</i><span>' + esc(h.c.title) + ' · ' + h.t.n + '. ' + esc(h.t.title) + '</span></a>';
  }).join('');
}
function statusLine(){
  var bits = [];
  if (S.goal.length) bits.push('<b>' + S.done.length + ' of ' + S.goal.length + '</b> ' + (S.goal.length === 1 ? 'topic' : 'topics') + ' reviewed');
  if (S.total) bits.push(S.left > 0 ? '<b>' + fmt(S.left) + '</b> left on the timer' : 'timer finished');
  else bits.push('studied <b>' + mins(S.studied) + '</b>');
  return bits.join(' · ');
}
var C = 94.25;
function draw(run){
  var p = $('pill'), b = $('study');
  if (!S){ p.classList.remove('show'); $('panel').hidden = true; b.classList.remove('live'); b.innerHTML = TARGET + '<span>Study</span>'; b.setAttribute('aria-label', 'Study session'); return; }
  p.classList.add('show'); b.classList.add('live'); b.innerHTML = TARGET + '<span>Studying</span>'; b.setAttribute('aria-label', 'Study session (on)');
  $('pillTime').textContent = S.brk ? fmt(S.brkLeft) : S.total ? (S.left > 0 ? fmt(S.left) : 'Time done') : fmt(S.studied);
  $('pillGoal').textContent = S.brk ? 'break' : S.goal.length ? S.done.length + ' of ' + tp(S.goal.length) : (S.total ? 'left' : 'studied');
  var frac = S.total ? 1 - S.left / S.total : (S.goal.length ? S.done.length / S.goal.length : 0);
  $('ring').setAttribute('stroke-dashoffset', (C * (1 - Math.min(1, Math.max(0, frac)))).toFixed(2));
  if (run !== undefined) p.classList.toggle('held', !run && !S.brk);
  if (!$('panel').hidden) panel();
  if (S.brk && $('brkBox').classList.contains('show')) $('brkTime').textContent = fmt(S.brkLeft);
}
/* the session card (opens from the timer pill): the clock, the topics with a Reviewed button each, End. It is built once
   and only the clock line changes each tick, so a press on a button is never lost to a redraw. */
var panelSig = '';
function panelRows(){
  return S.goal.map(function(id){
    var h = byTopic[id]; if (!h) return '';
    var ok = S.done.indexOf(id) >= 0;
    return '<div class="st-row' + (ok ? ' ok' : '') + (id === curTopic ? ' now' : '') + '"><i>' + (ok ? TICK : '') + '</i><a href="#t/' + id + '" title="Open this topic"><span>' + h.t.n + '. ' + esc(h.t.title) + '</span><small>' + esc(h.c.title) + '</small></a>' +
      (ok ? '' : '<button type="button" class="sp-rv" data-id="' + id + '" title="Mark as reviewed">' + TICK + ' Reviewed</button>') + '</div>';
  }).join('');
}
function panel(){
  var sig = S.goal.join() + '|' + S.done.join() + '|' + curTopic + '|' + (S.extra ? 1 : 0);
  if (sig !== panelSig || !$('spStat')){
    panelSig = sig;
    $('panel').innerHTML = '<div class="sp-head"><b>Study session</b><button type="button" class="sp-min" id="panelMin" aria-label="Hide the session card" title="Hide">' + CHEV + '</button></div>' +
      '<p class="sp-stat" id="spStat"></p>' + (S.goal.length ? '<div class="sp-list">' + panelRows() + '</div>' : '') +
      '<button type="button" class="set-btn st-end" id="panelEnd">End session (save my time)</button>';
  }
  $('spStat').innerHTML = statusLine();
}
$w('pill').onclick = function(){ var pn = $('panel'); pn.hidden = !pn.hidden; if (!pn.hidden){ panelSig = ''; panel(); } };
$w('panel').addEventListener('click', function(e){
  var b = e.target.closest('button');
  if (e.target.closest('a') || (b && b.id === 'panelMin')){ $('panel').hidden = true; return; }
  if (b && b.id === 'panelEnd') return endSession();
  if (b && b.classList.contains('sp-rv') && S){                     /* tick a topic off right here */
    var id = b.dataset.id;
    reviewed[id] = Date.now(); saveRv();
    if (S.done.indexOf(id) < 0){ S.done.push(id); saveS(); afterMark(); }
    refreshBox(); list(); if (S) draw();
  }
});
$w('study').onclick = function(){ if (S){ $('panel').hidden = false; panelSig = ''; panel(); menuSet(false); } else openSetup(); };

/* setup pop-up: two switches, "Add a time" (a countdown) and "Add topics" (count up until every picked topic is reviewed);
   at least one stays on. ssMode (timer | topics | both, key nvSsMode) is worked out from them.
   Topics come in three parts: Next up (the next 3 unread topics where you are), Go over again (reviewed topics, oldest
   review first) and All chapters (one closed row per chapter). Ticking adds one topic; a picked topic is ticked everywhere. */
var pick = [], pickMin = 0, ssSubj = null, ssFrom = null, ssOpenC = {}, ssAgainN = 5;
var ssMode = /^(timer|topics|both)$/.test(store.get('nvSsMode')) ? store.get('nvSsMode') : 'both';
var ssFocus = store.get('nvSsFocus') ? store.get('nvSsFocus') === '1' : store.get('nvFSAlways') === '1', ssPomo = store.get('nvSsPomo') === '1';
var SS_MODE_TXT = {timer: 'Set a time and read anything. The timer counts down.', topics: 'Tick the topics you want to finish. The clock counts up and the session ends when every topic is reviewed.', both: 'Set a time, tick topics, or do both. Either one is enough to start.'};
function ordered(ids){ var o = []; DATA.forEach(function(c){ c.topics.forEach(function(t){ if (ids.indexOf(t.id) >= 0) o.push(t.id); }); }); return o; }
function leftIn(c){ return c.topics.filter(function(t){ return !reviewed[t.id]; }); }
function sumMin(ts){ return ts.reduce(function(a, t){ return a + t.min; }, 0); }
function tp(n){ return n + ' topic' + (n === 1 ? '' : 's'); }      /* "1 topic", "3 topics" */
function hm(m){ return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); }
function openSetup(fromChap){
  pick = []; pickMin = 0; $('ssH').value = ''; $('ssM').value = '';
  ssFrom = fromChap || curChap || null;
  var hc = ssHere(); ssSubj = hc && mySubjects().indexOf(hc.subject) >= 0 ? hc.subject : subj;
  ssOpenC = {}; ssAgainN = 5;
  if (fromChap){ var l = leftIn(fromChap); (l.length ? l : fromChap.topics).forEach(function(t){ pick.push(t.id); }); if (ssMode === 'timer') ssMode = 'topics'; ssOpenC[fromChap.key] = true; }
  $('ssFocus').checked = ssFocus; $('ssPomo').checked = ssPomo; $('ssFocusRow').hidden = !reqFS;
  $w('ssOptBox').open = store.get('nvSsOpts') === '1'; ssOptsTxt();
  ssView('new'); ssModeDraw(); ssDraw();
  menuSet(false);
  $('setup').classList.add('show');
  var sc = $('setup').querySelector('.st-card'); if (sc) sc.scrollTop = 0;
}
function closeSetup(){ $('setup').classList.remove('show'); }
$w('setupX').onclick = closeSetup;
$w('setup').addEventListener('click', function(e){ if (e.target === $('setup')) closeSetup(); });
function ssView(v){
  [].forEach.call($('ssTabs').children, function(b){ b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-selected', b.dataset.v === v); });
  $('ssNew').hidden = v !== 'new'; $('ssHist').hidden = v !== 'hist';
  if (v === 'hist') histDraw();
}
$w('ssTabs').onclick = function(e){ var b = e.target.closest('button'); if (b) ssView(b.dataset.v); };
function ssModeDraw(){
  $('ssUseTime').checked = ssMode !== 'topics'; $('ssUseTopics').checked = ssMode !== 'timer'; $('ssModeTxt').textContent = SS_MODE_TXT[ssMode];
  $('ssPick').hidden = ssMode === 'timer'; $('ssSum').hidden = ssMode === 'timer'; $('ssTime').hidden = ssMode === 'topics';
}
function ssSwitch(){                   /* switching off the last one turns the other on */
  var tm = $('ssUseTime').checked, tp = $('ssUseTopics').checked;
  if (!tm && !tp){ if (this === $('ssUseTime')) tp = true; else tm = true; }
  ssMode = tm && tp ? 'both' : tm ? 'timer' : 'topics'; store.set('nvSsMode', ssMode); ssModeDraw(); pickedDraw();
}
$w('ssUseTime').onchange = ssSwitch; $w('ssUseTopics').onchange = ssSwitch;
$w('ssFocus').onchange = function(){ ssFocus = this.checked; store.set('nvSsFocus', ssFocus ? '1' : '0'); ssOptsTxt(); };
$w('ssPomo').onchange = function(){ ssPomo = this.checked; store.set('nvSsPomo', ssPomo ? '1' : '0'); ssOptsTxt(); };
/* Focus mode and Breaks sit behind "Options" (closed by default, key nvSsOpts); the closed row still says what is on */
function ssOptsTxt(){
  var on = [reqFS && ssFocus ? 'Focus mode on' : '', ssPomo ? 'Breaks on' : ''].filter(Boolean);
  var sm = $('ssOptBox') && $('ssOptBox').querySelector('summary small'); if (sm) sm.textContent = on.length ? on.join(' · ') : (reqFS ? 'Focus mode, breaks' : 'Breaks');
}
$w('ssOptBox').addEventListener('toggle', function(){ store.set('nvSsOpts', this.open ? '1' : '0'); });
function ssDraw(){ ssTopDraw(); ssSubjDraw(); ssListDraw(); pickedDraw(); }
function ssChanged(){                 /* redraw, keeping the keyboard focus on the same control */
  var a = document.activeElement, key = a && a.closest ? (a.dataset.id ? '.ss-top[data-id="' + a.dataset.id + '"]' :
      a.closest('.ss-ch') ? '.ss-ch[data-k="' + a.closest('.ss-ch').dataset.k + '"] .' + a.className.split(' ')[0] : '') : '';
  ssDraw();
  if (key){ try { var el = $('setup').querySelector(key); if (el) el.focus({preventScroll:true}); } catch(e){} }
}
function ssSubjDraw(){
  $('ssSubj').innerHTML = mySubjects().map(function(sj){
    var n = pick.filter(function(id){ return byTopic[id].c.subject === sj; }).length;
    return '<button type="button" data-s="' + esc(sj) + '" class="' + (sj === ssSubj ? 'on' : '') + '">' + subjIc(sj, 18) + '<span>' + esc(sj) + '</span>' + (n ? '<em>' + n + '</em>' : '') + '</button>';
  }).join('');
}
$w('ssSubj').onclick = function(e){ var b = e.target.closest('button'); if (!b) return; ssSubj = b.dataset.s; ssDraw(); $('ssList').scrollTop = 0; };
function ssRow(t, c, ctx){             /* one topic row, ticked if it is picked (the same in every section) */
  var on = pick.indexOf(t.id) >= 0;
  return '<button type="button" class="ss-top' + (on ? ' on' : '') + '" data-id="' + t.id + '" role="checkbox" aria-checked="' + on + '"><i>' + (on ? TICK : '') + '</i>' +
    '<span>' + t.n + '. ' + esc(t.title) + (ctx ? '<small>' + ctx + '</small>' : '') + '</span>' +
    (!ctx && reviewed[t.id] ? '<em>reviewed</em>' : '') + '<small>' + (!reviewed[t.id] && readPos[t.id] > 0.02 && readPos[t.id] < 1 ? Math.max(1, Math.ceil(unreadMin(t.id))) + ' min left' : t.min + ' min') + '</small></button>';
}
function rvAt(id){ var v = reviewed[id]; return typeof v === 'number' ? v : v ? 1 : 0; }   /* nvReviewed keeps the review time */
function ago(t){ var d = Math.floor((Date.now() - t) / 864e5); return t <= 1 ? 'reviewed' : d < 1 ? 'reviewed today' : d < 2 ? 'reviewed yesterday' : 'reviewed ' + d + ' days ago'; }
function ssHere(){                     /* the chapter to continue: the one being read, else the last one opened, else the last reviewed */
  if (ssFrom) return ssFrom;
  var last = String(store.get('nvLast') || ''), m;
  if ((m = last.match(/^t\/(.+)$/)) && byTopic[m[1]]) return byTopic[m[1]].c;
  if ((m = last.match(/^c\/(.+)$/)) && byChap[decodeURIComponent(m[1])]) return byChap[decodeURIComponent(m[1])];
  var best = null, bt = 0; Object.keys(reviewed).forEach(function(id){ if (byTopic[id] && rvAt(id) > bt){ bt = rvAt(id); best = byTopic[id].c; } });
  return best;
}
function ssTopDraw(){
  var my = mySubjects(), here = ssHere(), s = '';
  if (here && my.indexOf(here.subject) >= 0){
    var next = [], ci = DATA.indexOf(here);
    for (var k = ci; k < DATA.length && next.length < 3; k++){
      if (DATA[k].subject !== here.subject) continue;
      DATA[k].topics.forEach(function(t){ if (next.length < 3 && !reviewed[t.id]) next.push(t); });
    }
    if (next.length) s += '<section class="ss-sec"><h3 class="ss-sh">Next up <span>in ' + esc(here.title) + '</span></h3>' +
      next.map(function(t){ var c = byTopic[t.id].c; return ssRow(t, c, c === here ? '' : esc(c.title)); }).join('') + '</section>';
  }
  var again = Object.keys(reviewed).filter(function(id){ return byTopic[id] && my.indexOf(byTopic[id].c.subject) >= 0 && Date.now() - rvAt(id) >= 3 * 864e5; })   /* back after 3+ days */
    .sort(function(x, y){ return rvAt(x) - rvAt(y); });
  if (again.length){
    s += '<section class="ss-sec"><h3 class="ss-sh">Go over again <span>oldest first</span></h3>' +
      again.slice(0, ssAgainN).map(function(id){ var h = byTopic[id]; return ssRow(h.t, h.c, esc(h.c.title) + ' · ' + ago(rvAt(id))); }).join('') +
      (again.length > ssAgainN ? '<button type="button" class="ss-more">Show more (' + (again.length - ssAgainN) + ' left)</button>' : '') + '</section>';
  }
  $('ssTop').innerHTML = s;
}
function ssListDraw(){
  var s = '', lastG = null;
  DATA.forEach(function(c){
    if (c.subject !== ssSubj) return;
    if (c.group !== lastG){ if (c.group) s += '<p class="ss-grp">' + esc(c.group) + '</p>'; lastG = c.group; }
    var n = c.topics.filter(function(t){ return pick.indexOf(t.id) >= 0; }).length, all = n === c.topics.length, op = !!ssOpenC[c.key];
    var rv = c.topics.filter(function(t){ return reviewed[t.id]; }).length, cur = ssFrom && c.key === ssFrom.key;
    s += '<div class="ss-ch hd' + (op ? ' open' : '') + (n ? ' part' : '') + (cur ? ' cur' : '') + '" data-k="' + esc(c.key) + '">' +
      '<button type="button" class="ss-name" aria-expanded="' + op + '"><span class="ss-num">' + c.num + '</span><span class="ss-tx"><b>' + esc(c.title) + '</b><small>' +
        (cur ? '<em>You are reading this</em> · ' : '') + hm(sumMin(c.topics)) + (n ? ' · <em>' + n + ' picked</em>' : '') + '</small></span>' +
        '<span class="ss-prog" title="' + rv + ' of ' + c.topics.length + ' reviewed">' + rv + '/' + c.topics.length + '</span><span class="ss-arr">' + CHEV + '</span></button></div>' +
      (op ? '<div class="ss-tops">' + c.topics.map(function(t){ return ssRow(t, c, ''); }).join('') +
        '<button type="button" class="ss-all" data-k="' + esc(c.key) + '">' + (all ? 'Remove all' : 'Add all ' + c.topics.length) + '</button></div>' : '');
  });
  $('ssList').innerHTML = s;
}
$w('ssPick').addEventListener('click', function(e){
  var top = e.target.closest('.ss-top');
  if (top){ var id = top.dataset.id, i = pick.indexOf(id); if (i >= 0) pick.splice(i, 1); else pick.push(id); return ssChanged(); }
  if (e.target.closest('.ss-more')){ ssAgainN += 10; return ssChanged(); }
  var allB = e.target.closest('.ss-all');
  if (allB){
    var c = byChap[allB.dataset.k], all = c.topics.every(function(t){ return pick.indexOf(t.id) >= 0; });
    c.topics.forEach(function(t){ var i = pick.indexOf(t.id); if (all && i >= 0) pick.splice(i, 1); if (!all && i < 0) pick.push(t.id); });
    return ssChanged();
  }
  var nm = e.target.closest('.ss-name');
  if (nm){ var k = nm.closest('.ss-ch').dataset.k; ssOpenC[k] = !ssOpenC[k]; ssChanged(); }
});
function pickedDraw(){
  var ch = {}; pick.forEach(function(id){ ch[byTopic[id].c.key] = 1; });
  var nc = Object.keys(ch).length;
  $('ssSum').innerHTML = pick.length ? '<b>' + pick.length + ' topic' + (pick.length > 1 ? 's' : '') + '</b> from ' + nc + ' chapter' + (nc > 1 ? 's' : '') + (ssMode !== 'timer' ? ' · usually about ' + hm(estMin()) : '') + '<button type="button" id="ssClear">Clear</button>'
    : '<span>' + (ssMode === 'both' ? 'No topics picked. That is fine if you only want a timer.' : 'Nothing picked yet. Tick the topics you want to finish.') + '</span>';
  if ($('ssClear')) $w('ssClear').onclick = function(){ pick = []; ssChanged(); };
  minsDraw(); startLabel();
}
function estMin(){ return pick.reduce(function(a, id){ return a + (byTopic[id] ? byTopic[id].t.min : 0); }, 0); }
function sessMin(){ return pickMin; }
function minsDraw(){                  /* the usual reading time is only a guide under the box, never filled in for them */
  var est = pick.length && ssMode === 'both' ? estMin() : 0, m = pickMin;
  $('ssEst').innerHTML = ssMode === 'timer' ? 'Read any topics you like while it runs.' : !est ? (m ? 'No topics ticked: this will be a timer-only session.' : 'Pick topics to see how long they usually take.') :
    'These topics usually take about <b>' + hm(est) + '</b>.' + (m && m < est * 0.6 ? ' Your time is shorter, fine for a quick revision.' : m && m > est * 1.6 ? ' Plenty of time, you can read slowly and try the diagrams.' : '');
  $('ssEst').hidden = ssMode === 'topics';
}
function ssTimeRead(){
  var h = Math.max(0, Math.min(8, Math.floor(+$('ssH').value || 0))), mm = Math.max(0, Math.min(59, Math.floor(+$('ssM').value || 0)));
  pickMin = Math.min(h * 60 + mm, 480); minsDraw(); startLabel();
}
$w('ssH').oninput = $w('ssM').oninput = ssTimeRead;
function startLabel(){             /* with both switches on, a time alone or topics alone is enough */
  var m = ssMode === 'topics' ? 0 : sessMin(), n = ssMode === 'timer' ? 0 : pick.length, need = '';
  if (ssMode === 'timer' && !m) need = 'Type how long you will study';
  else if (ssMode === 'topics' && !n) need = 'Tick the topics you will study';
  else if (!m && !n) need = 'Type a time or tick topics';
  $('startBtn').disabled = !!need;
  $('startBtn').innerHTML = need || TARGET + ' Start · ' + [n ? n + ' topic' + (n > 1 ? 's' : '') : '', m ? hm(m) : 'counts up'].filter(Boolean).join(' · ');
  $('ssRule').innerHTML = n ? 'Tick each topic off from the session timer, or at the end of the topic.' : 'The timer pauses when you leave the page.';
}
$w('startBtn').onclick = function(){
  var m = ssMode === 'topics' ? 0 : sessMin(), goal = ssMode === 'timer' ? [] : ordered(pick);
  if (!m && !goal.length){ if (ssMode !== 'topics') $('ssH').focus(); return; }
  S = {goal: goal, done: [], total: m * 60000, left: m * 60000, studied: 0, start: Date.now(), mode: m && goal.length ? 'both' : m ? 'timer' : 'topics', focus: ssFocus && !!reqFS, pomo: ssPomo, blk: 0, brk: false, brkLeft: 0};
  saveS(); closeSetup(); banDraw();
  if (S.focus) fsGo();
  draw(true); list(); refreshBox();
  if (S.goal.length && S.goal.indexOf(curTopic) < 0) location.hash = 't/' + S.goal[0];
  toast(S.goal.length ? 'Session started. Tap the timer to tick topics off as you finish them.' : 'Session started. Good luck!');
};
/* ending early: the time so far is saved to the history */
function endSession(){
  if (!S) return;
  var st = S; asking = false; histAdd(st, 'stop'); S = null; saveS(); lockedNow = false;
  ['lock', 'brkBox', 'resumeBox', 'overBox'].forEach(function(id){ $w(id).classList.remove('show'); });
  if (inFS()) try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch(e){}
  draw(); list(); refreshBox(); banDraw();
  toast('Session ended. You studied ' + mins(st.studied) + (st.done.length ? ' and reviewed ' + st.done.length + ' topic' + (st.done.length > 1 ? 's' : '') : '') + '.');
}

/* session history: kept in this browser for now (Firebase later), one line per finished session */
function histAll(){ try { var h = JSON.parse(store.get('nvStHist') || '[]'); return h instanceof Array ? h : []; } catch(e){ return []; } }
function histMine(){ var id = me && me.id; return histAll().filter(function(r){ return !r.who || !id || r.who === id; }); }
function histAdd(st, how){
  if (!st || (st.studied < 60000 && !st.done.length)) return;      /* under a minute with nothing done is not worth a line */
  var h = histAll();
  h.push({at: st.start || Date.now() - st.studied, end: Date.now(), who: me ? me.id : '', goal: st.goal, done: st.done, studied: Math.round(st.studied), total: st.total, how: how});
  store.set('nvStHist', JSON.stringify(h.slice(-300)));
}
function when(t){
  var d = new Date(t), now = new Date(), y = new Date(); y.setDate(now.getDate() - 1);
  var tm = d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  if (d.toDateString() === now.toDateString()) return 'Today, ' + tm;
  if (d.toDateString() === y.toDateString()) return 'Yesterday, ' + tm;
  return d.toLocaleDateString([], {weekday: 'short', day: 'numeric', month: 'short'}) + ', ' + tm;
}
var HOW = {goal: ['Goal complete', 'ok'], time: ['Time up', 'time'], stop: ['Stopped early', 'stop']};
function histDraw(){
  var h = histMine().slice().reverse(), wk = Date.now() - 7 * 864e5;
  var week = h.filter(function(r){ return r.end >= wk; });
  var wm = week.reduce(function(a, r){ return a + r.studied; }, 0), wt = week.reduce(function(a, r){ return a + r.done.length; }, 0);
  $('ssHist').innerHTML = !h.length ? '<div class="ss-empty"><svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>' +
      '<b>No sessions yet</b><p>When you finish a study session it shows up here: the topics you got through and how long you studied.</p><button class="st-big" id="ssFirst" type="button">' + TARGET + ' Plan my first session</button></div>' :
    '<div class="ss-week"><div><b>' + week.length + '</b><small>sessions this week</small></div><div><b>' + hm(Math.round(wm / 60000)) + '</b><small>studied this week</small></div><div><b>' + wt + '</b><small>' + (wt === 1 ? 'topic' : 'topics') + ' reviewed</small></div></div>' +
    h.map(function(r){
      var chs = []; r.goal.forEach(function(id){ var x = byTopic[id]; if (x && chs.indexOf(x.c.title) < 0) chs.push(x.c.title); });
      var k = HOW[r.how] || HOW.stop;
      return '<div class="ss-h"><div class="ss-h-top"><b>' + when(r.at) + '</b><span class="ss-badge ' + k[1] + '">' + k[0] + '</span></div>' +
        '<p>' + (r.goal.length ? '<b>' + r.done.length + ' of ' + r.goal.length + '</b> ' + (r.goal.length === 1 ? 'topic' : 'topics') + ' · ' : '') + mins(r.studied) + ' studied</p>' +
        (chs.length ? '<small>' + esc(chs.slice(0, 3).join(' · ')) + (chs.length > 3 ? ' + ' + (chs.length - 3) + ' more' : '') + '</small>' : '') + '</div>';
    }).join('') + '<p class="st-note">Saved in this browser for now.</p>';
  var f = $('ssFirst'); if (f) f.onclick = function(){ ssView('new'); };
}

/* "Study this chapter today?": a slim card under the topic title (in the page, never over it); × hides it for that chapter until tomorrow */
function banKeys(){ try { var b = JSON.parse(store.get('nvStBan') || '{}'); return b && b.day === new Date().toDateString() && b.keys instanceof Array ? b.keys : []; } catch(e){ return []; } }
function banDraw(){
  var d = null; try { d = frame.contentDocument; } catch(e){}
  if (!d || !d.body) return;
  var old = d.getElementById('nv-ban'); if (old) old.remove();
  var c = curChap, l = c ? leftIn(c) : [], main = d.querySelector('main.page');
  if (!main || !c || S || !me || rpOn || !l.length || banKeys().indexOf(c.key) >= 0) return;
  var b = d.createElement('section'); b.id = 'nv-ban'; b.className = 'nv-ban';
  b.innerHTML = '<span class="nv-ban-ic">' + TARGET + '</span><span class="nv-ban-tx"><b>Study ' + esc(c.title) + ' today?</b><small>' + l.length + ' topic' + (l.length > 1 ? 's' : '') + ' left · about ' + hm(sumMin(l)) + '</small></span>' +
    '<button type="button" class="nv-ban-go">Plan a session</button><button type="button" class="nv-ban-x" title="Not today" aria-label="Not today"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  var col = main.querySelector(':scope > .col'), hero = main.querySelector(':scope > .hero'), h1 = main.querySelector(':scope > h1');
  if (col) col.insertBefore(b, col.firstChild); else if (hero) hero.parentNode.insertBefore(b, hero.nextSibling); else if (h1) h1.parentNode.insertBefore(b, h1.nextSibling); else main.insertBefore(b, main.firstChild);
  b.querySelector('.nv-ban-go').onclick = function(){ b.remove(); openSetup(curChap); };
  b.querySelector('.nv-ban-x').onclick = function(){ var k = banKeys(); k.push(c.key); store.set('nvStBan', JSON.stringify({day: new Date().toDateString(), keys: k})); b.remove(); toast('Okay. It will ask again tomorrow.'); };
}

/* Focus mode only: out of full screen = notes hidden, timer paused. Full screen can fail (in-app browsers, some school
   laptops), so the pause screen always offers a way on without it, and a way out. */
function lockDraw(){
  $('lockCard').innerHTML = '<div class="st-ic"><svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg></div>' +
    '<h2>Your study session is paused</h2><p class="st-sub">Focus mode is on and you are out of full screen, so the notes are hidden and the timer is waiting.</p>' +
    '<p class="st-note" style="margin:12px 0 6px">' + statusLine() + '</p>' +
    '<button class="st-big" id="lockGo" type="button">Back to full screen</button>' +
    '<button class="st-big alt" id="lockFree" type="button">Keep going without full screen</button>' +
    '<button class="set-btn st-end" id="lockEnd" type="button">End session (save my time)</button>' +
    (S.goal.length ? '<div class="st-goals">' + goalRows() + '</div>' : '');
  $w('lockGo').onclick = function(){ fsGo(); setTimeout(function(){ if (!inFS()) toast('Full screen did not work here. Press “Keep going without full screen”.'); }, 900); };
  $w('lockFree').onclick = function(){ if (!S) return; S.focus = false; saveS(); guard(); toast('Focus mode is off. Your session goes on.'); };
  $w('lockEnd').onclick = endSession;
  [].forEach.call($('lockCard').querySelectorAll('a'), function(a){ a.onclick = function(e){ e.preventDefault(); }; });
}
var lockedNow = false;
function guard(){
  var lock = !!(S && S.focus && reqFS && !inFS() && !asking && !S.brk && !S.over);
  if (lock !== lockedNow){ lockedNow = lock; $('lock').classList.toggle('show', lock); if (lock){ $('panel').hidden = true; lockDraw(); } }
}
/* "Add a time" + "Add topics": when the time runs out with topics left, ask instead of just ending.
   About 15 min or less of reading left: offer those minutes. More: offer one more topic (its usual minutes). */
function overShow(){
  S.over = true; saveS(); $('panel').hidden = true;
  var left = S.goal.filter(function(id){ return S.done.indexOf(id) < 0 && byTopic[id]; });
  var est = left.reduce(function(a, id){ return a + unreadMin(id); }, 0);      /* unread part of started topics + whole untouched ones */
  var onCur = left.indexOf(curTopic) >= 0, others = left.filter(function(id){ return id !== curTopic; });
  var nx = onCur ? curTopic : others[0], nt = byTopic[nx].t, h, add, go = null, n = left.length, tps = n + ' topic' + (n > 1 ? 's' : '');
  if (est <= 15){
    add = Math.max(1, Math.ceil(est));
    h = '<h2 id="overH">Time’s up, about ' + add + ' min left to finish</h2><p class="st-sub">' +
      (n === 1 && onCur ? 'Just the rest of ' + esc(nt.title) + ' to go.' : tps + ' to go. A few more minutes and you are done.') + '</p>' +
      '<button class="st-big" id="overAdd" type="button">+' + add + ' min</button>';
  } else if (onCur){                                     /* the topic being read is never offered as "one more" */
    add = Math.max(1, Math.ceil(unreadMin(nx)));       /* same rule everywhere: whole minutes, rounded up */
    h = '<h2 id="overH">Time’s up, ' + tps + ' left</h2><p class="st-sub">About ' + hm(Math.round(est)) + ' of reading left' +
      (others.length ? '. Finish this one now and save the rest for later.' : '.') + '</p>' +
      '<button class="st-big" id="overAdd" type="button">Finish ' + esc(nt.title) + ' (+' + add + ' min)</button>';
  } else {
    add = Math.max(1, Math.ceil(unreadMin(nx)));
    go = nx;
    h = '<h2 id="overH">Time’s up, ' + tps + ' left</h2><p class="st-sub">They usually take about ' + hm(Math.round(est)) + '.' +
      (n > 1 ? ' You can do one more now and save the rest for later.' : '') + '</p>' +
      '<button class="st-big" id="overAdd" type="button">Do one more topic (' + esc(nt.title) + ', ~' + add + ' min)</button>';
  }
  $('overCard').innerHTML = '<div class="st-ic"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg></div>' + h +
    '<button class="set-btn st-end" id="overEnd" type="button">End session</button>';
  $('overBox').classList.add('show'); chime();
  $w('overAdd').onclick = function(){
    if (!S) return; S.total += add * 60000; S.left += add * 60000; S.over = false; saveS(); $('overBox').classList.remove('show'); draw(live());
    if (go && curTopic !== go) location.hash = 't/' + go;
    toast('+' + add + ' min. Keep going!');
  };
  $w('overEnd').onclick = function(){ $('overBox').classList.remove('show'); if (S){ S.over = false; finish(); } };
}
function almostOK(){                  /* timer-only session, reading a topic that is started, not reviewed, and nearly done */
  return !S.goal.length && !S.extra && curTopic && byTopic[curTopic] && !reviewed[curTopic] && (readPos[curTopic] || 0) > 0.05 && unreadMin(curTopic) <= 15;
}
function almostShow(){
  var id = curTopic, t = byTopic[id].t, add = Math.max(1, Math.ceil(unreadMin(id)));
  S.over = true; saveS(); $('panel').hidden = true;
  $('overCard').innerHTML = '<div class="st-ic"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg></div>' +
    '<h2 id="overH">Time’s up. You’re almost done!</h2><p class="st-sub">About <b>' + add + ' more min</b> finishes <b>' + esc(t.title) + '</b>. Finish it, mark it reviewed, then go.</p>' +
    '<button class="st-big" id="overAdd" type="button">Let’s go (+' + add + ' min)</button><button class="set-btn st-end" id="overEnd" type="button">I’m done for now</button>';
  $('overBox').classList.add('show'); chime();
  $w('overAdd').onclick = function(){                    /* a small session of its own for this one topic */
    if (!S) return;
    S.goal = [id]; S.done = []; S.total += add * 60000; S.left = add * 60000; S.extra = true; S.over = false; saveS();
    $('overBox').classList.remove('show'); draw(live()); list(); refreshBox();
    toast('+' + add + ' min for ' + t.title + '. Mark it reviewed when you finish.');
  };
  $w('overEnd').onclick = function(){ $('overBox').classList.remove('show'); if (S){ S.over = false; finish(); } };
}
function finish(){
  var st = S; $w('overBox').classList.remove('show'); histAdd(st, st.goal.length && st.done.length >= st.goal.length ? 'goal' : 'time'); S = null; saveS(); lockedNow = false; $('lock').classList.remove('show'); $('brkBox').classList.remove('show');
  draw(); list(); refreshBox(); chime();
  var bits = [];
  if (st.goal.length) bits.push('reviewed ' + st.done.length + ' of ' + st.goal.length + ' topic' + (st.goal.length > 1 ? 's' : ''));
  bits.push('studied for ' + mins(st.studied));
  $('doneCard').innerHTML = '<div class="st-ic ok"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
    '<h2>' + (st.goal.length && st.done.length >= st.goal.length ? 'Goal complete!' : 'Time is up!') + '</h2><p class="st-sub">Session finished. You ' + bits.join(' and ') + '.</p>' +
    (inFS() ? '<button class="st-big" id="doneExit" type="button">Leave full screen</button><button class="st-big alt" id="doneStay" type="button">Keep reading</button>' : '<button class="st-big" id="doneStay" type="button">Keep reading</button>');
  $('doneBox').classList.add('show');
  if ($('doneExit')) $w('doneExit').onclick = function(){ $('doneBox').classList.remove('show'); if (inFS()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); };
  $w('doneStay').onclick = function(){ $('doneBox').classList.remove('show'); };
}
function chime(){
  try {
    var A = new (window.AudioContext || window.webkitAudioContext)(), t0 = A.currentTime;
    [523.25, 659.25, 783.99].forEach(function(f, i){
      var o = A.createOscillator(), g = A.createGain(), t = t0 + i * 0.16;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g); g.connect(A.destination); o.start(t); o.stop(t + 0.65);
    });
  } catch(e){}
}
/* the optional 25/5 rhythm: 25 minutes of study, then a 5 minute break (the break does not count as study time) */
var POMO_W = 25 * 60000, POMO_B = 5 * 60000;
function brkShow(){
  $('brkBox').classList.add('show'); $('brkTime').textContent = fmt(S.brkLeft);
}
function brkEnd(skip){
  if (!S) return;
  S.brk = false; S.blk = 0; S.brkLeft = 0; saveS(); $('brkBox').classList.remove('show'); draw(live());
  if (!skip) chime();
  toast(skip ? 'Break skipped. Back to it!' : 'Break over. Back to it!');
}
$w('brkSkip').onclick = function(){ brkEnd(true); };
$w('brkEnd').onclick = endSession;
var lastTick = Date.now(), savedAt = 0;
setInterval(function(){
  var now = Date.now(), dt = Math.min(now - lastTick, 1000); lastTick = now;
  guard();
  if (!S) return;
  var run = live();
  if (S.brk){
    if (!asking && document.visibilityState === 'visible') S.brkLeft = Math.max(0, S.brkLeft - dt);
    if (!asking && !$('brkBox').classList.contains('show')) brkShow();
    if (S.brkLeft <= 0) brkEnd(false);
  } else if (run){
    S.studied += dt; if (S.total) S.left = Math.max(0, S.left - dt);
    if (S.pomo){ S.blk = (S.blk || 0) + dt; if (S.blk >= POMO_W && !(S.total && S.left <= 0)){ S.brk = true; S.brkLeft = POMO_B; S.blk = 0; saveS(); chime(); brkShow(); } }
  }
  if (now - savedAt > 2000){ savedAt = now; saveS(); }
  draw(run);
  if (lockedNow && now % 1000 < 250) lockDraw();
  if (S.total && S.left <= 0 && !asking && !S.brk){
    var shown = $('overBox').classList.contains('show');
    if (S.goal.length && S.done.length < S.goal.length && !S.extra){ if (!shown) overShow(); }   /* time is up, topics left: ask */
    else if (almostOK()){ if (!shown) almostShow(); }                                           /* timer only, mid-topic: offer a few minutes to finish it */
    else { if (S.over && !shown) S.over = false; if (live()) return finish(); }
  }
}, 250);
function askResume(){
  $('resumeCard').innerHTML = '<div class="st-ic"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg></div>' +
    '<h2>Welcome back!</h2><p class="st-sub">You have a study session that is not finished yet.</p>' +
    '<p class="st-note" style="margin:12px 0 6px">' + statusLine() + '</p>' +
    '<button class="st-big" id="resumeGo" type="button">Continue this session</button><button class="st-big alt" id="resumeNew" type="button">Start a new session</button>' +
    '<button class="set-btn st-end" id="resumeEnd" type="button">End session (save my time)</button>' +
    (S.goal.length ? '<div class="st-goals">' + goalRows() + '</div>' : '');
  [].forEach.call($('resumeCard').querySelectorAll('a'), function(a){ a.onclick = function(e){ e.preventDefault(); }; });
  $('resumeBox').classList.add('show');
  $w('resumeGo').onclick = function(){
    asking = false; $('resumeBox').classList.remove('show');
    if (S.focus) fsGo();
    toast('Welcome back. Your session goes on.');
  };
  $w('resumeNew').onclick = function(){
    asking = false; histAdd(S, 'stop'); S = null; saveS(); $('resumeBox').classList.remove('show');
    draw(); list(); refreshBox(); openSetup();
  };
  $w('resumeEnd').onclick = endSession;
}
if (asking) askResume();
addEventListener('beforeunload', function(e){ if (S){ saveS(); e.preventDefault(); e.returnValue = ''; } });
addEventListener('keydown', function(e){
  if (e.key !== 'Escape') return;
  if ($('setup').classList.contains('show')) closeSetup();
  else if (!$('panel').hidden) $('panel').hidden = true;
});
draw();

/* ---- settings ---- */
function openSettings(toAI){
  if (!$('akGuideBody').innerHTML) $('akGuideBody').innerHTML = aiHow();
  $('akGuide').open = !aiKey;
  aiKeyUI($('aiSetHost')); aiLenDraw();
  $('settings').classList.add('show');
  if (toAI) setTimeout(function(){ $('aiSetSec').scrollIntoView({block:'start', behavior:'smooth'}); }, 60);
}
function closeSettings(){ $('settings').classList.remove('show'); }
$w('setBtn').onclick = function(){ openSettings(false); };
$w('setX').onclick = closeSettings;
$w('settings').addEventListener('click', function(e){ if (e.target === this) closeSettings(); });
/* "Reset my progress": the reviewed ticks and study sessions only; name, settings, highlights and AI chats stay */
$w('resetBtn').onclick = function(){
  if (!confirm('Reset your progress?\n\nThis clears your “reviewed” ticks, any study session that is running and your study history on this computer. It cannot be undone.\n\nYour name, settings, highlights and AI chats stay.')) return;
  readPos = {};
  ['nvReviewed', 'nvStHist', 'nvStudy', 'nvStBan', 'nvReadPos'].forEach(function(k){ try { localStorage.removeItem(k); } catch(e){} });
  reviewed = {}; S = null; asking = false; lockedNow = false;
  ['lock', 'brkBox', 'resumeBox', 'doneBox'].forEach(function(id){ $(id).classList.remove('show'); });
  draw(); list(); refreshBox(); banDraw(); toast('Your progress is reset.');
};

/* ---- AI tutor: reads what is on screen in the notes frame and answers through Groq (the student's own free key) ---- */
var AI_MODEL = 'openai/gpt-oss-120b', AI_API = 'https://api.groq.com/openai/v1/';
var aiKey = store.get('nvAIKey') || '', aiOn = store.get('nvAIOn') !== '0', aiLen = store.get('nvAILen') || 'short';   /* short answers by default (#14) */
var aiChats = {}; try { aiChats = JSON.parse(store.get('nvAIChats') || '{}') || {}; } catch(e){ aiChats = {}; }
var aiBusy = false, aiBusyKey = '', aiCtl = null, aiQuote = '', aiEditKey = false;
var SPARK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
var AI_IC = {
  explain: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  steps: '<path d="M4 18h5v-4h5v-4h6"/><path d="M17 7l3 3-3 3"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
  trick: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  sum: '<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>',
  fig: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15l3-4 3 3 2-2 3 3"/>'
};
function aiIc(n){ return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + AI_IC[n] + '</svg>'; }
var AI_STARTS = [
  {id:'explain', label:'Explain this part', sub:'In simple words, from what is on your screen', ask:'Explain the part of the notes I am looking at, in simple words.'},
  {id:'steps', label:'Work through it with me', sub:'One idea at a time, with a question after each', ask:'Work through this part of the notes with me step by step. Teach one idea, then ask me a question and wait for my answer.'},
  {id:'quiz', label:'Quiz me on this', sub:'One question at a time, marked as you go', ask:'Quiz me on what is on my screen, one question at a time. Wait for my answer before the next one.'},
  {id:'fig', label:'Explain the diagram', sub:'What it shows and what its controls do', ask:'Explain the diagram I am looking at: what it shows, what the labels mean and what the controls and readout tell me.', fig:true},
  {id:'trick', label:'Give me a memory trick', sub:'A quick way to remember it', ask:'Give me a memory trick for what is on my screen.'},
  {id:'sum', label:'Summarise the topic', sub:'The whole topic in key points', ask:'Summarise this whole topic in key points I can revise from.', full:true}
];

/* where the chat lives: one chat per topic (or chapter page / home), kept in this browser */
function aiChatKey(){ return curTopic || (curChap ? 'c:' + curChap.key : 'home'); }
function aiChat(){ var k = aiChatKey(); return (aiChats[k] && aiChats[k].m) || []; }
function aiSave(){
  var keys = Object.keys(aiChats).sort(function(a, b){ return (aiChats[b].t || 0) - (aiChats[a].t || 0); });
  keys.slice(40).forEach(function(k){ delete aiChats[k]; });
  Object.keys(aiChats).forEach(function(k){ if (aiChats[k].m.length > 40) aiChats[k].m = aiChats[k].m.slice(-40); });
  store.set('nvAIChats', JSON.stringify(aiChats));
}
function aiPush(msg){
  var k = aiChatKey(); if (!aiChats[k]) aiChats[k] = {m: []};
  aiChats[k].t = Date.now(); aiChats[k].m.push(msg); aiSave(); return aiChats[k].m;
}

/* ---- what the student can see ---- */
function aiVis(el, vh){ var r = el.getBoundingClientRect(); return r.bottom > 4 && r.top < vh - 4 && r.height > 0; }
function aiClean(t){ return String(t || '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim(); }
function aiFigText(f){
  var bits = [], lab = f.querySelector('.fig-label'), cap = f.querySelector('figcaption');
  var nl = aiClean((lab && lab.innerText) || (cap && cap.innerText) || 'Diagram').split('\n').map(function(x){ return x.trim(); }).filter(Boolean);
  var name = nl.length > 1 && nl[0].length < 14 ? nl.slice(1).join(' ') : (nl[0] || 'Diagram');
  var seen = {}, labels = [];
  [].forEach.call(f.querySelectorAll('svg text'), function(t){ var s = aiClean(t.textContent); if (s && !seen[s] && labels.length < 60){ seen[s] = 1; labels.push(s); } });
  bits.push('[DIAGRAM: ' + name.split('\n')[0] + ']');
  if (cap && cap.innerText && (!lab || cap !== lab)) bits.push('Caption: ' + aiClean(cap.innerText));
  if (labels.length) bits.push('Labels shown: ' + labels.join(' · '));
  var ctl = [];
  [].forEach.call(f.querySelectorAll('input[type=range]'), function(r){
    var l = r.getAttribute('aria-label') || (r.closest('label') && aiClean(r.closest('label').innerText)) || (r.id && f.querySelector('label[for="' + r.id + '"]') && aiClean(f.querySelector('label[for="' + r.id + '"]').innerText)) || 'slider';
    ctl.push(l.split('\n')[0] + ' = ' + r.value);
  });
  [].forEach.call(f.querySelectorAll('.btn.on,button.on,[aria-pressed="true"],[aria-selected="true"]'), function(b){ var s = aiClean(b.innerText); if (s) ctl.push('selected: ' + s); });
  if (ctl.length) bits.push('Controls: ' + ctl.join('; '));
  [].forEach.call(f.querySelectorAll('.readout'), function(r){ var s = aiClean(r.innerText); if (s) bits.push('Readout: ' + s); });
  return {name: name.split('\n')[0], text: bits.join('\n')};
}
function aiHead(h){                   // a section head reads "4 / SECTION 4 OF 10 / Ovulation…": keep the title line
  var ls = aiClean(h ? h.innerText : '').split('\n').map(function(x){ return x.trim(); }).filter(function(x){ return x && !/^\d+$/.test(x) && !/^section \d+ of \d+$/i.test(x); });
  return ls.length ? ls[ls.length - 1] : '';
}
function aiSeen(full){
  var d = null, w = null; try { d = frame.contentDocument; w = frame.contentWindow; } catch(e){}
  if (!d || !d.body || view.classList.contains('busy')) return null;
  var main = d.querySelector('main.page') || d.body, vh = w.innerHeight;
  var h1 = d.querySelector('.hero h1') || d.querySelector('h1');
  var title = aiClean(h1 ? h1.innerText : document.title);
  var hit = curTopic && byTopic[curTopic], place = hit ? hit.c.subject + ' · ' + hit.c.title + ' · topic ' + hit.t.n + ': ' + hit.t.title : (curChap ? curChap.subject + ' · ' + curChap.title + ' (chapter overview)' : 'All chapters (home page)');
  var units = aiUnits(main), refs = {};
  var out = [], len = 0, figs = [], secName = '', quizOn = false, LIM = 3200;   /* only the part on screen goes (plus the list of sections), so the free limit lasts longer */
  var line = vh * 0.3, best = null;
  [].forEach.call(main.querySelectorAll('section.sec'), function(s){ var r = s.getBoundingClientRect(); if (r.top <= line && r.bottom > line) best = s; if (!best && r.top < vh && r.bottom > 0) best = s; });
  if (best) secName = aiHead(best.querySelector('.sec-head'));
  units.forEach(function(u, ui){
    if (len > LIM || !aiVis(u, vh) || u.matches('#nv-rv,#nv-ban,.pager,.nv-hl-bar')) return;
    var t;
    if (u.matches('figure')){ var f = aiFigText(u); figs.push(f.name); t = f.text; }
    else {
      t = aiClean(u.innerText);
      [].forEach.call(u.querySelectorAll('figure'), function(f){ var x = aiFigText(f); figs.push(x.name); t += '\n' + x.text; });
      if (u.matches('.q') || u.closest('#quiz')) quizOn = true;
      if (u.matches('.sec-head')) t = '## ' + aiHead(u);
    }
    if (!t) return;
    if (len + t.length > LIM) t = t.slice(0, LIM - len) + ' …';
    var n = Object.keys(refs).length + 1; refs[n] = {i: ui, s: aiSnip(u)};
    t = '[#' + n + '] ' + t;
    out.push(t); len += t.length;
  });
  var outline = [].map.call(main.querySelectorAll('section.sec .sec-head'), aiHead).join(' | ');
  var whole = '';
  if (full){                         /* the whole page only for "Summarise the topic"; other questions get the screen and the section list */
    var c = main.cloneNode(true);
    [].forEach.call(c.querySelectorAll('svg,script,style,.crumbs,.toc,.rail,.rail-btn,.rail-shade,.path,.pager,#nv-rv,#nv-ban,.nv-hl-bar,.ctl,.btn,.slider,.hero-art,#quiz,#quiz-score'), function(x){ x.remove(); });
    d.body.appendChild(c); c.style.cssText = 'position:absolute;left:-99999px;top:0;width:800px';
    whole = aiClean(c.innerText).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n'); c.remove();   /* squeeze out blank lines and runs of spaces */
    var figAll = [].map.call(main.querySelectorAll('figure'), function(f){ try { var x = aiFigText(f); return x.text ? '• ' + x.text : ''; } catch(e){ return ''; } }).filter(Boolean).join('\n');
    var CAP = 12000, figCap = figAll ? Math.min(figAll.length, 1500) : 0;   /* about 3k tokens */
    if (whole.length > CAP - figCap) whole = whole.slice(0, CAP - figCap) + ' … (page continues)';
    if (figAll) whole += '\n\n--- diagrams on this page ---\n' + figAll.slice(0, figCap);
  }
  var label = (hit ? hit.t.title : (curChap ? curChap.title : 'Home')) + (secName ? ' › ' + secName : '') + (figs.length ? ' · ' + figs.length + ' diagram' + (figs.length > 1 ? 's' : '') : '');
  return {title: title, place: place, section: secName, figs: figs, outline: outline, text: out.join('\n\n'), whole: whole, quiz: quizOn, label: label, refs: refs};
}
function aiUnits(main){             // the blocks of a page, in order (the kit wraps sections in .col; the side rail is a copy of the contents)
  var units = [];
  (function add(box){
    [].forEach.call(box.children, function(c){
      if (c.matches('section')){ [].forEach.call(c.children, function(x){ if (x.id === 'quiz') [].push.apply(units, x.children); else units.push(x); }); }
      else if (c.matches('.col')) add(c);
      else if (!c.matches('.crumbs,.toc,.rail,.rail-btn,.rail-shade,.progress,.mode,script,style')) units.push(c);
    });
  })(main);
  return units;
}
function aiSnip(u){ return aiClean(u.innerText || u.textContent).slice(0, 70); }
function aiShowRef(ref){            // "Show me on the page": scroll to the block the AI pointed at and light it up
  var d = null; try { d = frame.contentDocument; } catch(e){}
  if (!d || !ref) return toast('That part is not on this page.');
  var units = aiUnits(d.querySelector('main.page') || d.body), el = units[ref.i];
  if (!el || aiSnip(el) !== ref.s) el = units.filter(function(u){ return aiSnip(u) === ref.s; })[0];
  if (!el) return toast('That part is not on this page any more.');
  aiGlow(el);
}
function aiGlow(el){
  if (innerWidth < 1180) aiCloseP();
  el.scrollIntoView({behavior: 'smooth', block: 'center'});
  el.classList.remove('nv-seeme'); void el.offsetWidth; el.classList.add('nv-seeme');
  setTimeout(function(){ el.classList.remove('nv-seeme'); }, 3400);
}
function aiShowText(q){               // "[[see Common mistake]]": find a box label or heading with those words, else any block that has them
  var d = null; try { d = frame.contentDocument; } catch(e){}
  if (!d || !q) return;
  q = aiClean(q).toLowerCase();
  var main = d.querySelector('main.page') || d.body, has = function(x){ return aiClean(x.innerText || x.textContent).toLowerCase().indexOf(q) >= 0; };
  var lab = [].filter.call(main.querySelectorAll('.lab,.sec-head,h2,h3,h4,.fig-label,caption'), function(x){ return !x.closest('.rail,.toc,#nv-ban') && has(x); })[0];
  var el = lab ? (lab.closest('.cx,.def,.wex,.formula,figure,.tw,.sec-head,h3,h4') || lab) : aiUnits(main).filter(function(u){ return !u.matches('#nv-rv,#nv-ban,.pager') && has(u); })[0];
  if (!el) return toast('Could not find “' + q + '” on this page.');
  aiGlow(el);
}
var aiSeeT = null;
function aiSeeDraw(){
  if (!shell.classList.contains('ai-open')) return;
  var s = aiSeen(false); $('aiSeeTxt').textContent = s ? s.label : 'this page';
  if (aiKey && !aiChat().length && !aiBusy) aiRender(); else aiChipsDraw(s);
}
function aiHook(d){
  try { d.body.classList.toggle('nv-ai-off', !aiOn); } catch(e){}
  d.defaultView.addEventListener('scroll', function(){ clearTimeout(aiSeeT); aiSeeT = setTimeout(aiSeeDraw, 250); }, {passive: true});
  d.addEventListener('click', function(){ clearTimeout(aiSeeT); aiSeeT = setTimeout(aiSeeDraw, 300); });
  if (shell.classList.contains('ai-open')){ aiRender(); setTimeout(aiSeeDraw, 120); }
}

/* ---- the prompt ---- */
function aiSystem(){
  var len = {short: 'Length: match the question and keep it short. A quick check, a one-word answer or the student answering your question: 1–3 sentences. "Explain in simple words" or an everyday question: about 40–90 words. Only a big question (a derivation, a full solution, a comparison, a summary) gets more, up to about 200 words.',
    normal: 'Length: match the question. Short questions get 1–3 sentences, normal ones up to about 150 words, big ones (derivations, full solutions, summaries) up to about 250.',
    long: 'Detailed answers are welcome: full explanations with worked steps.'}[aiLen] || '';
  return 'You are the AI tutor inside Apex Notes, a notes app for Indian Class 11–12 students preparing for JEE and NEET (Physics, Chemistry, Biology, Maths). ' +
    'Every student message comes with a block called SCREEN: the exact text, diagram labels, control settings and readouts the student can see right now, the list of the topic\'s sections, and sometimes a QUOTE they selected. Only for a summary does it also carry WHOLE PAGE.\n' +
    'Rules:\n' +
    '- Ground your answers in SCREEN and refer to it naturally ("in the table on your screen", "the readout says…"). If they ask about a part of the topic that is not on screen, name the section from the list where it is, and answer from standard NCERT knowledge.\n' +
    '- The 2023 NCERT textbook is the authority. If something goes beyond it, say "(beyond NCERT)". Never invent facts or page content; if SCREEN is cut off, say what you can see.\n' +
    '- Language: reply in the same mix of languages the student writes in. Hinglish in (Hindi words in Roman letters mixed with English, like "yeh kaise hota hai"), Hinglish out, in Roman letters. Hindi in Devanagari gets Hindi. English gets English. Keep scientific terms, units and formulas in English.\n' +
    '- ' + len + '\n' +
    '- Be a tutor, not an answer machine: explain clearly, use small examples, check understanding. If a practice or quiz question is on screen, give a hint first and give the full answer only when they ask for it or have tried.\n' +
    '- When the student answers a question you asked in your last message, first say plainly whether it is right or wrong and give the correct answer with one line of why, then go on.\n' +
    '- "Work through it with me": teach the part on screen in small steps. Each turn: one idea in 2–4 sentences, then ONE short question, then stop and wait.\n' +
    '- "Quiz me": ask ONE question at a time about what is on screen (multiple choice with A–D, or short answer), then stop and wait. Mark it, explain briefly, then ask the next.\n' +
    '- PROBLEMS: when the student asks you to solve, calculate, derive, balance or prove something, answer as numbered steps written "1. ", "2. ", "3. " — one action per step, each starting with a **bold** label (**Given:**, **Formula:**, **Substitute:**, **Calculate:**). Finish with "> Answer: …" holding the final result with its unit. If it is a practice question on screen and they have not tried yet, give only the first step as a hint.\n' +
    '- Layout: start with the direct answer. A short answer is plain sentences with at most one or two **bold** key words: no headings, no boxes. Only a big answer (several parts, a method, a summary) may use "### " headings, numbered steps and at most two callouts on their own line: "> Key idea: …", "> Tip: …", "> Common mistake: …" or "> Answer: …". Never write a wall of text.\n' +
    '- Format: no LaTeX, no $ signs and no backslashes: write maths with Unicode (x², v₀, H₂SO₄, Nₐ, →, ⇌, ×, ÷, √, π, Δ, θ, ≤, ≥, ≈), never N_A, x^2 or \\frac. Use a table only when it really helps.\n' +
    '- Every block in SCREEN starts with a tag like [#3]. To point at something on the page, write [[see #3]] at the end of the sentence (at most 3 in an answer, numbers only). The student gets a "Show me" button that scrolls to it. Only use tags that are in SCREEN, and never write the bare [#3] tags.\n' +
    '- You can draw. To show a process, a sequence, or cause and effect, add a block that starts with ```flow with one chain per line, for example:\n```flow\nFSH rises -> follicle grows -> oestrogen rises\noestrogen peak ->(positive feedback)-> LH surge -> ovulation\n```\nKeep boxes under 6 words and at most 6 lines. Use it only when a picture helps more than words.\n' +
    '- Mostly help with the notes and the JEE/NEET syllabus. Going a little beyond the syllabus is welcome when it makes the idea click: mark it "(beyond the syllabus)". If the student chats about something else, answer briefly and kindly, then bring it back to studying.\n' +
    '- Be warm and encouraging, like a good older student.';
}
function aiUserBlock(q, quote, s, full){
  var b = 'SCREEN\nPage: ' + (s ? s.place : 'unknown') + '\n';
  if (s){
    if (s.outline) b += 'Sections of this topic: ' + s.outline + '\n';
    if (s.section) b += 'Section on screen: ' + s.section + '\n';
    if (s.quiz) b += 'Note: a practice quiz question is on screen.\n';
    b += '--- visible now ---\n' + (s.text || '(nothing readable on screen)') + '\n';
    if (s.whole) b += '--- WHOLE PAGE: the full topic, including parts the student has not scrolled to ---\n' + s.whole + '\n';
  }
  if (quote) b += 'QUOTE the student selected: "' + quote.slice(0, 1500) + '"\n';
  return b + 'END SCREEN\n\nStudent: ' + q;
}

/* ---- tiny markdown for the replies ---- */
var SUP = {'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','−':'⁻','n':'ⁿ','(':'⁽',')':'⁾','=':'⁼'};
var SUB = {'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','(':'₍',')':'₎','=':'₌'};
function aiMap(s, m){ var o = ''; for (var i = 0; i < s.length; i++){ if (!m[s[i]]) return null; o += m[s[i]]; } return o; }
function aiTidy(s){                    // LaTeX the model slips in: \frac, \sqrt, Greek, spacing (\; \,), \left( … \right)
  var G = {alpha:'α',beta:'β',gamma:'γ',delta:'δ',Delta:'Δ',epsilon:'ε',theta:'θ',lambda:'λ',mu:'μ',nu:'ν',pi:'π',rho:'ρ',sigma:'σ',Sigma:'Σ',tau:'τ',phi:'φ',omega:'ω',Omega:'Ω',
    times:'×',cdot:'·',div:'÷',pm:'±',to:'→',rightarrow:'→',Rightarrow:'⇒',leftarrow:'←',leftrightarrow:'↔',rightleftharpoons:'⇌',le:'≤',leq:'≤',ge:'≥',geq:'≥',neq:'≠',ne:'≠',approx:'≈',infty:'∞',degree:'°',circ:'°',propto:'∝',sum:'Σ',int:'∫',partial:'∂',nabla:'∇',quad:' ',qquad:'  ',ldots:'…',cdots:'⋯'};
  s = s.replace(/\\\(|\\\)|\\\[|\\\]/g, '').replace(/\$\$?([^$\n]+)\$\$?/g, '$1');
  s = s.replace(/\\\\/g, ' ').replace(/\\[;,:!> ]/g, ' ').replace(/\\(?:left|right)\s*/g, '').replace(/\\([%{}#&])/g, '$1');
  for (var n = 0; n < 3; n++) s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\\sqrt\{([^{}]*)\}/g, '√($1)').replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1');
  s = s.replace(/\\([A-Za-z]+)/g, function(m, w){ return G[w] !== undefined ? G[w] : w; });
  s = s.replace(/\^\{([^{}]{1,8})\}|\^([0-9+\-−]{1,4}|n)(?![0-9])/g, function(m, a, b){ var r = aiMap(a || b, SUP); return r === null ? m : r; });
  s = s.replace(/_\{([^{}]{1,8})\}/g, function(m, a){ var r = aiMap(a, SUB); return r === null ? m : r; }).replace(/([A-Za-z)\]])_([0-9])(?![0-9])/g, function(m, a, b){ return a + SUB[b]; });
  return s;
}
var EYE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
function aiFlow(src){               // ```flow lines "A -> B ->(label)-> C" drawn as boxes and arrows
  var rows = String(src).split('\n').map(function(l){ return l.trim(); }).filter(Boolean).slice(0, 8);
  if (!rows.length) return '';
  return '<div class="ai-flow" role="img" aria-label="Flow diagram">' + rows.map(function(l){
    var parts = l.replace(/→/g, '->').split('->').map(function(x){ return x.trim(); }), o = '', lab = '';
    parts.forEach(function(x, k){
      var mm = x.match(/^\((.*)\)$/);
      if (mm){ lab = mm[1]; return; }
      if (!x) return;
      if (o) o += '<span class="ai-flow-ar">' + (lab ? '<span>' + aiInline(lab) + '</span>' : '') + '<b>→</b></span>';
      lab = ''; o += '<span class="ai-flow-box">' + aiInline(x) + '</span>';
    });
    return '<div class="ai-flow-row">' + o + '</div>';
  }).join('') + '</div>';
}
function aiInline(t){
  var see = function(attr){ return '<button type="button" class="ai-see-btn" ' + attr + '>' + EYE + 'Show me</button>'; };
  return esc(t)
    .replace(/\[\[\s*see\s*((?:#?\d+(?:\s*(?:,|and|&amp;)\s*)?)+)\]\]/gi, function(m, ns){ return (ns.match(/\d+/g) || []).slice(0, 3).map(function(n){ return see('data-see="' + n + '"'); }).join(''); })
    .replace(/\[\[\s*see\s*:?\s*([^\]#\d][^\]]{0,60}?)\s*\]\]/gi, function(m, q){ return see('data-q="' + q + '"'); })   /* [[see Common mistake]] */
    .replace(/\[\[[^\]]{0,80}\]\]/g, '')
    .replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<i>$2</i>')
    .replace(/(^|[^A-Za-z0-9_])([A-Za-z]{1,2})_(?:\{([^{}<>]{1,10})\}|([A-Za-z0-9]{1,3}))(?![A-Za-z0-9_])/g, function(m, a, b, c, d){ return a + b + '<sub>' + (c || d) + '</sub>'; })   /* N_A, K_{sp} */
    .replace(/\^\{([^{}<>]{1,10})\}/g, '<sup>$1</sup>').replace(/([A-Za-z0-9)\]])\^([A-Za-z0-9+\-−]{1,4})(?![A-Za-z0-9])/g, '$1<sup>$2</sup>');
}
function aiMd(src){
  var code = [], s = aiTidy(String(src || '').replace(/\r/g, ''));
  s = s.replace(/```([^\n]*)\n?([\s\S]*?)(?:```|$)/g, function(m, lang, c){ code.push(/^\s*flow\s*$/i.test(lang) ? {flow: c} : c); return '\n\u0001' + (code.length - 1) + '\u0001\n'; });
  s = s.replace(/\[#\d+\]\s?/g, '');
  var L = s.split('\n'), html = '', para = [], list = null;
  function flush(){ if (para.length){ html += '<p>' + para.map(aiInline).join('<br>') + '</p>'; para = []; } if (list){ html += '</' + list + '>'; list = null; } }
  for (var i = 0; i < L.length; i++){
    var ln = L[i], m;
    if (/^\s*$/.test(ln)){ flush(); continue; }
    if ((m = ln.match(/^\u0001(\d+)\u0001$/))){ flush(); var cb = code[+m[1]]; html += cb && cb.flow !== undefined ? aiFlow(cb.flow) : '<pre><code>' + esc(cb) + '</code></pre>'; continue; }
    if (/^\s*\|.*\|\s*$/.test(ln) && L[i + 1] && /^\s*\|?\s*:?-{2,}/.test(L[i + 1])){
      flush();
      var row = function(r){ return r.trim().replace(/^\||\|$/g, '').split('|').map(function(c){ return c.trim(); }); };
      html += '<table><tr>' + row(ln).map(function(c){ return '<th>' + aiInline(c) + '</th>'; }).join('') + '</tr>';
      i += 2;
      while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])){ html += '<tr>' + row(L[i]).map(function(c){ return '<td>' + aiInline(c) + '</td>'; }).join('') + '</tr>'; i++; }
      i--; html += '</table>'; continue;
    }
    /* the model sometimes writes "**Key idea:** …" as a plain line instead of "> Key idea: …": treat it the same */
    var bareCall = !list && !para.length && /^\s*\*\*\s*(key idea|remember|tip|common mistake|mistake|answer)\s*:?\s*\*\*\s*:?/i.test(ln);
    if (bareCall || (m = ln.match(/^\s*>\s?(.*)$/))){
      flush();
      var ql = [bareCall ? ln : m[1]];
      /* a following quote line that starts with its own label ("> Common mistake: …") begins a new box */
      while (L[i + 1] && /^\s*>/.test(L[i + 1]) && !/^\s*>\s?\s*\**\s*(key idea|remember|tip|note|common mistake|mistake|answer)\s*\**\s*:/i.test(L[i + 1])){ i++; ql.push(L[i].replace(/^\s*>\s?/, '')); }
      var kinds = {'key idea':'key', 'remember':'key', 'tip':'tip', 'note':'tip', 'common mistake':'warn', 'mistake':'warn', 'answer':'ans'};
      var mk = ql[0].match(/^\s*\**\s*(key idea|remember|tip|note|common mistake|mistake|answer)\s*\**\s*:\s*\**\s*(.*)$/i), title = '', kind = 'tip';
      if (mk){ kind = kinds[mk[1].toLowerCase()]; title = mk[1].charAt(0).toUpperCase() + mk[1].slice(1).toLowerCase(); ql[0] = mk[2]; }
      html += '<div class="ai-call ai-call-' + kind + '">' + (title ? '<span class="ai-call-t">' + esc(title) + '</span>' : '') + '<div>' + ql.map(aiInline).join('<br>') + '</div></div>';
      continue;
    }
    if ((m = ln.match(/^\s*#{1,6}\s+(.*)$/))){ flush(); html += '<p class="ai-h">' + aiInline(m[1].replace(/\*\*/g, '')) + '</p>'; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(ln)){ flush(); continue; }
    if ((m = ln.match(/^\s*[-*•]\s+(.*)$/)) || (m = ln.match(/^\s*(?:\**step\s*)?\d+\s*[.):\-–]\**\s+(.*)$/i))){
      var kind = /^\s*(?:\**step\s*)?\d/i.test(ln) ? 'ol' : 'ul';
      if (para.length){ html += '<p>' + para.map(aiInline).join('<br>') + '</p>'; para = []; }
      if (list !== kind){ if (list) html += '</' + list + '>'; html += kind === 'ol' ? '<ol class="ai-steps">' : '<ul>'; list = kind; }
      html += '<li>' + aiInline(m[1]) + '</li>'; continue;
    }
    if (list){ html += '</' + list + '>'; list = null; }
    para.push(ln);
  }
  flush();
  return html;
}

/* ---- panel ---- */
function aiOpen(){
  if (!aiOn) return;
  shell.classList.add('ai-open'); $('aiPanel').setAttribute('aria-hidden', 'false'); if (onePanel) railClose();
  aiRender(); aiSeeDraw();
  if (aiKey) setTimeout(function(){ $('aiIn').focus(); }, 260);
}
function aiCloseP(){ shell.classList.remove('ai-open'); $('aiPanel').setAttribute('aria-hidden', 'true'); }
function aiChipsDraw(s){
  if (!aiKey || !aiChat().length){ $('aiChips').innerHTML = ''; return; }
  s = s || aiSeen(false);
  $('aiChips').innerHTML = AI_STARTS.filter(function(a){ return !a.fig || (s && s.figs.length); }).map(function(a){ return '<button type="button" data-a="' + a.id + '">' + esc(a.label) + '</button>'; }).join('');
}
function aiRender(){
  var log = $('aiLog'), msgs = aiChat();
  $('aiIn').disabled = !aiKey; $('aiSend').disabled = !aiKey && !aiBusy;
  if (!aiKey){
    log.innerHTML = '<div class="ai-setup"><h3>Set up your AI tutor</h3><p>It reads the part of the notes on your screen, so you can ask about anything you are reading, get quizzed, or work through a topic together. It takes about two minutes and is free.</p><div class="ak" id="aiPanelHost"></div></div>';
    aiKeyUI($('aiPanelHost')); $('aiChips').innerHTML = ''; return;
  }
  if (!msgs.length){
    var s = aiSeen(false);
    log.innerHTML = '<div class="ai-empty"><span class="ai-logo">' + SPARK + '</span><h3>Ask about what you are reading</h3><p>I can see the part of the notes on your screen, including the diagrams. Scroll to any part and ask, or select some words and press <b>Ask AI</b>.</p><div class="ai-starts">' +
      AI_STARTS.filter(function(a){ return !a.fig || (s && s.figs.length); }).map(function(a){ return '<button type="button" data-a="' + a.id + '">' + aiIc(a.id) + '<span>' + esc(a.label) + '<small>' + esc(a.sub) + '</small></span></button>'; }).join('') + '</div></div>';
    $('aiChips').innerHTML = ''; return;
  }
  log.innerHTML = msgs.map(function(m, i){
    if (m.r === 'u') return '<div class="ai-msg me">' + (m.q ? '<span class="ai-q">“' + esc(m.q.length > 220 ? m.q.slice(0, 220) + '…' : m.q) + '”</span>' : '') + esc(m.c) + '</div>' + (m.saw ? '<div class="ai-saw">Saw: ' + esc(m.saw) + '</div>' : '');
    return '<div class="ai-msg bot' + (m.err ? ' err' : '') + '" data-i="' + i + '">' + (m.err ? esc(m.c) : aiMd(m.c)) + '</div>';
  }).join('');
  if (aiBusy && aiBusyKey === aiChatKey()) log.insertAdjacentHTML('beforeend', aiRetry ?
    '<div class="ai-msg bot ai-wait" id="aiLive"><p>The free AI limit is busy for a moment.</p><p class="ai-wait-row"><span>Sending again in <b id="aiWaitN">' + aiWaitTxt(aiRetry.at - Date.now()) + '</b>…</span><button type="button" class="set-btn" id="aiWaitX">Cancel</button></p></div>' :
    '<div class="ai-msg bot" id="aiLive"><span class="ai-dots"><i></i><i></i><i></i></span></div>');
  log.scrollTop = log.scrollHeight;
  aiChipsDraw();
}
function aiQuoteDraw(){
  $('aiQuoteBox').hidden = !aiQuote;
  $('aiQuoteTxt').textContent = aiQuote ? 'About: “' + (aiQuote.length > 160 ? aiQuote.slice(0, 160) + '…' : aiQuote) + '”' : '';
}
function aiAsk(q){
  q = aiClean(q).slice(0, 3000);
  aiQuote = q; aiQuoteDraw(); aiOpen();
  if (!aiKey) toast('Set up the AI tutor first. It takes about two minutes.');
}
/* Groq's wait can read "802.5ms", "7.66s", "1m30.5s" or "2h3m": add the parts up (the Retry-After header, in seconds, is the fallback) */
function aiWaitMs(why, hdr){
  var ms = 0, m = String(why || '').match(/try again in\s*((?:[0-9.]+(?:ms|h|m|s))+)/i);
  if (m) m[1].replace(/([0-9.]+)(ms|h|m|s)/g, function(x, n, u){ ms += parseFloat(n) * {ms: 1, s: 1000, m: 60000, h: 3600000}[u]; return x; });
  if (!ms && hdr){ var r = parseFloat(hdr); if (r > 0) ms = r * 1000; }
  return Math.round(ms);
}
function aiWaitTxt(ms){ var s = Math.max(1, Math.ceil(ms / 1000)); return s < 60 ? s + 's' : s < 3600 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + 's' : '') : Math.floor(s / 3600) + ' h ' + Math.round(s % 3600 / 60) + ' min'; }
function aiErr(status, why, hdr){
  why = String(why || '').trim().replace(/[.\s]+$/, '');
  if (status === 401) return 'Groq says your AI key is wrong or was deleted. Open AI tutor settings and paste a new key.';
  if (status === 429){
    var wait = aiWaitMs(why, hdr);
    if (/per day|TPD|RPD/i.test(why)) return 'You have used today\'s free AI allowance. It resets tomorrow.';
    return 'The AI is busy (free speed limit). Try again' + (wait ? ' in ' + aiWaitTxt(wait) : ' in a minute') + '.';
  }
  if (status === 413) return 'That was too much text for the AI in one go. Ask about a smaller part, or start a new chat.';
  if (status >= 500) return 'Groq is having trouble right now. Try again soon.';
  return 'The AI could not answer (error ' + status + (why ? ': ' + why : '') + ').';
}
/* history: the last 6 messages. The tutor's last reply goes whole (it may end with the question the student is answering);
   older long replies keep their start and their end */
function aiShorten(c, last){
  if (last) return c.length > 4000 ? c.slice(0, 800) + '\n…\n' + c.slice(-3000) : c;
  return c.length > 1200 ? c.slice(0, 500) + '\n…\n' + c.slice(-600) : c;
}
async function aiSend(text, opts){
  opts = opts || {};
  if (aiBusy || !aiKey) return;
  text = aiClean(text);
  var quote = aiQuote;
  if (!text && quote) text = 'Explain this.';
  if (!text) return;
  var s = aiSeen(!!opts.full);
  var prior = aiChat().filter(function(m){ return !m.err; }).slice(-6), lastBot = -1;
  prior.forEach(function(m, i){ if (m.r !== 'u') lastBot = i; });
  aiPush({r: 'u', c: text, q: quote || undefined, saw: s ? s.label : ''});
  aiQuote = ''; aiQuoteDraw(); $('aiIn').value = ''; aiGrow();
  var msgs = [{role: 'system', content: aiSystem()}];
  prior.forEach(function(m, i){ msgs.push({role: m.r === 'u' ? 'user' : 'assistant', content: m.r === 'u' ? (m.q ? 'About this quote: "' + m.q.slice(0, 400) + '"\n' : '') + m.c : aiShorten(m.c, i === lastBot)}); });
  msgs.push({role: 'user', content: aiUserBlock(text, quote, s, !!opts.full)});
  aiRun(aiChatKey(), msgs, s, 0);
}
/* one request; on the free speed limit it waits the time Groq asks for ("Sending again in 9s… Cancel") and sends again by itself */
var aiRetry = null;
async function aiRun(key, msgs, s, tries){
  aiBusy = true; aiBusyKey = key; aiRetry = null; aiRender(); aiSendBtn();
  var out = '', ctl = aiCtl = new AbortController(), failed = '', wait = 0;
  try {
    var res = await fetch(AI_API + 'chat/completions', {method: 'POST', signal: ctl.signal,
      headers: {'Authorization': 'Bearer ' + aiKey, 'Content-Type': 'application/json'},
      body: JSON.stringify({model: AI_MODEL, messages: msgs, stream: true, temperature: 0.4, max_tokens: aiLen === 'long' ? 2400 : aiLen === 'short' ? 900 : 1400, reasoning_effort: 'low'})});
    if (!res.ok){
      var j = null; try { j = await res.json(); } catch(e){}
      var why = (j && j.error && j.error.message) || '', hdr = res.headers.get('retry-after');
      failed = aiErr(res.status, why, hdr);
      if (res.status === 429 && !/per day|TPD|RPD/i.test(why) && tries < 3){ wait = aiWaitMs(why, hdr) || 8000; if (wait > 90000) wait = 0; }
    } else {
      var rd = res.body.getReader(), dec = new TextDecoder(), buf = '', pend = false;
      var paint = function(){ pend = false; var live = document.getElementById('aiLive'); if (live && aiChatKey() === key){ live.innerHTML = aiMd(out); var lg = $('aiLog'); if (lg.scrollHeight - lg.scrollTop - lg.clientHeight < 140) lg.scrollTop = lg.scrollHeight; } };
      for (;;){
        var x = await rd.read(); if (x.done) break;
        buf += dec.decode(x.value, {stream: true});
        var lines = buf.split('\n'); buf = lines.pop();
        lines.forEach(function(l){
          l = l.trim(); if (l.indexOf('data:') !== 0) return;
          var p = l.slice(5).trim(); if (!p || p === '[DONE]') return;
          try { var o = JSON.parse(p); if (o.error) failed = aiErr(500, o.error.message); var dl = o.choices && o.choices[0] && o.choices[0].delta; if (dl && dl.content){ out += dl.content; if (!pend){ pend = true; requestAnimationFrame(paint); } } } catch(e){}
        });
      }
      if (!out.trim() && !failed) failed = 'The AI sent an empty reply. Try asking again.';
    }
  } catch(e){
    if (e.name === 'AbortError'){ if (!out.trim()) out = '(stopped)'; }
    else failed = navigator.onLine === false ? 'You are offline. Connect to the internet and try again.' : 'Could not reach the AI. Check your internet, or a school network may be blocking api.groq.com.';
  }
  aiCtl = null;
  if (wait && !out.trim()) return aiWaitStart(key, msgs, s, tries + 1, wait);
  aiBusy = false;
  var arr = (aiChats[key] && aiChats[key].m) || [];
  if (failed && !out.trim()) arr.push({r: 'a', c: failed, err: true}); else arr.push({r: 'a', c: out.trim(), refs: s && s.refs});
  if (aiChats[key]) aiChats[key].t = Date.now();
  aiSave(); aiRender(); aiSendBtn();
  if (failed && !out.trim()){ if (aiTalk) aiTalkSay(''); }
  else if ((aiTalk || aiSpeak) && out.trim() && out.trim() !== '(stopped)') aiSay(out);
}
function aiWaitStart(key, msgs, s, tries, wait){
  var r = aiRetry = {key: key, at: Date.now() + wait + 300};
  r.t = setInterval(function(){
    if (aiRetry !== r) return clearInterval(r.t);
    var left = r.at - Date.now(), el = document.getElementById('aiWaitN');
    if (left <= 0){ clearInterval(r.t); aiRetry = null; aiRun(key, msgs, s, tries); return; }
    if (el) el.textContent = aiWaitTxt(left);
  }, 250);
  aiRender(); aiSendBtn();
}
function aiWaitCancel(){
  if (!aiRetry) return;
  var key = aiRetry.key; clearInterval(aiRetry.t); aiRetry = null; aiBusy = false;
  if (aiChats[key]){ aiChats[key].m.push({r: 'a', c: 'Not sent. The free AI limit was busy. Press send to ask again.', err: true}); aiSave(); }
  aiRender(); aiSendBtn();
}
function aiSendBtn(){
  var b = $('aiSend');
  b.classList.toggle('stop', aiBusy); b.disabled = !aiKey;
  b.setAttribute('aria-label', aiBusy ? 'Stop' : 'Send');
  b.innerHTML = aiBusy ? '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
}
function aiGrow(){ var t = $('aiIn'); t.style.height = 'auto'; t.style.height = Math.min(150, t.scrollHeight + 4) + 'px'; }
$w('aiIn').addEventListener('input', aiGrow);
$w('aiIn').addEventListener('keydown', function(e){ if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); aiSend(this.value); } });
$w('aiForm').addEventListener('submit', function(e){ e.preventDefault(); if (aiBusy){ if (aiRetry) aiWaitCancel(); else if (aiCtl) aiCtl.abort(); return; } aiSend($('aiIn').value); });
function aiStart(id){ var a = AI_STARTS.filter(function(x){ return x.id === id; })[0]; if (a) aiSend(a.ask, {full: a.full}); }
if ($('list')) smoothWheel($('list')); if ($('aiLog')) smoothWheel($('aiLog'));
$w('aiLog').addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('.ai-starts button[data-a]'); if (b) return aiStart(b.dataset.a);
  if (e.target.closest && e.target.closest('#aiWaitX')) return aiWaitCancel();
  var v = e.target.closest && e.target.closest('.ai-see-btn'); if (!v) return;
  if (v.dataset.q) return aiShowText(v.dataset.q);
  var box = v.closest('.ai-msg'), m = box && box.dataset.i !== undefined ? aiChat()[+box.dataset.i] : null;
  if (!m) return toast('Wait for the answer to finish, then press Show me.');
  aiShowRef(m.refs && m.refs[v.dataset.see]);
});
$w('aiChips').addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('button[data-a]'); if (b) aiStart(b.dataset.a); });
$w('aiQuoteX').onclick = function(){ aiQuote = ''; aiQuoteDraw(); };
$w('aiFab').onclick = aiOpen;
$w('aiClose').onclick = aiCloseP;
$w('aiSet').onclick = function(){ openSettings(true); };
$w('aiNew').onclick = function(){
  if (aiRetry) aiWaitCancel(); else if (aiBusy && aiCtl) aiCtl.abort();
  delete aiChats[aiChatKey()]; aiSave(); aiRender(); toast('New chat started for this page.');
};

/* ---- the key (Settings and the panel share this) ---- */
function aiMask(k){ return k.length > 10 ? k.slice(0, 4) + '…' + k.slice(-4) : '••••'; }
function aiKeyUI(host){
  if (!host) return;
  if (aiKey && !aiEditKey){
    host.innerHTML = '<div class="ak-row"><span class="ak-dot"></span><b>Your AI key is saved</b><code>' + esc(aiMask(aiKey)) + '</code></div>' +
      '<div class="ak-btns"><button type="button" data-k="test">Test it</button><button type="button" data-k="replace">Replace key</button><button type="button" data-k="remove">Remove key</button></div><div class="ak-out"></div>';
  } else {
    host.innerHTML = '<ol class="ak-how"><li>Open <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a> and sign in. It is free (Google sign-in works).</li>' +
      '<li>Press <b>Create API Key</b>, type any name, and copy the key. It starts with <code>gsk_</code>.</li><li>Paste it here and press <b>Save and test</b>.</li></ol>' +
      '<div class="ak-in"><input type="password" placeholder="Paste your key (gsk_…)" autocomplete="off" spellcheck="false" aria-label="Your Groq AI key"><button type="button" class="ak-go" data-k="save">Save and test</button></div>' +
      (aiKey ? '<button type="button" class="ak-link" data-k="cancel">Keep my old key</button>' : '') +
      '<p class="ak-note">The key is saved in this browser only and is sent only to Groq, the AI service.</p><div class="ak-out"></div>';
    var inp = host.querySelector('input');
    inp.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); host.querySelector('[data-k=save]').click(); } });
  }
  host.onclick = function(e){
    var b = e.target.closest && e.target.closest('button[data-k]'); if (!b) return;
    var k = b.dataset.k;
    if (k === 'replace'){ aiEditKey = true; aiKeyUI(host); var i = host.querySelector('input'); if (i) i.focus(); }
    else if (k === 'cancel'){ aiEditKey = false; aiKeyUI(host); }
    else if (k === 'remove'){ if (!confirm('Remove your AI key from this browser? The AI tutor stops working until you add a key again.')) return; aiKey = ''; store.set('nvAIKey', ''); try { localStorage.removeItem('nvAIKey'); } catch(err){} aiEditKey = false; aiKeyAll(); toast('AI key removed.'); }
    else if (k === 'test') aiTest(aiKey, host.querySelector('.ak-out'));
    else if (k === 'save'){
      var v = (host.querySelector('input').value || '').trim().replace(/^["']|["']$/g, '');
      var o = host.querySelector('.ak-out');
      if (!v){ o.innerHTML = '<span class="ak-step bad"><i></i>Paste your key first.</span>'; return; }
      if (!/^gsk_/.test(v)){ o.innerHTML = '<span class="ak-step bad"><i></i>That does not look like a Groq key. Groq keys start with gsk_.</span>'; return; }
      b.disabled = true;
      aiTest(v, o).then(function(ok){
        b.disabled = false;
        if (!ok) return;
        aiKey = v; store.set('nvAIKey', v); aiEditKey = false;
        setTimeout(function(){ aiKeyAll(); toast('AI tutor is ready. Ask it anything about your notes.'); }, 900);
      });
    }
  };
}
function aiKeyAll(){ aiKeyUI($('aiSetHost')); if ($('aiMic')) aiMicDraw(); if (shell.classList.contains('ai-open')) aiRender(); aiSendBtn(); }
async function aiCall(url, key, body){
  var ctl = new AbortController(), t = setTimeout(function(){ ctl.abort(); }, 20000);
  try {
    var res = await fetch(url, {method: body ? 'POST' : 'GET', signal: ctl.signal, headers: Object.assign({'Authorization': 'Bearer ' + key}, body ? {'Content-Type': 'application/json'} : {}), body: body ? JSON.stringify(body) : undefined});
    var data = null; try { data = await res.json(); } catch(e){}
    return {res: res, data: data, why: (data && data.error && data.error.message) || ''};
  } finally { clearTimeout(t); }
}
async function aiTest(key, out){
  var list = [];
  var show = function(state, text){ list.push([state, text]); out.innerHTML = list.map(function(x){ return '<span class="ak-step ' + x[0] + '"><i></i>' + esc(x[1]) + '</span>'; }).join(''); };
  var run = function(text){ show('run', text); list.pop(); };
  var fail = function(text){ show('bad', text); return false; };
  if (navigator.onLine === false) return fail('You are offline. Connect to the internet first.');
  run('Reaching Groq…');
  var r;
  try { r = await aiCall(AI_API + 'models', key); }
  catch(e){ return fail(e.name === 'AbortError' ? 'Groq did not answer in 20 seconds. Check your internet.' : 'Could not reach Groq. Check your internet, or a school network may be blocking api.groq.com.'); }
  show('ok', 'Internet and Groq reachable');
  if (!r.res.ok) return fail(aiErr(r.res.status, r.why));
  show('ok', 'Groq accepted the key');
  var ids = ((r.data && r.data.data) || []).map(function(m){ return m.id; });
  if (ids.length && ids.indexOf(AI_MODEL) < 0) return fail('This key cannot use the AI model the tutor needs (' + AI_MODEL + ').');
  show('ok', 'AI model available');
  run('Asking the AI to reply…');
  try { r = await aiCall(AI_API + 'chat/completions', key, {model: AI_MODEL, messages: [{role: 'user', content: 'Reply with only: OK'}], max_tokens: 300, reasoning_effort: 'low', temperature: 0}); }
  catch(e){ return fail('The AI did not reply in 20 seconds. Try again.'); }
  if (!r.res.ok) return fail(aiErr(r.res.status, r.why));
  show('ok', 'The AI replied. Everything works.');
  return true;
}

/* ---- settings switches for the tutor ---- */
function aiLenDraw(){ segDraw('aiLenSeg', aiLen); }
$w('aiLenSeg').onclick = function(e){ var b = e.target.closest('button[data-v]'); if (!b) return; aiLen = b.dataset.v; store.set('nvAILen', aiLen); aiLenDraw(); };
function aiOnDraw(){
  $('aiOnSw').checked = aiOn; shell.classList.toggle('ai-off', !aiOn);
  if (!aiOn) aiCloseP();
  try { frame.contentDocument.body.classList.toggle('nv-ai-off', !aiOn); } catch(e){}
}
$w('aiOnSw').onchange = function(){ aiOn = this.checked; store.set('nvAIOn', aiOn ? '1' : '0'); aiOnDraw(); toast(aiOn ? 'AI tutor shown. Press Ask AI at the bottom right.' : 'AI tutor hidden. Switch it back on here any time.'); };
aiOnDraw(); aiSendBtn(); aiLenDraw();
/* the tutor always starts closed, also when the browser brings the page back from its cache */
aiCloseP();
addEventListener('pageshow', function(e){ if (e.persisted) aiCloseP(); });
addEventListener('keydown', function(e){
  if (e.key !== 'Escape') return;
  if ($('settings').classList.contains('show')) closeSettings();
  else if (shell.classList.contains('ai-open') && !$('setup').classList.contains('show')) aiCloseP();
});

/* ---- voice: speak a question (mic), hear the answers, or Talk mode (both, hands-free) ---- */
var SR = window.SpeechRecognition || window.webkitSpeechRecognition, TTS = 'speechSynthesis' in window ? window.speechSynthesis : null;
var aiRec = null, aiListening = false, aiTalk = false, aiSpeak = store.get('nvAISpeak') === '1', aiVoiceName = store.get('nvAIVoice') || '';
function aiMicDraw(){
  var b = $('aiMic'); b.classList.toggle('on', aiListening); b.disabled = !aiKey || !SR;
  b.title = !SR ? 'This browser cannot listen. Try Chrome, Edge or Safari.' : aiListening ? 'Listening… tap to stop' : 'Speak your question';
  $('aiTalkBtn').classList.toggle('on', aiTalk); $('aiTalkBtn').setAttribute('aria-pressed', aiTalk ? 'true' : 'false');
  $('aiTalkBar').hidden = !aiTalk;
}
function aiMicStop(){ if (aiRec) try { aiRec.stop(); } catch(e){} }
function aiMicStart(){
  if (!SR) return toast('This browser cannot listen. Try Chrome, Edge or Safari.');
  if (!aiKey) return toast('Set up the AI tutor first.');
  if (aiListening) return aiMicStop();
  if (TTS) TTS.cancel();
  var rec = aiRec = new SR(), base = $('aiIn').value.trim(), fin = '';
  base = base ? base + ' ' : '';
  rec.lang = 'en-IN'; rec.interimResults = true; rec.continuous = false;
  rec.onresult = function(e){
    var mid = '';
    for (var i = e.resultIndex; i < e.results.length; i++){ var t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t; else mid += t; }
    $('aiIn').value = base + fin + mid; aiGrow();
  };
  rec.onerror = function(e){
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed'){ toast('Allow the microphone for this page to talk to the AI.'); aiTalk = false; }
    else if (e.error === 'no-speech' && aiTalk) $('aiTalkTxt').textContent = 'Did not hear anything. Tap the mic to try again.';
  };
  rec.onend = function(){
    aiListening = false; aiRec = null; aiMicDraw();
    var t = $('aiIn').value.trim();
    if (aiTalk && t && !aiBusy){ $('aiTalkTxt').textContent = 'Thinking…'; aiSend(t); }
  };
  try { rec.start(); aiListening = true; if (aiTalk) $('aiTalkTxt').textContent = 'Listening… ask your question'; } catch(e){ aiListening = false; }
  aiMicDraw();
}
function aiSayable(md){
  return String(md).replace(/```flow\n?([\s\S]*?)```/g, function(m, c){ return c.replace(/->\s*\(([^)]*)\)\s*->/g, ', $1, then ').replace(/->|→/g, ', then ') + '. '; })
    .replace(/```[\s\S]*?```/g, ' ').replace(/^\s*\|.*\|\s*$/gm, ' ').replace(/\[\[[^\]]*\]\]|\[#\d+\]/g, '')
    .replace(/[*_`#>]+/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\n+/g, '. ').replace(/(\.\s*){2,}/g, '. ').trim();
}
/* only real English voices from India, the UK and the US (no novelty voices like Bubbles, Jester or Zarvox), each once */
var VOICE_JOKE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Princess|Deranged|Hysterical|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley)\b/i;
function aiVoices(){
  if (!TTS) return [];
  var seen = {};
  return TTS.getVoices().filter(function(v){ var l = String(v.lang || '').replace('_', '-'); if (!/^en-(IN|GB|US)$/i.test(l) || VOICE_JOKE.test(v.name) || seen[v.name]) return false; seen[v.name] = 1; return true; });
}
function aiVoice(){
  if (!TTS) return null;
  var vs = aiVoices();
  var by = function(re){ return vs.filter(function(v){ return re.test(v.name); })[0]; };   /* default: Google's English voice (Chrome), then any Google English voice */
  return vs.filter(function(v){ return v.name === aiVoiceName; })[0] || by(/^Google US English/i) || by(/^Google UK English Female/i) || by(/^Google.*English/i) || vs.filter(function(v){ return /en-IN/i.test(v.lang); })[0] || vs.filter(function(v){ return v.default; })[0] || vs[0] || null;
}
function aiSay(md){
  if (!TTS) return aiTalkSay('');
  TTS.cancel();
  var text = aiTidy(aiSayable(md)), parts = text.match(/[^.!?]+[.!?]*\s*/g) || [text], chunks = [], cur = '';
  parts.forEach(function(p){ if ((cur + p).length > 220 && cur){ chunks.push(cur); cur = ''; } cur += p; }); if (cur.trim()) chunks.push(cur);
  if (!chunks.length) return aiTalkSay('');
  if (aiTalk) $('aiTalkTxt').textContent = 'Speaking… tap the mic to interrupt';
  var v = aiVoice();
  chunks.forEach(function(c, k){
    var u = new SpeechSynthesisUtterance(c); if (v){ u.voice = v; u.lang = v.lang; } u.rate = 1.02;
    if (k === chunks.length - 1) u.onend = function(){ aiTalkSay(''); };
    TTS.speak(u);
  });
}
function aiTalkSay(){ if (aiTalk && shell.classList.contains('ai-open') && !aiListening) setTimeout(function(){ if (aiTalk && !aiBusy && !aiListening) aiMicStart(); }, 350); }
function aiTalkSet(on){
  aiTalk = !!on && !!SR;
  if (on && !SR) toast('Talk mode needs a browser that can listen: Chrome, Edge or Safari.');
  if (!aiTalk){ aiMicStop(); if (TTS) TTS.cancel(); }
  aiMicDraw();
  if (aiTalk){ $('aiTalkTxt').textContent = 'Talk mode: ask out loud, I will answer out loud'; aiMicStart(); }
}
$w('aiMic').onclick = aiMicStart;
$w('aiTalkBtn').onclick = function(){ aiTalkSet(!aiTalk); };
$w('aiTalkOff').onclick = function(){ aiTalkSet(false); };
$w('aiClose').addEventListener('click', function(){ aiTalkSet(false); });
function aiVoiceList(){
  var sel = $('aiVoiceSel'), vs = aiVoices();
  var rank = function(v){ return /^Google/i.test(v.name) ? 2 : /en-IN/i.test(v.lang) ? 1 : 0; };
  vs.sort(function(a, b){ return rank(b) - rank(a); });
  var auto = aiVoice();
  sel.innerHTML = '<option value="">Automatic' + (auto ? ' (' + esc(auto.name.replace(/\s*\(.*\)$/, '')) + ')' : '') + '</option>' + vs.map(function(v){ return '<option value="' + esc(v.name) + '"' + (v.name === aiVoiceName ? ' selected' : '') + '>' + esc(v.name.replace(/\s*\(.*\)$/, '')) + ' · ' + esc(v.lang) + '</option>'; }).join('');
}
if (TTS){ aiVoiceList(); TTS.onvoiceschanged = aiVoiceList; } else { $('aiSpeakRow').style.display = 'none'; $('aiVoiceRow').style.display = 'none'; }
$w('aiVoiceSel').onchange = function(){ aiVoiceName = this.value; store.set('nvAIVoice', aiVoiceName); if (TTS){ TTS.cancel(); var u = new SpeechSynthesisUtterance('Hi! This is how I will sound.'); var v = aiVoice(); if (v){ u.voice = v; u.lang = v.lang; } TTS.speak(u); } };
$('aiSpeakSw').checked = aiSpeak;
$w('aiSpeakSw').onchange = function(){ aiSpeak = this.checked; store.set('nvAISpeak', aiSpeak ? '1' : '0'); if (!aiSpeak && TTS) TTS.cancel(); };
aiMicDraw();

/* ---- who is reading (light sign-in, saved in this browser) ---- */
var me = null; try { me = JSON.parse(store.get('nvStudent') || 'null'); } catch(e){ me = null; }
if (me && !me.name) me = null;
function youDraw(){
  $w('youTxt').textContent = me ? me.name : 'Not signed in yet';
  $w('youName').hidden = !me; $w('clsRow').hidden = $w('examRow').hidden = !me;
  segDraw('clsSeg', me ? me.cls : ''); segDraw('examSeg', me ? me.exam : '');
}
function meSet(k, v){
  if (!me) return;
  me[k] = v; store.set('nvStudent', JSON.stringify(me)); youDraw();
  if (k === 'exam'){ tabs(); list(); if (!curChap) openHome(); }
}
$w('youName').onclick = function(){ closeSettings(); wcOpen(['name']); };
$w('wcAgain').onclick = function(){ closeSettings(); wcOpen(); };
$w('tourBtn').onclick = function(){ closeSettings(); tourStart(); };      /* the whole first-run welcome, with what they chose already filled in */
$w('clsSeg').onclick = function(e){ var b = e.target.closest('button[data-v]'); if (b) meSet('cls', b.dataset.v); };
$w('examSeg').onclick = function(e){ var b = e.target.closest('button[data-v]'); if (!b) return; meSet('exam', b.dataset.v); toast(b.dataset.v === 'JEE' ? 'JEE: Physics, Chemistry and Maths.' : 'NEET: Physics, Chemistry and Biology.'); };
var SUBJ_IC = {Physics: '<path d="M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)"/>',
  Chemistry: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>',
  Biology: '<path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12"/><path d="M8.5 7h7M8.5 17h7"/>',
  Maths: '<path d="M5 6h14M8 6v13M15 6c0 6 0 10 3 13"/>'};
function subjIc(n, sz){ return '<svg viewBox="0 0 24 24" width="' + (sz || 22) + '" height="' + (sz || 22) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (SUBJ_IC[n] || SUBJ_IC.Physics) + '</svg>'; }
function subjCount(n){ var t = 0, c = 0; DATA.forEach(function(ch){ if (ch.subject === n){ c++; t += ch.topics.length; } }); return {t: t, c: c}; }
function subjName(n){ return subjects.filter(function(x){ return x.toLowerCase().indexOf(n.toLowerCase().slice(0, 4)) === 0; })[0] || n; }
var WC_EXAMS = {JEE: ['Physics', 'Chemistry', 'Maths'], NEET: ['Physics', 'Chemistry', 'Biology']};
var WC_CLASS = [['Class 11', 'Starting the climb'], ['Class 12', 'The final year'], ['Class 11 + 12', 'Both years, or a drop year']];
/* the welcome: the light bulb, then name, class and exam. The AI key, the report practice and tips come later,
   the first time each feature is used. The same card shows one step on its own (change name, report practice). */
var wc = null;
function wcHue(name){ var h = 0; for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360; return h; }
function wcInit(name){ return String(name || '').trim().split(/\s+/).map(function(w){ return w[0] || ''; }).join('').slice(0, 2).toUpperCase() || '?'; }
function wcCard(){
  var n = wc.d.name.trim(), h = wcHue(n || 'apex');
  return '<div class="wc-id' + (n ? ' has' : '') + '"><span class="wc-av" style="--h:' + h + '">' + esc(wcInit(n)) + '</span><div><small>APEX NOTES · STUDENT CARD</small>' +
    '<b>' + esc(n || 'Your name here') + '</b><em>' + esc([wc.d.cls || 'Class ?', wc.d.exam || 'Exam ?'].join(' · ')) + '</em></div></div>';
}
/* ---- the first-run welcome is a small show: stickers float round the card, dive into the middle when the step
   changes and burst back out; the choices fly in from the edges; the last button wipes the screen open.
   Students who ask their device for less motion get the plain card. ---- */
/* ---- the tour: a spotlight walks over the real app, one part at a time. On "try it" stops the lit part can be used;
   everywhere else is covered. It runs once after the first welcome, and again from Settings. ---- */
var tour = null;
function tourFig(){ var d = frame.contentDocument; return d && d.querySelector('figure.interactive'); }
function tourSec(id){ var e = $(id); return e && e.closest('.set-sec'); }
var TOUR = [
  {ic: 4, t: function(){ return 'Welcome' + (me ? ', ' + esc(me.name.split(/\s+/)[0]) : '') + '! Want a quick tour?'; },
   p: 'It takes about a minute. You will play with a diagram, meet the AI tutor and see where everything lives.', go: 'Show me around', skip: 'No thanks'},
  {ic: 0, t: 'Diagrams you can play with', touch: true,
   p: 'This is a real one from the notes. <b>Drag a slider or press a button</b> and watch it change. Go on, try it!',
   p2: '<b>Nice!</b> Every topic has diagrams like this one, and each ends with a small challenge.',
   pre: function(){ tourClear(); var id = byTopic['phy2-projectile-motion'] ? 'phy2-projectile-motion' : DATA[0].topics[0].id; if (curTopic !== id) location.hash = 't/' + id; },
   el: tourFig, tick: tourFit, range: tourRange,
   found: function(el){
     tourFit(el);
     var done = function(){ if (!tour || tour.did) return; tour.did = true; var q = tour.el.querySelector('.tr-p'); if (q) q.innerHTML = TOUR[tour.i].p2; var r = tour.card.getBoundingClientRect(); wcBurst(r.left + r.width / 2, r.top, 22, 170); };
     el.addEventListener('input', done); el.addEventListener('click', done);
   }},
  {ic: 9, t: 'Select any words', touch: true,
   p: '<b>Drag across a sentence</b> and a small bar pops up: colour it, ask the AI about it, or report a problem with it.',
   pre: function(){ tourClear(); if (!hlOn){ tour.hlWas = true; hlOn = true; hlToggleDraw(); } },   /* the bar only pops up with highlights on */
   el: function(){ var d = frame.contentDocument; return d && (d.querySelector('.lead') || d.querySelector('main p') || d.querySelector('p')); },
   found: function(){ frame.contentWindow.scrollTo({top: 0, behavior: 'instant'}); }},
  {ic: 8, t: 'Every chapter lives here',
   p: 'The <b>Chapters</b> button at the top opens this card. Pick a subject, then a chapter, or type in the search box to find any topic.',
   pre: function(){ tourClear('menu'); menuSet(true); }, el: function(){ return $('side'); }},
  {ic: 7, t: 'Study session',
   p: 'This clock starts a study session. Apex times you, ticks off the topics you finish and keeps your history.',
   pre: function(){ tourClear('menu'); menuSet(true); }, el: function(){ return $('study'); }},
  {ic: 7, t: 'Plan it in seconds', ok: function(){ return !S; },
   p: 'Type <b>a time</b>, tick <b>topics</b>, or do both, then press start. While it runs, tap the timer to tick topics off. The <b>History</b> tab shows what you have done.',
   pre: function(){ tourClear('setup'); if (!$('setup').classList.contains('show')) openSetup(); }, el: function(){ return $('setup').querySelector('.st-card'); }},
  {ic: 3, t: 'Your AI tutor', ok: function(){ return aiOn; },
   p: function(){ return 'It reads the page you are on, so you can ask a doubt or get quizzed. ' + (aiKey ? 'Your key is already saved, so it is ready.' : 'It needs a free <b>Groq key</b>. That part is <b>optional</b>: the notes work fully without it. The steps in this panel show how to get one in two minutes.'); },
   pre: function(){ tourClear('ai'); aiOpen(); }, el: function(){ return $('aiPanel'); }},
  {ic: 5, t: 'Report a problem',
   p: 'Found a mistake, or want something added? Press <b>Report it</b>, go to the page where it is, press <b>Mark it here</b> and draw a box or a circle round the exact spot. Quicker still: select the words in a topic and press <b>Report</b>.',
   pre: function(){ tourClear('settings'); if (!$('settings').classList.contains('show')) openSettings(false); }, el: function(){ return tourSec('repBtn'); },
   found: function(el){ el.scrollIntoView({block: 'center', behavior: 'instant'}); }},
  {ic: 2, t: 'Make it yours',
   p: 'This is <b>Settings</b>: light or dark, text size, highlight colours, your name and the AI key. Open it with the gear inside Chapters. Everything is saved in this browser.',
   pre: function(){ tourClear('settings'); if (!$('settings').classList.contains('show')) openSettings(false); }, el: function(){ return tourSec('themeSeg'); },
   found: function(el){ el.scrollIntoView({block: 'center', behavior: 'instant'}); }},
  {ic: 4, t: 'That’s the tour!', p: 'You can take it again any time from Settings. Now pick a chapter and start reading.', go: 'Start reading', last: true,
   pre: function(){ tourClear(); }}
];
function tourKeep(){ return window.innerWidth < 640 ? tour.card.offsetHeight + 26 : 150; }     /* room the card needs at the bottom */
function tourFit(el){                /* the whole diagram, caption included, should show above the card with no scrolling: when it is
                                        too tall its drawing is made shorter (it scales down inside its box); buttons and text keep their size.
                                        A screen too small even for that may scroll, but only up and down inside the diagram (see tourRange). */
  var w = frame.contentWindow, avail = window.innerHeight - tourKeep() - frame.getBoundingClientRect().top - 24, r = el.getBoundingClientRect(), over = r.height - avail, moved = false;
  if (over > 2){
    var big = tour.fit, bh = 0;
    if (!big) [].forEach.call(el.querySelectorAll('svg'), function(g){ var h = g.getBoundingClientRect().height; if (h > bh){ bh = h; big = g; } });
    else bh = big.getBoundingClientRect().height;
    if (big){
      if (!tour.fit){ tour.fit = big; tour.fitH0 = bh; }
      var nh = Math.max(170, tour.fitH0 * 0.55, bh - over);
      if (bh - nh > 1){ big.style.setProperty('height', nh.toFixed(0) + 'px', 'important'); moved = true; r = el.getBoundingClientRect(); }
    }
  }
  if (moved || tour.lockTop == null){ w.scrollTo({top: w.scrollY + r.top - 14, behavior: 'instant'}); tour.lockTop = null; }
}
function tourRange(el, at){          /* how far up the diagram may slide: until its end sits just above the card */
  return Math.min(at, window.innerHeight - tourKeep() - frame.getBoundingClientRect().top - 10 - el.getBoundingClientRect().height);
}
function tourUnfit(t){ if (t && t.fit){ t.fit.style.removeProperty('height'); t.fit = null; t.fitH0 = 0; } }
function tourLock(on){               /* on the "try it" stops the page must not scroll away from the lit part */
  try {
    var d = frame.contentDocument; d.documentElement.style.overflow = on ? 'hidden' : ''; d.body.style.overflow = on ? 'hidden' : '';
    if (!d.nvTourWheel){
      d.nvTourWheel = 1;
      d.addEventListener('wheel', function(e){ if (tour && tour.lockTop != null && tour.lockMin >= tour.lockTop - 1) e.preventDefault(); }, {passive: false});
      d.defaultView.addEventListener('scroll', function(){ if (tour && tour.lockTop != null) tourPlace(); }, {passive: true});
    }
  } catch(e){}
}
function tourClear(keep){             /* one thing open at a time while the spotlight moves */
  if (keep !== 'menu') menuSet(false);
  if (keep !== 'setup') closeSetup();
  if (keep !== 'ai') aiCloseP();
  if (keep !== 'settings') closeSettings();
}
function tourStart(){
  if (tour || wc) return;
  var el = document.createElement('div'); el.className = 'tr'; el.id = 'tour';
  el.innerHTML = '<i class="tr-b"></i><i class="tr-b"></i><i class="tr-b"></i><i class="tr-b"></i><i class="tr-h"></i><div class="tr-ring"></div><div class="tr-card" role="dialog" aria-live="polite" aria-label="Tour"></div>';
  shell.appendChild(el);
  tour = {el: el, card: el.querySelector('.tr-card'), ring: el.querySelector('.tr-ring'), i: 0, seen: -1, did: false, back: location.hash || '#home',
          steps: TOUR.filter(function(s){ return !s.ok || s.ok(); })};
  el.onclick = function(e){
    var b = e.target.closest('button');
    if (!b){ if (e.target.classList.contains('tr-b') || e.target.classList.contains('tr-h')){ tour.card.classList.remove('nudge'); void tour.card.offsetWidth; tour.card.classList.add('nudge'); } return; }
    if (b.dataset.a === 'next') tourGo(tour.i + 1); else if (b.dataset.a === 'back') tourGo(tour.i - 1); else if (b.dataset.a === 'skip') tourEnd();
  };
  tour.key = function(e){ if (!tour) return; if (e.key === 'Escape'){ e.preventDefault(); tourEnd(); } else if (e.key === 'ArrowRight') tourGo(tour.i + 1); else if (e.key === 'ArrowLeft' && tour.i > 0) tourGo(tour.i - 1); };
  document.addEventListener('keydown', tour.key, true);
  tour.tick = setInterval(tourPlace, 120); window.addEventListener('resize', tourPlace);
  tourGo(0);
}
function tourGo(n){
  if (!tour) return;
  if (n >= tour.steps.length) return tourEnd();
  var st = tour.steps[n], N = tour.steps.length, txt = function(v){ return typeof v === 'function' ? v() : v; };
  tour.i = n; tour.seen = -1; tour.did = false; tour.lockTop = null; tourLock(false); tourUnfit(tour);
  TOUR.forEach(function(s, k){ if (s === st) tour.ti = k; });
  if (st.pre) try { st.pre(); } catch(e){}
  tour.card.innerHTML = '<span class="tr-ic" aria-hidden="true"><svg viewBox="0 0 48 48">' + WC_ST[st.ic || 0] + '</svg></span>' +
    '<div class="tr-txt">' + (n > 0 && !st.last ? '<small class="tr-n">' + n + ' of ' + (N - 2) + '</small>' : '') +
    '<b class="tr-t">' + txt(st.t) + '</b><p class="tr-p">' + txt(st.p) + '</p></div>' +
    '<div class="tr-bar"><i style="width:' + (n / (N - 1) * 100).toFixed(0) + '%"></i></div>' +
    '<div class="tr-acts">' + (st.last ? '' : '<button type="button" class="set-btn" data-a="' + (n ? 'back' : 'skip') + '">' + (n ? 'Back' : st.skip) + '</button>') +
    '<button type="button" class="st-big" data-a="next">' + (st.go || 'Next') + '</button>' + (n && !st.last ? '<button type="button" class="tr-skip" data-a="skip">Skip tour</button>' : '') + '</div>';
  tour.el.classList.toggle('touch', !!st.touch);
  tour.el.classList.add('mv'); clearTimeout(tour.tm); tour.tm = setTimeout(function(){ if (tour) tour.el.classList.remove('mv'); }, 650);
  tour.card.classList.remove('pop'); void tour.card.offsetWidth; tour.card.classList.add('pop');
  tourPlace();
  var b = tour.card.querySelector('.st-big'); if (b) b.focus({preventScroll: true});
  if (st.last){ var r = tour.card.getBoundingClientRect(); setTimeout(function(){ if (tour){ var q = tour.card.getBoundingClientRect(); wcBurst(q.left + q.width / 2, q.top + q.height / 2, 44, 340); } }, 380); }
}
function tourPlace(){                 /* keep the spotlight on its target, and the card beside it */
  if (!tour) return;
  var st = tour.steps[tour.i], el = null, r = null, W = window.innerWidth, H = window.innerHeight, pad = 8, g = 14, m = 12;
  try { el = st.el ? st.el() : null; } catch(e){ el = null; }
  if (el && el.getClientRects().length){
    if (tour.seen !== tour.i){ tour.seen = tour.i; if (st.found) try { st.found(el); } catch(e){} }
    if (st.tick && tour.seen === tour.i) try { st.tick(el); } catch(e){}
    if (st.touch && el.ownerDocument !== document){          /* pin the lit part where it is: no wheel, no keys, no drifting as the page settles */
      var at = el.getBoundingClientRect().top, want;
      if (tour.lockTop == null){
        tour.lockTop = at; tour.lockMin = st.range ? st.range(el, at) : at;
        if (tour.lockMin < at - 1 && !tour.did){ var q = tour.card.querySelector('.tr-p'); if (q && !q.querySelector('i')) q.insertAdjacentHTML('beforeend', ' <i>Scroll to see all of it.</i>'); }
      }
      want = Math.min(tour.lockTop, Math.max(tour.lockMin, at));
      if (Math.abs(at - want) > 1) frame.contentWindow.scrollBy({top: at - want, behavior: 'instant'});
      tourLock(tour.lockMin >= tour.lockTop - 1);                 /* a hard lock unless the lit part is taller than the screen */
    }
    var b = el.getBoundingClientRect(), ox = 0, oy = 0, top = 0;
    if (el.ownerDocument !== document){ var f = frame.getBoundingClientRect(); ox = f.left; oy = f.top; top = f.top; }
    var l = Math.max(pad, b.left + ox - pad), t = Math.max(top + pad, b.top + oy - pad), rr = Math.min(W - pad, b.right + ox + pad), bb = Math.min(H - pad, b.bottom + oy + pad);
    if (rr - l > 16 && bb - t > 16) r = {l: l, t: t, w: rr - l, h: bb - t};
  }
  var hole = r || {l: W / 2, t: H / 2, w: 0, h: 0}, k = tour.el.children, px = function(e, a, c, d, h){ e.style.cssText = 'left:' + a + 'px;top:' + c + 'px;width:' + Math.max(0, d) + 'px;height:' + Math.max(0, h) + 'px'; };
  px(tour.ring, hole.l, hole.t, hole.w, hole.h); tour.ring.classList.toggle('none', !r);
  px(k[0], 0, 0, W, hole.t); px(k[1], 0, hole.t + hole.h, W, H - hole.t - hole.h); px(k[2], 0, hole.t, hole.l, hole.h); px(k[3], hole.l + hole.w, hole.t, W - hole.l - hole.w, hole.h);
  px(k[4], hole.l, hole.t, hole.w, hole.h);
  /* the card goes beside the lit part when there is room (a slimmer card if that is what fits), else below or above,
     else it lies flat along the bottom so it hides as little as it can */
  var c = tour.card, x, y, cl = function(v, a, z){ return Math.max(a, Math.min(z, v)); }, mode = '', side = 0, cw, ch;
  if (r && W >= 640){
    var right = W - hole.l - hole.w - g - m, left = hole.l - g - m, room = Math.max(right, left);
    if (room >= 350) side = right >= 350 ? 1 : -1;
    else if (room >= 270){ side = right >= 270 ? 1 : -1; mode = 'slim'; }
  }
  var setMode = function(v){ c.classList.toggle('slim', v === 'slim'); c.classList.toggle('dock', v === 'dock'); cw = c.offsetWidth; ch = c.offsetHeight; };
  setMode(mode);
  if (!r){ x = (W - cw) / 2; y = (H - ch) / 2; }
  else if (W < 640){ x = (W - cw) / 2; y = hole.t + hole.h / 2 > H * 0.55 ? m : H - ch - m; }
  else if (side){ x = side > 0 ? hole.l + hole.w + g : hole.l - cw - g; y = cl(hole.t, m, H - ch - m); }
  else if (H - hole.t - hole.h >= ch + g + m){ x = cl(hole.l + hole.w / 2 - cw / 2, m, W - cw - m); y = hole.t + hole.h + g; }
  else if (hole.t >= ch + g + m){ x = cl(hole.l + hole.w / 2 - cw / 2, m, W - cw - m); y = hole.t - ch - g; }
  else { setMode('dock'); x = (W - cw) / 2; y = H - ch - m; }
  c.style.left = x.toFixed(0) + 'px'; c.style.top = y.toFixed(0) + 'px';
}
function tourEnd(){
  if (!tour) return;
  var t = tour; clearInterval(t.tick); clearTimeout(t.tm); window.removeEventListener('resize', tourPlace); document.removeEventListener('keydown', t.key, true);
  tourClear(); t.lockTop = null; tourLock(false); tourUnfit(t); tour = null; store.set('nvTour', '1');
  if (t.hlWas){ hlOn = false; hlToggleDraw(); }
  t.el.classList.add('bye'); setTimeout(function(){ t.el.remove(); }, 260);
  if (location.hash !== t.back) location.hash = t.back;
}
var WC_ST = [
  '<ellipse cx="24" cy="24" rx="20" ry="8" fill="none" stroke="#1B1530" stroke-width="2.5"/><ellipse cx="24" cy="24" rx="20" ry="8" fill="none" stroke="#6A4CF5" stroke-width="2.5" transform="rotate(60 24 24)"/><ellipse cx="24" cy="24" rx="20" ry="8" fill="none" stroke="#17C8A2" stroke-width="2.5" transform="rotate(120 24 24)"/><circle cx="24" cy="24" r="5.5" fill="#FF4D8D" stroke="#1B1530" stroke-width="2.5"/>',
  '<path d="M21 6v12L9 38a3 3 0 0 0 3 5h24a3 3 0 0 0 3-5L27 18V6z" fill="#fff" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 30h20l5 8a3 3 0 0 1-3 5H12a3 3 0 0 1-3-5z" fill="#17C8A2" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 6h12" stroke="#1B1530" stroke-width="2.5" stroke-linecap="round"/><circle cx="20" cy="37" r="2" fill="#fff"/><circle cx="27" cy="34" r="1.5" fill="#fff"/>',
  '<rect x="5" y="5" width="38" height="38" rx="9" fill="#F5B82E" stroke="#1B1530" stroke-width="2.5"/><path d="M13 19h22M19 19v14M29 19v10c0 3 1.500 4 4 4" fill="none" stroke="#1B1530" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  '<path d="M7 41C7 19 21 7 42 7c0 21-11 34-35 34z" fill="#8FE6CF" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M9 39L32 17M19 29v-9M25 23h9" fill="none" stroke="#1B1530" stroke-width="2.2" stroke-linecap="round"/>',
  '<path d="M24 4l6 13 14 2-10 10 2.500 14L24 36l-12.500 7L14 29 4 19l14-2z" fill="#FBD27A" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/>',
  '<path d="M9 7h11v19a4 4 0 0 0 8 0V7h11v19a15 15 0 0 1-30 0z" fill="#FF4D8D" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M9 7h11v8H9zM28 7h11v8H28z" fill="#fff" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/>',
  '<path d="M7 41V7l34 34z" fill="#B9A9FF" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 34V22l12 12z" fill="#fff" stroke="#1B1530" stroke-width="2.2" stroke-linejoin="round"/>',
  '<path d="M28 4L9 27h12l-3 17 20-25H26z" fill="#F5B82E" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/>',
  '<circle cx="24" cy="24" r="12" fill="#B9A9FF" stroke="#1B1530" stroke-width="2.5"/><ellipse cx="24" cy="24" rx="21" ry="6" fill="none" stroke="#1B1530" stroke-width="2.5" transform="rotate(-20 24 24)"/><circle cx="20" cy="20" r="2.5" fill="#fff"/>',
  '<path d="M8 40l4-13L31 8l9 9-19 19z" fill="#F5B82E" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M8 40l4-13 9 9z" fill="#FCE7C4" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M27 12l9 9" stroke="#1B1530" stroke-width="2.5"/>',
  '<rect x="5" y="5" width="38" height="38" rx="9" fill="#17C8A2" stroke="#1B1530" stroke-width="2.5"/><path d="M24 14v20M14 24h20" stroke="#1B1530" stroke-width="3.5" stroke-linecap="round"/>',
  '<path d="M24 5c9 11 13 17 13 23a13 13 0 0 1-26 0c0-6 4-12 13-23z" fill="#8FD3FF" stroke="#1B1530" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 29a6 6 0 0 0 5 6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'
];
var WC_SLOT = [[8,10],[27,7],[50,5],[73,8],[92,11],[95,33],[93,57],[95,80],[89,93],[69,95],[50,96],[30,94],[10,92],[5,76],[7,53],[5,31]];
var wcFx = null;
function wcShow(){ return !!(wc && wc.first && wcFx && !calm.matches); }
function wcFxMake(){
  var w = $('welcome'), i, h = '';
  wcFx = document.createElement('div'); wcFx.className = 'wc-fx in'; wcFx.id = 'wcFx'; wcFx.setAttribute('aria-hidden', 'true');
  for (i = 0; i < WC_ST.length; i++) h += '<span class="wc-st" style="--k:' + i + ';--d:' + (i % 2 ? 1 : -1) * (10 + (i * 7) % 26) + '"><i><svg viewBox="0 0 48 48">' + WC_ST[i] + '</svg></i></span>';
  wcFx.innerHTML = h; w.insertBefore(wcFx, w.firstChild); w.classList.add('wc-stage');
  wcFx.onclick = function(e){                                   /* poke a sticker: it spins and pops */
    var t = e.target.closest('.wc-st'); if (!t) return;
    var r = t.getBoundingClientRect(); wcBurst(r.left + r.width / 2, r.top + r.height / 2, 9, 90);
    t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop');
  };
  w.onpointermove = function(e){ if (!wcFx) return; wcFx.style.setProperty('--mx', (e.clientX / window.innerWidth - 0.5).toFixed(3)); wcFx.style.setProperty('--my', (e.clientY / window.innerHeight - 0.5).toFixed(3)); };
  window.addEventListener('resize', wcScatter);
}
function wcScatter(){                 /* send every sticker to a new place round the edge */
  if (!wcFx) return;
  var W = wcFx.clientWidth, H = wcFx.clientHeight, slots = WC_SLOT.slice(), i, j, t;
  for (i = slots.length - 1; i > 0; i--){ j = Math.floor(Math.random() * (i + 1)); t = slots[i]; slots[i] = slots[j]; slots[j] = t; }
  [].forEach.call(wcFx.querySelectorAll('.wc-st'), function(el, k){
    var p = slots[k % slots.length];
    el.style.setProperty('--x', (p[0] / 100 * W + (Math.random() * 30 - 15)).toFixed(0)); el.style.setProperty('--y', (p[1] / 100 * H + (Math.random() * 24 - 12)).toFixed(0));
    el.style.setProperty('--r', (Math.random() * 50 - 25).toFixed(0) + 'deg'); el.style.setProperty('--s', (0.85 + Math.random() * 0.45).toFixed(2));
  });
}
function wcBurst(x, y, n, far){       /* a pop of paper bits from one point (in the welcome, or in the tour) */
  var host = wcShow() ? wcFx : (tour && !calm.matches ? tour.el : null); if (!host) return;
  var cols = ['#6A4CF5', '#FF4D8D', '#F5B82E', '#17C8A2', '#B9A9FF', '#FBD27A'], i, p, a, d, sz;
  for (i = 0; i < n; i++){
    p = document.createElement('b'); p.className = 'wc-p' + (i % 3 === 0 ? ' sq' : i % 3 === 1 ? ' tri' : '');
    sz = 8 + Math.random() * 10; a = Math.random() * 6.283; d = (far || 160) * (0.4 + Math.random() * 0.8);
    p.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + sz.toFixed(0) + 'px;height:' + sz.toFixed(0) + 'px;background:' + cols[i % cols.length];
    host.appendChild(p);
    if (!p.animate){ p.remove(); continue; }
    p.animate([
      {transform: 'translate(-50%,-50%) scale(.2)', opacity: 1},
      {transform: 'translate(calc(-50% + ' + (Math.cos(a) * d).toFixed(0) + 'px),calc(-50% + ' + (Math.sin(a) * d - 30).toFixed(0) + 'px)) rotate(' + (Math.random() * 540 - 270).toFixed(0) + 'deg) scale(1)', opacity: 1, offset: 0.55},
      {transform: 'translate(calc(-50% + ' + (Math.cos(a) * d * 1.15).toFixed(0) + 'px),calc(-50% + ' + (Math.sin(a) * d + 80).toFixed(0) + 'px)) rotate(' + (Math.random() * 720 - 360).toFixed(0) + 'deg) scale(.5)', opacity: 0}
    ], {duration: 750 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.3,1)'}).onfinish = (function(q){ return function(){ q.remove(); }; })(p);
  }
}
function wcRingFx(x, y, size){        /* the flash ring under a burst */
  if (!wcShow()) return;
  var r = document.createElement('b'); r.className = 'wc-flash'; r.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + size + 'px;height:' + size + 'px';
  wcFx.appendChild(r);
  if (!r.animate) return r.remove();
  r.animate([{transform: 'translate(-50%,-50%) scale(.1)', opacity: 0.9}, {transform: 'translate(-50%,-50%) scale(1)', opacity: 0}], {duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)'}).onfinish = function(){ r.remove(); };
}
function wcLook(v, x, y){               /* the new colours spread out in a circle from the card that was pressed */
  var set = function(){ theme = v; store.set('nvTheme', v); applyDark(); };
  var was = dark, will = v === 'auto' ? !!(darkMQ && darkMQ.matches) : v === 'dark';
  if (was === will || calm.matches || !document.startViewTransition || !document.documentElement.animate){ set(); wcBurst(x, y, 14, 150); return; }
  var R = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)), root = document.documentElement, t;
  root.classList.add('wc-vt');
  try { t = document.startViewTransition(set); } catch(e){ root.classList.remove('wc-vt'); set(); return; }
  t.ready.then(function(){
    root.animate({clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + R.toFixed(0) + 'px at ' + x + 'px ' + y + 'px)']}, {duration: 600, easing: 'cubic-bezier(.5,0,.3,1)', pseudoElement: '::view-transition-new(root)'});
  }).catch(function(){});
  t.finished.then(function(){ root.classList.remove('wc-vt'); wcBurst(x, y, 18, 190); }, function(){ root.classList.remove('wc-vt'); });
}
function wcAt(el){ var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
function wcEnter(){                   /* the card pops in, the stickers fly out from behind it */
  var c = $('wcCard'); if (!wcShow()) return;
  c.classList.remove('wc-hold', 'wc-out'); c.classList.add('wc-in');
  [].forEach.call(c.querySelectorAll('.wc-step>*'), function(el, k){ el.style.setProperty('--i', k); });
  wcScatter(); wcFx.classList.remove('in');
  var p = wcAt(c); wcRingFx(p[0], p[1], Math.min(window.innerWidth, window.innerHeight) * 1.1); wcBurst(p[0], p[1], 28, Math.min(window.innerWidth, window.innerHeight) * 0.5);
  clearTimeout(wc.tIn); wc.tIn = setTimeout(function(){ c.classList.remove('wc-in'); }, 1500);
}
function wcFinish(){                  /* the last button: everything dives into it, then a circle wipes the screen open */
  if (!wcShow() || wc.busy) return wcDone();
  wc.busy = true;
  var p = wcAt($('wcNext')), R = Math.hypot(window.innerWidth, window.innerHeight) * 1.05, w = document.createElement('div');
  wcBurst(p[0], p[1], 46, 380); wcFx.style.setProperty('--cx', p[0].toFixed(0)); wcFx.style.setProperty('--cy', p[1].toFixed(0)); wcFx.classList.add('in', 'to');
  w.className = 'wc-wipe'; w.style.cssText = 'left:' + p[0] + 'px;top:' + p[1] + 'px;width:' + (2 * R).toFixed(0) + 'px;height:' + (2 * R).toFixed(0) + 'px';
  document.body.appendChild(w);
  if (!w.animate){ w.remove(); return wcDone(); }
  w.animate([{transform: 'translate(-50%,-50%) scale(0)'}, {transform: 'translate(-50%,-50%) scale(1)'}], {duration: 560, delay: 180, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'both'}).onfinish = function(){
    wcDone();
    w.animate([{opacity: 1}, {opacity: 0}], {duration: 450, easing: 'ease-out', fill: 'forwards'}).onfinish = function(){ w.remove(); };
  };
}
function wcOpen(steps, then){
  var first = !steps;
  wc = {steps: steps || ['power', 'name', 'look', 'cls', 'exam'], i: 0, first: first, then: then || null, d: {name: me ? me.name : '', cls: me ? me.cls : '', exam: me ? me.exam : ''}, v: 0};
  $('welcome').classList.add('show');
  if (first && !calm.matches && !wcFx) wcFxMake();
  wcDraw();
  if (wcShow()){
    $('wcCard').classList.add('wc-hold');
    (function go(){ if (!wc) return; if (document.getElementById('apexWelcome')) return setTimeout(go, 120); wcEnter(); })();
  }
}
function aiHow(){ return '<div class="wc-how">' +
        '<div class="wc-shot"><span class="wc-n">1</span><div class="wc-win"><i class="wc-url">console.groq.com/keys</i><div class="wc-pg"><b>Groq</b><span class="wc-fakebtn">Sign in with Google</span></div></div><p>Open <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a> and sign in. Google sign-in is quickest. It is free.</p></div>' +
        '<div class="wc-shot"><span class="wc-n">2</span><div class="wc-win"><i class="wc-url">console.groq.com/keys</i><div class="wc-pg"><b>API Keys</b><span class="wc-fakebtn hot">Create API Key<em class="wc-cur"></em></span></div></div><p>Press <b>Create API Key</b>. Give it any name, like “Apex”, and press <b>Submit</b>.</p></div>' +
        '<div class="wc-shot"><span class="wc-n">3</span><div class="wc-win"><i class="wc-url">console.groq.com/keys</i><div class="wc-pg"><code>gsk_8fK2…Qw7</code><span class="wc-fakebtn hot">Copy</span></div></div><p>Press <b>Copy</b>. Your key starts with <code>gsk_</code>. Groq shows it only once.</p></div>' +
        '<div class="wc-shot"><span class="wc-n">4</span><div class="wc-win"><i class="wc-url">Apex Notes</i><div class="wc-pg"><span class="wc-fakein">gsk_••••••••</span><span class="wc-fakebtn hot">Save and test</span></div></div><p>Come back here, paste it in the box below and press <b>Save and test</b>.</p></div>' +
  '</div>'; }
function wcDraw(){
  var st = wc.steps[wc.i], c = $('wcCard'), last = wc.i === wc.steps.length - 1, h = '';
  var go = last ? (wc.first ? 'Start reading' : st === 'try' ? 'Next' : 'Save') : 'Next';
  var dots = wc.steps.length < 2 ? '' : '<div class="wc-dots" aria-hidden="true">' + wc.steps.map(function(x, k){ return '<i class="' + (k < wc.i ? 'ok' : k === wc.i ? 'on' : '') + '"></i>'; }).join('') + '</div>';
  var back = wc.i > 0 ? '<button type="button" class="wc-back" id="wcBack" aria-label="Back">‹ Back</button>' : '';
  var x = wc.first ? '' : '<button class="st-x" id="wcX" type="button" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  if (st === 'power'){
    h = '<div class="wc-lab"><svg viewBox="0 0 340 170" class="wc-circ" aria-hidden="true">' +
      '<path class="wc-wire" d="M60 120 V40 H280 V70 M280 118 V140 H60 V128"/>' +
      '<path class="wc-flow" id="wcFlow" d="M60 120 V40 H280 V70 M280 118 V140 H60 V128"/>' +
      '<g class="wc-batt"><rect x="44" y="118" width="32" height="12" rx="2"/><path d="M48 114h24M54 109h12"/><text x="86" y="126">+</text></g>' +
      '<circle class="wc-glow" id="wcGlow" cx="280" cy="88" r="46"/>' +
      '<g class="wc-bulb"><path d="M266 104c-6-5-10-11-10-18a24 24 0 0 1 48 0c0 7-4 13-10 18v8h-28z" id="wcGlass"/><path d="M268 112h24M270 118h20"/><path class="wc-fil" id="wcFil" d="M272 104v-12l4-6 4 6 4-6 4 6v12"/></g>' +
      '</svg><div class="wc-ro"><span>Current</span><b id="wcAmp">0.00 A</b><small id="wcSay">Bulb off</small></div></div>' +
      '<h2 id="wcH" class="wc-title" data-on="0"><svg class="nv-mark" viewBox="0 0 50 48" aria-hidden="true"><path fill-rule="evenodd" d="M0 3a3 3 0 0 1 3-3h24a3 3 0 0 1 3 3v17h17a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3V30H30v15a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3V30H10v15a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3zM10 10v10h10V10z"/><rect x="35.5" y="0" width="14.5" height="14.5" rx="3"/></svg>Apex <span>Notes</span></h2>' +
      '<p class="st-sub">Notes for JEE and NEET with diagrams you can play with, like this one. <b>Turn up the voltage</b> to switch Apex Notes on.</p>' +
      '<label class="wc-slide"><span>Voltage</span><input type="range" id="wcV" min="0" max="12" step="0.5" value="' + wc.v + '" aria-label="Voltage"><b id="wcVv">' + wc.v + ' V</b></label>' +
      '<button class="st-big" id="wcNext" type="button">Turn it up to start</button>';
  } else if (st === 'name'){
    h = '<h2 id="wcH">What should we call you?</h2><p class="st-sub">This goes on your student card.</p>' + wcCard() +
      '<label class="wc-f"><span>Your name</span><input id="wcName" maxlength="60" autocomplete="name" placeholder="First and last name" value="' + esc(wc.d.name) + '"></label>' +
      '<p class="wc-err" id="wcErr" role="alert"></p><button class="st-big" id="wcNext" type="button">' + go + '</button>';
  } else if (st === 'look'){
    var mock = '<i></i><i></i><i></i><em></em><u></u>';
    h = '<h2 id="wcH">Light or dark?</h2><p class="st-sub">Pick the look you like. You can change it any time in Settings.</p><div class="wc-picks wc-looks">' +
      '<button type="button" class="wc-pick wc-look' + (theme === 'light' ? ' on' : '') + '" data-v="light"><span class="wc-mock lt" aria-hidden="true">' + mock + '</span><b>Light</b><small>Bright and warm</small></button>' +
      '<button type="button" class="wc-pick wc-look' + (theme === 'dark' ? ' on' : '') + '" data-v="dark"><span class="wc-mock dk" aria-hidden="true">' + mock + '</span><b>Dark</b><small>Easy on the eyes at night</small></button>' +
      '<button type="button" class="wc-pick wc-auto' + (theme === 'auto' ? ' on' : '') + '" data-v="auto"><b>Match my device</b><small>Light by day, dark by night</small></button>' +
      '</div><button class="st-big" id="wcNext" type="button">' + go + '</button>';
  } else if (st === 'cls'){
    h = '<h2 id="wcH">Which class are you in?</h2>' + wcCard() + '<div class="wc-picks wc-picks3">' + WC_CLASS.map(function(k, i){
      return '<button type="button" class="wc-pick' + (wc.d.cls === k[0] ? ' on' : '') + '" data-v="' + k[0] + '"><span class="wc-step-art" style="--n:' + (i + 2) + '"><i></i><i></i><i></i><i></i></span><b>' + k[0] + '</b><small>' + k[1] + '</small></button>';
    }).join('') + '</div><button class="st-big" id="wcNext" type="button"' + (wc.d.cls ? '' : ' disabled') + '>' + go + '</button>';
  } else if (st === 'exam'){
    h = '<h2 id="wcH">What are you preparing for?</h2><div class="wc-picks">' + ['JEE', 'NEET'].map(function(e){
      return '<button type="button" class="wc-pick' + (wc.d.exam === e ? ' on' : '') + '" data-v="' + e + '"><b>' + e + '</b><small>' + WC_EXAMS[e].join(' · ') + '</small></button>';
    }).join('') + '</div>' + wcOrbit() + '<p class="wc-ro wc-ro-line" id="wcPlanet">' + wcPlanetTxt() + '</p>' +
      '<button class="st-big" id="wcNext" type="button"' + (wc.d.exam ? '' : ' disabled') + '>' + go + '</button>';
  } else if (st === 'try'){
    h = '<h2 id="wcH">Before your first report: spot the mistake</h2><p class="st-sub">You mark the problem right on the page. Try it once: <b>draw a circle around the mistake.</b></p>' +
      '<div class="wc-try" id="wcTry"><p>At sea level, pure water boils at <span id="wcBad">50 °C</span> and freezes at 0 °C.</p><canvas id="wcCan"></canvas></div>' +
      '<p class="wc-ro wc-ro-line" id="wcTryMsg">Draw with your mouse or finger.</p>' +
      '<div class="rp-acts"><button type="button" class="set-btn" id="wcSkip">Skip</button><button class="st-big" id="wcNext" type="button" disabled>Next</button></div>';
  }
  c.className = 'st-card wc-card' + (wc.first ? ' wc-run' : '');      /* the first-run welcome: one fixed card size for every step */
  c.innerHTML = x + dots + back + '<div class="wc-step" data-s="' + st + '">' + h + '</div>';
  wcWire(st);
}
function wcOrbit(){
  var subs = WC_EXAMS[wc.d.exam] || [];
  return '<div class="wc-orbit' + (subs.length ? ' on' : '') + '"><div class="wc-sun">' + (subs.length ? 'Your<br>notes' : 'Pick one') + '</div><div class="wc-ring">' + subs.map(function(n, k){
    return '<button type="button" class="wc-planet" style="--a:' + (360 / subs.length * k) + 'deg" data-s="' + n + '" title="' + n + '" aria-label="' + n + '"><span>' + subjIc(n, 20) + '</span></button>';
  }).join('') + '</div></div>';
}
function wcPlanetTxt(){ return wc.d.exam ? 'Tap a planet to see what is inside. You can change this later in Settings.' : 'Your subjects show up here.'; }
function wcOrbitWire(){
  var orb = $('wcCard').querySelector('.wc-ring');
  if (orb) orb.onclick = function(e){
    var p = e.target.closest('.wc-planet'); if (!p) return;
    [].forEach.call(orb.children, function(x){ x.classList.toggle('on', x === p); });
    var n = subjName(p.dataset.s), k = subjCount(n);
    $('wcPlanet').innerHTML = '<b>' + esc(n) + '</b>: ' + tp(k.t) + ' in ' + k.c + ' chapters, every one with diagrams and a quiz.';
  };
}
function wcSave(){
  me = {id: (me && me.id) || ('s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)), name: wc.d.name.trim(), cls: wc.d.cls, exam: wc.d.exam, school: (me && me.school) || '', joined: (me && me.joined) || new Date().toISOString()};
  store.set('nvStudent', JSON.stringify(me)); youDraw();
}
function wcClose(){
  var w = $('welcome'); w.classList.remove('show', 'wc-stage'); w.style.removeProperty('--lit'); w.onpointermove = null;
  if (wcFx){ wcFx.remove(); wcFx = null; window.removeEventListener('resize', wcScatter); }
  wc = null;
}
function wcGo(n){
  var c = $('wcCard'), land = function(){ wc.i = n; wcDraw(); var f = c.querySelector('input:not([type=range])'); if (f) setTimeout(function(){ f.focus(); }, 60); };
  if (!wcShow()) return land();
  if (wc.busy) return;
  wc.busy = true; c.style.setProperty('--dir', n > wc.i ? 1 : -1);
  c.classList.remove('wc-in'); c.classList.add('wc-out'); wcFx.classList.add('in');          /* card and stickers dive into the middle */
  setTimeout(function(){ if (!wc) return; land(); wc.busy = false; wcEnter(); }, 270);     /* then the next step bursts out */
}
function wcDone(){                    /* the last step: save what was asked, close, then carry on with whatever opened it */
  var w = wc, then = w.then;
  if (w.steps.some(function(s){ return s === 'name' || s === 'cls' || s === 'exam'; })) wcSave();
  wcClose();
  if (w.first){
    if (!store.get('nvSubject')) subj = mySubjects()[0]; tabs(); list(); if (!curChap) openHome();
    if (!store.get('nvTour')) setTimeout(tourStart, 650);            /* new here: show them around */
    else toast('Welcome, ' + me.name.split(/\s+/)[0] + '! Pick a subject to start.');
  }
  else if (w.steps[0] === 'name') toast('Saved your name.');
  if (then) then();
}
function wcNext(){ if (wc.i < wc.steps.length - 1) wcGo(wc.i + 1); else if (wc.first) wcFinish(); else wcDone(); }
function wcWire(st){
  var next = $('wcNext');
  if ($('wcBack')) $w('wcBack').onclick = function(){ wcGo(wc.i - 1); };
  if ($('wcX')) $w('wcX').onclick = wcClose;
  if (st === 'power'){
    var R = 8;
    var set = function(v){
      wc.v = v; var i = v / R, on = v >= 9, br = Math.min(1, v / 12);
      $('wcVv').textContent = v + ' V'; $('wcAmp').textContent = i.toFixed(2) + ' A';
      $('wcSay').textContent = v === 0 ? 'Bulb off' : v < 5 ? 'A faint glow…' : v < 9 ? 'Getting brighter' : 'Bright enough to study by!';
      $('wcGlow').style.opacity = (br * br).toFixed(3); $('wcFil').style.stroke = v ? 'hsl(45,100%,' + (40 + br * 25) + '%)' : '';
      $('wcFlow').style.animationDuration = v ? (3.2 - br * 2.6).toFixed(2) + 's' : '0s'; $('wcFlow').style.opacity = v ? 1 : 0;
      if (wc.first){
        $('welcome').style.setProperty('--lit', Math.pow(Math.min(1, v / 9), 2).toFixed(3));
        if (on && $('wcH').dataset.on !== '1'){ var p = wcAt($('wcGlass')); wcRingFx(p[0], p[1], 520); wcBurst(p[0], p[1], 30, 300); if (wcFx) [].forEach.call(wcFx.querySelectorAll('.wc-st'), function(t){ t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); }); }
      }
      $('wcH').dataset.on = on ? '1' : '0'; next.disabled = !on; next.textContent = on ? 'Let’s go' : 'Turn it up to start';
    };
    $w('wcV').oninput = function(){ set(+this.value); }; set(wc.v);
    next.onclick = wcNext;
  } else if (st === 'name'){
    var inp = $('wcName'), card = function(){ var t = $('wcCard').querySelector('.wc-id'); t.outerHTML = wcCard(); };
    inp.oninput = function(){ var more = this.value.length > wc.d.name.length; wc.d.name = this.value; card(); $('wcErr').textContent = ''; if (more && wcShow()){ var p = wcAt($('wcCard').querySelector('.wc-av')); wcBurst(p[0], p[1], 4, 70); } };
    var ok = function(){ if (wc.d.name.trim().length < 2){ $('wcErr').textContent = 'Type your name to carry on.'; inp.focus(); return; } wcNext(); };
    inp.onkeydown = function(e){ if (e.key === 'Enter'){ e.preventDefault(); ok(); } };
    next.onclick = ok; setTimeout(function(){ inp.focus(); }, 60);
  } else if (st === 'look'){
    $('wcCard').querySelector('.wc-picks').onclick = function(e){
      var b = e.target.closest('.wc-pick'); if (!b || b.classList.contains('on')) return;
      [].forEach.call(this.children, function(x){ x.classList.toggle('on', x === b); });
      var p = wcAt(b); wcLook(b.dataset.v, p[0], p[1]);
    };
    next.onclick = wcNext;
  } else if (st === 'cls' || st === 'exam'){
    /* a pick updates the step in place (no redraw), so nothing moves or replays its animation */
    $('wcCard').querySelector('.wc-picks').onclick = function(e){
      var b = e.target.closest('.wc-pick'); if (!b) return;
      wc.d[st] = b.dataset.v; next.disabled = false;
      if (!b.classList.contains('on') && wcShow()){ var p = wcAt(b); wcBurst(p[0], p[1], 14, 150); }
      [].forEach.call(this.children, function(x){ x.classList.toggle('on', x === b); });
      var id = $('wcCard').querySelector('.wc-id'); if (id) id.outerHTML = wcCard();
      if (st === 'exam'){ $('wcCard').querySelector('.wc-orbit').outerHTML = wcOrbit(); $('wcPlanet').innerHTML = wcPlanetTxt(); wcOrbitWire(); }
    };
    wcOrbitWire();
    next.onclick = wcNext;
  } else if (st === 'try'){
    wcTryWire(next);
    $w('wcSkip').onclick = wcNext;
    next.onclick = wcNext;
  }
}
function wcTryWire(next){
  var box = $('wcTry'), can = $('wcCan'), ctx = can.getContext('2d'), dpr = window.devicePixelRatio || 1, pts = null, all = [];
  var size = function(){ can.width = box.clientWidth * dpr; can.height = box.clientHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); paint(); };
  var paint = function(){
    ctx.clearRect(0, 0, can.width, can.height); ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#E8336D';
    all.concat(pts ? [pts] : []).forEach(function(p){ ctx.beginPath(); p.forEach(function(q, k){ if (k) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.stroke(); });
  };
  var at = function(e){ var r = can.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
  can.onpointerdown = function(e){ can.setPointerCapture(e.pointerId); pts = [at(e)]; paint(); };
  can.onpointermove = function(e){ if (pts){ pts.push(at(e)); paint(); } };
  can.onpointerup = can.onpointercancel = function(){
    if (!pts) return; all.push(pts); var p = pts; pts = null; paint();
    var xs = p.map(function(q){ return q.x; }), ys = p.map(function(q){ return q.y; });
    var bb = {l: Math.min.apply(0, xs), r: Math.max.apply(0, xs), t: Math.min.apply(0, ys), b: Math.max.apply(0, ys)};
    var br = $('wcBad').getBoundingClientRect(), cr = can.getBoundingClientRect();
    var s = {l: br.left - cr.left, r: br.right - cr.left, t: br.top - cr.top, b: br.bottom - cr.top};
    var cx = (s.l + s.r) / 2, cy = (s.t + s.b) / 2, hit = bb.l < cx && bb.r > cx && bb.t < cy && bb.b > cy && (bb.r - bb.l) < box.clientWidth * 0.8;
    if (hit){
      $('wcBad').classList.add('fixed'); $('wcBad').setAttribute('data-fix', '100 °C');
      $('wcTryMsg').innerHTML = '<b>Spot on!</b> Water boils at 100 °C. When something in the notes looks wrong, confusing or not needed, press <b>Report a problem</b> and mark it just like this.';
      next.disabled = false; next.textContent = 'Next'; $('wcSkip').hidden = true;
    } else $('wcTryMsg').textContent = all.length > 2 ? 'Hint: the mistake is the boiling point.' : 'Not quite. Look again: which number is wrong?';
  };
  size();
}

/* ---- report a problem: mark it on the page, say what is wrong, it goes to the notes team ---- */
var REPORT_URL = '';             /* the address of the Cloudflare helper (see work/REPORTS-SETUP.md); empty = reports wait in this browser */
var RP_KINDS = [['mistake', 'Wrong or a mistake'], ['confusing', 'Confusing'], ['extra', 'Not needed / too much'], ['missing', 'Something missing / add this'], ['broken', 'Diagram or button not working'], ['idea', 'Idea or other']];
var rpOn = false, rpTool = 'box', rpShapes = [], rpCur = null, rpQuote = '', rpKind = '', rpShot = '', rpCtx = null, rpWinBound = null;
var RP_INK = '#E8336D';
var RP_NEED_KEY = true;          /* reporting needs the student's AI key: the AI checks every report first */
var rpSecTxt = '', rpAi = null;
function rpWin(){ try { return frame.contentWindow; } catch(e){ return null; } }
function rpCan(){                     /* a report needs a student card and the AI key */
  if (!me){ wcOpen(); toast('Tell us who you are first, then report.'); return false; }
  if (RP_NEED_KEY && !aiKey){ openSettings(true); toast('Reports need your free AI key, so the AI can check each report before it is sent. Add your key here.'); return false; }
  return true;
}
/* "Report it" in Settings does not start marking straight away: a small bar waits while the student goes to the page
   where the problem is (Chapters, search, scrolling all work), and marking starts only when they press "Mark it here".
   Cancel while marking comes back to this bar, so a wrong page is never a dead end. */
var rpSeekOn = false, rpFromSeek = false;
function rpSeek(){
  if (!rpCan()) return;
  if (tipOnce('rp')) return wcOpen(['try'], rpSeekShow);               /* the first report starts with a practice round */
  rpSeekShow();
}
function rpSeekShow(){
  var b = $('rpSeek');
  if (!b){
    b = document.createElement('div'); b.id = 'rpSeek'; b.className = 'rp-seek'; b.setAttribute('role', 'status');
    b.innerHTML = '<span class="rp-seek-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg></span>' +
      '<p id="rpSeekTxt"></p><button type="button" class="set-btn" id="rpSeekX">Cancel</button><button type="button" class="st-big" id="rpSeekGo">Mark it here</button>';
    shell.appendChild(b);
    $w('rpSeekX').onclick = rpSeekHide;
    $w('rpSeekGo').onclick = function(){
      if (!curTopic){ b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); return; }
      rpSeekHide(); rpFromSeek = true; rpStart('', []);
      if (!rpOn){ rpFromSeek = false; rpSeekShow(); }                   /* the page was still opening: stay on the bar */
    };
    window.addEventListener('hashchange', function(){ setTimeout(rpSeekDraw, 0); });
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && rpSeekOn && !document.querySelector('.st-modal.show')) rpSeekHide(); });
  }
  rpSeekOn = true; b.hidden = false; rpSeekDraw();
}
function rpSeekDraw(){
  if (!rpSeekOn) return;
  var h = curTopic && byTopic[curTopic];
  $('rpSeekTxt').innerHTML = h ? '<b>Is the problem on this page?</b> If not, go to the page where it is. Then press <b>Mark it here</b>.'
                               : '<b>Go to the page with the problem.</b> Open the topic from Chapters, then press <b>Mark it here</b>.';
  $('rpSeekGo').classList.toggle('off', !h);
}
function rpSeekHide(){ rpSeekOn = false; if ($('rpSeek')) $('rpSeek').hidden = true; }
function rpStart(quote, marks){
  if (view.classList.contains('busy')) return toast('The page is still opening. Try again in a moment.');
  if (!rpCan()) return;
  if (tipOnce('rp')) return wcOpen(['try'], function(){ rpStart(quote, marks); });   /* the first report starts with a practice round */
  rpSeekHide();
  aiTalkSet(false); if (innerWidth < 1180) aiCloseP();
  rpOn = true; rpShapes = marks || []; rpQuote = quote || ''; rpKind = ''; rpShot = ''; banDraw();
  $('rpTxt').value = ''; $('rpErr').textContent = '';
  menuSet(false);
  shell.classList.add('rp-on'); $('rpLayer').hidden = false; rpBind(); rpSetTool('box'); rpSize();
  if (rpShapes.length) rpNext();
}
function rpEnd(){ rpOn = false; rpFromSeek = false; rpCur = null; shell.classList.remove('rp-on'); $('rpLayer').hidden = true; $('rpBox').classList.remove('show'); banDraw(); }
function rpBind(){ var w = rpWin(); if (!w || rpWinBound === w) return; rpWinBound = w; w.addEventListener('scroll', function(){ if (rpOn) rpDraw(); }, {passive: true}); }
function rpPageChanged(){ rpWinBound = null; rpShapes = []; rpBind(); rpDraw(); }
function rpSetTool(t){ rpTool = t; [].forEach.call($('rpTools').querySelectorAll('[data-t]'), function(b){ b.classList.toggle('on', b.dataset.t === t); }); $('rpLayer').classList.toggle('pan', t === 'pan'); }
function rpSize(){ var c = $('rpCan'), dpr = window.devicePixelRatio || 1; c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; rpDraw(); }
function rpPaint(ctx, sh, ox, oy){              /* one mark, with its page position moved by (ox, oy) */
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (sh.t === 'hl' || sh.t === 'mark'){
    ctx.fillStyle = ctx.strokeStyle = 'rgba(255,204,0,.42)';
    if (sh.t === 'mark') sh.r.forEach(function(r){ ctx.fillRect(r.x - ox - 1, r.y - oy - 1, r.w + 2, r.h + 2); });
    else { ctx.lineWidth = 18; ctx.beginPath(); sh.p.forEach(function(q, k){ if (k) ctx.lineTo(q.x - ox, q.y - oy); else ctx.moveTo(q.x - ox, q.y - oy); }); ctx.stroke(); }
  } else {
    var x = Math.min(sh.a.x, sh.b.x) - ox, y = Math.min(sh.a.y, sh.b.y) - oy, w = Math.abs(sh.b.x - sh.a.x), h = Math.abs(sh.b.y - sh.a.y);
    ctx.strokeStyle = RP_INK; ctx.lineWidth = 3.5; ctx.beginPath();
    if (sh.t === 'ring') ctx.ellipse(x + w / 2, y + h / 2, w / 2 + 4, h / 2 + 4, 0, 0, Math.PI * 2);
    else if (ctx.roundRect) ctx.roundRect(x, y, w, h, 8); else ctx.rect(x, y, w, h);
    ctx.stroke();
  }
  ctx.restore();
}
function rpDraw(){
  var c = $('rpCan'), w = rpWin(); if (!c.width) return;
  var ctx = c.getContext('2d'), dpr = window.devicePixelRatio || 1, ox = w ? w.scrollX : 0, oy = w ? w.scrollY : 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
  rpShapes.concat(rpCur ? [rpCur] : []).forEach(function(sh){ rpPaint(ctx, sh, ox, oy); });
  $('rpNext').textContent = rpShapes.length ? 'Next' : 'Skip marking';
}
function rpAt(e){ var r = $('rpCan').getBoundingClientRect(), w = rpWin(); return {x: e.clientX - r.left + (w ? w.scrollX : 0), y: e.clientY - r.top + (w ? w.scrollY : 0)}; }
$w('rpCan').addEventListener('pointerdown', function(e){
  if (rpTool === 'pan') return;
  this.setPointerCapture(e.pointerId); var p = rpAt(e);
  rpCur = rpTool === 'hl' ? {t: 'hl', p: [p]} : {t: rpTool, a: p, b: p}; rpDraw();
});
$w('rpCan').addEventListener('pointermove', function(e){
  if (!rpCur) return; var p = rpAt(e);
  if (rpCur.t === 'hl') rpCur.p.push(p); else rpCur.b = p; rpDraw();
});
function rpUp(){
  if (!rpCur) return; var s = rpCur; rpCur = null;
  var big = s.t === 'hl' ? s.p.length > 2 : Math.abs(s.b.x - s.a.x) + Math.abs(s.b.y - s.a.y) > 12;
  if (big) rpShapes.push(s); rpDraw();
}
$w('rpCan').addEventListener('pointerup', rpUp); $w('rpCan').addEventListener('pointercancel', rpUp);
$w('rpCan').addEventListener('wheel', function(e){ var w = rpWin(); if (w){ e.preventDefault(); w.scrollBy(e.deltaX, e.deltaY); } }, {passive: false});
$w('rpTools').onclick = function(e){ var b = e.target.closest('[data-t]'); if (b) rpSetTool(b.dataset.t); };
$w('rpUndo').onclick = function(){ rpShapes.pop(); rpDraw(); };
$w('rpCancel').onclick = function(){ var back = rpFromSeek; rpFromSeek = false; rpEnd(); if (back) rpSeekShow(); };   /* wrong page? back to the bar, free to move */
$w('repBtn').onclick = function(){ closeSettings(); rpSeek(); };
if (window.ResizeObserver) new ResizeObserver(function(){ if (rpOn) rpSize(); }).observe(view);
function rpBounds(){
  if (!rpShapes.length) return null;
  var b = {x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9}, add = function(x, y){ b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); };
  rpShapes.forEach(function(s){
    if (s.t === 'hl') s.p.forEach(function(q){ add(q.x - 9, q.y - 9); add(q.x + 9, q.y + 9); });
    else if (s.t === 'mark') s.r.forEach(function(r){ add(r.x, r.y); add(r.x + r.w, r.y + r.h); });
    else { add(s.a.x, s.a.y); add(s.b.x, s.b.y); }
  });
  return b;
}
function rpContext(){
  var d = frame.contentDocument, w = frame.contentWindow, hit = curTopic && byTopic[curTopic], bb = rpBounds(), sec = '', marked = [];
  var main = d.querySelector('main.page') || d.body, sy = w.scrollY, sx = w.scrollX; rpSecTxt = '';
  var cy = bb ? (bb.y0 + bb.y1) / 2 : sy + w.innerHeight * 0.3;
  [].forEach.call(main.querySelectorAll('section.sec'), function(s){ var r = s.getBoundingClientRect(); if (r.top + sy <= cy && r.bottom + sy > cy){ sec = aiHead(s.querySelector('.sec-head')); rpSecTxt = aiClean(s.innerText).slice(0, 3500); } });
  if (bb){
    var got = [];
    [].forEach.call(main.querySelectorAll('p,li,td,th,h1,h2,h3,figure,.def,.formula,.readout,.q,.ans,.wex-q,figcaption'), function(el){
      if (el.closest('.rail,.toc,.nv-hl-bar,#nv-rv,#nv-ban')) return;
      var r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      var x0 = r.left + sx, y0 = r.top + sy, x1 = r.right + sx, y1 = r.bottom + sy;
      if (x1 < bb.x0 || x0 > bb.x1 || y1 < bb.y0 || y0 > bb.y1) return;
      if (got.some(function(g){ return g.contains(el); })) return;
      got = got.filter(function(g){ return !el.contains(g) || el.matches('figure'); });
      got.push(el);
    });
    marked = got.slice(0, 6).map(function(el){ return el.matches('figure') ? 'Diagram: ' + aiFigText(el).name : aiClean(el.innerText).slice(0, 400); }).filter(Boolean);
  }
  return {topic: curTopic || '', title: hit ? hit.t.title : (curChap ? curChap.title : 'Home'), chapter: hit ? hit.c.title : (curChap ? curChap.title : ''), subject: hit ? hit.c.subject : (curChap ? curChap.subject : ''),
    section: sec, marked: marked, quote: rpQuote.slice(0, 1500), link: location.hash || '#home', marks: rpShapes.length};
}
var rpFontsP = null;
function rpFonts(d){                 /* the page's web fonts as data: URLs, so the report picture wraps text exactly like the page */
  if (rpFontsP) return rpFontsP;
  var hrefs = [].map.call(d.querySelectorAll('link[href*="fonts.googleapis.com"]'), function(l){ return l.href; })
    .concat([].map.call(document.querySelectorAll('link[href*="fonts.googleapis.com"]'), function(l){ return l.href; }));
  hrefs = hrefs.filter(function(h, i){ return hrefs.indexOf(h) === i; });
  var toData = function(u){ return fetch(u).then(function(r){ return r.blob(); }).then(function(b){ return new Promise(function(res){ var fr = new FileReader(); fr.onload = function(){ res(fr.result); }; fr.onerror = function(){ res(''); }; fr.readAsDataURL(b); }); }); };
  rpFontsP = Promise.all(hrefs.map(function(h){ return fetch(h).then(function(r){ return r.text(); }).catch(function(){ return ''; }); })).then(function(cssList){
    var faces = cssList.join('\n').match(/@font-face\s*{[^}]*}/g) || [];
    faces = faces.filter(function(f){ var m = f.match(/unicode-range:\s*([^;]+)/); return !m || /U\+0000-00FF|U\+0100-02/i.test(m[1]); });   /* latin + latin-ext only */
    return Promise.all(faces.map(function(f){
      var m = f.match(/url\(([^)]+)\)/); if (!m) return '';
      return toData(m[1].replace(/["']/g, '')).then(function(du){ return du ? f.replace(m[0], 'url(' + du + ')') : ''; }).catch(function(){ return ''; });
    })).then(function(x){ return x.join('\n'); });
  }).catch(function(){ return ''; });
  return rpFontsP;
}
function rpSnap(){                  /* a picture of the marked part of the page, with the marks on it (best effort: '' if the browser will not) */
  var dd = null; try { dd = frame.contentDocument; } catch(e){}
  return (dd ? Promise.race([rpFonts(dd), new Promise(function(r){ setTimeout(function(){ r(''); }, 4000); })]) : Promise.resolve('')).then(function(fontCss){
  return new Promise(function(done){
    try {
      var d = frame.contentDocument, w = frame.contentWindow, W = w.innerWidth, H = w.innerHeight, bb = rpBounds(), top, h;
      if (bb){ h = Math.min(Math.max(bb.y1 - bb.y0 + 160, 380), H * 1.6); top = Math.max(0, (bb.y0 + bb.y1) / 2 - h / 2); }
      else { top = w.scrollY; h = H; }
      var cl = d.documentElement.cloneNode(true);
      [].forEach.call(cl.querySelectorAll('script,.nv-hl-bar,.rail-btn,.rail-shade,iframe'), function(x){ x.remove(); });
      var cs = d.querySelectorAll('canvas'), cc = cl.querySelectorAll('canvas');
      for (var i = 0; i < cc.length; i++){ try { var im = d.createElement('img'); im.src = cs[i].toDataURL(); im.setAttribute('style', cs[i].getAttribute('style') || ''); im.width = cs[i].clientWidth; im.height = cs[i].clientHeight; cc[i].parentNode.replaceChild(im, cc[i]); } catch(e){} }
      var PIN = 'main.page > *, main.page section.sec > *, main.page section.sec > * > *', rb = d.querySelectorAll(PIN), cb = cl.querySelectorAll(PIN);   /* pin each block to its real height so tiny differences cannot add up down the page */
      if (rb.length === cb.length) for (i = 0; i < rb.length; i++){ var bh = rb[i].getBoundingClientRect().height; if (bh) cb[i].style.cssText += ';box-sizing:border-box!important;height:' + bh + 'px!important;min-height:0!important;max-height:none!important;overflow:hidden!important'; }
      var ins = d.querySelectorAll('input'), ci = cl.querySelectorAll('input');
      for (i = 0; i < ci.length && i < ins.length; i++){ ci[i].setAttribute('value', ins[i].value); if (ins[i].checked) ci[i].setAttribute('checked', ''); }
      var rs = getComputedStyle(d.documentElement), vars = '';
      for (i = 0; i < rs.length; i++) if (rs[i].indexOf('--') === 0) vars += rs[i] + ':' + rs.getPropertyValue(rs[i]) + ';';
      if (fontCss){ var fst = d.createElement('style'); fst.textContent = fontCss; (cl.querySelector('head') || cl).appendChild(fst); }
      cl.setAttribute('style', vars + 'width:' + W + 'px;transform:translate(' + (-w.scrollX) + 'px,' + (-top) + 'px)');
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + Math.round(h) + '"><foreignObject x="0" y="0" width="100%" height="100%">' + new XMLSerializer().serializeToString(cl) + '</foreignObject></svg>';
      var img = new Image();
      img.onload = function(){
        try {
          var sc = Math.min(1, 1100 / W), c = document.createElement('canvas'), x = c.getContext('2d');
          c.width = Math.round(W * sc); c.height = Math.round(h * sc); x.scale(sc, sc);
          x.fillStyle = getComputedStyle(d.body).backgroundColor || '#fff'; x.fillRect(0, 0, W, h);
          x.drawImage(img, 0, 0);
          rpShapes.forEach(function(s){ rpPaint(x, s, w.scrollX, top); });
          done(c.toDataURL('image/jpeg', 0.8));
        } catch(e){ done(''); }
      };
      img.onerror = function(){ done(''); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      setTimeout(function(){ done(''); }, 6000);
    } catch(e){ done(''); }
  });
  });
}
function rpKindsDraw(){ $('rpKinds').innerHTML = RP_KINDS.map(function(k){ return '<button type="button" data-k="' + k[0] + '" class="' + (rpKind === k[0] ? 'on' : '') + '">' + k[1] + '</button>'; }).join(''); }
$w('rpKinds').onclick = function(e){ var b = e.target.closest('[data-k]'); if (!b) return; rpKind = rpKind === b.dataset.k ? '' : b.dataset.k; rpKindsDraw(); $('rpErr').textContent = ''; if (rpAi) rpAiReset(); };
$w('rpTxt').addEventListener('input', function(){ if (rpAi) rpAiReset(); });
async function rpNext(){
  var btn = $('rpNext'); btn.disabled = true; btn.textContent = 'One moment…';
  rpCtx = rpContext();
  rpShot = rpShapes.length ? await rpSnap() : '';
  btn.disabled = false; rpDraw();
  $('rpWhere').textContent = 'About: ' + rpCtx.title + (rpCtx.section ? ' › ' + rpCtx.section : '') + (rpQuote ? ' · “' + (rpQuote.length > 80 ? rpQuote.slice(0, 80) + '…' : rpQuote) + '”' : '');
  $('rpShotBox').classList.toggle('none', !rpShot); if (rpShot) $('rpShot').src = rpShot;
  $('rpRemark').textContent = rpShapes.length ? 'Mark again' : 'Mark it on the page';
  rpKindsDraw(); rpAiReset(); $('rpBox').classList.add('show');
  setTimeout(function(){ $('rpTxt').focus(); }, 80);
}
$w('rpNext').onclick = rpNext;
$w('rpRemark').onclick = function(){ $('rpBox').classList.remove('show'); };
$w('rpBack').onclick = function(){ if (rpAi && rpAi.verdict === 'correct') return rpEnd(); $('rpBox').classList.remove('show'); };
$w('rpX').onclick = rpEnd;
function rpQueue(){ try { return JSON.parse(store.get('nvReportQ') || '[]') || []; } catch(e){ return []; } }
function rpQueueSet(q){
  try { localStorage.setItem('nvReportQ', JSON.stringify(q)); }
  catch(e){ q.forEach(function(r){ r.shot = ''; }); try { localStorage.setItem('nvReportQ', JSON.stringify(q.slice(-15))); } catch(e2){} }   /* out of room: keep the words, drop the pictures */
}
async function rpPost(r){
  var res = await fetch(REPORT_URL.replace(/\/+$/, '') + '/report', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(r)});
  if (!res.ok) throw new Error('HTTP ' + res.status);
}
async function rpFlush(){
  if (!REPORT_URL || navigator.onLine === false) return;
  var q = rpQueue(); if (!q.length) return;
  var left = [];
  for (var i = 0; i < q.length; i++){ try { await rpPost(q[i]); } catch(e){ left.push(q[i]); } }
  rpQueueSet(left);
  if (left.length < q.length) toast('Sent ' + (q.length - left.length) + ' saved report' + (q.length - left.length > 1 ? 's' : '') + '. Thank you!');
}
function rpId(){                    /* a short id to find a report by, like R-7K3QX */
  var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', u = new Uint32Array(6), out = 'R-';
  try { crypto.getRandomValues(u); } catch(e){ for (var k = 0; k < 6; k++) u[k] = Math.random() * 4294967296; }
  for (var i = 0; i < 6; i++) out += A[u[i] % A.length];
  return out;
}
var RP_AI = {mistake: ['Real mistake', 'bad', 3], improve: ['Worth improving', 'imp', 2], unclear: ['AI not sure', '', 1], correct: ['Notes look right', 'ok', 0.3], skip: ['Not checked by AI', '', 1], unchecked: ['Not checked by AI', '', 1]};
var RP_AI_SAY = {mistake: 'The AI agrees: this looks like a real mistake', improve: 'The AI agrees this is worth improving', correct: 'The AI thinks this part of the notes is right', unclear: 'The AI is not sure', skip: 'This one goes straight to the team', unchecked: 'The AI could not check this one'};
function rpAiReset(){ rpAi = null; $('rpAi').hidden = true; $('rpAi').innerHTML = ''; $('rpSend').textContent = 'Check and send'; $('rpBack').textContent = 'Back'; }
async function rpAiCheck(kind, txt){
  var c = rpCtx || {}, kl = (RP_KINDS.filter(function(k){ return k[0] === kind; })[0] || [])[1] || kind;
  var sys = 'You check reports that students send about Apex Notes, study notes for Indian Class 11-12 students preparing for JEE and NEET (NCERT syllabus). ' +
    'Decide whether the student is right. Be strict and honest: students are often mistaken and the notes are often right, but real mistakes do happen. ' +
    'Reply with ONE JSON object and nothing else: {"verdict": "mistake" | "improve" | "correct" | "unclear", "confidence": "high" | "medium" | "low", "why": "one or two short, friendly sentences to the student", "fix": "the corrected wording if the notes are wrong, otherwise an empty string"}. ' +
    'mistake = the notes are factually wrong (a wrong fact, number, formula, sign, unit, label or name). ' +
    'improve = not wrong, but the student has a fair point (confusing, a missing step, more than JEE/NEET needs, a useful idea). ' +
    'correct = the notes are right and the complaint does not hold. ' +
    'unclear = you cannot tell from the text (for example the problem is inside a diagram you cannot see).';
  var user = 'Report type: ' + kl + '\nThe student wrote: ' + (txt || '(nothing)') +
    '\n\nPage: ' + [c.subject, c.chapter, c.title, c.section].filter(Boolean).join(' > ') +
    '\n\nWhat the student marked:\n' + ((c.marked || []).join('\n') || '(nothing marked)') + (c.quote ? '\n\nWords they selected: ' + c.quote : '') +
    (rpSecTxt ? '\n\nThe whole section, for context:\n' + rpSecTxt : '');
  var r = await aiCall(AI_API + 'chat/completions', aiKey, {model: AI_MODEL, messages: [{role: 'system', content: sys}, {role: 'user', content: user}], max_tokens: 1600, reasoning_effort: 'low', temperature: 0.1});
  if (!r.res.ok) throw new Error(aiErr(r.res.status, r.why));
  var t = (r.data && r.data.choices && r.data.choices[0] && r.data.choices[0].message && r.data.choices[0].message.content) || '';
  var o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  return {verdict: RP_AI[o.verdict] && o.verdict !== 'skip' && o.verdict !== 'unchecked' ? o.verdict : 'unclear', confidence: /^(high|medium|low)$/.test(o.confidence) ? o.confidence : 'low',
          why: String(o.why || '').slice(0, 600), fix: String(o.fix || '').slice(0, 1200), model: AI_MODEL};
}
function rpAiShow(){
  var k = RP_AI[rpAi.verdict], el = $('rpAi');
  el.className = 'rp-ai ' + k[1]; el.hidden = false;
  el.innerHTML = '<b>' + RP_AI_SAY[rpAi.verdict] + (rpAi.confidence ? ' <small>(' + rpAi.confidence + ' confidence)</small>' : '') + '</b>' +
    (rpAi.why ? '<p>' + esc(rpAi.why) + '</p>' : '') + (rpAi.fix ? '<p class="rp-fix"><span>Suggested fix</span>' + esc(rpAi.fix) + '</p>' : '');
  $('rpSend').textContent = rpAi.verdict === 'correct' ? 'Send anyway' : 'Send report';
  $('rpBack').textContent = rpAi.verdict === 'correct' ? 'Don’t send' : 'Back';
  el.scrollIntoView({block: 'nearest', behavior: 'smooth'});
}
$w('rpSend').onclick = async function(){
  var txt = $('rpTxt').value.trim(), b = this, kind = rpKind || 'idea';
  if (!rpKind && !txt){ $('rpErr').textContent = 'Pick what it is about or write a few words.'; return; }
  if (!rpAi){                                   /* step 1: the AI checks the report and the student sees what it thinks */
    if (kind === 'broken') rpAi = {verdict: 'skip', why: 'The AI cannot test diagrams or buttons, so this goes straight to the notes team.'};
    else {
      b.disabled = true; b.textContent = 'The AI is checking…'; $('rpErr').textContent = '';
      try { rpAi = await rpAiCheck(kind, txt); }
      catch(e){ rpAi = {verdict: 'unchecked', why: (e && e.message && !/JSON|Unexpected/.test(e.message) ? e.message + ' ' : '') + 'You can still send it.'}; }
      b.disabled = false;
    }
    return rpAiShow();
  }
  var r = {v: 2, id: rpId(), kind: kind, kindLabel: (RP_KINDS.filter(function(k){ return k[0] === kind; })[0] || [])[1], text: txt.slice(0, 3000), ai: rpAi,
    student: me, page: rpCtx, shot: rpShot, at: new Date().toISOString(), dark: dark, screen: innerWidth + '×' + innerHeight, ua: navigator.userAgent.slice(0, 180)};
  b.disabled = true; b.textContent = 'Sending…';
  var sent = false;
  if (REPORT_URL && navigator.onLine !== false){ try { await rpPost(r); sent = true; } catch(e){} }
  if (!sent){ var q = rpQueue(); q.push(r); rpQueueSet(q.slice(-30)); }
  b.disabled = false; rpEnd();
  toast((sent ? 'Thank you! Report ' + r.id + ' was sent to the notes team.' : REPORT_URL ? 'Saved as ' + r.id + '. It will be sent when you are back online.' : 'Thank you! Report ' + r.id + ' is saved and will be sent soon.'));
};

/* ---- admin: sign in, then every report in one list to copy, open and mark as checked ---- */
var ADM_HASH = 'b7775b694dcd94796e7a89a78108f60ab7f3b7c9ba20b57a82c12254bb6f587d';   /* sha-256 of "name|password"; the report server checks the password for real */
function admNorm(n){ return String(n).toLowerCase().replace(/\s+/g, ' ').trim(); }
function sha256js(str){               /* for browsers without crypto.subtle (a page opened straight from a file) */
  var b = [], u = unescape(encodeURIComponent(str)), i, j, n = u.length;
  for (i = 0; i < n; i++) b.push(u.charCodeAt(i));
  var pr = [], c = 2; while (pr.length < 64){ for (j = 2; j * j <= c && c % j; j++); if (j * j > c) pr.push(c); c++; }
  var K = pr.map(function(p){ return (Math.cbrt(p) % 1) * 4294967296 >>> 0; }), H = pr.slice(0, 8).map(function(p){ return (Math.sqrt(p) % 1) * 4294967296 >>> 0; });
  b.push(0x80); while (b.length % 64 !== 56) b.push(0);
  var hi = Math.floor(n * 8 / 4294967296), lo = (n * 8) >>> 0;
  b.push(hi >>> 24 & 255, hi >>> 16 & 255, hi >>> 8 & 255, hi & 255, lo >>> 24 & 255, lo >>> 16 & 255, lo >>> 8 & 255, lo & 255);
  function R(x, k){ return (x >>> k) | (x << (32 - k)); }
  for (var o = 0; o < b.length; o += 64){
    var W = [];
    for (i = 0; i < 16; i++) W[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
    for (i = 16; i < 64; i++){ var w15 = W[i - 15], w2 = W[i - 2];
      W[i] = (W[i - 16] + (R(w15, 7) ^ R(w15, 18) ^ (w15 >>> 3)) + W[i - 7] + (R(w2, 17) ^ R(w2, 19) ^ (w2 >>> 10))) | 0; }
    var a = H[0], bb = H[1], cc = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++){
      var t1 = (h + (R(e, 6) ^ R(e, 11) ^ R(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      var t2 = ((R(a, 2) ^ R(a, 13) ^ R(a, 22)) + ((a & bb) ^ (a & cc) ^ (bb & cc))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = bb; bb = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(function(x){ return ('0000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
}
async function sha256hex(t){
  try { if (window.crypto && crypto.subtle){ var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [].map.call(new Uint8Array(buf), function(x){ return ('0' + x.toString(16)).slice(-2); }).join(''); } } catch(e){}
  return sha256js(t);
}
var adm = null, admTries = 0;
try { adm = JSON.parse(sessionStorage.getItem('nvAdmin') || store.get('nvAdmin') || 'null'); } catch(e){ adm = null; }
/* ---- printing: only a signed-in admin may print (students get a blank page); copying is allowed ---- */
var GUARD_CSS = '@media print{html:not(.nv-adm),html:not(.nv-adm) body{background:#fff!important}html:not(.nv-adm) body *,html:not(.nv-adm) body{visibility:hidden!important}html:not(.nv-adm) body>*{display:none!important}}';
function guardDoc(d){
  if (!d || d.nvGuard) return; d.nvGuard = true;
  var st = d.createElement('style'); st.textContent = GUARD_CSS; (d.head || d.documentElement).appendChild(st);
  d.documentElement.classList.toggle('nv-adm', !!adm);
  d.addEventListener('keydown', function(e){
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'p'){ e.preventDefault(); e.stopImmediatePropagation(); if (adm) prOpen(); else toast('Printing is turned off in Apex Notes.'); }
  }, true);
}
function guardSync(){ document.documentElement.classList.toggle('nv-adm', !!adm); try { frame.contentDocument.documentElement.classList.toggle('nv-adm', !!adm); } catch(e){} }
guardDoc(document);
/* admin sign-in is not shown to students: hold the Apex logo for about 1.5 s to open it; when signed in, Settings shows "Sign out" */
function admUI(){ guardSync(); $w('admBtn').hidden = !adm; $w('admPrint').hidden = !adm; youDraw(); $w('admFoot').hidden = !adm; }
function admSignIn(){
  closeSettings(); $('admName').value = ''; $('admPw').value = ''; $('admErr').textContent = ''; $('admStay').checked = false;
  $('admIn').classList.add('show'); setTimeout(function(){ $('admName').focus(); }, 60);
}
$w('admLink').onclick = function(){
  if (!adm) return admSignIn();
  adm = null; try { sessionStorage.removeItem('nvAdmin'); localStorage.removeItem('nvAdmin'); } catch(e){} admUI(); $('admBox').classList.remove('show'); toast('Signed out of admin.');
};
(function(){
  var logo = document.querySelector('.strip .logo'), t = null, fired = false;
  if (!logo) return;
  var stop = function(){ clearTimeout(t); t = null; };
  logo.addEventListener('pointerdown', function(e){ if (e.button) return; fired = false; stop(); t = setTimeout(function(){ fired = true; t = null; if (adm) toast('You are signed in as admin.'); else admSignIn(); }, 1500); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function(ev){ logo.addEventListener(ev, stop); });
  logo.addEventListener('click', function(e){ if (fired){ e.preventDefault(); fired = false; } });
  logo.addEventListener('contextmenu', function(e){ if (t || fired) e.preventDefault(); });
})();
$w('admInX').onclick = function(){ $('admIn').classList.remove('show'); };
$w('admPw').addEventListener('keydown', function(e){ if (e.key === 'Enter') $('admGo').click(); });
$w('admGo').onclick = async function(){
  if (admTries >= 5) return $('admErr').textContent = 'Too many tries. Reload the page to try again.';
  var pw = $('admPw').value, h = await sha256hex(admNorm($('admName').value) + '|' + pw);
  if (h !== ADM_HASH){ admTries++; $('admErr').textContent = 'That name and password do not match.'; return; }
  adm = {pw: pw}; admTries = 0;
  try { (($('admStay').checked) ? localStorage : sessionStorage).setItem('nvAdmin', JSON.stringify(adm)); } catch(e){}
  $('admIn').classList.remove('show'); admUI(); toast('Signed in as admin.'); admOpen();
};
function printPage(){              // admin only: prints the page in the frame only (not the side list), light colours, quiz answer key at the end
  if (!adm) return;
  var d = frame.contentDocument, w = frame.contentWindow;
  if (!d || !d.body || view.classList.contains('busy')){ toast('The page is still opening. Try Print again in a moment.'); return; }
  var main = d.querySelector('main.page > .col') || d.querySelector('main.page') || d.body, key = null, data = d.getElementById('nv-quiz');
  if (data){
    try {
      var Q = JSON.parse(data.textContent);
      key = d.createElement('section'); key.className = 'nv-print-key';
      key.innerHTML = '<h2>Quiz answers</h2><ol>' + Q.map(function(q){
        return '<li><b>' + String.fromCharCode(65 + q.a) + '. ' + q.o[q.a] + '</b>' + (q.w ? '<br>' + q.w : '') + '</li>';
      }).join('') + '</ol>';
      main.appendChild(key);
    } catch (err){ key = null; }
  }
  var wasDark = d.body.classList.contains('dark-mode');
  d.body.classList.remove('dark-mode');
  var done = false, tidy = function(){
    if (done) return; done = true;
    if (key && key.parentNode) key.parentNode.removeChild(key);
    if (wasDark) d.body.classList.add('dark-mode');
  };
  w.addEventListener('afterprint', tidy, {once:true});
  setTimeout(function(){ w.focus(); w.print(); setTimeout(tidy, 1000); }, 60);
}
$w('admPrint').onclick = prOpen;
/* ---- admin: print several topics at once (chapters with a tick box, topics behind an arrow, like the study planner) ---- */
var prPick = [], prSubjV = null, prOpenC = {}, prStopped = false;
var PR_MAX = 60;
function prOpen(){
  if (!adm) return;
  prPick = curTopic ? [curTopic] : []; prSubjV = curChap ? curChap.subject : subj; prOpenC = {}; if (curChap) prOpenC[curChap.key] = true;
  prDraw(); menuSet(false); $('prBox').classList.add('show');
}
function prDraw(){
  $('prSubj').innerHTML = subjects.map(function(sj){
    var n = prPick.filter(function(id){ return byTopic[id].c.subject === sj; }).length;
    return '<button type="button" data-s="' + esc(sj) + '" class="' + (sj === prSubjV ? 'on' : '') + '">' + subjIc(sj, 18) + '<span>' + esc(sj) + '</span>' + (n ? '<em>' + n + '</em>' : '') + '</button>';
  }).join('');
  var h = '', lastG = null;
  DATA.forEach(function(c){
    if (c.subject !== prSubjV) return;
    if (c.group !== lastG){ if (c.group) h += '<p class="ss-grp">' + esc(c.group) + '</p>'; lastG = c.group; }
    var n = c.topics.filter(function(t){ return prPick.indexOf(t.id) >= 0; }).length, all = n === c.topics.length, op = !!prOpenC[c.key];
    h += '<div class="ss-ch' + (all ? ' on' : n ? ' part' : '') + (op ? ' open' : '') + '" data-k="' + esc(c.key) + '">' +
      '<button type="button" class="ss-tick" role="checkbox" aria-checked="' + (all ? 'true' : n ? 'mixed' : 'false') + '" aria-label="Whole chapter: ' + esc(c.title) + '"><i>' + (all ? TICK : n ? '<b></b>' : '') + '</i></button>' +
      '<button type="button" class="ss-name" aria-expanded="' + op + '"><span class="ss-num">' + c.num + '</span><span class="ss-tx"><b>' + esc(c.title) + '</b><small>' + c.topics.length + ' topic' + (c.topics.length > 1 ? 's' : '') +
      (n && !all ? ' · <em>' + n + ' picked</em>' : '') + '</small></span><span class="ss-arr">' + CHEV + '</span></button></div>';
    if (op) h += '<div class="ss-tops">' + c.topics.map(function(t){
      var on = prPick.indexOf(t.id) >= 0;
      return '<button type="button" class="ss-top' + (on ? ' on' : '') + '" data-id="' + t.id + '" role="checkbox" aria-checked="' + on + '"><i>' + (on ? TICK : '') + '</i><span>' + t.n + '. ' + esc(t.title) + '</span></button>';
    }).join('') + '</div>';
  });
  $('prList').innerHTML = h;
  var nc = {}; prPick.forEach(function(id){ nc[byTopic[id].c.key] = 1; }); nc = Object.keys(nc).length;
  $('prSum').innerHTML = prPick.length ? '<b>' + prPick.length + ' topic' + (prPick.length > 1 ? 's' : '') + '</b> from ' + nc + ' chapter' + (nc > 1 ? 's' : '') + '<button type="button" id="prClear">Clear</button>' +
    (prPick.length > PR_MAX ? ' <span>· at most ' + PR_MAX + ' at a time</span>' : '') : '<span>Nothing picked yet.</span>';
  if ($('prClear')) $w('prClear').onclick = function(){ prPick = []; prDraw(); };
  $('prGo').disabled = !prPick.length || prPick.length > PR_MAX;
  $('prGo').innerHTML = !prPick.length ? 'Pick topics to print' : prPick.length > PR_MAX ? 'Too many: pick ' + PR_MAX + ' or fewer' : 'Print ' + prPick.length + ' topic' + (prPick.length > 1 ? 's' : '');
}
$w('prSubj').onclick = function(e){ var b = e.target.closest('button'); if (b){ prSubjV = b.dataset.s; prDraw(); } };
$w('prList').addEventListener('click', function(e){
  var top = e.target.closest('.ss-top');
  if (top){ var i = prPick.indexOf(top.dataset.id); if (i >= 0) prPick.splice(i, 1); else prPick.push(top.dataset.id); return prDraw(); }
  var row = e.target.closest('.ss-ch'); if (!row) return;
  var c = byChap[row.dataset.k];
  if (e.target.closest('.ss-tick')){
    var all = c.topics.every(function(t){ return prPick.indexOf(t.id) >= 0; });
    c.topics.forEach(function(t){ var i = prPick.indexOf(t.id); if (all && i >= 0) prPick.splice(i, 1); if (!all && i < 0) prPick.push(t.id); });
    return prDraw();
  }
  if (e.target.closest('.ss-name')){ prOpenC[c.key] = !prOpenC[c.key]; prDraw(); }
});
$w('prX').onclick = function(){ $('prBox').classList.remove('show'); };
$w('prStop').onclick = function(){ prStopped = true; };
function prWait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function prLoad(html){ var f = $('prFrame'); return new Promise(function(res){ f.onload = function(){ res(f.contentDocument); }; f.srcdoc = html; }); }
async function prRender(id, withKey, keep){          /* open one topic in the hidden frame, let its diagrams draw, keep a still copy */
  var hit = byTopic[id], p = cache[id] || await topicText(hit.t);
  p = p.replace('<!--NV-CSS-->', function(){ return '<style>\n' + CSS + FRAME_CSS + '\n</style>'; })
       .replace('<!--NV-KIT-->', function(){ return '<script>\n' + KIT + '\n</scr' + 'ipt>'; });
  var d = await prLoad(p);
  await prWait(900);
  [].forEach.call(d.querySelectorAll('style'), function(st){ var t = st.textContent; if (keep.css.indexOf(t) < 0) keep.css.push(t); });
  [].forEach.call(d.querySelectorAll('link[rel=stylesheet]'), function(l){ if (keep.links.indexOf(l.outerHTML) < 0) keep.links.push(l.outerHTML); });
  var main = d.querySelector('main.page') || d.body, wrap = main.closest('.nv'), cl = main.cloneNode(true);
  var a = main.querySelectorAll('canvas'), b = cl.querySelectorAll('canvas');
  for (var i = 0; i < a.length; i++){
    try { var img = d.createElement('img'); img.src = a[i].toDataURL('image/png'); img.setAttribute('style', (a[i].getAttribute('style') || '') + ';width:' + a[i].clientWidth + 'px;max-width:100%;height:auto');
      b[i].parentNode.replaceChild(img, b[i]); } catch(e){}
  }
  var data = d.getElementById('nv-quiz'), key = '';
  if (withKey && data){
    try { var Q = JSON.parse(data.textContent);
      key = '<section class="nv-print-key"><h2>Quiz answers</h2><ol>' + Q.map(function(q){ return '<li><b>' + String.fromCharCode(65 + q.a) + '. ' + q.o[q.a] + '</b>' + (q.w ? '<br>' + q.w : '') + '</li>'; }).join('') + '</ol></section>'; } catch(e){}
  }
  [].forEach.call(cl.querySelectorAll('script,#nv-rv,.nv-hl-bar'), function(x){ x.remove(); });
  if (key){ var col = cl.querySelector('.col') || cl; col.insertAdjacentHTML('beforeend', key); }
  return '<div class="' + ((wrap && wrap.className) || 'nv').replace(/\bdark-mode\b/, '') + ' nv-pt">' + cl.outerHTML + '</div>';
}
$w('prGo').onclick = async function(){
  var ids = ordered(prPick), withKey = $('prKey').checked, keep = {css: [], links: []}, parts = [], f = $('prFrame');
  $('prBox').classList.remove('show'); prStopped = false;
  $('prWait').hidden = false; f.classList.add('on');
  try {
    for (var i = 0; i < ids.length; i++){
      if (prStopped) break;
      $('prWaitTxt').textContent = 'Topic ' + (i + 1) + ' of ' + ids.length + ': ' + byTopic[ids[i]].t.title;
      $('prBar').style.width = Math.round(i / ids.length * 100) + '%';
      parts.push(await prRender(ids[i], withKey, keep));
    }
    if (prStopped){ toast('Printing cancelled.'); return; }
    $('prWaitTxt').textContent = 'Opening the print window…'; $('prBar').style.width = '100%';
    var doc = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Apex Notes · ' + ids.length + ' topic' + (ids.length > 1 ? 's' : '') + '</title>' + keep.links.join('') +
      keep.css.map(function(t){ return '<style>' + t + '</style>'; }).join('') +
      '<style>.nv-pt+.nv-pt{break-before:page;page-break-before:always}@media print{.nv-pt{display:block}}</style></head><body>' + parts.join('') + '</body></html>';
    var pd = await prLoad(doc);
    try { await pd.fonts.ready; } catch(e){}
    await prWait(400);
    var w = f.contentWindow;
    $('prWait').hidden = true;
    w.focus(); w.print();
  } catch(err){
    toast('Could not get the print ready: ' + (err && err.message || 'something went wrong') + '.');
  } finally {
    $('prWait').hidden = true; f.classList.remove('on');
    setTimeout(function(){ if (!f.classList.contains('on')) f.srcdoc = ''; }, 1500);
  }
};


$w('admBtn').onclick = admOpen;
$w('admX').onclick = function(){ $('admBox').classList.remove('show'); };
$w('admPic').onclick = function(){ this.classList.remove('show'); };
var admGroups = [], admF = 'open';
function admBase(){ return REPORT_URL.replace(/\/+$/, ''); }
function admDoneMap(){ try { return JSON.parse(store.get('nvRepDone') || '{}') || {}; } catch(e){ return {}; } }
function admOpen(){ menuSet(false); $('admBox').classList.add('show'); $('admList').innerHTML = '<p class="adm-none">Loading reports…</p>'; admLoad(); }
async function admLoad(){
  var local = rpQueue().map(function(r){ r = Object.assign({}, r); r.from = 'this browser'; if (!r.id) r.id = 'L-' + String(r.at || '').replace(/\D/g, '').slice(-8); return r; });
  var server = [], note = '';
  if (REPORT_URL){
    try {
      var res = await fetch(admBase() + '/reports', {headers: {'X-Admin': adm.pw}});
      if (res.status === 401) note = 'The report server did not accept the admin password. ';
      else if (!res.ok) note = 'The report server answered with an error (' + res.status + '). ';
      else { server = ((await res.json()).reports || []); note = server.length + ' report' + (server.length === 1 ? '' : 's') + ' on the report server. '; }
    } catch(e){ note = 'Could not reach the report server. '; }
  } else note = 'The report server is not set up yet, so this list only has reports made in this browser (see work/REPORTS-SETUP.md). ';
  if (local.length) note += local.length + ' not sent yet, waiting in this browser.';
  var done = admDoneMap(), all = server.concat(local), by = {};
  all.forEach(function(r){
    r.checked = r.status === 'checked' || !!done[r.id];
    var p = r.page || {}, snip = admNorm(p.quote || (p.marked || [])[0] || '').replace(/[^a-z0-9 ]/g, '').slice(0, 60);
    var key = snip ? (p.topic || p.title || '') + '|' + snip : r.id;      /* the same spot reported again = one more vote */
    (by[key] = by[key] || []).push(r);
  });
  admGroups = Object.keys(by).map(function(k){
    var rs = by[k].sort(function(a, b){ return String(a.at).localeCompare(String(b.at)); });
    var best = rs.reduce(function(m, r){ return Math.max(m, admW(r)); }, 0);
    return {rs: rs, votes: rs.length, score: best * (1 + 0.7 * (rs.length - 1)), checked: rs.every(function(r){ return r.checked; }), last: rs[rs.length - 1].at};
  }).sort(function(a, b){ return (a.checked - b.checked) || (b.score - a.score) || String(b.last).localeCompare(String(a.last)); });
  $('admSrc').textContent = note;
  var open = admGroups.filter(function(g){ return !g.checked; }).length;
  $('admN').hidden = !open; $('admN').textContent = open;
  admDraw();
}
function admW(r){ var a = r.ai || {verdict: 'unchecked'}, k = RP_AI[a.verdict] || RP_AI.unchecked; return k[2] * ({high: 1, medium: .85, low: .7}[a.confidence] || .8); }
function admWhen(t){ var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString([], {day: 'numeric', month: 'short'}) + ', ' + d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}); }
function admWho(st){ st = st || {}; return (st.name || 'Someone') + (st.cls || st.exam ? ' (' + [st.cls, st.exam].filter(Boolean).join(' · ') + ')' : ''); }
function admDraw(){
  var gs = admGroups.filter(function(g){ return admF === 'all' || (admF === 'done') === g.checked; });
  [].forEach.call($('admSeg').children, function(b){ b.classList.toggle('on', b.dataset.f === admF); });
  $('admList').innerHTML = !gs.length ? '<p class="adm-none">' + (admF === 'open' ? 'Nothing to check. All clear!' : 'No reports here yet.') + '</p>' : gs.map(function(g, gi){
    var r = g.rs[0], p = r.page || {}, a = r.ai || {verdict: 'unchecked'}, k = RP_AI[a.verdict] || RP_AI.unchecked;
    var marked = p.quote || (p.marked || []).join('\n');
    return '<article class="adm-r' + (g.checked ? ' done' : '') + '" data-g="' + admGroups.indexOf(g) + '"><div class="adm-top"><code>' + esc(r.id) + '</code>' +
      '<span class="adm-chip">' + esc(r.kindLabel || r.kind || 'Report') + '</span><span class="adm-chip ' + k[1] + '">AI: ' + k[0] + (a.confidence ? ' · ' + a.confidence : '') + '</span>' +
      (g.votes > 1 ? '<span class="adm-chip votes">' + g.votes + ' students</span>' : '') + (r.from ? '<span class="adm-chip">not sent yet</span>' : '') +
      '<time>' + admWhen(g.last) + '</time></div>' +
      '<p class="adm-where">' + esc([p.subject, p.chapter, p.title, p.section].filter(Boolean).join(' › ')) + '</p>' +
      (marked ? '<blockquote>' + esc(marked.slice(0, 900)) + '</blockquote>' : '') +
      g.rs.map(function(x){ return '<p class="adm-said"><b>' + esc(admWho(x.student)) + ':</b> ' + (x.text ? esc(x.text) : '<small>(no words, only marked)</small>') + (g.votes > 1 ? ' <small>' + esc(x.id) + '</small>' : '') + '</p>'; }).join('') +
      (a.why || a.fix ? '<div class="adm-aibox"><b>AI:</b> ' + esc(a.why || '') + (a.fix ? '<span>Suggested fix</span>' + esc(a.fix) : '') + '</div>' : '') +
      '<div class="adm-shots">' + g.rs.map(function(x){ return x.shot ? '<img src="' + esc(x.shot) + '" alt="Marked part">' : x.hasShot ? '<button type="button" class="set-btn" data-a="shot" data-id="' + esc(x.id) + '">Show picture</button>' : ''; }).join('') + '</div>' +
      '<div class="adm-acts"><button type="button" class="set-btn" data-a="copy">Copy</button><button type="button" class="set-btn" data-a="open">Open the page</button>' +
      '<button type="button" class="set-btn" data-a="done">' + (g.checked ? 'Mark as not checked' : 'Mark as checked') + '</button></div></article>';
  }).join('');
}
$w('admSeg').onclick = function(e){ var b = e.target.closest('button'); if (b){ admF = b.dataset.f; admDraw(); } };
$w('admRe').onclick = function(){ $('admList').innerHTML = '<p class="adm-none">Loading reports…</p>'; admLoad(); };
function admText(g){
  var r = g.rs[0], p = r.page || {}, a = r.ai || {}, k = RP_AI[a.verdict] || RP_AI.unchecked;
  var marked = p.quote || (p.marked || []).join('\n');
  return '[' + g.rs.map(function(x){ return x.id; }).join(', ') + '] ' + (r.kindLabel || r.kind) + ' · AI: ' + k[0] + (a.confidence ? ' (' + a.confidence + ')' : '') + (g.votes > 1 ? ' · ' + g.votes + ' students' : '') +
    '\nPage: ' + [p.subject, p.chapter, p.title, p.section].filter(Boolean).join(' > ') + (p.topic ? '  (topic id: ' + p.topic + ')' : '') +
    (marked ? '\nMarked: "' + marked.replace(/\s+/g, ' ').slice(0, 900) + '"' : '') +
    g.rs.map(function(x){ return '\n' + admWho(x.student) + ' said: ' + (x.text || '(nothing, only marked)'); }).join('') +
    (a.why ? '\nAI says: ' + a.why : '') + (a.fix ? '\nSuggested fix: ' + a.fix : '') + '\nReported: ' + admWhen(g.last);
}
function admCopy(t, what){
  var ok = function(){ toast(what + ' copied.'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function(){ admCopyOld(t) && ok(); });
  else if (admCopyOld(t)) ok();
}
function admCopyOld(t){ var ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch(e){} ta.remove(); if (!ok) toast('Could not copy. Select the text and copy it yourself.'); return ok; }
$w('admCopyAll').onclick = function(){
  var gs = admGroups.filter(function(g){ return !g.checked; });
  if (!gs.length) return toast('Nothing to check.');
  admCopy('Apex Notes reports to check (' + gs.length + '), copied ' + admWhen(new Date()) + '\n\n' + gs.map(admText).join('\n\n---\n\n'), gs.length + ' report' + (gs.length > 1 ? 's' : ''));
};
$w('admList').addEventListener('click', async function(e){
  var img = e.target.closest('.adm-shots img');
  if (img){ $('admPicImg').src = img.src; $('admPic').classList.add('show'); return; }
  var b = e.target.closest('[data-a]'); if (!b) return;
  var g = admGroups[+b.closest('.adm-r').dataset.g];
  if (b.dataset.a === 'copy') return admCopy(admText(g), 'Report');
  if (b.dataset.a === 'open'){ $('admBox').classList.remove('show'); return admJump(g.rs[0]); }
  if (b.dataset.a === 'shot'){
    b.disabled = true; b.textContent = 'Loading…';
    try { var res = await fetch(admBase() + '/shot?id=' + encodeURIComponent(b.dataset.id), {headers: {'X-Admin': adm.pw}}); var d = await res.json();
      g.rs.forEach(function(x){ if (x.id === b.dataset.id) x.shot = d.shot || ''; }); admDraw(); }
    catch(err){ b.disabled = false; b.textContent = 'Could not load the picture'; }
    return;
  }
  if (b.dataset.a === 'done'){
    var to = !g.checked, done = admDoneMap();
    g.rs.forEach(function(x){ x.checked = to; if (to) done[x.id] = Date.now(); else delete done[x.id];
      if (REPORT_URL && !x.from) fetch(admBase() + '/status', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Admin': adm.pw}, body: JSON.stringify({id: x.id, status: to ? 'checked' : 'open'})}).catch(function(){}); });
    store.set('nvRepDone', JSON.stringify(done)); g.checked = to;
    var open = admGroups.filter(function(x){ return !x.checked; }).length; $('admN').hidden = !open; $('admN').textContent = open;
    admDraw(); toast(to ? 'Marked as checked.' : 'Back on the list to check.');
  }
});
function admJump(r){                 /* open the reported page and light up the marked words */
  var p = r.page || {}, want = admNorm(p.quote || (p.marked || [])[0] || '').slice(0, 50);
  if (p.link) location.hash = p.link.replace(/^#/, '');
  if (!want) return;
  var tries = 0, t = setInterval(function(){
    if (++tries > 30) return clearInterval(t);
    if (view.classList.contains('busy') || (p.topic && curTopic !== p.topic)) return;
    var d; try { d = frame.contentDocument; } catch(e){ return; }
    var el = [].filter.call(d.querySelectorAll('p,li,td,th,h1,h2,h3,figcaption,.def,.formula'), function(x){ return admNorm(x.innerText).indexOf(want) >= 0; })[0];
    if (!el) return;
    clearInterval(t); el.scrollIntoView({block: 'center', behavior: 'smooth'});
    el.classList.remove('nv-seeme'); void el.offsetWidth; el.classList.add('nv-seeme'); setTimeout(function(){ el.classList.remove('nv-seeme'); }, 3400);
  }, 200);
}
admUI();
addEventListener('online', rpFlush);
addEventListener('keydown', function(e){
  if (e.key !== 'Escape') return;
  if ($('prBox').classList.contains('show')) $('prBox').classList.remove('show');
  else if ($('admPic').classList.contains('show')) $('admPic').classList.remove('show');
  else if ($('admIn').classList.contains('show')) $('admIn').classList.remove('show');
  else if ($('admBox').classList.contains('show')) $('admBox').classList.remove('show');
  else if ($('rpBox').classList.contains('show')) $('rpBox').classList.remove('show');
  else if (rpOn) rpEnd();
  else if (wc && !wc.first) wcClose();
});

addEventListener('hashchange', route);
applyDark(); applySize(); tabs(); youDraw(); setTimeout(rpFlush, 4000);
(function wcFirst(){                /* first visit: the joining screens, once nothing else is open (one pop-up at a time) */
  if (me) return;
  if ([].some.call(document.querySelectorAll('.st-modal.show,.st-lock.show'), function(m){ return m.id !== 'welcome'; })) return setTimeout(wcFirst, 1500);
  wcOpen();
})();
if (!location.hash && store.get('nvLast')) location.replace('#' + store.get('nvLast')); else route();
})();
