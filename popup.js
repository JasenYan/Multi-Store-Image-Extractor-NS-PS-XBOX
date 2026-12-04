'use strict';
const $ = id => document.getElementById(id);
const SETTINGS_KEY = 'store_image_extractor_settings_v120';
const PLATFORMS = {
  ps: {
    label: 'PlayStation Store',
    folder: 'PlayStation Store',
    supportsWidth: true,
    hdUrl(base, width) {
      const url = new URL(base);
      url.search = '';
      url.hash = '';
      url.searchParams.set('w', width);
      return url.href;
    }
  },
  nintendo: {
    label: 'Nintendo eShop',
    folder: 'Nintendo eShop',
    supportsWidth: false,
    hdUrl(base) {
      const u = new URL(base);
      const prefix = u.pathname.match(/^\/image\/(?:upload|fetch)\//)?.[0];
      if (!prefix) return u.href;
      const parts = u.pathname.slice(u.pathname.indexOf(prefix)+prefix.length).split('/');
      let i=0;
      for(;i<parts.length;i++) {
        if(!/^(?:c|w|h|ar|g|dpr|q|f|fl|e|b|a|r|t|x|y|z)_/.test(parts[i]))break;
        parts[i]=parts[i].split(',').filter(v=>!/^(?:c|w|h|ar|g|x|y|z)_/.test(v)).join(',');
      }
      u.pathname=prefix+parts.slice(0,i).filter(Boolean).concat(parts.slice(i)).join('/');u.hash='';return u.href;
    }
  },
  xbox: {
    label: 'Xbox Store',
    folder: 'Xbox Store',
    supportsWidth: false,
    hdUrl(base) {
      const url = new URL(base);
      url.search = '';
      url.hash = '';
      return url.href;
    }
  }
};

let items = [];
let selected = new Set();
let busy = false;
let currentPlatform = null;
let lastDiagnostics = null;

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (raw.width) $('width').value = raw.width;
    if (raw.format) $('format').value = raw.format;
  } catch {}
}
function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ width: $('width').value, format: $('format').value }));
}
let statusText;
function status(message) {
  statusText = typeof message === 'function' ? message : () => message;
  $('status').textContent = statusText();
}
const translatedStatus = (key, ...values) => status(() => t(key, ...values));
const displayName = item => item.name ?? t(item.manual ? 'manualImage' : 'unknown');
function currentFormatLabel() {
  return { raw: t('raw'), jpg: 'JPG', png: 'PNG' }[$('format').value] || t('raw');
}
function getConfig(platform) { return PLATFORMS[platform] || null; }
function getHdUrl(item) {
  const cfg = getConfig(item.platform);
  return cfg ? cfg.hdUrl(item.base, $('width').value) : item.base;
}
function visible() {
  const q = $('filter').value.trim().toLocaleLowerCase();
  return items.filter(x => displayName(x).toLocaleLowerCase().includes(q));
}
function updatePlatformInfo() {
  const box = $('platformInfo');
  const cfg = getConfig(currentPlatform);
  if (!cfg) {
    box.textContent = '';
    $('width').disabled = true;
    return;
  }
  $('width').disabled = busy || !cfg.supportsWidth;
  box.textContent = t('page', cfg.label);
}
function refreshCount() {
  const v = visible();
  $('count').textContent = t('count', v.length, items.length, selected.size);
  $('all').checked = v.length > 0 && v.every(x => selected.has(x.id));
  $('all').indeterminate = v.some(x => selected.has(x.id)) && !$('all').checked;
  $('all').disabled = busy || !v.length;
  $('batch').disabled = busy || !selected.size;
  $('batch').textContent = t('batch', currentFormatLabel());
}
function makeButton(text, fn, secondary = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (secondary) b.className = 'secondary';
  b.addEventListener('click', fn);
  return b;
}
function render() {
  const v = visible();
  const box = $('results');
  box.replaceChildren();
  $('empty').hidden = v.length > 0;
  $('empty').textContent = t(items.length ? 'noMatch' : 'empty');
  for (const x of v) {
    const card = document.createElement('article');
    card.className = 'item';

    const img = document.createElement('img');
    img.className = 'thumb';
    img.loading = 'lazy';
    img.alt = displayName(x);
    img.src = x.thumb || getHdUrl(x);

    const info = document.createElement('div');
    info.className = 'info';

    const label = document.createElement('label');
    label.className = 'name';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = selected.has(x.id);
    check.disabled = busy;
    check.addEventListener('change', () => {
      if (check.checked) selected.add(x.id); else selected.delete(x.id);
      refreshCount();
    });
    const text = document.createElement('span');
    text.textContent = displayName(x);
    label.append(check, text);

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `${getConfig(x.platform)?.label || x.platform} · ${t(x.link ? 'detail' : 'imageOnly')}`;

    const actions = document.createElement('div');
    actions.className = 'actions';
    const preview = document.createElement('a');
    preview.textContent = t('preview');
    preview.href = getHdUrl(x);
    preview.target = '_blank';
    preview.rel = 'noopener noreferrer';
    const copy = makeButton(t('copy'), async () => {
      try {
        await navigator.clipboard.writeText(getHdUrl(x));
        status(() => t('copied', displayName(x)));
      } catch (e) {
        translatedStatus('copyError', e.message);
      }
    }, true);
    const download = makeButton(currentFormatLabel(), () => runDownloads([x]));
    download.disabled = busy;
    actions.append(preview, copy, download);

    info.append(label, meta, actions);
    card.append(img, info);
    box.append(card);
  }
  updatePlatformInfo();
  refreshCount();
}

