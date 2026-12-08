/* حوّل — محرك التحويل. كل شي يصير داخل المتصفح، ولا شي يطلع من الجهاز. */
(function () {
  'use strict';

  const PT = 0.75;                                   // 1px = 0.75pt
  const A4 = { w: 595.28, h: 841.89 };               // pt
  const A4PX = { w: A4.w / PT, h: A4.h / PT };       // 793.7 × 1122.5 px
  const PAGE_PX = 1654;                              // عرض صفحة A4 بعد التحويل لصورة (≈200dpi)
  const SLIDE_PX = 1920;

  // ---------- تحميل المكتبات وقت الحاجة ----------
  const V = 'vendor/';
  const LIBS = {
    pdflib: [V + 'pdf-lib.min.js'],
    zip: [V + 'jszip.min.js'],
    docx: [V + 'jszip.min.js', V + 'docx-preview.min.js'],
    xlsx: [V + 'xlsx.full.min.js'],
    shot: [V + 'modern-screenshot.js'],
    heic: [V + 'heic2any.min.js'],
    md: [V + 'marked.umd.js'],
    pptx: ['https://cdn.jsdelivr.net/npm/pptx-preview@1.0.7/dist/pptx-preview.umd.js'],
  };
  const loaded = {};
  function script(src) {
    return loaded[src] || (loaded[src] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = () => res();
      s.onerror = () => { delete loaded[src]; s.remove(); rej(new Fail('NET')); };
      document.head.appendChild(s);
    }));
  }
  async function need(...names) { for (const n of names) for (const src of LIBS[n]) await script(src); }

  class Fail extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }

  // ---------- أنواع الملفات ----------
  const EXT = {
    pdf: ['pdf'],
    image: ['jpg', 'jpeg', 'jfif', 'pjpeg', 'pjp', 'png', 'apng', 'webp', 'gif', 'bmp', 'avif', 'svg', 'ico', 'tif', 'tiff'],
    heic: ['heic', 'heif'],
    docx: ['docx', 'docm', 'dotx', 'dotm'],
    pptx: ['pptx', 'pptm', 'ppsx', 'ppsm', 'potx'],
    sheet: ['xlsx', 'xlsm', 'xlsb', 'xls', 'xltx', 'ods', 'fods', 'csv', 'tsv', 'numbers'],
    md: ['md', 'markdown', 'mdown', 'mkd'],
    html: ['html', 'htm', 'xhtml'],
    iwork: ['pages', 'key'],
    text: ['txt', 'text', 'log', 'json', 'xml', 'yml', 'yaml', 'ini', 'cfg', 'conf', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx',
      'py', 'java', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'php', 'rb', 'swift', 'kt', 'sql', 'sh', 'bat', 'ps1',
      'css', 'scss', 'less', 'srt', 'vtt', 'env', 'toml', 'tex', 'vcf', 'ics', 'gitignore'],
    old: ['doc', 'dot', 'ppt', 'pps', 'pot', 'rtf', 'odt', 'odp', 'wps', 'wpd', 'xps', 'oxps', 'psd', 'ai', 'eps', 'indd', 'mobi', 'epub'],
    media: ['mp4', 'mov', 'm4v', 'avi', 'mkv', 'webm', 'mp3', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'flac', 'zip', 'rar', '7z', 'exe', 'apk', 'dmg', 'iso'],
  };
  const CODE = new Set(['json', 'xml', 'yml', 'yaml', 'ini', 'cfg', 'conf', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'java', 'c', 'h',
    'cpp', 'hpp', 'cs', 'go', 'rs', 'php', 'rb', 'swift', 'kt', 'sql', 'sh', 'bat', 'ps1', 'css', 'scss', 'less', 'env', 'toml', 'tex', 'log', 'gitignore']);
  const LABEL = { pdf: 'PDF', image: 'صورة', heic: 'صورة', docx: 'وورد', pptx: 'عرض', sheet: 'جدول', md: 'نص', html: 'صفحة ويب', iwork: 'آيوورك', text: 'نص', old: 'قديم', media: 'غير مدعوم' };

  function extOf(name) { const m = /\.([^./\\]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
  function baseName(name) { return (name || 'ملف').replace(/\.[^./\\]+$/, '') || 'ملف'; }

  function kindByName(file) {
    const ext = extOf(file.name), t = (file.type || '').toLowerCase();
    for (const k of Object.keys(EXT)) if (EXT[k].includes(ext)) return k;
    if (t === 'application/pdf') return 'pdf';
    if (/hei[cf]/.test(t)) return 'heic';
    if (t.startsWith('image/')) return 'image';
    if (t.includes('wordprocessingml')) return 'docx';
    if (t.includes('presentationml')) return 'pptx';
    if (t.includes('spreadsheetml') || t === 'text/csv') return 'sheet';
    if (t === 'text/html') return 'html';
    if (t === 'text/markdown') return 'md';
    if (t.startsWith('text/') || t === 'application/json' || t === 'application/xml') return 'text';
    if (t.startsWith('video/') || t.startsWith('audio/')) return 'media';
    return '';
  }

  // لو الامتداد ناقص أو غلط: نشوف أول بايتات الملف
  async function sniff(file) {
    const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    const s = (i, str) => [...str].every((ch, j) => head[i + j] === ch.charCodeAt(0));
    if (s(0, '%PDF')) return 'pdf';
    if (head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF) return 'image';
    if (s(0, '\x89PNG') || s(0, 'GIF8') || s(0, 'BM') || (s(0, 'RIFF') && s(8, 'WEBP'))) return 'image';
    if (s(4, 'ftyp')) {
      const brand = String.fromCharCode(...head.slice(8, 12));
      if (/hei|hev|mif1|msf1/.test(brand)) return 'heic';
      if (/avi[fs]/.test(brand)) return 'image';
      return 'media';
    }
    if (s(0, 'PK\x03\x04')) {
      await need('zip');
      try {
        const z = await JSZip.loadAsync(file);
        if (z.file('word/document.xml')) return 'docx';
        if (z.file('ppt/presentation.xml')) return 'pptx';
        if (z.file('xl/workbook.xml')) return 'sheet';
        if (z.file('QuickLook/Preview.pdf') || z.file('preview.jpg')) return 'iwork';
      } catch (e) { /* مو zip سليم */ }
      return 'media';
    }
    if (head[0] === 0xD0 && head[1] === 0xCF && head[2] === 0x11 && head[3] === 0xE0) return 'old';
    if (head.indexOf(0) !== -1 && !(head[0] === 0xFF && head[1] === 0xFE) && !(head[0] === 0xFE && head[1] === 0xFF)) return 'media';
    return 'text';
  }

  async function detect(file) {
    let k = kindByName(file);
    if (!k || k === 'text') { const s = await sniff(file); if (!k || s !== 'text') k = s; }
    return { kind: k, label: LABEL[k] || 'ملف', ext: extOf(file.name) };
  }

  // ---------- أدوات ----------
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const frame = () => new Promise(r => requestAnimationFrame(() => r()));
  function toBlob(c, type, q) { return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Fail('CANVAS')), type, q)); }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  const hasArabic = s => /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s || '');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function decodeText(buf) {
    const u8 = new Uint8Array(buf);
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8);
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { /* نجرب الترميز العربي القديم */ }
    try { return new TextDecoder('windows-1256').decode(u8); } catch (e) { return new TextDecoder().decode(u8); }
  }

  function lenPx(v, fallback) {
    const m = /^(-?[\d.]+)(pt|px|in|cm|mm)?$/.exec(String(v || '').trim());
    if (!m) return fallback;
    const n = parseFloat(m[1]);
    return n * ({ pt: 4 / 3, px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 }[m[2] || 'px']);
  }

  // ---------- منطقة رسم مخفية ----------
  function stage() {
    let s = document.getElementById('stage');
    if (!s) {
      s = document.createElement('div');
      s.id = 'stage';
      s.setAttribute('aria-hidden', 'true');
      document.body.appendChild(s);
    }
    const box = document.createElement('div');
    box.className = 'stage-box';
    s.appendChild(box);
    return box;
  }

  async function settle(root) {
    const imgs = [...root.querySelectorAll('img')];
    await Promise.all(imgs.map(i => (i.complete ? (i.decode ? i.decode().catch(() => {}) : null) : new Promise(r => { i.onload = i.onerror = r; }))));
    try { await document.fonts.ready; } catch (e) { /* عادي */ }
    await frame(); await frame();
  }

  // ---------- تقسيم المحتوى على صفحات ----------
  const SPLIT_TAGS = /^(TABLE|TBODY|THEAD|TFOOT|UL|OL|DIV|SECTION|ARTICLE|BLOCKQUOTE|MAIN|DL|ASIDE|NAV|HEADER|FOOTER|FIGURE|DETAILS|FORM)$/;
  function splittable(el) {
    if (!SPLIT_TAGS.test(el.tagName) || !el.children.length) return false;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) return false;
    const d = getComputedStyle(el).display;
    if (el.tagName !== 'TABLE' && /flex|grid|inline/.test(d)) {
      if (!(/flex/.test(d) && /column/.test(getComputedStyle(el).flexDirection))) return false;
    }
    return true;
  }
  function skipEl(el) {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.position === 'absolute' || st.position === 'fixed') return true;
    const r = el.getBoundingClientRect();
    return !r.width && !r.height;
  }
  const HEADLIKE = /^(COLGROUP|COL|THEAD|CAPTION)$/;

  // يرجع وين ينقسم المحتوى: {i, inner} أو null لو كله داخل
  function findBreak(node, limit, top0) {
    const kids = [...node.children];
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i];
      if (skipEl(k)) continue;
      const r = k.getBoundingClientRect();
      if (r.bottom <= limit + 0.5) continue;
      const atTop = r.top <= top0 + 2;
      if (!atTop && r.top >= limit - 0.5) return { i };
      if (splittable(k)) {
        const inner = findBreak(k, limit, top0);
        if (inner && keepsContent(k, inner)) return { i, inner };
      }
      if (atTop) return i + 1 < kids.length ? { i: i + 1 } : null;
      return { i };
    }
    return null;
  }
  function keepsContent(el, br) {
    const kids = [...el.children];
    for (let j = 0; j < br.i; j++) if (!HEADLIKE.test(kids[j].tagName) && !skipEl(kids[j])) return true;
    return br.inner ? keepsContent(kids[br.i], br.inner) : false;
  }
  function applyBreak(node, br) {
    const kids = [...node.children];
    const rest = node.cloneNode(false);
    rest.removeAttribute('id');
    if (node.tagName === 'TABLE') {
      for (let j = 0; j < br.i; j++) if (kids[j].tagName === 'COLGROUP' || kids[j].tagName === 'THEAD') rest.appendChild(kids[j].cloneNode(true));
    }
    if (node.tagName === 'OL') {
      const kept = kids.slice(0, br.i).filter(k => k.tagName === 'LI').length;
      rest.setAttribute('start', (parseInt(node.getAttribute('start'), 10) || 1) + kept);
    }
    let from = br.i;
    if (br.inner) { rest.appendChild(applyBreak(kids[br.i], br.inner)); from = br.i + 1; }
    for (let j = from; j < kids.length; j++) rest.appendChild(kids[j]);
    return rest;
  }
  function contentBottom(el) {
    let b = el.getBoundingClientRect().top;
    for (const k of el.children) { if (skipEl(k)) continue; b = Math.max(b, k.getBoundingClientRect().bottom); }
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); b = Math.max(b, rg.getBoundingClientRect().bottom); }
    }
    return b;
  }
  function fixPage(page, flow, h) {
    Object.assign(page.style, { height: h + 'px', minHeight: '0', maxHeight: 'none', overflow: 'visible', display: 'flex', flexDirection: 'column' });
    Object.assign(flow.style, { flex: '1 1 0px', minHeight: '0', marginBottom: '0' });
  }
  const REPEAT = 'header, footer, .pg-head, .pg-foot';
  function paginate(first, getFlow, pageH, maxPages) {
    const out = [first];
    let cur = first;
    for (let g = 0; g < (maxPages || 600); g++) {
      const flow = getFlow(cur);
      if (!flow) break;
      fixPage(cur, flow, pageH);
      const fr = flow.getBoundingClientRect();
      if (contentBottom(flow) <= fr.bottom + 1) break;
      const br = findBreak(flow, fr.bottom, fr.top);
      if (!br) break;
      const rest = applyBreak(flow, br);
      if (!rest.children.length) break;
      const next = cur.cloneNode(false);
      next.dataset.cont = '1';
      for (const ch of [...cur.children]) {
        if (ch === flow) next.appendChild(rest);
        else if (ch.matches(REPEAT)) next.appendChild(ch.cloneNode(true));
      }
      cur.after(next);
      out.push(next);
      cur = next;
    }
    out.forEach(p => { p.style.overflow = 'hidden'; });
    return out;
  }

  // ترقيم القوائم (CSS counters) يضيع لما نصوّر كل صفحة لحالها، فنثبته يدوياً
  function bakeCounters(root, pages) {
    const vals = new Map();
    const parseList = (v, def) => {
      const res = [];
      if (!v || v === 'none') return res;
      const t = v.trim().split(/\s+/);
      for (let i = 0; i < t.length; i++) {
        const name = t[i];
        let n = def;
        if (i + 1 < t.length && /^-?\d+$/.test(t[i + 1])) { n = parseInt(t[i + 1], 10); i++; }
        res.push([name, n]);
      }
      return res;
    };
    const apply = st => {
      for (const [n, v] of parseList(st.counterReset, 0)) vals.set(n, v);
      for (const [n, v] of parseList(st.counterIncrement, 1)) vals.set(n, (vals.get(n) || 0) + v);
      for (const [n, v] of parseList(st.counterSet, 0)) vals.set(n, v);
    };
    const walk = el => {
      apply(getComputedStyle(el));
      apply(getComputedStyle(el, '::before'));
      for (const c of el.children) walk(c);
    };
    apply(getComputedStyle(root));
    for (const p of pages) {
      if (!p.dataset.cont) apply(getComputedStyle(p));
      const snap = [...vals].filter(([n]) => n !== 'list-item').map(([n, v]) => n + ' ' + v).join(' ');
      for (const c of p.children) walk(c);
      p.style.counterReset = snap || 'none';
    }
  }

  // ---------- تصوير الصفحات ----------
  async function rasterPages(pages, ctx, targetW) {
    await need('shot');
    const parts = [];
    let thumb = null;
    for (let i = 0; i < pages.length; i++) {
      ctx.step(i + 1, pages.length);
      const p = pages[i];
      const w = p.offsetWidth, h = p.offsetHeight;
      const scale = Math.min(3, targetW / w);
      const c = await modernScreenshot.domToCanvas(p, { scale, backgroundColor: '#ffffff', timeout: 30000 });
      const blob = await toBlob(c, 'image/jpeg', 0.9);
      if (!thumb) thumb = await makeThumb(c);
      const ptw = parseFloat(p.dataset.ptw) || w * PT, pth = parseFloat(p.dataset.pth) || h * PT;
      parts.push({ t: 'img', blob, w: c.width, h: c.height, fmt: 'jpg', pt: { w: ptw, h: pth } });
      c.width = c.height = 0;
      await sleep(0);
    }
    return { parts, thumb };
  }

  async function makeThumb(src) {
    const sw = src.width, sh = src.height;
    const k = 240 / Math.max(sw, sh);
    const c = canvas(sw * k, sh * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0, c.width, c.height);
    return toBlob(c, 'image/jpeg', 0.8);
  }

  // ---------- صفحاتنا (للنصوص والجداول) ----------
  function makePage(host, { w, h, pad, cls, dir, ptw, pth }) {
    const page = document.createElement('div');
    page.className = 'pg ' + (cls || '');
    Object.assign(page.style, { width: w + 'px', height: h + 'px', padding: pad.map(v => v + 'px').join(' ') });
    if (dir) page.dir = dir;
    if (ptw) { page.dataset.ptw = ptw; page.dataset.pth = pth; }
    const flow = document.createElement('div');
    flow.className = 'pg-flow';
    page.appendChild(flow);
    host.appendChild(page);
    return { page, flow };
  }
  const flowOf = p => p.querySelector(':scope > .pg-flow');

  // ---------- الصور ----------
  function exifOrientation(u8) {
    if (u8[0] !== 0xFF || u8[1] !== 0xD8) return 0;
    let i = 2;
    while (i + 4 < u8.length) {
      if (u8[i] !== 0xFF) return 0;
      const marker = u8[i + 1], len = (u8[i + 2] << 8) | u8[i + 3];
      if (marker === 0xE1 && u8[i + 4] === 0x45 && u8[i + 5] === 0x78 && u8[i + 6] === 0x69 && u8[i + 7] === 0x66) {
        const t = i + 10, le = u8[t] === 0x49;
        const r16 = o => le ? u8[o] | (u8[o + 1] << 8) : (u8[o] << 8) | u8[o + 1];
        const r32 = o => le ? (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0 : ((u8[o] << 24) | (u8[o + 1] << 16) | (u8[o + 2] << 8) | u8[o + 3]) >>> 0;
        const ifd = t + r32(t + 4), n = r16(ifd);
        for (let e = 0; e < n; e++) { const o = ifd + 2 + e * 12; if (r16(o) === 0x0112) return r16(o + 8); }
        return 1;
      }
      if (marker === 0xDA) return 0;
      i += 2 + len;
    }
    return 0;
  }
  function jpegSize(u8) {
    let i = 2;
    while (i + 9 < u8.length) {
      if (u8[i] !== 0xFF) return null;
      const m = u8[i + 1], len = (u8[i + 2] << 8) | u8[i + 3];
      if ((m >= 0xC0 && m <= 0xC3) || (m >= 0xC5 && m <= 0xC7) || (m >= 0xC9 && m <= 0xCB) || (m >= 0xCD && m <= 0xCF)) {
        return { h: (u8[i + 5] << 8) | u8[i + 6], w: (u8[i + 7] << 8) | u8[i + 8], comps: u8[i + 9] };
      }
      i += 2 + len;
    }
    return null;
  }

  async function decodeImage(blob, isSvg) {
    if (!isSvg && 'createImageBitmap' in window) {
      try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { /* نجرب الطريقة الثانية */ }
    }
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      let w = img.naturalWidth, h = img.naturalHeight;
      if (isSvg) {
        const k = 2400 / Math.max(w || 1, h || 1);
        if (!w || !h) { w = 2400; h = 2400; } else { w *= k; h *= k; }
      }
      if (!w || !h) throw new Fail('IMG');
      const c = canvas(w, h);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }

  async function imagePart(blob, name, maxSide) {
    maxSide = maxSide || 3200;
    const isSvg = /svg/.test(blob.type) || extOf(name) === 'svg';
    const isJpeg = /jpe?g/.test(blob.type) || /^(jpe?g|jfif|pjpeg|pjp)$/.test(extOf(name));
    if (isJpeg) {
      const u8 = new Uint8Array(await blob.arrayBuffer());
      const o = exifOrientation(u8), sz = jpegSize(u8);
      if (sz && o <= 1 && sz.comps !== 4 && Math.max(sz.w, sz.h) <= maxSide) {
        const src = await decodeImage(blob).catch(() => null);
        const thumb = src ? await makeThumb(src) : null;
        if (src && src.close) src.close();
        return { part: { t: 'img', blob: new Blob([u8], { type: 'image/jpeg' }), w: sz.w, h: sz.h, fmt: 'jpg', pt: null }, thumb };
      }
    }
    const src = await decodeImage(blob, isSvg);
    let w = src.width, h = src.height;
    const k = Math.min(1, maxSide / Math.max(w, h));
    w = Math.round(w * k); h = Math.round(h * k);
    const c = canvas(w, h);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    const png = (/png|gif|bmp|svg/.test(blob.type) || /^(png|apng|gif|bmp|svg|ico)$/.test(extOf(name))) && w * h <= 6e6;
    const out = await toBlob(c, png ? 'image/png' : 'image/jpeg', 0.92);
    const thumb = await makeThumb(c);
    c.width = c.height = 0;
    return { part: { t: 'img', blob: out, w, h, fmt: png ? 'png' : 'jpg', pt: null }, thumb };
  }

  async function doImage(file) {
    const { part, thumb } = await imagePart(file, file.name);
    return { parts: [part], pages: 1, thumb };
  }

  async function doHeic(file) {
    try {
      const bmp = await createImageBitmap(file);   // سفاري يفتحها مباشرة
      const c = canvas(bmp.width, bmp.height);
      c.getContext('2d').drawImage(bmp, 0, 0);
      bmp.close();
      const blob = await toBlob(c, 'image/jpeg', 0.92);
      c.width = c.height = 0;
      return doImage(new File([blob], baseName(file.name) + '.jpg', { type: 'image/jpeg' }));
    } catch (e) { /* نستخدم المحوّل */ }
    await need('heic');
    let out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
    if (Array.isArray(out)) out = out[0];
    return doImage(new File([out], baseName(file.name) + '.jpg', { type: 'image/jpeg' }));
  }

  // ---------- PDF ----------
  async function doPdf(file) {
    await need('pdflib');
    const bytes = new Uint8Array(await file.arrayBuffer());
    let doc;
    try { doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }); }
    catch (e) { throw new Fail('BAD_PDF'); }
    return { parts: [{ t: 'pdf', bytes, n: doc.getPageCount(), locked: !!doc.isEncrypted }], pages: doc.getPageCount(), thumb: null, locked: !!doc.isEncrypted };
  }

  // ---------- وورد ----------
  async function doDocx(file, ctx) {
    await need('docx', 'shot');
    const host = stage();
    try {
      ctx.say('يقرأ المستند…');
      await docx.renderAsync(await file.arrayBuffer(), host, host, {
        inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true, experimental: true,
        renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true, renderComments: false, renderChanges: false,
      });
      const wrap = host.querySelector('.docx-wrapper') || host;
      Object.assign(wrap.style, { background: 'transparent', padding: '0', alignItems: 'flex-start' });
      await settle(host);
      const sections = [...wrap.querySelectorAll(':scope > section.docx')];
      if (!sections.length) throw new Fail('EMPTY');
      const pages = [];
      for (const sec of sections) {
        Object.assign(sec.style, { boxShadow: 'none', margin: '0 0 24px' });
        const h = lenPx(sec.style.minHeight, A4PX.h);
        pages.push(...paginate(sec, p => p.querySelector(':scope > article'), h));
      }
      // نشيل الصفحات الفاضية (تطلع أحياناً من فواصل الصفحات)
      const filled = pages.filter(p => {
        const art = p.querySelector(':scope > article');
        const ok = art && (art.textContent.replace(/[\s\u00a0\u200b-\u200f]/g, '').length || art.querySelector('img, svg, canvas, table, hr, video, object'));
        if (!ok) p.remove();
        return ok;
      });
      if (filled.length) pages.splice(0, pages.length, ...filled);
      bakeCounters(wrap, pages);
      await frame();
      ctx.say('يجهّز الصفحات…');
      return { ...(await rasterPages(pages, ctx, PAGE_PX)), pages: pages.length };
    } finally { host.remove(); }
  }

  // ---------- باوربوينت ----------
  async function doPptx(file, ctx) {
    ctx.say('يحمّل قارئ العروض…');
    await need('pptx', 'shot');
    const host = stage();
    try {
      ctx.say('يقرأ العرض…');
      const W = 1280;
      host.style.width = W + 'px';
      const pv = pptxPreview.init(host, { width: W, mode: 'list' });
      await pv.preview(await file.arrayBuffer());
      await settle(host);
      if (host.querySelector('[_echarts_instance_]')) await sleep(1400); // الرسوم البيانية تتحرك أول ما تظهر
      const slides = [...host.querySelectorAll('.pptx-preview-slide-wrapper')];
      if (!slides.length) throw new Fail('EMPTY');
      const sw = (pv.pptx && pv.pptx.width) || 960, sh = (pv.pptx && pv.pptx.height) || 540;
      const ptw = Math.min(sw * PT, 1440), pth = ptw * sh / sw;
      slides.forEach(s => { s.style.margin = '0'; s.dataset.ptw = ptw; s.dataset.pth = pth; });
      ctx.say('يجهّز الشرائح…');
      const res = await rasterPages(slides, ctx, SLIDE_PX);
      try { pv.destroy(); } catch (e) { /* عادي */ }
      return { ...res, pages: slides.length };
    } finally { host.remove(); }
  }

  // ---------- إكسل وجداول ----------
  async function doSheet(file, ctx, ext) {
    await need('xlsx', 'shot');
    ctx.say('يقرأ الجدول…');
    let wb;
    const buf = await file.arrayBuffer();
    if (ext === 'csv' || ext === 'tsv') wb = XLSX.read(decodeText(buf), { type: 'string', raw: false, FS: ext === 'tsv' ? '\t' : undefined });
    else wb = XLSX.read(buf, { type: 'array', cellDates: true });
    const host = stage();
    try {
      const all = [];
      const wbRtl = !!(wb.Workbook && wb.Workbook.Views && wb.Workbook.Views[0] && wb.Workbook.Views[0].RTL);
      const visible = wb.SheetNames.filter((n, i) => {
        const m = wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets[i];
        const ws = wb.Sheets[n];
        return !(m && m.Hidden) && ws && ws['!ref'];
      });
      for (const name of visible) {
        const ws = wb.Sheets[name];
        let range = XLSX.utils.decode_range(ws['!ref']);
        let capped = false;
        if (range.e.r - range.s.r > 4000) { range.e.r = range.s.r + 4000; capped = true; }
        const html = XLSX.utils.sheet_to_html(ws, { header: '', footer: '', range: XLSX.utils.encode_range(range) });
        const tmp = document.createElement('div');
        tmp.innerHTML = html;
        const table = tmp.querySelector('table');
        if (!table) continue;
        table.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        // نشيل الصفوف الفاضية من آخر الجدول
        const rows = [...table.querySelectorAll('tr')];
        for (let i = rows.length - 1; i >= 0 && !rows[i].textContent.trim(); i--) rows[i].remove();
        if (!table.querySelector('tr')) continue;
        const text = table.textContent;
        const rtl = wbRtl || hasArabic(text);
        // أول صف عنوان؟ نكرره في كل صفحة
        const first = table.querySelector('tr');
        const cells = first ? [...first.children] : [];
        const filled = cells.filter(c => c.textContent.trim()).length;
        const tb = table.querySelector('tbody') || table;
        if (tb.children.length > 4 && filled >= Math.max(2, cells.length / 2) && cells.every(c => c.dataset.t !== 'n' && (c.rowSpan || 1) === 1)) {
          const thead = document.createElement('thead');
          thead.appendChild(first);
          table.insertBefore(thead, table.firstChild);
        }
        // نقيس عرض الجدول
        const meas = document.createElement('div');
        meas.className = 'pg-xl';
        meas.style.cssText = 'position:absolute;width:max-content;visibility:hidden';
        meas.dir = rtl ? 'rtl' : 'ltr';
        meas.appendChild(table);
        host.appendChild(meas);
        const tw = table.getBoundingClientRect().width;
        meas.remove();
        const PAD = 40;
        const land = tw > A4PX.w - 2 * PAD;
        const pw = land ? A4PX.h : A4PX.w, ph = land ? A4PX.w : A4PX.h;
        const k = Math.max(0.28, Math.min(1.35, (pw - 2 * PAD) / tw));   // الجداول الضيقة نكبّرها شوي
        const { page, flow } = makePage(host, {
          w: pw / k, h: ph / k, pad: [PAD / k, PAD / k, PAD / k, PAD / k], cls: 'pg-xl', dir: rtl ? 'rtl' : 'ltr',
          ptw: land ? A4.h : A4.w, pth: land ? A4.w : A4.h,
        });
        if (visible.length > 1 || capped) {
          const t = document.createElement('div');
          t.className = 'xl-title';
          t.textContent = name + (capped ? '  (أول 4000 صف)' : '');
          flow.appendChild(t);
        }
        flow.appendChild(table);
        await frame();
        all.push(...paginate(page, flowOf, ph / k));
      }
      if (!all.length) throw new Fail('EMPTY');
      ctx.say('يجهّز الصفحات…');
      return { ...(await rasterPages(all, ctx, PAGE_PX * 1.0)), pages: all.length };
    } finally { host.remove(); }
  }

  // ---------- نصوص ----------
  async function flowDoc(build, ctx, cls) {
    const host = stage();
    try {
      const { page, flow } = makePage(host, { w: A4PX.w, h: A4PX.h, pad: [64, 68, 64, 68], cls });
      build(flow);
      await settle(host);
      const pages = paginate(page, flowOf, A4PX.h);
      ctx.say('يجهّز الصفحات…');
      return { ...(await rasterPages(pages, ctx, PAGE_PX)), pages: pages.length };
    } finally { host.remove(); }
  }

  async function doText(file, ctx, ext) {
    let text = decodeText(await file.arrayBuffer()).replace(/\r\n?/g, '\n');
    if (ext === 'json') { try { text = JSON.stringify(JSON.parse(text), null, 2); } catch (e) { /* نخليه مثل ما هو */ } }
    let lines = text.split('\n');
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length) throw new Fail('EMPTY');
    if (lines.length > 30000) lines = lines.slice(0, 30000);
    const mono = CODE.has(ext);
    const ar = (text.match(/[\u0600-\u06FF]/g) || []).length, la = (text.match(/[A-Za-z]/g) || []).length;
    const rtlDoc = !mono && ar > 0 && ar >= la * 0.5;
    return flowDoc(flow => {
      const frag = document.createDocumentFragment();
      for (const ln of lines) {
        const d = document.createElement('div');
        d.className = 'ln';
        if (ln.trim()) { d.textContent = ln; if (!mono) d.dir = hasArabic(ln) ? 'rtl' : 'auto'; } else d.innerHTML = '&nbsp;';
        frag.appendChild(d);
      }
      flow.appendChild(frag);
      flow.dir = mono ? 'ltr' : rtlDoc ? 'rtl' : 'ltr';
    }, ctx, mono ? 'pg-txt pg-mono' : 'pg-txt');
  }

  function sanitize(root) {
    root.querySelectorAll('script, style, link, meta, base, iframe, frame, frameset, object, embed, form, input, button, select, textarea, noscript, template').forEach(e => e.remove());
    root.querySelectorAll('*').forEach(el => {
      for (const a of [...el.attributes]) {
        const n = a.name.toLowerCase(), v = a.value.trim().toLowerCase();
        if (n.startsWith('on') || n === 'srcset' || ((n === 'href' || n === 'src' || n === 'xlink:href') && v.startsWith('javascript:'))) el.removeAttribute(a.name);
      }
      if (el.tagName === 'IMG' && !/^(data:|blob:)/i.test(el.getAttribute('src') || '')) el.remove();
    });
    // الأكواد الطويلة: كل سطر لحاله عشان تنقسم على الصفحات
    root.querySelectorAll('pre').forEach(pre => {
      const box = document.createElement('div');
      box.className = 'pre';
      box.dir = 'ltr';
      for (const ln of pre.textContent.replace(/\n$/, '').split('\n')) {
        const d = document.createElement('div');
        d.textContent = ln || ' ';
        box.appendChild(d);
      }
      pre.replaceWith(box);
    });
    root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th, blockquote, dd, dt').forEach(el => { if (!el.hasAttribute('dir')) el.dir = 'auto'; });
  }

  async function doMarkdown(file, ctx) {
    await need('md');
    const text = decodeText(await file.arrayBuffer());
    const html = marked.parse(text, { gfm: true, breaks: false });
    const d = new DOMParser().parseFromString('<!doctype html><body>' + html, 'text/html');
    sanitize(d.body);   // ننظف قبل ما يدخل الصفحة
    return flowDoc(flow => {
      flow.append(...d.body.childNodes);
      if (hasArabic(text)) flow.dir = 'rtl';
    }, ctx, 'pg-md');
  }

  async function doHtml(file, ctx) {
    const text = decodeText(await file.arrayBuffer());
    const d = new DOMParser().parseFromString(text, 'text/html');
    const body = d.body;
    if (!body || !body.textContent.trim()) throw new Fail('EMPTY');
    const dir = (d.documentElement.getAttribute('dir') || body.getAttribute('dir') || (hasArabic(body.textContent) ? 'rtl' : '')).toLowerCase();
    sanitize(body);   // ننظف قبل ما يدخل الصفحة
    return flowDoc(flow => {
      flow.append(...body.childNodes);
      if (dir === 'rtl' || dir === 'ltr') flow.dir = dir;
    }, ctx, 'pg-md');
  }

  // ---------- ملفات آبل (Pages / Keynote) ----------
  async function doIwork(file) {
    await need('zip');
    const z = await JSZip.loadAsync(file);
    const pdf = z.file('QuickLook/Preview.pdf');
    if (pdf) return { ...(await doPdf(new File([await pdf.async('uint8array')], 'preview.pdf', { type: 'application/pdf' }))) };
    const jpg = z.file('preview.jpg') || z.file('QuickLook/Thumbnail.jpg');
    if (jpg) {
      const r = await doImage(new File([await jpg.async('blob')], 'preview.jpg', { type: 'image/jpeg' }));
      r.note = 'آبل تحفظ أول صفحة بس داخل الملف. صدّره PDF من التطبيق عشان يطلع كامل';
      return r;
    }
    throw new Fail('IWORK');
  }

  // ---------- المدخل الرئيسي لكل ملف ----------
  async function convert(file, kind, ctx) {
    const ext = extOf(file.name);
    switch (kind) {
      case 'pdf': return doPdf(file);
      case 'image': return doImage(file);
      case 'heic': return doHeic(file);
      case 'docx': return doDocx(file, ctx);
      case 'pptx': return doPptx(file, ctx);
      case 'sheet':
        if (ext === 'numbers') { try { return await doSheet(file, ctx, ext); } catch (e) { return doIwork(file); } }
        return doSheet(file, ctx, ext);
      case 'md': return doMarkdown(file, ctx);
      case 'html': return doHtml(file, ctx);
      case 'iwork': return doIwork(file);
      case 'text': return doText(file, ctx, ext);
      case 'old': throw new Fail('OLD');
      default: throw new Fail('UNSUPPORTED');
    }
  }

  // ---------- تجميع ملف الـ PDF ----------
  async function shrink(part, small) {
    if (!small) return part;
    const max = part.pt ? 1240 : 1700;          // صفحات المستندات ≈150dpi، الصور 1700px
    const big = Math.max(part.w, part.h);
    const needs = big > max * 1.05 || part.fmt === 'png' || part.blob.size > 450000;
    if (!needs) return part;
    const src = await createImageBitmap(part.blob);
    const k = Math.min(1, max / big);
    const c = canvas(part.w * k, part.h * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, c.width, c.height);
    src.close();
    const blob = await toBlob(c, 'image/jpeg', part.pt ? 0.76 : 0.72);
    const res = { ...part, blob, w: c.width, h: c.height, fmt: 'jpg' };
    c.width = c.height = 0;
    return blob.size < part.blob.size ? res : part;
  }

  async function addImagePage(doc, part, mode, small) {
    const p = await shrink(part, small);
    const bytes = new Uint8Array(await p.blob.arrayBuffer());
    const img = p.fmt === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    let pw, ph, x = 0, y = 0, dw, dh;
    if (p.pt) { pw = p.pt.w; ph = p.pt.h; dw = pw; dh = ph; }
    else if (mode === 'fit') { const k = A4.h / Math.max(p.w, p.h); pw = dw = p.w * k; ph = dh = p.h * k; }
    else {
      const land = p.w > p.h * 1.08;
      pw = land ? A4.h : A4.w; ph = land ? A4.w : A4.h;
      const m = 22, k = Math.min((pw - 2 * m) / p.w, (ph - 2 * m) / p.h);
      dw = p.w * k; dh = p.h * k; x = (pw - dw) / 2; y = (ph - dh) / 2;
    }
    doc.addPage([pw, ph]).drawImage(img, { x, y, width: dw, height: dh });
  }

  async function assemble(items, opts, onStep) {
    await need('pdflib');
    const { PDFDocument } = PDFLib;
    // ملف PDF واحد بدون تعديل؟ نرجعه مثل ما هو
    if (items.length === 1 && items[0].out.parts.length === 1 && items[0].out.parts[0].t === 'pdf') return items[0].out.parts[0].bytes;
    const doc = await PDFDocument.create();
    let n = 0;
    const total = items.reduce((s, it) => s + it.out.parts.length, 0);
    for (const it of items) {
      for (const part of it.out.parts) {
        onStep && onStep(++n, total);
        if (part.t === 'pdf') {
          const src = await PDFDocument.load(part.bytes, { ignoreEncryption: true, updateMetadata: false });
          const pages = await doc.copyPages(src, src.getPageIndices());
          pages.forEach(pg => doc.addPage(pg));
        } else {
          await addImagePage(doc, part, opts.imgMode, opts.small);
        }
        await sleep(0);
      }
    }
    doc.setTitle(opts.title || 'PDF');
    doc.setCreator('حوّل');
    doc.setProducer('حوّل · abdulrahmanalhussinan.github.io/topdf');
    doc.setLanguage('ar');
    return doc.save({ useObjectStreams: true });
  }

  window.Engine = { detect, convert, assemble, baseName, extOf, Fail, LABEL, need };
})();
