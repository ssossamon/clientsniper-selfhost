// Runs the setup checks. The passwords are sent only to this site's own /api/setup and are not saved anywhere.
(function () {
  var out = document.getElementById('out');
  var addr = document.getElementById('addr'); addr.value = location.origin;
  document.getElementById('copy').addEventListener('click', function () { addr.select(); try { navigator.clipboard.writeText(addr.value); } catch (e) { document.execCommand('copy'); } document.getElementById('copy').textContent = 'Copied'; });
  function show(html) { out.innerHTML = html; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  document.getElementById('run').addEventListener('click', function () {
    var admin = document.getElementById('admin').value, lic = document.getElementById('lic').value.trim();
    if (!admin) { show('<div class="row bad">Type your admin password first.</div>'); return; }
    show('<div class="row">Checking…</div>');
    fetch('/api/setup', { headers: Object.assign({ Authorization: 'Bearer ' + admin }, lic ? { 'x-csn-license': lic } : {}), cache: 'no-store' })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (res) {
        if (!res.j.checks) { show('<div class="row bad">' + esc(res.j.error || 'Something went wrong.') + '</div>'); return; }
        show('<div class="row ' + (res.j.ok ? 'ok' : 'bad') + '"><b>' + (res.j.ok ? 'Everything looks good.' : 'A few things need attention.') + '</b></div>' + res.j.checks.map(function (c) {
          return '<div class="row ' + (c.ok ? 'ok' : 'bad') + '">' + (c.ok ? '✅ ' : '⚠️ ') + '<b>' + esc(c.label) + '</b><br><small>' + esc(c.detail) + '</small>' + (c.fix ? '<div class="fix">' + esc(c.fix) + '</div>' : '') + '</div>';
        }).join(''));
      })
      .catch(function () { show('<div class="row bad">Could not reach your site\'s setup check. Make sure the site finished deploying, then try again.</div>'); });
  });
})();