function safeName(s) {
  return (s || 'Store Image').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/,'').trim().slice(0, 120) || 'Store Image';
}

function mimeFromContentType(type) {
  return String(type || '').split(';')[0].trim().toLowerCase();
}
function detectMime(bytes, headerType='') {
  const type = mimeFromContentType(headerType);
  if (type.startsWith('image/')) return type;
  if (bytes.length >= 12) {
    if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
    if (String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp') {
      const brand = String.fromCharCode(...bytes.slice(8, 12));
      if (/^avi[fs]$/i.test(brand)) return 'image/avif';
      if (/^(heic|heix|hevc|heim|mif1|msf1)$/i.test(brand)) return 'image/heic';
    }
  }
  return 'application/octet-stream';
}
function extFromMime(mime, fallback = 'bin') {
  return ({ 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/avif':'avif', 'image/gif':'gif', 'image/heic':'heic' }[mime] || fallback);
}
async function fetchImage(url) {
  const response = await fetch(url, { credentials: 'omit', headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.9,*/*;q=0.1' } });
  if (!response.ok) throw new LocalizedError('http', response.status);
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const mime = detectMime(bytes, response.headers.get('content-type'));
  const blob = new Blob([buffer], { type: mime.startsWith('image/') ? mime : 'application/octet-stream' });
  return { blob, mime, ext: extFromMime(mime), buffer };
}
async function transcodeImage(blob, format) {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (format === 'jpg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const out = await new Promise(resolve => canvas.toBlob(resolve, mime, format === 'jpg' ? 1 : undefined));
    if (!out) throw new LocalizedError('transcode', format.toUpperCase());
    return out;
  } finally {
    bitmap.close();
  }
}
async function buildDownload(item) {
  const format = $('format').value;
  const source = await fetchImage(getHdUrl(item));
  if (format === 'raw') {
    return { blob: source.blob, ext: extFromMime(source.mime, 'img') };
  }
  const blob = await transcodeImage(source.blob, format);
  return { blob, ext: format };
}
async function downloadOne(item) {
  const cfg = getConfig(item.platform);
  const { blob, ext } = await buildDownload(item);
  const objectUrl = URL.createObjectURL(blob);
  try {
    await chrome.downloads.download({
      url: objectUrl,
      filename: `${cfg?.folder || 'Store Images'}/${safeName(displayName(item))}.${ext}`,
      conflictAction: 'uniquify',
      saveAs: false
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  }
}
async function runDownloads(list) {
  if (busy || !list.length) return;
  busy = true;
  $('scan').disabled = true;
  $('format').disabled = true;
  $('filter').disabled = true;
  updatePlatformInfo();
  render();
  let ok = 0;
  const failures = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const position = i + 1;
    status(() => t('progress', position, list.length, displayName(item)));
    try {
      await downloadOne(list[i]);
      ok++;
    } catch (e) {
      failures.push({ item, error: e });
    }
  }
  busy = false;
  $('scan').disabled = false;
  $('format').disabled = false;
  $('filter').disabled = false;
  updatePlatformInfo();
  render();
  const format = $('format').value;
  status(() => {
    const summary = t('done', ok, list.length, format === 'raw' ? t('raw') : format.toUpperCase());
    const details = failures.map(({ item, error }) => displayName(item) + ' (' + errorText(error) + ')');
    return details.length ? summary + ' ' + t('failed', details.join(' · ')) : summary;
  });
}

async function scan() {
  if (busy) return;
  $('scan').disabled = true;
  translatedStatus('reading');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new LocalizedError('noTab');
    if (!/^https:\/\/(?:store\.playstation\.com|(?:www\.)?nintendo\.com|www\.xbox\.com)\//i.test(tab.url || '')) {
      throw new LocalizedError('unsupported');
    }
    const result = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['scanner.js'] });
    const payload = result[0]?.result || {};
    currentPlatform = payload.platform || null;
    lastDiagnostics = payload.diagnostics || null;
    items = (payload.items || []).map((x, idx) => ({ ...x, id: `${x.platform}:${x.base}:${idx}` }));
    selected.clear();
    if (items.length) {
      translatedStatus('found', items.length);
    } else {
      translatedStatus('empty');
    }
  } catch (e) {
    items = [];
    selected.clear();
    currentPlatform = null;
    status(() => errorText(e));
  } finally {
    $('scan').disabled = false;
    $('diagnostics').hidden = currentPlatform !== 'nintendo';
    render();
  }
}

$('filter').addEventListener('input', render);
$('width').addEventListener('change', () => { saveSettings(); render(); });
$('format').addEventListener('change', () => { saveSettings(); render(); });
$('scan').addEventListener('click', scan);
$('all').addEventListener('change', () => {
  for (const x of visible()) {
    if ($('all').checked) selected.add(x.id); else selected.delete(x.id);
  }
  render();
});
$('batch').addEventListener('click', () => runDownloads(items.filter(x => selected.has(x.id))));

$('copyDiag').addEventListener('click',async()=>{
  if(!lastDiagnostics){translatedStatus('noDiag');return;}
  try{await navigator.clipboard.writeText(JSON.stringify(lastDiagnostics,null,2));translatedStatus('diagCopied');}catch(e){translatedStatus('copyError', e.message);}
});
$('manualAdd').addEventListener('click',()=>{
  if(busy)return;
  try{
    const input = $('manualUrl').value.trim();
    const u = URL.canParse(input) ? new URL(input) : null;
    if(!u || u.protocol!=='https:'||u.hostname!=='assets.nintendo.com'||!/^\/image\/(?:upload|fetch)\//.test(u.pathname))throw new LocalizedError('badUrl');
    const base=PLATFORMS.nintendo.hdUrl(u.href);
    const name=$('manualName').value.trim()|| null;
    if(!items.some(x=>x.base===base))items.push({id:'nintendo:'+base,platform:'nintendo',name,manual:true,base,thumb:u.href,link:''});
    $('filter').value='';render();translatedStatus('added');
  }catch(e){status(() => errorText(e));}
});
loadSettings();
initializeLanguage(() => {
  if (statusText) status(statusText);
  render();
});
scan();
