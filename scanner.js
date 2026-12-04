(() => {
  const host = location.hostname.toLowerCase();

  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const generic = s => !s || /^(?:image|cover|game|product|thumbnail|box art|game tile|product image|placeholder|game image|ps[45]|playstation|nintendo|xbox|游戏封面|图片)$/i.test(s);
  const normalizeText = s => clean(s).replace(/\s*[-–:]?\s*(?:cover art|packshot|product image)$/i, '');

  function getUrls(img, normalize) {
    const entries = [];
    const push = (s, score) => {
      const url = normalize(s);
      if (url) entries.push({ url, score });
    };
    for (const [attr, score] of [['src', 5], ['data-src', 4], ['data-original', 4], ['data-lazy-src', 4]]) push(img.getAttribute(attr), score);
    push(img.currentSrc, 6);
    const picture = img.closest('picture');
    for (const el of [img, ...(picture ? [...picture.querySelectorAll('source')] : [])]) {
      for (const attr of ['srcset', 'data-srcset']) {
        const raw = el.getAttribute(attr) || '';
        // Cloudinary URLs contain literal commas; only split at a candidate boundary.
        for (const item of raw.split(/,\s+(?=\S)|,(?=https?:\/\/|\/\/)/i)) {
          const [url, descriptor] = item.trim().split(/\s+/);
          if (!url) continue;
          push(url, 3 + Math.min(3, (parseInt(descriptor) || 0) / 1000));
        }
      }
    }
    entries.sort((a, b) => b.score - a.score);
    return entries;
  }

  function nameFrom(card, linkEl, img, selectors = ['h1','h2','h3','h4','[data-testid*="title"]','[class*="title"]']) {
    for (const sel of selectors) {
      const text = normalizeText(card.querySelector(sel)?.textContent);
      if (!generic(text)) return text;
    }
    for (const s of [img?.getAttribute('alt'), linkEl?.getAttribute('aria-label'), linkEl?.getAttribute('title')]) {
      const text = normalizeText(s);
      if (!generic(text)) return text;
    }
    const lines = (card.innerText || '').split('\n').map(normalizeText).filter(s => s && !/^(?:free|demo|bundle|download|buy|wishlist|nintendo switch|xbox|ps5|ps4|[\$€£¥￥]|\d+[.,]\d{2})$/i.test(s));
    return lines[0] || '未识别名称';
  }

  function findCard(img) {
    return img.closest('li, article, section, [role="listitem"], [data-testid], a, div') || img;
  }

  function dedupe(items) {
    const map = new Map();
    for (const item of items) {
      const key = `${item.platform}:${item.base}`;
      const old = map.get(key);
      if (!old) {
        map.set(key, item);
      } else if ((old.name || '').startsWith('未识别') && !(item.name || '').startsWith('未识别')) {
        map.set(key, item);
      }
    }
    return [...map.values()];
  }

  function extractPS() {
    const HOST = 'image.api.playstation.com';
    const isProduct = a => { try { const u = new URL(a.href, location.href); return u.origin === location.origin && /\/(?:concept|product|upsell)\/[^/]+/i.test(u.pathname); } catch { return false; } };
    const normalize = s => {
      try {
        const u = new URL(s, location.href);
        if (u.protocol !== 'https:' || u.hostname !== HOST || !u.pathname.match(/\/(?:[^/]+)\.(?:png|jpe?g|webp|avif)$/i)) return null;
        u.search = '';
        u.hash = '';
        return u.href;
      } catch { return null; }
    };
    const candidates = new Map();
    const add = (card, a) => {
      const images = [...card.querySelectorAll('img')];
      if (card.matches('img')) images.unshift(card);
      const ranked = [];
      for (const img of images) {
        const urls = getUrls(img, normalize); if (!urls.length) continue;
        const r = img.getBoundingClientRect();
        const w = r.width || img.width || img.naturalWidth;
        const h = r.height || img.height || img.naturalHeight;
        if (w && h && (Math.min(w, h) < 45 || w / h > 2.2 || h / w > 2.2)) continue;
        if (/(?:logo|badge|avatar|icon|rating)/i.test((img.getAttribute('data-qa') || '') + ' ' + (img.getAttribute('class') || ''))) continue;
        const square = w && h ? Math.max(0, 1 - Math.abs(Math.log(w / h))) : 0.5;
        ranked.push({ img, thumb: img.currentSrc || img.src || '', url: urls[0].url, score: Math.min(w * h || 10000, 1000000) / 10000 + square * 40 + urls[0].score });
      }
      ranked.sort((a, b) => b.score - a.score);
      const best = ranked[0]; if (!best) return;
      const name = nameFrom(card, a, best.img, ['[data-qa$="#product-name"]','[data-qa$="#name"]','[data-qa*="product-name"]','[data-qa*="productName"]','[data-qa*="game-title"]','[class*="product-tile__name"]','[class*="productTileName"]','h2','h3','h4']);
      const link = a ? new URL(a.href, location.href).href : '';
      const key = best.url;
      const old = candidates.get(key);
      if (!old || (old.name.startsWith('PS Store ') && !name.startsWith('PS Store '))) {
        candidates.set(key, { platform: 'ps', name, link, base: best.url, thumb: best.thumb });
      }
    };
    const anchors = [...document.querySelectorAll('a[href]')].filter(isProduct);
    for (const a of anchors) {
      let card = a;
      if (!a.querySelector('img')) {
        const tile = a.closest('[data-qa*="productTile"], [data-qa*="product-tile"], li, article');
        if (tile && [...tile.querySelectorAll('a[href]')].filter(isProduct).every(x => new URL(x.href).pathname === new URL(a.href).pathname)) card = tile;
        else continue;
      } else {
        const tile = a.closest('li,article');
        if (tile && [...tile.querySelectorAll('a[href]')].filter(isProduct).every(x => new URL(x.href).pathname === new URL(a.href).pathname)) card = tile;
      }
      add(card, a);
    }
    if (!candidates.size) {
      for (const card of document.querySelectorAll('[data-qa*="productTile"], [data-qa*="product-tile"], [data-qa*="gameTile"]')) {
        if (card.querySelector('img') && !card.querySelector('[data-qa*="productTile"] img')) add(card, [...card.querySelectorAll('a[href]')].find(isProduct));
      }
    }
    return [...candidates.values()];
  }

  let nintendoDiagnostics = null;
  function extractNintendo() {
    const isAsset = s => {
      try {
        const u = new URL(s, location.href);
        if (u.protocol !== 'https:' || u.hostname !== 'assets.nintendo.com' || !/^\/image\/(?:upload|fetch)\//.test(u.pathname)) return null;
        if (/\/(?:icons?|logos?|badges?|ratings?|placeholder)(?:\/|[._-])/i.test(u.pathname)) return null;
        u.hash = '';
        return u.href;
      } catch { return null; }
    };
    const isGameAsset = url => /\/image\/fetch\/.*https?:\/\/atum-img-[a-z0-9-]+\.cdn\.nintendo\.net\/i\/c\//i.test(url) || /\/(?:store\/software|ncom\/software|ncom\/[a-z_]+\/games|software\/switch(?:2)?|games\/switch(?:2)?|switch(?:2)?\/700\d+)(?:\/|$)/i.test(url);
    const hd = s => {
      const u = new URL(s);
      const prefix = u.pathname.match(/^\/image\/(?:upload|fetch)\//)?.[0];
      if (!prefix) return u.href;
      const rest = u.pathname.slice(u.pathname.indexOf(prefix) + prefix.length).split('/');
      // Only modify leading Cloudinary transformation components, never the asset ID.
      let i = 0;
      for (; i < rest.length; i++) {
        if (!/^(?:[a-z]{1,4}_[^/]+)(?:,.*)?$/i.test(rest[i]) || !/^(?:c|w|h|ar|g|dpr|q|f|fl|e|b|a|r|t|x|y|z)_/.test(rest[i])) break;
        rest[i] = rest[i].split(',').filter(v => !/^(?:c|w|h|ar|g|x|y|z)_/.test(v)).join(',');
      }
      u.pathname = prefix + rest.slice(0,i).filter(Boolean).concat(rest.slice(i)).join('/');
      return u.href;
    };
    const productLink = a => {
      try { const u = new URL(a.href, location.href); return /^(?:www\.)?nintendo\.com$/i.test(u.hostname) && /\/store\/products\/[^/]+/i.test(u.pathname); } catch { return false; }
    };
    const keyLink = a => {const u = new URL(a.href,location.href);return u.pathname.replace(/\/$/,'');};
    const links = [...document.querySelectorAll('a[href]')].filter(productLink);
    const items = new Map();
    const observed = new Set();
    const sourceUrls = value => {
      const v = String(value || '').replace(/&amp;/g,'&');
      // Match whole URLs including comma-separated CDN transformation arguments.
      return [...v.matchAll(/(?:https?:)?\/\/assets\.nintendo\.com\/image\/(?:upload|fetch)\/[^\s"'<>()[\]{}]+/gi)]
        .map(m => isAsset(m[0].replace(/[,;]+$/,''))).filter(Boolean);
    };
    function urlsOf(el) {
      const found = [];
      const add = (value,score) => {
        const direct = isAsset(value);
        for (const url of direct && !/\s/.test(String(value)) ? [direct] : sourceUrls(value)) {
          observed.add(url); found.push({url,score});
        }
      };
      if (el.matches('img')) add(el.currentSrc, 25);
      for (const attr of el.attributes || []) {
        if (/^(?:src|srcset|data-.*|style|poster|href)$/i.test(attr.name)) {
          if (attr.name==='href' && !el.matches('image')) continue;
          add(attr.value, attr.name==='src'?20:attr.name.includes('srcset')?15:10);
        }
      }
      if (el.matches('img,picture,div,span,a,figure,[role="img"]')) {
        for (const prop of ['backgroundImage','content']) add(getComputedStyle(el)[prop],12);
      }
      return found;
    }
    const allEls = root => [root,...root.querySelectorAll('img,source,picture,image,div,span,a,figure,[style],[role="img"]')];
    const imageSize = el => {
      const box = el.getBoundingClientRect();
      const w = box.width || el.naturalWidth || el.width || 0;
      const h = box.height || el.naturalHeight || el.height || 0;
      return {w: Number(w)||0,h:Number(h)||0};
    };
    const titleFor = (card,a,el) => {
      for (const sel of ['h2','h3','h4','[data-testid*="title"]','[class*="title" i]','[class*="productName" i]']) {
        const t=normalizeText(a?.querySelector(sel)?.textContent || card.querySelector(sel)?.textContent);
        if(!generic(t) && !/^results for/i.test(t))return t;
      }
      for(const v of [el?.getAttribute('alt'),a?.getAttribute('aria-label'),a?.getAttribute('title')]){
        const t=normalizeText(v);if(!generic(t)&& !/^(?:shop|view|learn more)$/i.test(t))return t;
      }
      const line=(a?.innerText||card.innerText||'').split('\n').map(clean).find(t=>t&&!/^(?:\$|\d|games$|shop$|regular price|sale price|nintendo switch)/i.test(t));
      if(line)return line;
      return a ? decodeURIComponent(keyLink(a).split('/').pop()).replace(/-switch(?:-2)?$/i,'').replace(/-/g,' ') : '未识别名称';
    };
    const put=(url,name,link,score)=>{
      const base=hd(url);const previous=items.get(base);
      if(!previous||previous.score<score)items.set(base,{platform:'nintendo',name,link,base,thumb:url,score});
    };
    for (const a of links) {
      let card=a;
      // Climb only while the surrounding container belongs to this one product.
      for(let i=0,node=a.parentElement;node&&i<5;i++,node=node.parentElement){
        if(node.matches('main,body,html,header,footer,nav'))break;
        const other=[...node.querySelectorAll('a[href]')].filter(productLink);
        if(other.some(x=>keyLink(x)!==keyLink(a)))break;
        card=node;
        if(node.matches('li,article,[role="listitem"]'))break;
      }
      const ranked=[];
      for(const el of allEls(card)){
        if(/(?:logo|badge|avatar|rating|esrb)/i.test((el.getAttribute('alt')||'')+' '+(el.getAttribute('class')||'')))continue;
        const {w,h}=imageSize(el);
        if(w&&h&&Math.min(w,h)<45&&!el.matches('source'))continue;
        for(const entry of urlsOf(el)){
          const ratio=w&&h?Math.min(w/h,h/w):0.65;
          const score=entry.score+(isGameAsset(entry.url)?35:0)+(el.matches('img,source,picture,image')?20:0)+ratio*15+Math.min(w*h/3000,30);
          ranked.push({...entry,el,score});
        }
      }
      ranked.sort((a,b)=>b.score-a.score);
      const best=ranked[0];if(best)put(best.url,titleFor(card,a,best.el),a.href,best.score);
    }
    // Fallback for templates without conventional product links: accept known game paths,
    // or a visible card image with a game-like alt/title. Never collect all site decoration.
    if(!items.size){
      for(const el of document.querySelectorAll('img,source,picture,[role="img"],[style*="assets.nintendo.com"]')){
        const {w,h}=imageSize(el);
        if(w&&h&&Math.min(w,h)<45)continue;
        const card=el.closest('article,li,[role="listitem"],a')||el.parentElement||el;
        const a=el.closest('a[href]')||[...card.querySelectorAll('a[href]')].find(productLink);
        const name=titleFor(card,a,el);
        for(const entry of urlsOf(el)){
          if(!isGameAsset(entry.url)&&!(a&&productLink(a)))continue;
          put(entry.url,name,a?.href||'',entry.score);
        }
      }
    }
    // Resource timing is useful when a framework uses blob URLs or CSS not exposed in DOM.
    // Only associate a resource automatically if the unique product ID matches the resource.
    const resources=[...new Set(performance.getEntriesByType('resource').map(r=>isAsset(r.name)).filter(Boolean))];
    if(!items.size){
      for(const a of links){
        const id=keyLink(a).match(/\/([0-9]{14})$/)?.[1];if(!id)continue;
        const candidates=[...new Map(resources.filter(u=>u.includes('/'+id+'/')).map(u=>[hd(u),u])).values()];
        if(candidates.length===1)put(candidates[0],titleFor(a,a,a),a.href,1);
      }
    }
    const visibleImagePaths = [...new Set([...document.images].filter(img=>{const r=img.getBoundingClientRect();return r.width>=45&&r.height>=45;}).map(img=>{try{const u=new URL(img.currentSrc||img.getAttribute('src'),location.href);return u.protocol==='https:'?u.origin+u.pathname:'';}catch{return '';}}).filter(Boolean))].slice(0,60);
    nintendoDiagnostics={productLinks:[...new Set(links.map(a=>keyLink(a)))].slice(0,40),domImageUrls:[...observed].slice(0,60),cdnResourceUrls:resources.slice(0,60),visibleImagePaths,imageCount:document.images.length};
    return [...items.values()].map(({score,...x})=>x);
  }

  function extractXbox() {
    const normalize = s => {
      try {
        const u = new URL(s, location.href);
        if (u.protocol !== 'https:' || u.hostname !== 'store-images.s-microsoft.com') return null;
        if (!/^\/image\//.test(u.pathname)) return null;
        u.hash = '';
        return u.href;
      } catch { return null; }
    };
    const items = [];
    const pageTitle = normalizeText(document.querySelector('h1')?.textContent) || normalizeText(document.title.replace(/\s*\|.*$/, ''));
    for (const img of document.querySelectorAll('img')) {
      const urls = getUrls(img, normalize);
      if (!urls.length) continue;
      const rect = img.getBoundingClientRect();
      const w = rect.width || img.width || img.naturalWidth;
      const h = rect.height || img.height || img.naturalHeight;
      if (w && h && Math.min(w, h) < 32) continue;
      if (/(?:logo|icon|avatar|rating|esrb)/i.test((img.alt || '') + ' ' + (img.className || ''))) continue;
      const card = findCard(img);
      const linkEl = img.closest('a[href*="/games/store/"]') || card.querySelector('a[href*="/games/store/"]');
      const name = pageTitle || nameFrom(card, linkEl, img, ['h1','h2','h3','h4','[data-testid*="title"]','[class*="title"]']);
      const link = linkEl ? new URL(linkEl.href, location.href).href : location.href;
      items.push({ platform: 'xbox', name, link, base: urls[0].url, thumb: img.currentSrc || img.src || urls[0].url });
    }
    const filtered = dedupe(items).filter(x => /\/image\/apps\./.test(new URL(x.base).pathname));
    return filtered.length ? filtered : dedupe(items);
  }

  let platform = '';
  let items = [];
  if (host === 'store.playstation.com') {
    platform = 'ps';
    items = extractPS();
  } else if ((host === 'www.nintendo.com' || host === 'nintendo.com')) {
    platform = 'nintendo';
    items = extractNintendo();
  } else if (host === 'www.xbox.com') {
    platform = 'xbox';
    items = extractXbox();
  }
  return { platform, items, title: document.title, url: location.href, diagnostics: nintendoDiagnostics };
})();
