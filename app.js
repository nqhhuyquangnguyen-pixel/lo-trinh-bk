/* Giao diện: trạng thái, nhập PDF, kế hoạch học kỳ, điểm. Phần thời khóa biểu nằm ở tkb.js. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const KEY = 'lo-trinh-bk:v1', uid = () => Math.random().toString(36).slice(2, 9);
  const f2 = x => x == null ? '–' : BK.round(x, 2).toFixed(2).replace('.', ',');

  /* ───────── trạng thái ───────── */
  let S, past = [];
  const course = code => S.custom[code] || S.cur.courses[code] || { code, name: code, credits: 0, pre: '' };
  const label = t => t.s === 3 ? `HK hè ${t.y}–${t.y + 1}` : `HK${t.s} ${t.y}–${t.y + 1}`;
  const short = t => `HK${String(t.y).slice(2)}${t.s}`;
  const cap = t => t.s === 3 ? S.set.capSum : S.set.cap;
  const crOf = it => it.code ? course(it.code).credits : it.slot.credits;
  const sortTerms = () => S.terms.sort((a, b) => a.y - b.y || a.s - b.s);

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* trình duyệt chặn lưu: vẫn dùng được trong phiên này */ }
  }
  /** Mọi thay đổi đi qua đây để có hoàn tác. */
  function change(fn, msg) {
    past.push(JSON.stringify(S));
    if (past.length > 60) past.shift();
    fn();
    sortTerms(); save(); render();
    if (msg) toast(msg);
  }

  function schoolPlan(track) {
    const c = S.cur, y0 = c.meta.year || new Date().getFullYear(), byN = new Map();
    for (const p of c.plan) {
      const cur = byN.get(p.n);
      /* Nhiều chuyên ngành: lấy đúng kế hoạch đã chọn, học kỳ nào không có riêng thì dùng phần chung. */
      if (!cur || p.track === track) byN.set(p.n, p);
    }
    return [...byN.values()].map(p => ({
      id: uid(), y: y0 + Math.floor((p.n - 1) / 2), s: (p.n - 1) % 2 + 1, est: false,
      items: p.items.map(i => i.code ? { id: uid(), code: i.code } : { id: uid(), slot: { name: i.group, credits: i.credits, options: i.options } })
    }));
  }
  function load(cur, demo) {
    const keep = S && S.set;
    S = { v: 1, demo: !!demo, cur, track: cur.tracks.length > 1 ? cur.tracks[1] : cur.tracks[0] || '', custom: {}, terms: [], tkb: {},
      set: Object.assign({ cap: 25, capSum: 12, min: 11, countF: true, target: 3.2, auto: 18 }, keep) };
    S.terms = schoolPlan(S.track);
    if (!S.terms.length) for (let i = 0; i < 8; i++) S.terms.push({ id: uid(), y: (cur.meta.year || new Date().getFullYear()) + (i >> 1), s: i % 2 + 1, est: false, items: [] });
    if (demo) {
      const g = { MT1007: '8', MT1003: '7.5', LA1003: '9', PH1003: '6.5', PH1007: '8.5', CI1001: '8', MT1005: '3.5', CH1003: '7', LA1005: '8.5', CI1033: '8', CI1069: '7.5' };
      for (const t of S.terms) for (const i of t.items) if (g[i.code]) i.g = g[i.code];
      S.terms[2].items.push({ id: uid(), code: 'MT1005', g: '' });
      S.tkb = { key: short(S.terms[2]), d: { [short(S.terms[2])]: TKB.sample() } };
    }
  }

  /* ───────── tính toán dùng chung ───────── */
  function where() {
    const m = new Map();
    S.terms.forEach((t, i) => t.items.forEach(it => {
      if (!it.code) return;
      const g = BK.grade(it.g);
      if (!m.has(it.code)) m.set(it.code, []);
      m.get(it.code).push({ t: i, pass: g ? g.pass : null, term: t, it });
    }));
    return m;
  }
  const gpaOf = real => BK.gpa(S.terms.map(t => ({ items: t.items.filter(i => i.code && !(real && t.est)).map(i => ({ code: i.code, cr: course(i.code).credits, g: i.g, skip: i.skip })) })), { countF: S.set.countF });
  const issuesOf = (it, ti, w) => it.code ? BK.condIssues(course(it.code).cond, ti, w).filter(i => !i.soft || w.has(i.code)) : [];
  const issueText = i => i.or ? `Cần một trong: ${i.code}` : i.failed ? `Tiên quyết ${i.code} chưa đạt` : `${{ TQ: 'Cần đạt trước', HT: 'Cần học trước', SHT: 'Cần học trước hoặc cùng kỳ', KN: 'Nên học trước' }[i.t]} ${i.code}`;

  const under = (b, id) => id === b.id || String(id || '').startsWith(b.id + '.');
  const isElective = b => {
    if (b.needN != null) return b.courses.length > b.needN;
    return b.needCr != null && b.courses.length > 1 && b.courses.reduce((s, c) => s + S.cur.courses[c].credits, 0) > b.needCr;
  };
  const blockOf = code => S.cur.blocks.find(b => b.id === (S.custom[code] ? S.custom[code].block : (S.cur.courses[code] || {}).block));
  const tone = code => { const b = blockOf(code); return 'k' + (b ? Math.min(6, Math.max(0, 'ABCDEF'.indexOf(b.id[0]) < 0 ? 6 : 'ABCDEF'.indexOf(b.id[0]))) : 5); };
  const plain = s => BK.fold(s).replace(/\(?nhom ([a-z])\)?/g, 'nhom $1').replace(/[^a-z0-9]+/g, ' ').trim();
  const blockForSlot = slot => S.cur.blocks.find(b => slot.options.length ? b.courses.includes(slot.options[0]) : plain(b.name) === plain(slot.name));

  function blockStat(b) {
    let done = 0, plan = 0, nd = 0, np = 0;
    for (const [code, at] of where()) {
      const bl = blockOf(code);
      if (!bl || !under(b, bl.id)) continue;
      const cr = course(code).credits;
      if (at.some(a => a.pass)) { done += cr; nd++; } else { plan += cr; np++; }
    }
    for (const t of S.terms) for (const i of t.items) if (i.slot && !i.code) { const bl = blockForSlot(i.slot); if (bl && under(b, bl.id)) { plan += i.slot.credits; np++; } }
    return { done, plan, nd, np };
  }

  /* ───────── vẽ ───────── */
  const view = () => { const h = location.hash.slice(1); return ['ke-hoach', 'diem', 'tkb', 'khoi'].includes(h) ? h : 'ke-hoach'; };
  function render() {
    const v = view();
    for (const n of ['ke-hoach', 'diem', 'tkb', 'khoi']) $('#v-' + n).hidden = n !== v;
    $$('.tabs a').forEach(a => { a.setAttribute('aria-selected', a.hash === '#' + v); if (a.hash === '#' + v) a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.offsetLeft - 60; });
    document.body.dataset.v = v;
    const m = S.cur.meta;
    $('#prog').textContent = [m.major, m.year && 'khóa ' + m.year, m.credits && m.credits + ' tín chỉ'].filter(Boolean).join(', ') || 'Chương trình đào tạo';
    $('#undo').disabled = !past.length;
    head(); note();
    if (v === 'ke-hoach') plan(); else if (v === 'diem') grades(); else if (v === 'tkb') TKB.render(); else blocks();
  }

  function head() {
    const a = gpaOf(true).cum, b = gpaOf(false).cum, est = S.terms.some(t => t.est && t.items.some(i => BK.grade(i.g)));
    $('#sum').innerHTML = `<div><span class="big num">${f2(a.g4)}</span><span>GPA tích lũy hệ 4</span></div>
      <div><span class="big num">${f2(a.g10)}</span><span>hệ 10</span></div>
      <div><span class="big num">${a.earned}${S.cur.meta.credits ? '/' + S.cur.meta.credits : ''}</span><span>tín chỉ đã đạt</span></div>
      <div><span class="big">${a.g4 == null ? '–' : BK.rank(a.g4)}</span><span>${est ? 'dự kiến ' + f2(b.g4) : 'xếp loại học lực'}</span></div>`;
  }

  function note() {
    const w = S.cur.warnings || [];
    $('#note').innerHTML = (S.demo ? `<div class="msg"><span>Đang mở chương trình Kỹ thuật Xây dựng 2026 với điểm mẫu của hai học kỳ đầu.</span><span><button class="link" data-act="clear-demo">Xóa điểm mẫu, dùng cho tôi</button></span></div>` : '') +
      (w.length ? `<div class="msg bad" style="margin-top:8px"><div><b>Cần kiểm tra lại file vừa nhập</b><ul>${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : '');
  }

  function itemHTML(it, ti, w) {
    if (!it.code) return `<li><div role="button" tabindex="0" class="it slot" draggable="true" data-act="slot" data-id="${it.id}"><span class="n">${esc(it.slot.name)}</span><span class="cr">${it.slot.credits} TC</span><span class="m">${it.slot.options.length ? `Chọn 1 trong ${it.slot.options.length} môn` : 'Tự nhập môn bạn chọn'}</span></div></li>`;
    const c = course(it.code), g = BK.grade(it.g), bad = g ? [] : issuesOf(it, ti, w), at = w.get(it.code);
    const again = at.length > 1 && at.findIndex(a => a.it.id === it.id) > 0;
    return `<li><div role="button" tabindex="0" class="it ${tone(it.code)}" draggable="true" data-act="course" data-code="${esc(it.code)}" data-id="${it.id}"><span class="n">${esc(c.name)}</span><span class="cr">${c.credits} TC</span>
      <span class="m">${esc(it.code)}${again ? ', học lại' : ''} ${g ? `<span class="g ${g.l}">${g.l}</span>` : ''}</span>${bad.map(b => `<span class="w" ${b.soft ? 'style="color:var(--dim)"' : ''}>${esc(issueText(b))}</span>`).join('')}</div></li>`;
  }

  let q = '', poolOpen = innerWidth > 900;
  function plan() {
    const w = where(), r = gpaOf(false).terms;
    const once = new Set(), all = S.terms.flatMap(t => t.items), total = all.reduce((s, i) => { if (i.code) { if (once.has(i.code)) return s; once.add(i.code); } return s + crOf(i); }, 0);
    const again = all.reduce((s, i) => s + crOf(i), 0) - total;
    let bad = 0;
    const cols = S.terms.map((t, ti) => {
      const cr = t.items.reduce((s, i) => s + crOf(i), 0), over = cr > cap(t), low = t.s !== 3 && cr < S.set.min && t.items.length;
      t.items.forEach(i => { if (i.code && !BK.grade(i.g) && issuesOf(i, ti, w).some(x => !x.soft)) bad++; });
      return `<article class="term ${t.s === 3 ? 'sum3' : ''}" data-term="${t.id}"><header><b>${label(t)}</b><span class="s">${cr} tín chỉ${over ? `, vượt mức ${cap(t)}` : low ? `, dưới mức ${S.set.min}` : ''}${r[ti].g4 != null ? `, GPA ${f2(r[ti].g4)}` : ''}</span>
        <button class="kebab" data-act="term" data-id="${t.id}" aria-label="Tùy chọn ${label(t)}">⋮</button></header>
        <ul>${t.items.map(i => itemHTML(i, ti, w)).join('') || '<li class="s dim" style="padding:8px">Kéo môn vào đây</li>'}</ul></article>`;
    }).join('');
    $('#v-ke-hoach').innerHTML = `<div class="bar">
        ${S.cur.tracks.length > 1 ? `<select id="track" style="width:auto" aria-label="Kế hoạch chuyên ngành">${S.cur.tracks.map(t => `<option ${t === S.track ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
        <button class="btn go" data-act="auto">Tự sắp lộ trình</button><button class="btn" data-act="school">Về lộ trình của trường</button>
        <button class="btn" data-act="custom">Thêm môn ngoài danh sách</button><span class="sp"></span>
        <span class="s dim">Đã xếp ${total} tín chỉ${again ? ` và ${again} tín chỉ học lại` : ''} trong ${S.terms.filter(t => t.items.length).length} học kỳ${bad ? `, <b class="hot">${bad} môn chưa đủ điều kiện</b>` : ', đủ điều kiện môn'}</span></div>
      <div class="plan"><details class="pool" data-term="" id="poolbox" ${poolOpen ? 'open' : ''}><summary>Chưa xếp <span class="s dim" id="pooln"></span></summary><input id="q" type="search" placeholder="Tìm mã hoặc tên môn" aria-label="Tìm môn chưa xếp" value="${esc(q)}"><div class="list" id="pool"></div></details>
      <div class="terms">${cols}<div class="addterm"><button class="btn" data-act="add-main">Thêm học kỳ chính</button><button class="btn" data-act="add-sum">Thêm học kỳ hè</button></div></div></div>`;
    $('#poolbox').ontoggle = e => { poolOpen = e.target.open; };
    pool();
  }

  function pool() {
    const w = where(), f = BK.fold(q.trim()), must = [], opt = new Map();
    for (const c of [...Object.values(S.cur.courses), ...Object.values(S.custom)]) {
      if (w.has(c.code)) continue;
      if (f && !BK.fold(c.code + ' ' + c.name + ' ' + (c.en || '')).includes(f)) continue;
      const b = blockOf(c.code);
      if (b && !isElective(b) || S.custom[c.code]) must.push(c);
      else { const k = b ? b.name : 'Khác'; if (!opt.has(k)) opt.set(k, { b, l: [] }); opt.get(k).l.push(c); }
    }
    const li = c => `<li><div role="button" tabindex="0" class="it ${tone(c.code)}" draggable="true" data-act="course" data-code="${esc(c.code)}"><span class="n">${esc(c.name)}</span><span class="cr">${c.credits} TC</span><span class="m">${esc(c.code)}</span></div></li>`;
    const enough = b => { if (!b) return ''; const s = blockStat(b), full = b.needN != null ? s.nd + s.np >= b.needN : b.needCr != null && s.done + s.plan >= b.needCr; return full ? ', đã có đủ trong kế hoạch' : ''; };
    $('#pooln').textContent = `${must.length} môn bắt buộc, ${[...opt.values()].reduce((s, o) => s + o.l.length, 0)} môn tự chọn`;
    $('#pool').innerHTML = (must.length ? `<h4>Bắt buộc</h4><ul>${must.map(li).join('')}</ul>` : '') +
      [...opt].map(([k, o]) => `<h4>${esc(k)}${enough(o.b)}</h4><ul>${o.l.map(li).join('')}</ul>`).join('') || `<p class="s dim">${f ? 'Không có môn nào khớp.' : 'Mọi môn đều đã được xếp.'}</p>`;
  }

  /* ───────── điểm ───────── */
  function grades() {
    const tb = S.terms.map((t, ti) => {
      const its = t.items.filter(i => i.code);
      if (!its.length) return '';
      return `<table class="gt" data-t="${ti}"><caption><div><b>${label(t)}</b><label class="c s"><input type="checkbox" data-est="${t.id}" id="est-${t.id}" ${t.est ? 'checked' : ''}>Điểm dự kiến</label></div></caption>
        <thead><tr><th>Môn</th><th class="r">TC</th><th>Điểm</th><th class="r">Chữ</th><th class="r">Hệ 4</th></tr></thead><tbody>${its.map(i => {
          const c = course(i.code);
          return `<tr data-row="${i.id}"><td><b style="font-weight:600">${esc(c.name)}</b><br><small class="dim">${esc(i.code)}<span></span></small></td><td class="r">${c.credits}</td>
            <td><input type="text" id="g-${i.id}" data-g="${i.id}" value="${esc(i.g || '')}" inputmode="decimal" autocomplete="off" aria-label="Điểm ${esc(c.name)}"></td><td class="r" data-l="${i.id}"></td><td class="r num" data-p="${i.id}"></td></tr>`;
        }).join('')}</tbody><tfoot><tr><td colspan="5" data-foot="${ti}"></td></tr></tfoot></table>`;
    }).join('');
    $('#v-diem').innerHTML = `<div class="two"><div><div class="bar"><h2 style="margin:0">Điểm từng học kỳ</h2><span class="sp"></span><button class="btn" data-act="paste-grades">Dán bảng điểm</button></div>
        <p class="s dim" style="margin-bottom:14px">Nhập điểm hệ 10 (8.5) hoặc điểm chữ (B+). Môn được miễn nhập MT, môn đạt không tính điểm nhập Đ.</p>${tb || '<p>Chưa có môn nào trong kế hoạch.</p>'}</div>
      <div class="side">
        <div class="box ice"><h3>Mục tiêu tốt nghiệp</h3><div class="fs"><label class="f">GPA mong muốn<input type="number" id="target" min="0" max="4" step="0.05" value="${S.set.target}"></label><label class="f">Tín chỉ còn lại<input type="number" id="left" min="0" step="1"></label></div><div id="goal"></div></div>
        <div class="box"><h3>Thi cuối kỳ cần bao nhiêu?</h3><p class="s dim" style="margin-top:4px">Nhập điểm và trọng số các cột đã có, phần còn lại là thi cuối kỳ.</p>
          <div id="parts"></div><div id="need"></div></div>
        <div class="box"><h3 style="margin-bottom:10px">Bảng quy đổi điểm học phần</h3><table class="conv"><thead><tr><th>Chữ</th><th>Thang 10</th><th>Thang 4</th></tr></thead><tbody>${BK.SCALE.map(g => `<tr><td>${g.l}</td><td>${g.l === 'F' ? 'dưới 4,0' : `${g.lo.toFixed(1)} – ${g.hi === 10 ? '10' : g.hi.toFixed(1)}`.replace(/\./g, ',')}</td><td>${g.p.toFixed(1).replace('.', ',')}</td></tr>`).join('')}</tbody></table></div>
        <div class="box"><h3>Cách tính</h3><ul class="s" style="padding-left:18px;margin:8px 0"><li>GPA là trung bình điểm hệ 4 theo tín chỉ. Môn 0 tín chỉ, MT và Đ không tính.</li><li>Học lại hoặc học cải thiện cùng mã môn: GPA tích lũy lấy lần có điểm cao nhất.</li><li>Xếp loại: Xuất sắc từ 3,6; Giỏi 3,2; Khá 2,5; Trung bình 2,0.</li><li>Học lại quá 5% tổng tín chỉ có thể bị hạ một bậc bằng Giỏi, Xuất sắc.</li></ul>
          <label class="c s"><input type="checkbox" id="countF" ${S.set.countF ? 'checked' : ''}>Tính cả môn F vào GPA tích lũy</label>
          <div class="fs"><label class="f">Tối đa TC, kỳ chính<input type="number" id="cap" value="${S.set.cap}"></label><label class="f">Tối đa TC, kỳ hè<input type="number" id="capSum" value="${S.set.capSum}"></label><label class="f">Tối thiểu TC<input type="number" id="min" value="${S.set.min}"></label></div></div>
      </div></div>`;
    patch(true);
    parts();
  }
  /** Cập nhật các con số mà không dựng lại ô nhập, để con trỏ không nhảy. */
  function patch(first) {
    const r = gpaOf(false), best = new Map();
    for (const [c, at] of where()) {
      let b = null;
      for (const a of at) { const g = BK.grade(a.it.g); if (g && g.count && (!b || g.p > b.p || g.p === b.p && (g.ten || 0) > (b.ten || 0))) b = { id: a.it.id, p: g.p, ten: g.ten }; }
      if (b && at.length > 1) best.set(c, b.id);
    }
    for (const t of S.terms) for (const i of t.items) {
      const l = document.querySelector(`[data-l="${i.id}"]`);
      if (!l) continue;
      const g = BK.grade(i.g), bad = i.g && !g, row = document.querySelector(`[data-row="${i.id}"]`), dead = !!g && best.has(i.code) && best.get(i.code) !== i.id;
      row.classList.toggle('old', dead);
      row.querySelector('small span').textContent = dead ? ', không tính vì có lần học điểm cao hơn' : '';
      l.innerHTML = g ? `<span class="g ${g.l}">${g.l}</span>` : bad ? '<span class="hot s">Sai</span>' : '';
      document.querySelector(`[data-p="${i.id}"]`).textContent = g && g.count ? g.p.toFixed(1).replace('.', ',') : '';
    }
    S.terms.forEach((t, ti) => { const e = document.querySelector(`[data-foot="${ti}"]`), x = r.terms[ti]; if (e) e.textContent = x.g4 == null ? 'Chưa có điểm' : `GPA học kỳ ${f2(x.g4)}${x.g10 != null ? ` (hệ 10: ${f2(x.g10)})` : ''}, tích lũy ${f2(x.cum.g4)}`; });
    head(); goal(first);
  }
  function goal(first) {
    const real = gpaOf(true).cum, el = $('#left');
    if (!el) return;
    if (first || !el.dataset.own) el.value = Math.max(0, (S.cur.meta.credits || 0) - real.earned);
    const n = +el.value, tg = S.set.target, x = BK.needed(tg, real, n);
    let h;
    if (x == null) h = '<p>Không còn tín chỉ nào để thay đổi GPA.</p>';
    else if (x > 4) h = `<p>Không đạt được ${f2(tg)}. Nếu mọi môn còn lại đều 4,0 thì GPA cao nhất là <b>${f2((real.sum + 4 * n) / (real.cr + n))}</b>. Học cải thiện môn điểm thấp sẽ nâng mức này.</p>`;
    else if (x <= 0) h = '<p>Bạn đã chắc chắn đạt mục tiêu này.</p>';
    else { const a = [...BK.SCALE].reverse().find(g => g.p >= x - 1e-9); h = `<p><span class="big num">${f2(x)}</span><br>là GPA trung bình cần giữ ở ${n} tín chỉ còn lại, tức khoảng mức <b>${a.l}</b> trở lên mỗi môn.</p>`; }
    $('#goal').innerHTML = h;
  }
  let part = [{ w: 20, g: 8 }, { w: 30, g: 7 }];
  function parts() {
    $('#parts').innerHTML = part.map((p, i) => `<div class="fs"><label class="f">Trọng số %<input type="number" id="pw${i}" data-pw="${i}" value="${p.w}"></label><label class="f">Điểm<input type="number" id="pg${i}" data-pg="${i}" step="0.1" value="${p.g}"></label></div>`).join('') +
      `<button class="link" data-act="part-add">Thêm cột điểm</button> ${part.length > 1 ? '&nbsp; <button class="link" data-act="part-del">Bớt cột</button>' : ''}`;
    need();
  }
  function need() {
    const w = part.reduce((s, p) => s + (+p.w || 0), 0), have = part.reduce((s, p) => s + (+p.w || 0) * (+p.g || 0), 0) / 100, rest = 100 - w;
    $('#need').innerHTML = rest <= 0 ? '<p class="hot">Tổng trọng số đã đủ 100%, không còn cột thi.</p>' :
      `<p style="margin-top:8px">Thi chiếm ${rest}%. Điểm thi cần để đạt:</p><table class="conv" style="margin-top:8px"><tbody>${BK.SCALE.filter(g => g.l !== 'F').map(g => { const x = Math.ceil(((g.lo - 0.05 - have) * 100 / rest) * 10 - 1e-6) / 10; return `<tr><td>${g.l}</td><td>${x > 10 ? 'không thể' : x <= 0 ? 'đã đủ' : x.toFixed(1).replace('.', ',')}</td></tr>`; }).join('')}</tbody></table>`;
  }

  /* ───────── khối kiến thức ───────── */
  function blocks() {
    const w = where();
    $('#v-khoi').innerHTML = `<h2>Tiến độ từng khối kiến thức</h2><p class="s dim" style="margin-bottom:14px">Phần đậm là đã đạt, phần nhạt là đã xếp trong kế hoạch.</p>` + (S.cur.blocks.map(b => {
      const s = blockStat(b), n = b.needN != null, need = n ? b.needN : b.needCr, a = n ? s.nd : s.done, p = n ? s.np : s.plan;
      const pc = x => need ? Math.min(100, x / need * 100) : 0, lack = need != null && a + p < need;
      return `<div class="blk l${b.id.split('.').length}"><div><h3>${esc(b.id)}. ${esc(b.name)}</h3><span class="s num">${need == null ? '' : `${a} đạt, ${p} đã xếp / cần ${need} ${n ? 'môn' : 'tín chỉ'}${lack ? `, <b class="hot">thiếu ${need - a - p}</b>` : ''}`}</span></div>
        ${need ? `<div class="pb"><i style="width:${pc(a)}%"></i><i style="width:${Math.min(100 - pc(a), pc(p))}%"></i></div>` : ''}
        ${b.courses.length ? `<div class="chips">${b.courses.map(c => { const x = S.cur.courses[c], at = w.get(c), g = at && at.map(z => BK.grade(z.it.g)).filter(Boolean).pop(), lt = at && at[at.length - 1], redo = at && at.length > 1 && !BK.grade(lt.it.g); return `<button class="it ${at ? tone(c) : 'slot'}" data-act="course" data-code="${esc(c)}"><span class="n">${esc(x.name)}</span><span class="cr">${x.credits} TC</span><span class="m">${esc(c)}${at ? (redo ? ', học lại ' : ', ') + short(lt.term) : ', chưa xếp'} ${g ? `<span class="g ${g.l}">${g.l}</span>` : ''}</span></button>`; }).join('')}</div>` : ''}</div>`;
    }).join('') || '<p>File này không có cấu trúc khối kiến thức.</p>');
  }

  /* ───────── hộp thoại ───────── */
  const dlg = $('#dlg');
  function open(title, html) {
    $('#dlgin').innerHTML = `<div class="dh"><h2 style="margin:0">${title}</h2><button class="x" data-act="close" aria-label="Đóng">×</button></div>${html}`;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  const termOpts = sel => S.terms.map(t => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${label(t)}</option>`).join('');

  function courseDlg(code) {
    const c = course(code), w = where(), at = w.get(code) || [], b = blockOf(code), ti = at.length ? at[0].t : S.terms.length;
    const leaf = k => { const o = course(k.code), miss = BK.condIssues(k, ti, w).length; return `<li class="${miss && k.t !== 'KN' && at.length ? 'no' : ''}"><b>${BK.COND_NAME[k.t]}:</b> ${esc(o.name)} (${esc(k.code)})${at.length ? miss ? (k.t === 'KN' ? ', nên học trước' : ', chưa thỏa') : ', đã thỏa' : ''}</li>`; };
    const next = Object.values(S.cur.courses).filter(o => BK.condCodes(o.cond).some(k => k.code === code && k.t !== 'KN'));
    open(esc(c.name), `<p class="dim">${esc(code)}, ${c.credits} tín chỉ${c.en ? ', ' + esc(c.en) : ''}${b ? `<br>${esc(b.id)}. ${esc(b.name)}` : ''}</p>
      ${c.cond ? `<div><h3 style="margin-bottom:6px">Điều kiện đăng ký${c.cond.op === 'OR' ? ' (chỉ cần một)' : ''}</h3><ul class="conds">${BK.condCodes(c.cond).map(leaf).join('')}</ul></div>` : '<p>Môn này không có điều kiện đăng ký.</p>'}
      ${next.length ? `<p class="s"><b>Mở đường cho:</b> ${next.map(o => esc(o.name)).join(', ')}</p>` : ''}
      ${at.map((a, i) => `<div class="row"><label class="f">${i ? 'Học lại ở' : 'Học ở'}<select id="mv-${a.it.id}" data-move="${a.it.id}">${termOpts(a.term.id)}</select></label>
        <label class="f">Điểm<input type="text" id="dg-${a.it.id}" data-dg="${a.it.id}" value="${esc(a.it.g || '')}" style="width:90px" autocomplete="off"></label><button class="btn" style="align-self:end" data-act="remove" data-id="${a.it.id}">${a.it.slot ? 'Đổi môn' : 'Gỡ'}</button></div>`).join('')}
      ${at.length && !at.some(a => BK.grade(a.it.g)) ? '' : `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><label class="f">${at.length ? 'Học lại hoặc cải thiện ở' : 'Thêm vào'}<select id="addto">${termOpts(suggest(code))}</select></label><button class="btn go" style="align-self:end" data-act="add" data-code="${esc(code)}">Thêm</button></div>`}
      ${S.custom[code] ? `<button class="link" data-act="del-custom" data-code="${esc(code)}">Xóa hẳn môn tự thêm này</button>` : ''}`);
  }
  /** Học kỳ sớm nhất đủ điều kiện và còn chỗ. */
  function suggest(code) {
    const w = where(), at = w.get(code), from = at ? at[at.length - 1].t + 1 : S.terms.findIndex(t => !t.items.some(i => BK.grade(i.g)));
    const i = S.terms.findIndex((t, k) => k >= Math.max(0, from) && !BK.condIssues(course(code).cond, k, w).some(x => !x.soft) && t.items.reduce((s, x) => s + crOf(x), 0) + course(code).credits <= cap(t));
    return (S.terms[i] || S.terms[S.terms.length - 1] || {}).id;
  }
  const find = id => { for (const t of S.terms) { const i = t.items.findIndex(x => x.id === id); if (i >= 0) return { t, i, it: t.items[i] }; } return null; };

  function slotDlg(id) {
    const { it } = find(id), w = where();
    open(esc(it.slot.name), `<p>${it.slot.credits ? `Phần này cần ${it.slot.credits} tín chỉ.` : 'Phần này không tính tín chỉ.'} ${it.slot.options.length ? 'Chọn một môn trong nhóm:' : 'Chương trình cho phép chọn tự do. Nhập môn bạn định học:'}</p>
      ${it.slot.options.length ? `<div class="chips">${it.slot.options.map(c => { const x = course(c); return `<button class="it ${w.has(c) ? 'slot' : tone(c)}" ${w.has(c) ? 'disabled' : ''} data-act="pick" data-id="${id}" data-code="${esc(c)}"><span class="n">${esc(x.name)}</span><span class="cr">${x.credits} TC</span><span class="m">${esc(c)}${w.has(c) ? ', đã xếp' : x.pre ? ', ' + esc(x.pre) : ''}</span></button>`; }).join('')}</div>` : customForm(it.slot.credits, id)}
      <button class="link" data-act="drop-slot" data-id="${id}">Bỏ phần tự chọn này khỏi kế hoạch</button>`);
  }
  const customForm = (cr, id) => `<form id="cf" data-id="${id || ''}" class="conds"><div class="fs"><label class="f">Mã môn<input type="text" id="c-code" required maxlength="12" placeholder="IM3001"></label><label class="f">Số tín chỉ<input type="number" id="c-cr" min="0" max="20" step="1" value="${cr}" required></label></div>
    <label class="f">Tên môn<input type="text" id="c-name" required maxlength="120"></label>${id ? '' : `<label class="f">Thêm vào<select id="c-term">${termOpts(suggest(''))}</select></label>`}<button class="btn go">Thêm môn</button></form>`;

  function autoDlg() {
    const first = S.terms.find(t => !t.items.some(i => BK.grade(i.g))) || S.terms[S.terms.length - 1];
    open('Tự sắp lộ trình', `<p>Xếp lại các môn chưa học theo điều kiện tiên quyết, ưu tiên môn mở đường cho nhiều môn khác. Các học kỳ trước mốc bắt đầu được giữ nguyên; môn rớt mà chưa xếp học lại sẽ được thêm vào.</p>
      <label class="f">Bắt đầu sắp từ<select id="a-from">${termOpts(first && first.id)}</select></label>
      <div class="fs"><label class="f">Tín chỉ mỗi kỳ chính<input type="number" id="a-cap" min="6" max="30" value="${S.set.auto}"></label><label class="f">Tín chỉ mỗi kỳ hè<input type="number" id="a-sum" min="0" max="15" value="${Math.min(6, S.set.capSum)}"></label></div>
      <label class="c"><input type="checkbox" id="a-hot">Học cả kỳ hè để ra trường sớm hơn</label><div id="a-out" role="status"></div><button class="btn go" data-act="auto-run">Sắp lại</button>`);
  }
  function autoRun() {
    const from = S.terms.findIndex(t => t.id === $('#a-from').value), capM = Math.max(1, +$('#a-cap').value || 18), capS = Math.max(0, +$('#a-sum').value || 0), hot = $('#a-hot').checked;
    const kept = S.terms.slice(0, from), start = S.terms[from], passed = new Set(), failed = new Set();
    for (const t of kept) for (const i of t.items) if (i.code) { const g = BK.grade(i.g); if (g && !g.pass) failed.add(i.code); else passed.add(i.code); }
    passed.forEach(c => failed.delete(c));
    const order = new Map(), src = new Map();
    S.cur.plan.forEach(p => p.items.forEach((i, k) => i.code && !order.has(i.code) && order.set(i.code, p.n + k / 100)));
    S.terms.slice(from).forEach((t, k) => t.items.forEach(i => {
      if (i.code && passed.has(i.code) && !i.g) return;
      const key = i.code || 'slot:' + i.id;
      if (!src.has(key)) src.set(key, Object.assign({}, i, { ord: order.get(i.code) ?? from + k + 1.5 }));
    }));
    for (const c of failed) if (!src.has(c)) src.set(c, { id: uid(), code: c, ord: 0 });
    for (const c of Object.values(S.cur.courses)) { const b = blockOf(c.code); if (!passed.has(c.code) && !src.has(c.code) && b && !isElective(b) && order.has(c.code)) src.set(c.code, { id: uid(), code: c.code, ord: order.get(c.code) }); }
    const cal = [], caps = [];
    for (let y = start.y, s = start.s, n = 0; n < 30; n++) { if (s !== 3 || hot) { cal.push({ y, s }); caps.push(s === 3 ? capS : capM); } if (++s > 3) { s = 1; y++; } }
    const list = [...src].map(([k, i]) => ({ code: k, cr: crOf(i), order: i.ord, cond: i.code ? course(i.code).cond : null }));
    const big = list.filter(c => c.cr > Math.max(capM, hot ? capS : 0));
    if (big.length) { $('#a-out').innerHTML = `<p class="hot">Môn ${esc(big[0].code)} có ${big[0].cr} tín chỉ, lớn hơn mức mỗi kỳ. Hãy tăng số tín chỉ.</p>`; return; }
    const r = BK.autoPlan(list, passed, caps, cal.length);
    /* Nếu chỉ cần học thêm vài tín chỉ mỗi kỳ là bớt được một học kỳ thì nói cho người dùng biết. */
    let tip = '';
    for (let k = 1; k <= 3 && capM + k <= S.set.cap && !tip; k++) { const x = BK.autoPlan(list, passed, caps.map((c, i) => cal[i].s === 3 ? c : c + k), cal.length); if (!x.stuck.length && x.terms.length < r.terms.length) tip = ` Nếu học tối đa ${capM + k} tín chỉ mỗi kỳ thì xong sớm hơn ${r.terms.length - x.terms.length} học kỳ.`; }
    change(() => {
      S.set.auto = capM;
      S.terms = kept.concat(r.terms.map((codes, k) => ({ id: uid(), y: cal[k].y, s: cal[k].s, est: false, items: codes.map(c => { const i = Object.assign({}, src.get(c)); delete i.ord; return i; }) })).filter(t => t.items.length));
    });
    dlg.close();
    toast(r.stuck.length ? `Còn ${r.stuck.length} môn chưa xếp được vì thiếu môn điều kiện: ${r.stuck.slice(0, 4).join(', ')}` : `Đã sắp xong, học kỳ cuối là ${label(S.terms[S.terms.length - 1])}.${tip || ' Bấm Hoàn tác nếu chưa ưng.'}`);
  }

  function termDlg(id) {
    const t = S.terms.find(x => x.id === id);
    open(label(t), `<button class="btn go" data-act="to-tkb" data-id="${id}">Xếp thời khóa biểu cho học kỳ này</button>
      <button class="btn" data-act="copy-codes" data-id="${id}">Sao chép mã môn</button>
      <button class="btn" data-act="shift" data-id="${id}">Lùi học kỳ này và các kỳ sau một kỳ (bảo lưu)</button>
      <button class="btn" data-act="del-term" data-id="${id}">Xóa học kỳ, trả môn về danh sách chưa xếp</button>`);
  }

  function pasteDlg() {
    open('Dán bảng điểm', `<p>Mở bảng điểm trên MyBK, chọn hết bảng rồi dán vào đây. Mỗi dòng cần có mã môn và điểm.</p><textarea id="pg" rows="7" placeholder="MT1003  Giải tích 1  4  8.5  A"></textarea><div id="pgout" class="s"></div><button class="btn go" data-act="apply-grades" disabled id="pgok">Ghi điểm</button>`);
  }
  let found = [];
  function readGrades(txt) {
    found = [];
    for (const l of txt.split('\n')) {
      const m = /\b([A-Z]{2,4}\d{3,4}[A-Z]?)\b/.exec(l);
      if (!m) continue;
      const known = S.cur.courses[m[1]] || S.custom[m[1]];
      let rest = l.slice(m.index + m[1].length);
      if (known && BK.fold(rest).includes(BK.fold(known.name))) rest = rest.slice(BK.fold(rest).indexOf(BK.fold(known.name)) + known.name.length);
      const tok = rest.split(/[\s|;]+/).filter(x => BK.grade(x));
      const li = tok.map(x => /^[A-F]/i.test(x)).lastIndexOf(true);
      /* Có điểm chữ: lấy số hệ 10 khớp với chữ đó; không có thì lấy số cuối dòng. */
      let g = null;
      if (li >= 0) { const L = tok[li].toUpperCase(); g = tok.filter(x => /^\d/.test(x)).reverse().find(x => BK.grade(x).l === L) || L; }
      else { const nums = tok.filter(x => /^\d/.test(x)); g = nums.length > 1 || nums[0] && /[.,]/.test(nums[0]) ? nums[nums.length - 1] : tok.find(x => /^(MT|Đ)$/i.test(x)); }
      if (g) found.push({ code: m[1], g, known: !!known, name: known ? known.name : BK.squash(rest).replace(/[\d.,\sA-F+]+$/, '').slice(0, 80) || m[1] });
    }
    $('#pgout').innerHTML = found.length ? `<p><b>Nhận ra ${found.length} môn.</b> Kiểm tra trước khi ghi:</p><ul style="margin:6px 0;padding-left:20px;max-height:220px;overflow:auto">${found.map(x => `<li>${esc(x.code)} ${esc(x.name)}: <b>${esc(x.g)}</b>${x.known ? '' : ' (không có trong chương trình, bỏ qua)'}</li>`).join('')}</ul>` : txt.trim() ? '<p class="hot">Chưa nhận ra dòng nào có mã môn và điểm.</p>' : '';
    $('#pgok').disabled = !found.some(x => x.known);
  }

  /* ───────── nhập PDF ───────── */
  let lib;
  const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => no(new Error('Không tải được bộ đọc PDF')); document.head.append(e); });
  async function importPdf(file) {
    if (!file) return;
    const say = t => { $('#note').innerHTML = `<div class="msg">${esc(t)}</div>`; };
    try {
      if (!/pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('Đây không phải file PDF');
      say('Đang mở bộ đọc PDF…');
      lib = lib || script('vendor/pdf.min.js').then(() => script('vendor/pdf.worker.min.js'));
      await lib;
      const d = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0, isEvalSupported: false }).promise, pages = [];
      for (let i = 1; i <= d.numPages; i++) { say(`Đang đọc trang ${i}/${d.numPages}…`); pages.push((await (await d.getPage(i)).getTextContent()).items); }
      const c = BK.parseCurriculum(pages), n = Object.keys(c.courses).length;
      if (!n) throw new Error(c.warnings[0]);
      past.push(JSON.stringify(S));
      load(c); save(); location.hash = '#ke-hoach'; render();
      open('Đã đọc xong chương trình', `<p><b>${esc(c.meta.major || file.name)}</b>${c.meta.year ? ', khóa ' + c.meta.year : ''}</p><ul class="conds"><li>${n} môn học trong ${c.blocks.length} khối kiến thức</li><li>${c.plan.length} học kỳ theo kế hoạch của trường</li>${c.checked && c.checked.all ? `<li class="${c.checked.ok < c.checked.all ? 'no' : ''}">${c.checked.ok}/${c.checked.all} học kỳ khớp tổng tín chỉ ghi trong file</li>` : ''}</ul>
        ${c.tracks.length > 1 ? '<p>File có nhiều kế hoạch chuyên ngành. Chọn kế hoạch của bạn ở đầu trang Kế hoạch.</p>' : ''}<button class="btn go" data-act="close">Bắt đầu lập kế hoạch</button>`);
    } catch (e) {
      lib = lib && window.pdfjsLib ? lib : null;
      render();
      $('#note').innerHTML = `<div class="msg bad"><span><b>Chưa đọc được file.</b> ${esc(/password/i.test(e.message) ? 'File có mật khẩu, hãy lưu lại bản không khóa.' : e.message)}</span></div>`;
    }
    $('#pdf').value = '';
  }

  /* ───────── sao lưu ───────── */
  /* Xin quyền tải xuống từ lúc mở trang để khi bấm nút không phải chờ. */
  if (window.claude) Promise.resolve(window.claude.use('downloads')).catch(() => {});
  async function saveFile(name, data, type) {
    let dl = null;
    try { dl = window.claude && await window.claude.use('downloads'); } catch (e) { /* không có quyền tải xuống */ }
    try {
      if (dl) { await dl.save({ filename: name, data: new Blob([data], { type }) }); return true; }
      if (window.claude) return false;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return true;
    } catch (e) { return false; }
  }
  const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg || 'Đã sao chép'); } catch (e) { open('Sao chép', `<p>Trình duyệt chặn sao chép tự động. Chọn và sao chép phần dưới:</p><textarea rows="8" readonly>${esc(t)}</textarea>`); } };
  function backupDlg() {
    open('Sao lưu và khôi phục', `<p>Kế hoạch và điểm được lưu trong trình duyệt này. Muốn dùng ở máy khác hoặc phòng khi xóa dữ liệu trình duyệt, hãy giữ một bản sao.</p>
      <button class="btn go" data-act="b-file">Tải file sao lưu</button><button class="btn" data-act="b-copy">Sao chép dạng chữ</button>
      <label class="btn">Khôi phục từ file<input type="file" id="b-in" accept=".json,application/json" hidden></label>
      <label class="f">Hoặc dán bản sao dạng chữ<textarea id="b-txt" rows="3"></textarea></label><button class="btn" data-act="b-paste">Khôi phục từ phần đã dán</button>`);
  }
  function restore(txt) {
    try {
      const o = JSON.parse(txt);
      if (!o || o.v !== 1 || !o.cur || !Array.isArray(o.terms)) throw 0;
      change(() => { S = o; }, 'Đã khôi phục');
      dlg.close();
    } catch (e) { toast('Nội dung này không phải bản sao lưu của công cụ.'); }
  }

  let tt;
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), Math.max(4200, t.length * 70)); }

  /* ───────── sự kiện ───────── */
  const put = (code, termId, slot) => { const t = S.terms.find(x => x.id === termId); if (t) t.items.push(Object.assign({ id: uid(), code, g: '' }, slot && { slot })); };
  const act = {
    undo() { if (past.length) { S = JSON.parse(past.pop()); save(); render(); toast('Đã hoàn tác'); } },
    backup: backupDlg, auto: autoDlg, 'auto-run': autoRun, 'paste-grades': pasteDlg,
    close() { dlg.close(); },
    'clear-demo'() { change(() => { S.demo = false; S.terms.forEach(t => t.items.forEach(i => { i.g = ''; })); S.terms = schoolPlan(S.track); S.tkb = {}; }, 'Đã xóa điểm mẫu'); },
    school() { change(() => { const g = new Map(); S.terms.forEach(t => t.items.forEach(i => i.code && i.g && !g.has(i.code) && g.set(i.code, i.g))); S.terms = schoolPlan(S.track); S.terms.forEach(t => t.items.forEach(i => { if (g.has(i.code)) i.g = g.get(i.code); })); }, 'Đã đưa về lộ trình của trường, điểm được giữ lại'); },
    custom() { open('Thêm môn ngoài danh sách', customForm(3)); },
    course(e) { courseDlg(e.dataset.code); }, slot(e) { slotDlg(e.dataset.id); }, term(e) { termDlg(e.dataset.id); },
    add(e) { const id = $('#addto').value; change(() => put(e.dataset.code, id), 'Đã thêm vào ' + label(S.terms.find(t => t.id === id))); dlg.close(); },
    remove(e) { change(() => { const f = find(e.dataset.id); if (f.it.slot) { delete f.it.code; delete f.it.g; } else f.t.items.splice(f.i, 1); }); dlg.close(); },
    pick(e) { change(() => { const f = find(e.dataset.id); f.it.code = e.dataset.code; f.it.g = ''; }); dlg.close(); },
    'drop-slot'(e) { change(() => { const f = find(e.dataset.id); f.t.items.splice(f.i, 1); }); dlg.close(); },
    'del-custom'(e) { change(() => { delete S.custom[e.dataset.code]; S.terms.forEach(t => { t.items = t.items.filter(i => { if (i.code !== e.dataset.code) return true; if (i.slot) { delete i.code; return true; } return false; }); }); }); dlg.close(); },
    'add-main'() { change(() => { const l = [...S.terms].reverse().find(t => t.s !== 3) || { y: S.cur.meta.year || new Date().getFullYear(), s: 0 }; S.terms.push({ id: uid(), y: l.s === 2 ? l.y + 1 : l.y, s: l.s === 2 ? 1 : l.s + 1, est: false, items: [] }); }); },
    'add-sum'() {
      const ys = [...new Set(S.terms.map(t => t.y))].filter(y => !S.terms.some(t => t.y === y && t.s === 3));
      if (!ys.length) return toast('Năm nào cũng đã có học kỳ hè.');
      open('Thêm học kỳ hè', `<div class="chips">${ys.map(y => `<button class="btn" data-act="sum-y" data-y="${y}">Hè ${y}–${y + 1}</button>`).join('')}</div>`);
    },
    'sum-y'(e) { change(() => S.terms.push({ id: uid(), y: +e.dataset.y, s: 3, est: false, items: [] })); dlg.close(); },
    'del-term'(e) { change(() => { S.terms = S.terms.filter(t => t.id !== e.dataset.id); }, 'Đã xóa học kỳ'); dlg.close(); },
    shift(e) { change(() => { const i = S.terms.findIndex(t => t.id === e.dataset.id); S.terms.slice(i).filter(t => t.s !== 3).forEach(t => { if (t.s === 2) { t.y++; t.s = 1; } else t.s = 2; }); }, 'Đã lùi một học kỳ'); dlg.close(); },
    'copy-codes'(e) { const t = S.terms.find(x => x.id === e.dataset.id); copy(t.items.filter(i => i.code).map(i => i.code).join('\n'), 'Đã sao chép mã môn'); },
    'to-tkb'(e) { S.tkb.term = e.dataset.id; save(); dlg.close(); location.hash = '#tkb'; },
    'apply-grades'() {
      const w = where(); let n = 0;
      change(() => { for (const x of found) { const at = w.get(x.code); if (!x.known) continue; if (at) at[0].it.g = x.g; else put(x.code, S.terms[0].id), S.terms[0].items[S.terms[0].items.length - 1].g = x.g; n++; } S.demo = false; });
      dlg.close(); toast(`Đã ghi điểm ${n} môn`);
    },
    'part-add'() { part.push({ w: 10, g: 8 }); parts(); }, 'part-del'() { part.pop(); parts(); },
    async 'b-file'() { if (!await saveFile('lo-trinh-bk.json', JSON.stringify(S), 'application/json')) toast('Không tải file được ở đây, hãy dùng Sao chép dạng chữ.'); },
    'b-copy'() { copy(JSON.stringify(S), 'Đã sao chép bản sao lưu'); }, 'b-paste'() { restore($('#b-txt').value); }
  };

  Object.assign(act, TKB.act);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b && act[b.dataset.act]) act[b.dataset.act](b);
    else if (e.target === dlg) dlg.close();
  });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'cf') return;
    e.preventDefault();
    const code = $('#c-code').value.trim().toUpperCase(), name = $('#c-name').value.trim(), credits = Math.max(0, +$('#c-cr').value || 0), id = e.target.dataset.id;
    if (where().has(code)) return toast('Môn này đã có trong kế hoạch.');
    const term = id ? null : $('#c-term').value;
    change(() => {
      const f = id && find(id), b = f && blockForSlot(f.it.slot);
      if (!S.cur.courses[code]) S.custom[code] = { code, name, credits, pre: '', block: b ? b.id : null };
      if (f) { f.it.code = code; f.it.g = ''; } else put(code, term);
    }, 'Đã thêm ' + code);
    dlg.close();
  });
  document.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'q') { q = t.value; pool(); }
    else if (d.g) { find(d.g).it.g = t.value; save(); patch(); }
    else if (t.id === 'target') { S.set.target = Math.min(4, +t.value || 0); save(); goal(); }
    else if (t.id === 'left') { t.dataset.own = 1; goal(); }
    else if (d.pw) { part[d.pw].w = t.value; need(); } else if (d.pg) { part[d.pg].g = t.value; need(); }
    else if (t.id === 'pg') readGrades(t.value);
  });
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'pdf') importPdf(t.files[0]);
    else if (t.id === 'b-in') t.files[0] && t.files[0].text().then(restore);
    else if (t.id === 'track') change(() => { S.track = t.value; S.terms = schoolPlan(S.track); }, 'Đã đổi kế hoạch chuyên ngành');
    else if (d.move) { change(() => { const f = find(d.move), to = S.terms.find(x => x.id === t.value); f.t.items.splice(f.i, 1); to.items.push(f.it); }); courseDlg(find(d.move).it.code); }
    else if (d.dg) change(() => { find(d.dg).it.g = t.value; });
    else if (d.est) change(() => { S.terms.find(x => x.id === d.est).est = t.checked; });
    else if (t.id === 'countF') change(() => { S.set.countF = t.checked; });
    else if (['cap', 'capSum', 'min'].includes(t.id)) { S.set[t.id] = Math.max(0, +t.value || 0); save(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.g) { const l = $$('[data-g]'), n = l[l.indexOf(e.target) + 1]; if (n) { n.focus(); n.select(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'drop') { e.preventDefault(); $('#pdf').click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('div[role=button]')) { e.preventDefault(); e.target.click(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); act.undo(); }
  });

  /* kéo thả môn giữa các học kỳ, và thả file PDF vào trang */
  let drag = null;
  const zone = e => e.target.closest && e.target.closest('[data-term]');
  document.addEventListener('dragstart', e => { const b = e.target.closest && e.target.closest('#v-ke-hoach .it'); if (!b) return; drag = { id: b.dataset.id, code: b.dataset.code }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.dataset.code || ''); b.classList.add('drag'); });
  document.addEventListener('dragend', () => { drag = null; $$('.drag,.over').forEach(x => x.classList.remove('drag', 'over')); });
  document.addEventListener('dragover', e => {
    if (drag) { const z = zone(e); $$('.over').forEach(x => x !== z && x.classList.remove('over')); if (z) { e.preventDefault(); z.classList.add('over'); } }
    else if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#dropveil').hidden = false; }
  });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) $('#dropveil').hidden = true; });
  document.addEventListener('drop', e => {
    $('#dropveil').hidden = true;
    if (!drag) { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); importPdf(e.dataTransfer.files[0]); } return; }
    const z = zone(e), d = drag;
    if (!z) return;
    e.preventDefault(); drag = null;
    const to = z.dataset.term;
    if (!d.id && !to) return;
    change(() => {
      if (!d.id) return put(d.code, to);
      const f = find(d.id);
      f.t.items.splice(f.i, 1);
      if (to) S.terms.find(t => t.id === to).items.push(f.it);
      else if (f.it.slot) { delete f.it.code; f.t.items.push(f.it); }
    });
  });
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

  window.App = { get S() { return S; }, course, label, short, save, change, render, open, esc, toast, copy, saveFile, act, close: () => dlg.close() };

  try { S = JSON.parse(localStorage.getItem(KEY)); if (!S || S.v !== 1 || !S.cur) S = null; } catch (e) { S = null; }
  if (!S) load(BK_SAMPLE, true);
  S.tkb = S.tkb || {};
  render();
})();
