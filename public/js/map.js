// Impact Map: Google Maps centered on the Solomon Islands.
// Pins come from /api/map/points (approved field entries only, village level).
// Needs GOOGLE_MAPS_API_KEY in .env. Without a key it shows a simple list instead.
// The public map makes work easier to discover; the approved, generalized data
// and text fallback keep it useful when Maps is unavailable or hard to access.
(function () {
  var el = document.getElementById('impact-map');
  if (!el) return;

  var COLORS = { water: '#1E5BC6', housing: '#123E8C', education: '#C99700', business: '#2E7D32', humanitarian: '#9B1C1C' };
  var LABELS = { water: 'Clean water', housing: 'Home repair', education: 'Education', business: 'Solomon Rise & Care business', humanitarian: 'Humanitarian aid' };
  // Whole country: Shortland Islands (west) to Temotu (east)
  var BOUNDS = { south: -12.4, west: 155.4, north: -6.4, east: 167.4 };

  function fetchPoints() {
    return fetch('/api/map/points').then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  }

  function infoContent(p) {
    // Built with DOM methods (not HTML strings) so field text can't inject code
    var box = document.createElement('div');
    box.className = 'info';
    if (p.photo) {
      var img = document.createElement('img');
      img.src = p.photo; img.alt = p.name; img.loading = 'lazy';
      box.appendChild(img);
    }
    var t = document.createElement('strong'); t.textContent = p.name; box.appendChild(t);
    var meta = document.createElement('div');
    meta.textContent = (LABELS[p.category] || p.category) + ' · ' + p.place;
    box.appendChild(meta);
    if (p.peopleServed) {
      var s = document.createElement('div'); s.textContent = p.peopleServed + ' people served'; box.appendChild(s);
    }
    if (p.lastUpdate) {
      var d = document.createElement('div'); d.style.color = '#5A6474'; d.style.fontSize = '13px';
      d.textContent = 'Last update ' + new Date(p.lastUpdate).toLocaleDateString(); box.appendChild(d);
    }
    return box;
  }

  function showFallback(points, reason) {
    el.innerHTML = '';
    var box = document.createElement('div');
    box.className = 'map-fallback';
    var inner = document.createElement('div');
    var h = document.createElement('p'); h.innerHTML = '<strong>Map unavailable</strong>'; inner.appendChild(h);
    var why = document.createElement('p'); why.textContent = reason; inner.appendChild(why);
    if (points.length) {
      var ul = document.createElement('ul'); ul.style.textAlign = 'left';
      points.forEach(function (p) { var li = document.createElement('li'); li.textContent = p.name + ' (' + p.place + ')'; ul.appendChild(li); });
      inner.appendChild(ul);
    }
    box.appendChild(inner); el.appendChild(box);
  }

  window.initSrcaMap = async function () {
    var points = await fetchPoints();
    var { Map, InfoWindow } = await google.maps.importLibrary('maps');
    var { Marker } = await google.maps.importLibrary('marker');

    var map = new Map(el, {
      center: { lat: -9.4, lng: 160.0 },   // Honiara area
      zoom: 7,
      mapTypeId: 'terrain',
      streetViewControl: false,
      fullscreenControl: true,
      restriction: { latLngBounds: { south: -14, west: 152, north: -4, east: 170 }, strictBounds: false },
    });
    if (el.dataset.fit === 'country') map.fitBounds(BOUNDS, 0);

    var info = new InfoWindow();
    points.forEach(function (p) {
      var marker = new Marker({
        map: map,
        position: { lat: p.lat, lng: p.lng },
        title: p.name,
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 9, fillColor: COLORS[p.category] || '#123E8C', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 },
      });
      marker.addListener('click', function () { info.setContent(infoContent(p)); info.open({ map: map, anchor: marker }); });
    });
  };

  var key = el.dataset.key;
  if (!key) {
    fetchPoints().then(function (pts) { showFallback(pts, 'Add GOOGLE_MAPS_API_KEY to the .env file to show the Google map. Approved projects:'); });
    return;
  }
  window.gm_authFailure = function () { fetchPoints().then(function (pts) { showFallback(pts, 'The Google Maps key was rejected. Check that the Maps JavaScript API is enabled and the key allows this website.'); }); };
  var s = document.createElement('script');
  s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&callback=initSrcaMap&loading=async&v=weekly';
  s.async = true;
  document.head.appendChild(s);
})();
