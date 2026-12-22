/* Apex Notes: keeps a copy of the app on this device. Pages and files open from the copy at once,
   and a fresh copy is fetched in the background, so the next visit has any update. */
var C = 'apex-v1';
var CORE = ['Apex-App.html', 'welcome-picture.webp'];
self.addEventListener('install', function(e){ self.skipWaiting(); e.waitUntil(caches.open(C).then(function(c){ return c.addAll(CORE); }).catch(function(){})); });
self.addEventListener('activate', function(e){ e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k !== C; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); })); });
function keep(c, req, res){
  if (!res || !(res.ok || res.type === 'opaque')) return;
  var u = new URL(req.url);
  if (u.origin === location.origin && u.search) {   /* a new release stamp: drop the older copy of the same file */
    c.keys().then(function(ks){ ks.forEach(function(k){ var o = new URL(k.url); if (o.pathname === u.pathname && o.search !== u.search) c.delete(k); }); });
  }
  return c.put(req, res);
}
self.addEventListener('fetch', function(e){
  var req = e.request; if (req.method !== 'GET') return;
  var u = new URL(req.url);
  var fonts = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !fonts) return;   /* the AI tutor and reports go straight to the internet */
  var page = req.mode === 'navigate';
  var stamped = u.search.indexOf('v=') > -1 || /\/fonts\.gstatic/.test(u.href) || u.hostname === 'fonts.gstatic.com';
  e.respondWith(caches.open(C).then(function(c){
    return c.match(req, {ignoreSearch: page}).then(function(hit){
      var net = fetch(req).then(function(res){ var cp = res.clone(); e.waitUntil(Promise.resolve(keep(c, req, cp))); return res; });
      if (hit) { if (!stamped) e.waitUntil(net.catch(function(){})); return hit; }   /* stamped files never change: no need to re-check */
      return net.catch(function(){ return hit || Response.error(); });
    });
  }));
});
