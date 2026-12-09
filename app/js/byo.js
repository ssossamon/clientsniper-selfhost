// Self-hosted edition: say which edition this is, and tell the owner when a newer version is available.
// It reads this site's own /byo-manifest.json and the seller's public /byo/latest.json. Nothing about you or your data is sent anywhere.
(async function () {
  try {
    const m = await (await fetch('/byo-manifest.json', { cache: 'no-store' })).json();
    if (!m || !m.app || !m.version || !/^https:\/\//.test(m.central || '')) return;
    const host = document.getElementById('verbox'); if (!host) return;
    const box = document.createElement('div'); box.id = 'byobox'; box.className = 'verbox'; host.insertAdjacentElement('afterend', box);
    box.textContent = 'Self-hosted edition ' + m.version;
    const latest = await (await fetch(m.central.replace(/\/+$/, '') + '/byo/latest.json', { cache: 'no-store' })).json();
    const parts = (v) => String(v).split('.').map(Number);
    const [x, y] = [parts(latest.version), parts(m.version)];
    let cmp = 0; for (let i = 0; i < 3 && !cmp; i++) cmp = Math.sign((x[i] || 0) - (y[i] || 0));
    if (cmp <= 0) return;
    box.innerHTML = '';
    box.append('Self-hosted ' + m.version + ' · ');
    const link = document.createElement('a'); link.href = '/setup/'; link.textContent = 'update to ' + latest.version; link.style.color = '#ffb27a'; box.append(link);
    box.title = latest.notes ? String(latest.notes).slice(0, 300) : 'A newer version is available. In GitHub, open your copy and click Sync fork.';
  } catch (e) { /* not a self-hosted copy, or offline: nothing to show */ }
})();
