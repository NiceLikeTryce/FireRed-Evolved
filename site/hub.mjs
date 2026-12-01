const $ = id => document.getElementById(id);
if (new URLSearchParams(location.search).get('platform') === '3ds') {
  location.replace('/FireRed-Evolv3D/');
}

let manifest, sourceFile, worker, linkURL;
function status(message, error = false) {
  $('status').textContent = message;
  $('status').dataset.state = error ? 'error' : '';
}
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('theme').textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
  $('theme').setAttribute('aria-pressed', String(theme === 'dark'));
}
try { setTheme(localStorage.getItem('firered-evolved-theme') === 'light' ? 'light' : 'dark'); }
catch { setTheme('dark'); }
$('theme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  try { localStorage.setItem('firered-evolved-theme', next); } catch {}
};

async function build(file) {
  if (!manifest || $('rom').disabled || !file) return;
  if (linkURL) URL.revokeObjectURL(linkURL);
  linkURL = null;
  $('download').hidden = true;
  $('download').removeAttribute('href');
  $('apply').hidden = true;
  sourceFile = file;
  if (file.size !== 16 * 1024 * 1024) {
    status('Choose a clean 16 MiB English FireRed ROM (v1.0 or v1.1).', true);
    return;
  }
  $('rom').disabled = true;
  status('Checking FireRed and building your game…');
  function finish(error) {
    worker?.terminate();
    worker = null;
    $('rom').disabled = false;
    if (error) {
      status(error, true);
      $('apply').hidden = false;
    }
  }
  try {
    const rom = await file.arrayBuffer();
    worker = new Worker('gba-worker.js');
    worker.onerror = () => finish('The builder stopped. You can retry with the same file.');
    worker.onmessage = ({data}) => {
      if (data.progress) { status(data.progress); return; }
      if (data.error) { finish(data.error); return; }
      if (!(data.output instanceof ArrayBuffer)) { finish('The download was incomplete.'); return; }
      const link = $('download');
      linkURL = URL.createObjectURL(new Blob([data.output], {type:'application/octet-stream'}));
      link.href = linkURL;
      link.download = 'FireRed_Evolved_' + (manifest.game_build_version || manifest.version) + '.gba';
      link.hidden = false;
      link.click();
      status('Your .gba is ready. Open it in your GBA emulator.');
      finish();
    };
    worker.postMessage({rom, manifest}, [rom]);
  } catch (error) { finish(error.message); }
}
function select(files) {
  if ($('rom').disabled || !files.length) return;
  if (files.length !== 1) { status('The GBA edition needs one FireRed ROM.', true); return; }
  build(files[0]);
}
$('rom').onchange = () => { select($('rom').files); $('rom').value = ''; };
$('drop-zone').ondragover = event => { event.preventDefault(); $('drop-zone').dataset.dragging = 'true'; };
$('drop-zone').ondragleave = () => delete $('drop-zone').dataset.dragging;
$('drop-zone').ondrop = event => { event.preventDefault(); delete $('drop-zone').dataset.dragging; select(event.dataTransfer.files); };
$('apply').onclick = () => build(sourceFile);
try {
  const response = await fetch('release.json', {cache:'no-store'});
  if (!response.ok) throw Error('The release could not be loaded. Reload to try again.');
  const data = await response.json();
  const version = /^v\d+\.\d+\.\d+$/;
  if (!version.test(data.version) || (data.game_build_version && !version.test(data.game_build_version)) ||
      data.target_size !== 16 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(data.target_sha256) ||
      !/^[a-f0-9]{40}$/.test(data.target_sha1) || !Array.isArray(data.sources) || !data.sources.length ||
      !data.sources.every(s => /^[a-f0-9]{40}$/.test(s.base_sha1) && /^[a-f0-9]{64}$/.test(s.patch_sha256) &&
        /^[A-Za-z0-9_.-]+\.bps$/.test(s.patch))) throw Error('Invalid GBA release information.');
  manifest = data;
  $('version').textContent = data.game_build_version || data.version;
  $('rom').disabled = false;
  status('');
} catch (error) { status(error.message, true); }
