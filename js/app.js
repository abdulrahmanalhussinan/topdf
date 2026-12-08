/* حوّل — الواجهة */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);

  // ---------- أيقونات ----------
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    camera: '<path d="M4 8.5h3.2L9 6h6l1.8 2.5H20V19H4z"/><circle cx="12" cy="13.2" r="3.3"/>',
    clip: '<rect x="8.5" y="3" width="7" height="4" rx="1"/><path d="M8.5 5H6.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2"/>',
    arrow: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    down: '<path d="M12 4v11.5M7.5 11 12 15.5 16.5 11M5 20h14"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    up: '<path d="M6 14.5 12 8.5l6 6"/>',
    dn: '<path d="M6 9.5l6 6 6-6"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    check: '<path d="M5 12.5 9.5 17 19 7.5"/>',
    alert: '<path d="M12 7.5v6M12 16.6v.4"/><circle cx="12" cy="12" r="9.2"/>',
    retry: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/>',
  };
  const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
  const paintIcons = (root = document) => root.querySelectorAll('i[data-ic]').forEach(i => { if (!i.firstChild) i.innerHTML = ic(i.dataset.ic); });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- الحالة ----------
  const S = { items: [], opts: { merge: '1', img: 'a4', q: 'hi' }, name: '', nameTouched: false, outs: null, busy: false };
  try { Object.assign(S.opts, JSON.parse(localStorage.getItem('topdf.opts') || '{}')); } catch (e) { /* عادي */ }
  let uid = 0;

  // ---------- نصوص مساعدة ----------
  function pagesTxt(n) {
    if (n === 1) return 'صفحة وحدة';
    if (n === 2) return 'صفحتين';
    if (n >= 3 && n <= 10) return n + ' صفحات';
    return n + ' صفحة';
  }
  function filesTxt(n) { return n === 1 ? 'ملف واحد' : n === 2 ? 'ملفين' : n <= 10 ? n + ' ملفات' : n + ' ملف'; }
  function sizeTxt(b) {
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB';
    return (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
  }
  const KIND_TONE = { pdf: 'red', image: 'green', heic: 'green', docx: 'blue', pptx: 'orange', sheet: 'teal', md: 'grey', text: 'grey', html: 'grey', iwork: 'grey', old: 'grey', media: 'grey' };

  function errText(e, it) {
    const c = e && e.code, ext = (it.ext || '').toUpperCase();
    if (c === 'OLD') {
      if (/^(DOC|DOT|RTF|ODT|WPS|WPD)$/.test(ext)) return 'صيغة ' + ext + ' قديمة. افتحه في وورد واحفظه DOCX وحطه هنا';
      if (/^(PPT|PPS|POT|ODP)$/.test(ext)) return 'صيغة ' + ext + ' قديمة. افتحه في باوربوينت واحفظه PPTX وحطه هنا';
      return 'هالصيغة ما تتحول داخل المتصفح';
    }
    if (c === 'BAD_PDF') return 'ملف PDF خربان أو ما ينقرأ';
    if (c === 'NET') return 'أول مرة يحتاج نت عشان يحمّل القارئ. شغّل النت وجرّب';
    if (c === 'EMPTY') return 'الملف فاضي';
    if (c === 'IWORK') return 'صدّره PDF من تطبيق آبل وحطه هنا';
    if (c === 'UNSUPPORTED' || it.kind === 'media') return 'هالنوع (فيديو، صوت، مضغوط) ما يصير PDF';
    return 'ما قدرت أحوّله. جرّب تحفظه بصيغة ثانية';
  }

  // ---------- إضافة الملفات ----------
  function addFiles(list) {
    const files = [...(list || [])].filter(f => f && typeof f.size === 'number');
    if (!files.length) return;
    invalidate();
    const wasEmpty = !S.items.length;
    for (const f of files) {
      const ext = Engine.extOf(f.name);
      S.items.push({ id: ++uid, file: f, name: f.name || 'ملف', size: f.size, ext, kind: '', label: '', status: 'wait', msg: 'بالدور…', out: null, thumbUrl: null });
    }
    if (!S.nameTouched) autoName();
    renderList();
    renderChrome();
    if (wasEmpty) setTimeout(() => $('#list').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    pump();
  }

  let running = false;
  async function pump() {
    if (running) return;
    running = true;
    try {
      for (;;) {
        const it = S.items.find(x => x.status === 'wait');
        if (!it) break;
        it.status = 'work'; it.msg = 'يحوّل…';
        renderItem(it); renderChrome();
        try {
          if (!it.kind) {
            const d = await Engine.detect(it.file);
            it.kind = d.kind; it.label = d.label;
            renderItem(it); renderChrome();
          }
          const ctx = {
            say: m => { it.msg = m; renderItem(it); },
            step: (i, n) => { it.msg = n > 1 ? `صفحة ${i} من ${n}` : 'يجهّز…'; renderItem(it); },
          };
          const out = await Engine.convert(it.file, it.kind, ctx);
          it.out = out;
          it.status = 'ok'; it.msg = '';
          if (out.thumb) it.thumbUrl = URL.createObjectURL(out.thumb);
        } catch (e) {
          console.error(e);
          it.status = 'err';
          it.msg = errText(e, it);
          it.retry = e && e.code === 'NET';
        }
        if (S.items.includes(it)) renderItem(it);
        renderChrome();
      }
    } finally { running = false; renderChrome(); }
  }

  function autoName() {
    const first = S.items[0];
    S.name = first ? Engine.baseName(first.name) : '';
    $('#name').value = S.name;
  }
  function cleanName(s) { return (s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.pdf$/i, '').slice(0, 120); }
  function outName() { return (cleanName(S.name) || cleanName($('#name').placeholder) || 'ملف') + '.pdf'; }

  // ---------- الرسم ----------
  function thumbHTML(it) {
    if (it.thumbUrl) return `<img src="${it.thumbUrl}" alt="">`;
    const tone = KIND_TONE[it.kind] || 'grey';
    const ext = (it.ext || it.label || '؟').slice(0, 4).toUpperCase();
    return `<span class="badge t-${tone}">${esc(ext)}</span>`;
  }
  function metaHTML(it) {
    const bits = [];
    if (it.label) bits.push(esc(it.label));
    if (it.status === 'ok' && it.out) bits.push(pagesTxt(it.out.pages));
    bits.push(`<span dir="ltr">${sizeTxt(it.size)}</span>`);
    return bits.join('<i class="dot"></i>');
  }
  function statusHTML(it) {
    if (it.status === 'work') return `<span class="st st-work"><span class="spin"></span>${esc(it.msg)}</span>`;
    if (it.status === 'wait') return `<span class="st st-wait">${esc(it.msg)}</span>`;
    if (it.status === 'err') return `<span class="st st-err">${ic('alert')}${esc(it.msg)}${it.retry ? ` <button type="button" class="link" data-act="retry">${ic('retry')}جرّب مرة ثانية</button>` : ''}</span>`;
    const notes = [];
    if (it.out && it.out.locked) notes.push('مقفول بكلمة سر، بيطلع ملف لحاله مثل ما هو');
    if (it.out && it.out.note) notes.push(it.out.note);
    return `<span class="st st-ok">${ic('check')}جاهز</span>${notes.map(n => `<span class="st st-note">${esc(n)}</span>`).join('')}`;
  }
  function rowHTML(it, i, n) {
    return `<div class="th">${thumbHTML(it)}</div>
      <div class="it-b">
        <b class="it-n" dir="auto" title="${esc(it.name)}">${esc(it.name)}</b>
        <span class="it-m">${metaHTML(it)}</span>
        <span class="it-s">${statusHTML(it)}</span>
      </div>
      <div class="it-a">
        ${n > 1 ? `<button type="button" class="ib" data-act="up" aria-label="فوق" ${i === 0 ? 'disabled' : ''}>${ic('up')}</button>
        <button type="button" class="ib" data-act="dn" aria-label="تحت" ${i === n - 1 ? 'disabled' : ''}>${ic('dn')}</button>` : ''}
        <button type="button" class="ib rm" data-act="rm" aria-label="شيل">${ic('x')}</button>
      </div>`;
  }
  function renderList() {
    const ol = $('#items');
    ol.innerHTML = '';
    S.items.forEach((it, i) => {
      const li = document.createElement('li');
      li.className = 'it is-' + it.status;
      li.dataset.id = it.id;
      li.innerHTML = rowHTML(it, i, S.items.length);
      ol.appendChild(li);
    });
  }
  function renderItem(it) {
    const li = document.querySelector(`.it[data-id="${it.id}"]`);
    if (!li) return;
    const i = S.items.indexOf(it);
    li.className = 'it is-' + it.status;
    li.innerHTML = rowHTML(it, i, S.items.length);
  }
  function renderChrome() {
    const n = S.items.length;
    $('#list').hidden = !n;
    $('#opts').hidden = !n;
    $('#count').textContent = n ? String(n) : '';
    const ok = S.items.filter(i => i.status === 'ok');
    const working = S.items.some(i => i.status === 'wait' || i.status === 'work');
    $('#segMerge').hidden = ok.length < 2;
    $('#segImg').hidden = !S.items.some(i => i.kind === 'image' || i.kind === 'heic');
    document.querySelectorAll('.seg').forEach(seg => {
      const key = seg.dataset.opt;
      seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S.opts[key]));
    });
    $('#name').placeholder = S.items[0] ? Engine.baseName(S.items[0].name) : 'ملف';
    const showGo = n > 0 && !S.outs;
    $('#gobar').hidden = !showGo;
    document.body.classList.toggle('has-go', showGo);
    const go = $('#go');
    go.disabled = S.busy || working || !ok.length;
    let t = 'حوّل إلى PDF';
    if (S.busy) t = 'يجهّز ملف الـ PDF…';
    else if (working) t = 'لحظة، يقرأ الملفات…';
    else if (!ok.length) t = 'ما فيه ملف ينفع يتحول';
    $('#goTxt').textContent = t;
    go.classList.toggle('busy', S.busy || working);
  }

  function invalidate() {
    if (!S.outs) return;
    S.outs.forEach(o => o.url && URL.revokeObjectURL(o.url));
    S.outs = null;
    $('#result').hidden = true;
    renderChrome();
  }

  // ---------- التجميع ----------
  async function build() {
    const ready = S.items.filter(i => i.status === 'ok');
    if (!ready.length || S.busy) return;
    S.busy = true;
    renderChrome();
    const setGo = t => { $('#goTxt').textContent = t; };
    try {
      const opts = { imgMode: S.opts.img, small: S.opts.q === 'lo' };
      const merge = S.opts.merge === '1' || ready.length === 1;
      const outs = [];
      const used = new Set();
      const uniq = name => { let n = name, k = 2; while (used.has(n.toLowerCase())) n = name.replace(/\.pdf$/i, '') + ' (' + (k++) + ').pdf'; used.add(n.toLowerCase()); return n; };
      if (merge) {
        const locked = ready.filter(i => i.out.locked);
        const rest = ready.filter(i => !i.out.locked);
        if (rest.length) {
          const bytes = await Engine.assemble(rest, { ...opts, title: outName().replace(/\.pdf$/i, '') }, (i, n) => setGo(`يجهّز الصفحة ${i} من ${n}…`));
          outs.push({ name: uniq(outName()), bytes, pages: rest.reduce((s, i) => s + i.out.pages, 0) });
        }
        for (const it of locked) outs.push({ name: uniq(Engine.baseName(it.name) + '.pdf'), bytes: it.out.parts[0].bytes, pages: it.out.pages });
        if (locked.length && rest.length) toast('فيه PDF مقفول بكلمة سر، طلعته ملف لحاله');
      } else {
        for (const it of ready) {
          const bytes = await Engine.assemble([it], { ...opts, title: Engine.baseName(it.name) });
          outs.push({ name: uniq(Engine.baseName(it.name) + '.pdf'), bytes, pages: it.out.pages });
        }
      }
      S.outs = outs.map(o => ({ ...o, file: new File([o.bytes], o.name, { type: 'application/pdf' }), url: null }));
      showResult();
    } catch (e) {
      console.error(e);
      toast('صار خطأ وقت التجميع. جرّب مرة ثانية');
    } finally {
      S.busy = false;
      renderChrome();
    }
  }

  function showResult() {
    const outs = S.outs;
    const pages = outs.reduce((s, o) => s + o.pages, 0);
    const size = outs.reduce((s, o) => s + o.file.size, 0);
    $('#rPages').textContent = pages;
    $('.doc-l').textContent = pages === 1 ? 'صفحة' : pages === 2 ? 'صفحتين' : pages <= 10 ? 'صفحات' : 'صفحة';
    if (outs.length === 1) {
      $('#rName').textContent = outs[0].name;
      $('#rInfo').innerHTML = esc(pagesTxt(pages)) + '  ·  <span dir="ltr">' + sizeTxt(size) + '</span>';
      $('#outs').hidden = true;
      $('#open').hidden = false;
      $('#send').lastChild.textContent = 'أرسل';
      $('#dl').lastChild.textContent = 'نزّل';
    } else {
      $('#rName').textContent = filesTxt(outs.length) + ' PDF';
      $('#rInfo').innerHTML = esc(pagesTxt(pages)) + '  ·  <span dir="ltr">' + sizeTxt(size) + '</span>';
      $('#open').hidden = true;
      $('#send').lastChild.textContent = 'أرسلها كلها';
      $('#dl').lastChild.textContent = 'نزّلها كلها';
      const ol = $('#outs');
      ol.innerHTML = outs.map((o, i) => `<li><span class="o-n" dir="auto">${esc(o.name)}</span><span class="o-m">${pagesTxt(o.pages)} · <span dir="ltr">${sizeTxt(o.file.size)}</span></span>
        <span class="o-a"><button type="button" class="ib" data-out="send" data-i="${i}" aria-label="أرسل">${ic('share')}</button><button type="button" class="ib" data-out="dl" data-i="${i}" aria-label="نزّل">${ic('down')}</button><button type="button" class="ib" data-out="open" data-i="${i}" aria-label="افتح">${ic('eye')}</button></span></li>`).join('');
      ol.hidden = false;
    }
    $('#result').hidden = false;
    renderChrome();
    setTimeout(() => $('#result').scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  }

  // ---------- الإرسال والتنزيل ----------
  async function share(outs) {
    const files = outs.map(o => o.file);
    const data = { files };
    if (navigator.canShare && navigator.canShare(data)) {
      try { await navigator.share(data); return; } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.warn(e);
      }
    }
    outs.forEach((o, i) => setTimeout(() => download(o), i * 400));
    toast('جهازك ما يدعم الإرسال المباشر، فنزّلته لك. أرسله من التنزيلات');
  }
  function urlOf(o) { return o.url || (o.url = URL.createObjectURL(o.file)); }
  function download(o) {
    const a = document.createElement('a');
    a.href = urlOf(o);
    a.download = o.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  function openOut(o) {
    const w = window.open(urlOf(o), '_blank');
    if (!w) download(o);
  }

  // ---------- تنبيه ----------
  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 3800);
  }

  // ---------- الأحداث ----------
  function bind() {
    paintIcons();
    const input = $('#files');
    $('#pick').addEventListener('click', () => input.click());
    $('#more').addEventListener('click', () => input.click());
    $('.drop-txt').addEventListener('click', () => input.click());
    input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
    const cam = $('#camIn');
    $('#cam').addEventListener('click', () => cam.click());
    cam.addEventListener('change', () => {
      const f = cam.files && cam.files[0];
      if (f) {
        const d = new Date(), p = v => String(v).padStart(2, '0');
        const name = `ورقة ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}.${Engine.extOf(f.name) || 'jpg'}`;
        addFiles([new File([f], name, { type: f.type || 'image/jpeg' })]);
      }
      cam.value = '';
    });
    $('#paste').addEventListener('click', async () => {
      if (!navigator.clipboard || !navigator.clipboard.read) { toast('اضغط Ctrl + V عشان تلصق'); return; }
      try {
        const items = await navigator.clipboard.read();
        const files = [];
        for (const ci of items) {
          const type = ci.types.find(t => t.startsWith('image/'));
          if (type) { const b = await ci.getType(type); files.push(new File([b], 'لصق ' + (files.length + 1) + '.' + (type.split('/')[1] || 'png'), { type })); }
        }
        if (files.length) addFiles(files); else toast('ما لقيت صورة منسوخة. انسخ صورة أو ملف وجرّب');
      } catch (e) { toast('اضغط Ctrl + V عشان تلصق'); }
    });
    document.addEventListener('paste', e => {
      if (e.target && e.target.id === 'name') return;
      const fl = e.clipboardData && e.clipboardData.files;
      if (fl && fl.length) { e.preventDefault(); addFiles(fl); }
    });

    // السحب والإفلات
    const mask = $('#dropmask');
    let depth = 0;
    const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
    window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; mask.classList.add('show'); });
    window.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    window.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) mask.classList.remove('show'); });
    window.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; mask.classList.remove('show'); addFiles(e.dataTransfer.files); });

    // القائمة
    $('#items').addEventListener('click', e => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      const li = b.closest('.it');
      const it = S.items.find(x => String(x.id) === li.dataset.id);
      if (!it) return;
      const i = S.items.indexOf(it);
      const act = b.dataset.act;
      if (act === 'rm') {
        S.items.splice(i, 1);
        if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
        if (!S.nameTouched) autoName();
      } else if (act === 'up' && i > 0) {
        [S.items[i - 1], S.items[i]] = [S.items[i], S.items[i - 1]];
        if (!S.nameTouched) autoName();
      } else if (act === 'dn' && i < S.items.length - 1) {
        [S.items[i + 1], S.items[i]] = [S.items[i], S.items[i + 1]];
        if (!S.nameTouched) autoName();
      } else if (act === 'retry') {
        it.status = 'wait'; it.msg = 'بالدور…'; it.retry = false;
        renderItem(it); pump();
        return;
      }
      invalidate();
      renderList();
      renderChrome();
    });
    $('#clear').addEventListener('click', clearAll);
    $('#again').addEventListener('click', () => { clearAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

    // الإعدادات
    document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      S.opts[seg.dataset.opt] = b.dataset.v;
      try { localStorage.setItem('topdf.opts', JSON.stringify(S.opts)); } catch (err) { /* عادي */ }
      invalidate();
      renderChrome();
    }));
    $('#name').addEventListener('input', e => { S.name = e.target.value; S.nameTouched = !!e.target.value.trim(); invalidate(); });

    // التحويل والنتيجة
    $('#go').addEventListener('click', build);
    $('#send').addEventListener('click', () => S.outs && share(S.outs));
    $('#dl').addEventListener('click', () => S.outs && S.outs.forEach((o, i) => setTimeout(() => download(o), i * 400)));
    $('#open').addEventListener('click', () => S.outs && openOut(S.outs[0]));
    $('#outs').addEventListener('click', e => {
      const b = e.target.closest('button[data-out]');
      if (!b || !S.outs) return;
      const o = S.outs[+b.dataset.i];
      if (b.dataset.out === 'send') share([o]);
      else if (b.dataset.out === 'dl') download(o);
      else openOut(o);
    });
  }

  function clearAll() {
    S.items.forEach(it => it.thumbUrl && URL.revokeObjectURL(it.thumbUrl));
    S.items = [];
    S.nameTouched = false;
    autoName();
    invalidate();
    renderList();
    renderChrome();
  }

  // ملفات جاية من «مشاركة» في الجوال (أندرويد) أو «فتح باستخدام» في الكمبيوتر
  async function inbox() {
    if (!/[?&]share=1/.test(location.search) || !('caches' in window)) return;
    history.replaceState(null, '', location.pathname);
    try {
      const c = await caches.open('topdf-inbox');
      const keys = await c.keys();
      const files = [];
      for (const k of keys) {
        const r = await c.match(k);
        if (r && !k.url.endsWith('/__text')) {
          const b = await r.blob();
          files.push(new File([b], decodeURIComponent(r.headers.get('x-name') || 'ملف'), { type: b.type }));
        }
        await c.delete(k);
      }
      if (files.length) addFiles(files);
    } catch (e) { console.error(e); }
  }

  function init() {
    bind();
    renderChrome();
    inbox();
    if ('launchQueue' in window) {
      window.launchQueue.setConsumer(async p => {
        if (p.files && p.files.length) addFiles(await Promise.all(p.files.map(h => h.getFile())));
      });
    }
    if ('serviceWorker' in navigator && !/[?&]nosw/.test(location.search)) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  window.__topdf = { S, addFiles };
  init();
})();
