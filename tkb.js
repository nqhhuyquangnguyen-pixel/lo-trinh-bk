/* Thời khóa biểu theo từng học kỳ: nhập lớp từ trang đăng ký môn, gợi ý phương án, tự chọn lớp, lưu lịch.
   Dùng App (app.js) để đọc/ghi trạng thái và mở hộp thoại. */
window.TKB = (() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const COLORS = ['#13805b', '#b8560b', '#6d45c6', '#bf2f63', '#0c7a8b', '#1f5fd0', '#6b6a10', '#8f4636', '#4a5a78', '#96309f', '#2f7a24', '#a33b1c'];
  const DAYS = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7', 8: 'Chủ nhật' };
  const SD = { 2: 'T2', 3: 'T3', 4: 'T4', 5: 'T5', 6: 'T6', 7: 'T7', 8: 'CN' };
  const TRACK = { L: 'Đại trà (L)', CC: 'Chất lượng cao (CC)', A: 'Nhật, Việt–Pháp (A)', TN: 'Tài năng (TN)' };
  const ico = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const LOCK = ico('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), UNLOCK = ico('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>');

  const esc = s => App.esc(s), S = () => App.S;
  const keyOf = t => App.short(t);
  const blank = () => ({ courses: [], skip: {}, lock: {}, pick: {}, mode: 'auto', saved: [], pf: { fewDays: true, compact: true, oneCampus: true, noEarly: false, part: '', full: false, campus: 0, tracks: [], off: [] } });
  let sub = 'xep', chosen = 0, more = 3, week = 0, shut = {}, memo = { k: '', r: null };

  function term() {
    const s = S(), t = s.tkb;
    if (t.term) { const x = s.terms.find(z => z.id === t.term); if (x) t.key = keyOf(x); delete t.term; }
    return s.terms.find(x => keyOf(x) === t.key) || s.terms.find(x => x.items.some(i => i.code) && !x.items.some(i => BK.grade(i.g))) || s.terms[0];
  }
  const data = t => { const d = S().tkb.d; return (d && d[keyOf(t)]) || blank(); };
  /** Sửa dữ liệu của học kỳ đang mở (có hoàn tác). */
  function edit(fn, msg) {
    const k = keyOf(term());
    App.change(() => { const s = S(); s.tkb.key = k; s.tkb.d = s.tkb.d || {}; fn(s.tkb.d[k] = s.tkb.d[k] || blank()); }, msg);
  }

  /** Môn của học kỳ = môn trong kế hoạch + môn chỉ có trong dữ liệu đã dán. */
  function list(t, d) {
    const seen = new Map();
    for (const i of t.items) if (i.code) seen.set(i.code, { code: i.code, plan: true });
    for (const c of d.courses) if (!seen.has(c.code)) seen.set(c.code, { code: c.code, plan: false });
    return [...seen.values()].map((x, i) => {
      const c = d.courses.find(z => z.code === x.code), k = App.course(x.code);
      return Object.assign(x, { name: k.name !== x.code ? k.name : c ? c.name : x.code, credits: k.credits || (c && c.credits) || 0, groups: c ? c.groups : [], color: COLORS[i % COLORS.length], skip: !!d.skip[x.code] });
    });
  }
  const ready = l => l.filter(c => c.groups.length && !c.skip);

  function result(l, d) {
    const use = ready(l).map(c => ({ code: c.code, groups: c.groups }));
    const k = JSON.stringify([use, d.lock, d.pf]);
    if (memo.k !== k) {
      const p = d.pf;
      memo = { k, r: BK.solve(use, { fewDays: p.fewDays, compact: p.compact, oneCampus: p.oneCampus, noEarly: p.noEarly, part: p.part, seats: !p.full, campus: p.campus, tracks: new Set(p.tracks), off: new Set(p.off), lock: d.lock }, 12) };
      chosen = 0; more = 3;
    }
    return memo.r;
  }

  const time = s => `${BK.PERIOD(s.from)[0].padStart(5, '0')}–${BK.PERIOD(s.to)[1].padStart(5, '0')}`;
  const daysOf = picks => new Set(picks.flatMap(p => p.s.map(x => x.day)));
  const full = g => !g.mine && g.cap && g.reg >= g.cap;

  /** Lưới tuần. squeeze: thu hẹp các ngày không có buổi học. */
  function grid(picks, l, squeeze, lock) {
    const ss = picks.flatMap(p => p.s.map(s => Object.assign({ p, c: l.find(c => c.code === p.code) || { name: p.name, color: p.color } }, s))).filter(s => !week || !s.weeks.length || s.weeks.includes(week));
    const used = daysOf(picks), days = [2, 3, 4, 5, 6, 7].concat(used.has(8) ? 8 : []);
    const lo = Math.min(2, ...ss.map(s => s.from)), hi = Math.max(12, ...ss.map(s => s.to)), n = hi - lo + 1;
    const slim = d => squeeze && used.size && !used.has(d);
    const cols = days.map(d => slim(d) ? 'minmax(26px,40px)' : 'minmax(0,1fr)').join(' '), least = 62 + days.reduce((s, d) => s + (slim(d) ? 26 : 104), 0);
    let h = `<div class="wk" style="min-width:${least}px;grid-template-columns:62px ${cols};grid-template-rows:44px repeat(${n},var(--ph))"><div class="hd c0"></div>`;
    h += days.map((d, i) => `<div class="hd ${slim(d) ? 'slim' : ''}" style="grid-column:${i + 2}"><b>${SD[d]}</b>${slim(d) ? '' : ` <span>${DAYS[d]}</span>`}</div><div class="col ${slim(d) ? 'hatch' : ''}" style="grid-column:${i + 2};grid-row:2/${n + 2}"></div>`).join('');
    for (let k = 0; k < n; k++) h += `<div class="tm" style="grid-row:${k + 2}"><b>Tiết ${lo + k}</b>${BK.PERIOD(lo + k)[0].padStart(5, '0')}</div>`;
    for (const d of days) {
      const today = ss.filter(s => s.day === d).sort((a, b) => a.from - b.from || a.to - b.to), lanes = [];
      for (const s of today) { let i = lanes.findIndex(z => !z.some(x => BK.slotHit(x, s))); if (i < 0) i = lanes.push([]) - 1; lanes[i].push(s); s.lane = i; }
      for (const s of today) {
        const side = today.filter(x => x !== s && BK.slotHit(x, s)), w = side.length ? Math.max(s.lane, ...side.map(x => x.lane)) + 1 : 1, bad = side.some(x => x.p !== s.p && BK.clash(x, s));
        h += `<div class="ev ${bad ? 'bad' : ''}" style="grid-column:${days.indexOf(d) + 2};grid-row:${s.from - lo + 2}/${s.to - lo + 3};--c:${s.c.color};width:calc(${100 / w}% - 8px);margin-left:calc(${100 / w * s.lane}% + 4px)">
          <b>${esc(s.p.code)}${lock && lock[s.p.code] ? LOCK : ''}</b><span>${esc(s.c.name)}</span><span>${esc(s.p.id)}${s.room ? ', ' + esc(s.room) : ''}</span><span>${time(s)}</span>${s.weeks.length ? `<span>Tuần ${BK.weekText(s.weeks)}</span>` : ''}</div>`;
      }
    }
    return `<div class="scroll">${h}</div></div>`;
  }

  function weekSel(picks) {
    const w = [...new Set(picks.flatMap(p => p.s.flatMap(s => s.weeks)))].sort((a, b) => a - b);
    if (week && !w.includes(week)) week = 0;
    return w.length ? `<select id="wk" aria-label="Xem theo tuần" style="width:auto"><option value="0">Mọi tuần</option>${w.map(x => `<option value="${x}" ${x === week ? 'selected' : ''}>Tuần ${x}</option>`).join('')}</select>` : '';
  }

  function groupRow(c, g, d, picks, auto) {
    const on = picks.some(p => p.code === c.code && p.id === g.id), locked = d.lock[c.code] === g.id;
    const hit = on ? null : picks.find(p => p.code !== c.code && BK.groupsClash(p, g));
    const alt = auto && picks.some(p => p.code === c.code && p.alt && p.alt.includes(g.id));
    return `<button class="gr ${on ? 'on' : ''} ${full(g) ? 'full' : ''}" data-act="${auto ? 'tk-lock' : 'tk-pick'}" data-code="${esc(c.code)}" data-g="${esc(g.id)}" aria-pressed="${auto ? locked : on}">
      <i class="dot"></i><span class="gi"><b>${esc(g.id)}</b>${g.cap ? ` <small>${g.reg}/${g.cap}${full(g) ? ', đầy' : ''}</small>` : ''}${g.mine ? ' <small>đã đăng ký</small>' : ''}
      ${g.s.map(s => `<span class="gs"><span>${DAYS[s.day]}</span><span>Tiết ${s.from}–${s.to}</span><span>${time(s)}</span></span>`).join('')}
      ${alt ? '<span class="gs alt">Cùng giờ với lớp đang chọn</span>' : hit && !auto ? `<span class="gs hot">Trùng với ${esc(hit.code)} ${esc(hit.id)}</span>` : ''}</span>${auto ? `<span class="lk" title="${locked ? 'Bỏ khóa' : 'Khóa lớp này'}">${locked ? LOCK : UNLOCK}</span>` : ''}</button>`;
  }

  function schedule(t, d, l) {
    const use = ready(l), none = l.filter(c => !c.groups.length && !c.skip && c.plan), auto = d.mode === 'auto';
    if (!use.length) return `<div class="empty"><h3>Chưa có lớp nào để xếp</h3><p>Dán danh sách lớp từ trang đăng ký môn, công cụ sẽ tìm các lịch không trùng giờ và ít ngày lên trường nhất.</p><button class="btn go" data-act="tk-import">Nhập lớp từ trang đăng ký môn</button></div>`;
    const r = auto ? result(l, d) : null, best = r && r.list[Math.min(chosen, r.list.length - 1)];
    const picks = auto ? (best ? best.picks : []) : use.flatMap(c => { const g = c.groups.find(x => x.id === d.pick[c.code]); return g ? [Object.assign({ code: c.code, alt: [] }, g)] : []; });
    const nl = Object.keys(d.lock).filter(c => use.some(u => u.code === c)).length, nd = daysOf(picks).size;
    const side = `<aside class="tl"><div class="th"><div><b>Môn và lớp</b><small>${use.length} môn đang xếp</small></div><button class="btn sq" data-act="tk-import" aria-label="Nhập thêm lớp">+</button></div>
      ${auto ? `<div class="th lk1"><span>${LOCK} Đã khóa ${nl} lớp</span>${nl ? '<button class="link" data-act="tk-unlock">Bỏ khóa tất cả</button>' : ''}</div>` : ''}
      <div class="tc">${use.map(c => { const sh = shut[c.code] ?? c.groups.length > 12; const gs = sh ? c.groups.filter(g => picks.some(p => p.code === c.code && p.id === g.id)) : c.groups; return `<div class="cg"><button class="ch" data-act="tk-fold" data-code="${esc(c.code)}" data-shut="${sh ? 1 : ''}" aria-expanded="${!sh}"><i style="background:${c.color}"></i><span><b>${esc(c.code)}</b><br>${esc(c.name)}</span><span class="s dim">${c.groups.length} lớp ${sh ? '▾' : '▴'}</span></button>${gs.map(g => groupRow(c, g, d, picks, auto)).join('')}</div>`; }).join('')}</div>
      ${none.length ? `<p class="s tn">Chưa có lớp: ${none.map(c => esc(c.code)).join(', ')}. <button class="link" data-act="tk-import">Nhập thêm</button></p>` : ''}
      <div class="tb">${auto ? '<button class="btn go" data-act="tk-go">Gợi ý lịch</button>' : '<p class="s dim">Nhấn vào một lớp để thêm vào lịch. Chọn lớp khác của cùng môn để thay thế.</p>'}</div></aside>`;
    const p = d.pf, opts = `<details class="opt" id="opt"><summary>Tùy chọn xếp lịch</summary><div class="og">
      <div><h4>Ưu tiên</h4>${[['fewDays', 'Ít ngày lên trường'], ['compact', 'Ít giờ trống giữa các buổi'], ['oneCampus', 'Không đổi cơ sở trong ngày'], ['noEarly', 'Tránh tiết 1–2']].map(([k, n]) => `<label class="c"><input type="checkbox" id="pf-${k}" data-pf="${k}" ${p[k] ? 'checked' : ''}>${n}</label>`).join('')}
        <label class="c"><input type="checkbox" id="pf-full" data-pf="full" ${p.full ? 'checked' : ''}>Xét cả lớp đã đầy (dự phòng)</label></div>
      <div><h4>Buổi nghỉ</h4><table class="off"><thead><tr><th></th>${[2, 3, 4, 5, 6, 7].map(x => `<th>${SD[x]}</th>`).join('')}</tr></thead><tbody>${['Sáng', 'Chiều', 'Tối'].map((n, k) => `<tr><th>${n}</th>${[2, 3, 4, 5, 6, 7].map(x => `<td><input type="checkbox" id="off-${x}-${k}" data-off="${x}-${k}" ${p.off.includes(x + '-' + k) ? 'checked' : ''} aria-label="Nghỉ ${n.toLowerCase()} ${DAYS[x]}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div><h4>Lớp</h4><label class="f">Buổi học<select id="pf-part" data-pf="part"><option value="">Buổi nào cũng được</option><option value="am" ${p.part === 'am' ? 'selected' : ''}>Ưu tiên sáng</option><option value="pm" ${p.part === 'pm' ? 'selected' : ''}>Ưu tiên chiều</option></select></label>
        <label class="f" style="margin-top:8px">Cơ sở<select id="pf-campus" data-pf="campus"><option value="0">Cả hai cơ sở</option><option value="1" ${p.campus === 1 ? 'selected' : ''}>Chỉ CS1, Lý Thường Kiệt</option><option value="2" ${p.campus === 2 ? 'selected' : ''}>Chỉ CS2, Dĩ An</option></select></label>
        ${(() => { const tr = [...new Set(use.flatMap(c => c.groups.map(g => BK.trackOf(g.id))))]; return tr.length > 1 ? `<p class="s" style="margin-top:10px;font-weight:600">Chương trình</p>${tr.map(x => `<label class="c"><input type="checkbox" id="tr-${esc(x)}" data-tr="${esc(x)}" ${p.tracks.includes(x) ? 'checked' : ''}>${esc(TRACK[x] || x)}</label>`).join('')}` : ''; })()}</div></div></details>`;
    const top = auto ? `<div class="pa">${r.list.slice(0, more).map((x, i) => { const u = daysOf(x.picks); return `<button class="pc" data-act="tk-opt" data-i="${i}" aria-pressed="${x === best}"><b>Phương án ${i + 1}</b><span class="bars">${[2, 3, 4, 5, 6, 7].map(z => `<i class="${u.has(z) ? 'u' : ''}"></i>`).join('')}</span><span>${u.size} ngày lên trường</span><small>${x.gap ? `${x.gap} tiết trống` : 'không có tiết trống'}${x.move ? `, ${x.move} lần đổi cơ sở` : ''}</small></button>`; }).join('')}
        ${r.list.length > more ? '<button class="btn" data-act="tk-more">Xem thêm</button>' : ''}</div>` : `<div class="pa"><div><h3>Lịch tự chọn</h3><p class="s dim">${picks.length}/${use.length} môn đã có lớp, ${nd} ngày học</p></div></div>`;
    const why = auto && !best ? `<div class="msg bad"><div><b>Không tìm được lịch nào không trùng giờ.</b><ul>${r.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : auto && r.cut ? '<p class="s dim">Có quá nhiều cách chọn nên chỉ mới dò một phần. Khóa bớt lớp hoặc thêm buổi nghỉ để kết quả sát hơn.</p>' : '';
    return `<div class="tw">${side}<div class="tr2">${auto ? opts : ''}<div class="tt">${top}<div class="ta">${weekSel(picks)}<button class="btn" data-act="tk-save" ${picks.length ? '' : 'disabled'}>Lưu lịch</button></div></div>${why}
      <div id="grid">${picks.length || !auto ? grid(picks, l, auto, auto ? d.lock : null) : ''}</div>${picks.length ? reg(picks, l) : ''}</div></div>`;
  }

  /** Bảng mã lớp để mang sang trang đăng ký môn. */
  function reg(picks, l) {
    const cr = picks.reduce((s, p) => s + ((l.find(c => c.code === p.code) || {}).credits || 0), 0);
    return `<div class="rg"><div class="bar" style="margin:0"><h3>Lớp cần đăng ký, ${cr} tín chỉ</h3><span class="sp"></span><button class="btn" data-act="tk-copy">Sao chép mã lớp</button><button class="btn" data-act="tk-ics">Xuất lịch .ics</button></div>
      <table class="gt" style="margin:8px 0 0"><thead><tr><th>Môn</th><th>Lớp</th><th class="hide">Giảng viên</th><th class="r">Sĩ số</th></tr></thead><tbody>${picks.map(p => `<tr><td><b style="font-weight:600">${esc(p.code)}</b> ${esc((l.find(c => c.code === p.code) || p).name || '')}</td><td><b>${esc(p.id)}</b>${p.alt && p.alt.length ? `<br><small class="dim">cùng giờ: ${esc(p.alt.slice(0, 6).join(', '))}${p.alt.length > 6 ? ` và ${p.alt.length - 6} lớp` : ''}</small>` : ''}</td><td class="hide">${esc(p.gv || '')}</td><td class="r">${p.cap ? `${p.reg}/${p.cap}` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function subjects(t, d, l) {
    return `<div class="pad"><div class="bar"><p class="dim" style="flex:1 1 300px">Các môn đã xếp vào học kỳ này trong kế hoạch, cộng với môn bạn dán thêm.</p><button class="btn" data-act="tk-manual">Thêm thủ công</button><button class="btn go" data-act="tk-import">Nhập môn</button></div>
      ${l.length ? `<table class="gt"><thead><tr><th>Xếp</th><th>Môn</th><th class="r">TC</th><th class="r">Số lớp</th><th></th></tr></thead><tbody>${l.map(c => `<tr class="${c.skip ? 'old' : ''}"><td><input type="checkbox" style="width:22px;height:22px;min-height:0" id="use-${esc(c.code)}" data-use="${esc(c.code)}" ${c.skip ? '' : 'checked'} aria-label="Xếp ${esc(c.name)}"></td><td><b style="font-weight:600">${esc(c.name)}</b><br><small class="dim">${esc(c.code)}${c.plan ? '' : ', ngoài kế hoạch'}</small></td><td class="r">${c.credits}</td><td class="r">${c.groups.length || '<span class="hot">chưa có</span>'}</td>
        <td class="r">${c.plan ? '' : `<button class="link" data-act="tk-toplan" data-code="${esc(c.code)}">Vào kế hoạch</button> `}${c.groups.length ? `<button class="link" data-act="tk-drop" data-code="${esc(c.code)}">Xóa lớp</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Học kỳ này chưa có môn nào. Thêm môn ở trang Kế hoạch hoặc dán danh sách lớp.</p>'}
      ${t.items.some(i => !i.code) ? `<p class="s dim">Còn ${t.items.filter(i => !i.code).length} phần tự chọn chưa chọn môn ở trang Kế hoạch.</p>` : ''}</div>`;
  }

  function saved(d) {
    return `<div class="pad">${d.saved.length ? d.saved.map(v => { const l = v.picks.map(p => ({ code: p.code, name: p.name, color: p.color })); return `<details class="sv" ${v === d.saved[0] ? 'open' : ''}><summary><span><b>${esc(v.name)}</b><small>${v.auto ? 'Xếp tự động' : 'Tự chọn'}, ${daysOf(v.picks).size} ngày học</small></span></summary><div class="bar" style="margin:8px 0"><button class="btn" data-act="tk-use" data-id="${v.id}">Mở lại để chỉnh</button><button class="btn" data-act="tk-copy" data-id="${v.id}">Sao chép mã lớp</button><button class="btn" data-act="tk-ics" data-id="${v.id}">Xuất .ics</button><button class="btn" data-act="tk-del" data-id="${v.id}">Xóa</button></div>${grid(v.picks, l, true)}</details>`; }).join('') : '<div class="empty"><h3>Chưa lưu lịch nào</h3><p>Ở mục Xếp lịch, chọn “Lưu lịch” ở phương án bạn muốn giữ.</p></div>'}</div>`;
  }

  function render() {
    const t = term(), box = $('#v-tkb');
    if (!t) { box.innerHTML = '<p>Chưa có học kỳ nào trong kế hoạch.</p>'; return; }
    const d = data(t), l = list(t, d), n = keyOf(t), title = { mon: 'Môn học ' + n, xep: 'Xếp lịch ' + n, luu: 'Lịch đã lưu ' + n }[sub] || '';
    box.innerHTML = `<div class="bar"><label class="hk">Học kỳ <select id="tk-term">${S().terms.map(x => `<option value="${keyOf(x)}" ${x === t ? 'selected' : ''}>${keyOf(x)}</option>`).join('')}</select></label>
        <div class="seg" role="group" aria-label="Mục">${[['mon', 'Môn học'], ['xep', 'Xếp lịch'], ['luu', `Lịch đã lưu${d.saved.length ? ` (${d.saved.length})` : ''}`]].map(([k, x]) => `<button data-act="tk-sub" data-k="${k}" aria-pressed="${k === sub}">${x}</button>`).join('')}</div>
        <span class="sp"></span><button class="link" data-act="tk-help">Hướng dẫn lấy danh sách lớp</button></div>
      ${d.demo ? '<p class="s dim" style="margin:-4px 0 12px">Các lớp dưới đây là dữ liệu mẫu, không phải lớp thật của trường.</p>' : ''}
      <div class="tk"><div class="tkh"><h2>${title}</h2>${sub === 'xep' ? `<div class="seg" role="group" aria-label="Cách xếp"><button data-act="tk-mode" data-k="auto" aria-pressed="${d.mode === 'auto'}">Xếp tự động</button><button data-act="tk-mode" data-k="pick" aria-pressed="${d.mode !== 'auto'}">Tự chọn lớp</button></div>` : ''}</div>
      ${sub === 'mon' ? subjects(t, d, l) : sub === 'luu' ? saved(d) : schedule(t, d, l)}</div>`;
    const o = $('#opt');
    if (o) { o.open = render.open; o.ontoggle = () => { render.open = o.open; }; }
  }
  render.open = false;

  /* ───────── nhập lớp ───────── */
  let draft = '', parsed = null, ft = { cs: 0, tr: '', full: true }, off = new Set();
  function importDlg() {
    const t = term(), d = data(t), miss = list(t, d).filter(c => !c.groups.length && c.plan);
    App.open('Nhập lớp từ trang đăng ký môn', `<p>Tìm từng môn trên trang đăng ký, bấm vào môn để mở danh sách lớp, rồi Ctrl + A, Ctrl + C và dán vào đây. Dán nhiều môn một lần cũng được.</p>
      ${miss.length ? `<p class="s"><b>Còn thiếu lớp:</b> ${miss.map(c => esc(c.code)).join(', ')} <button class="link" data-act="tk-codes">Sao chép các mã này</button></p>` : ''}
      <label class="f">Nội dung trang đăng ký môn<textarea id="tk-raw" rows="8" spellcheck="false">${esc(draft)}</textarea></label><p class="s dim">Nội dung chỉ được đọc trong trình duyệt này; chỉ thông tin môn và lớp được giữ lại.</p><button class="btn go" data-act="tk-parse">Xem danh sách lớp</button>`);
  }
  const shown = g => (!ft.cs || !g.s.some(s => s.cs && s.cs !== ft.cs)) && (!ft.tr || BK.trackOf(g.id) === ft.tr) && (ft.full || !full(g));
  function previewDlg() {
    const cs = parsed.courses, tr = [...new Set(cs.flatMap(c => c.groups.map(g => BK.trackOf(g.id))))];
    const n = cs.reduce((s, c) => s + c.groups.filter(g => shown(g) && !off.has(c.code + '|' + g.id)).length, 0);
    App.open('Danh sách lớp đọc được', `${parsed.warnings.length ? `<div class="msg bad"><ul style="margin:0">${parsed.warnings.slice(0, 5).map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
      <div class="fs" style="margin:0"><label class="f">Cơ sở<select id="ft-cs"><option value="0">Tất cả</option><option value="1" ${ft.cs === 1 ? 'selected' : ''}>CS1</option><option value="2" ${ft.cs === 2 ? 'selected' : ''}>CS2</option></select></label><label class="f">Chương trình<select id="ft-tr"><option value="">Tất cả</option>${tr.map(x => `<option value="${esc(x)}" ${ft.tr === x ? 'selected' : ''}>${esc(TRACK[x] || x)}</option>`).join('')}</select></label></div>
      <label class="c"><input type="checkbox" id="ft-full" ${ft.full ? 'checked' : ''}>Nhập cả lớp đã đầy</label>
      ${cs.map(c => { const gs = c.groups.filter(shown); return `<div><h3>${esc(c.code)} ${esc(App.course(c.code).name !== c.code ? App.course(c.code).name : c.name)}</h3><p class="s dim">${gs.length}/${c.groups.length} lớp phù hợp bộ lọc</p><div class="im">${gs.map(g => `<label class="c s"><input type="checkbox" data-imp="${esc(c.code)}|${esc(g.id)}" ${off.has(c.code + '|' + g.id) ? '' : 'checked'}><span><b>${esc(g.id)}</b> ${g.cap ? `${g.reg}/${g.cap}` : ''} <span class="dim">${g.s.map(s => `${SD[s.day]} tiết ${s.from}–${s.to}`).join('; ') || 'chưa có giờ học'}</span></span></label>`).join('')}</div></div>`; }).join('')}
      <div class="bar" style="margin:0"><button class="btn" data-act="tk-import">Quay lại</button><button class="btn go" data-act="tk-add" id="tk-add" style="flex:1" ${n ? '' : 'disabled'}>Thêm ${n} lớp</button></div>`);
  }
  function addClasses() {
    const cs = parsed.courses.map(c => Object.assign({}, c, { groups: c.groups.filter(g => shown(g) && !off.has(c.code + '|' + g.id)) })).filter(c => c.groups.length);
    let only = false;
    edit(d => {
      if (d.demo) { d.courses = []; d.lock = {}; d.pick = {}; delete d.demo; }
      for (const c of cs) {
        const old = d.courses.find(x => x.code === c.code);
        if (!old) { d.courses.push(c); continue; }
        /* Dán lại cùng môn: lớp mới ghi đè lớp cũ, lớp khác giữ nguyên. */
        old.groups = old.groups.filter(g => !c.groups.some(x => x.id === g.id)).concat(c.groups).sort((a, b) => a.id.localeCompare(b.id));
        if (c.credits != null) old.credits = c.credits;
      }
      /* Sinh viên chương trình tiêu chuẩn thường chỉ đăng ký được lớp đại trà (L). */
      if (!d.asked && /tiêu chuẩn/i.test(S().cur.meta.program || '') && d.courses.some(c => c.groups.some(g => BK.trackOf(g.id) === 'L')) && d.courses.some(c => c.groups.some(g => BK.trackOf(g.id) !== 'L'))) { d.pf.tracks = ['L']; only = true; }
      d.asked = true;
    });
    App.toast(`Đã thêm ${cs.reduce((s, c) => s + c.groups.length, 0)} lớp của ${cs.length} môn.${only ? ' Đang chỉ xét lớp đại trà (L), đổi ở Tùy chọn xếp lịch.' : ''}`);
    draft = ''; sub = 'xep'; App.close(); render();
  }

  let rows = 1;
  function manualDlg(keep) {
    const v = keep || {}, day = k => `<select id="m-d${k}">${Object.entries(DAYS).map(([a, b]) => `<option value="${a}" ${v['d' + k] === a ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
    App.open('Thêm lớp thủ công', `<form id="mf" class="side"><div class="fs" style="margin:0"><label class="f">Mã môn<input type="text" id="m-code" required list="m-list" value="${esc(v.code || '')}"></label><label class="f">Lớp<input type="text" id="m-g" required placeholder="L01" value="${esc(v.g || '')}"></label></div>
      <datalist id="m-list">${list(term(), data(term())).map(c => `<option value="${esc(c.code)}">${esc(c.name)}</option>`).join('')}</datalist>
      ${Array.from({ length: rows }, (_, k) => `<div class="fs conds" style="margin:0"><label class="f">Buổi ${k + 1}${day(k)}</label><label class="f">Từ tiết<input type="number" id="m-a${k}" min="1" max="16" required value="${esc(v['a' + k] || 2)}"></label><label class="f">Đến tiết<input type="number" id="m-b${k}" min="1" max="16" required value="${esc(v['b' + k] || 4)}"></label><label class="f">Phòng<input type="text" id="m-r${k}" value="${esc(v['r' + k] || '')}"></label><label class="f">Cơ sở<select id="m-c${k}"><option value="">–</option><option ${v['c' + k] === '1' ? 'selected' : ''}>1</option><option ${v['c' + k] === '2' ? 'selected' : ''}>2</option></select></label></div>`).join('')}
      <button type="button" class="link" data-act="tk-mrow" style="justify-self:start">Thêm buổi học</button><button class="btn go">Thêm lớp</button></form>`);
  }
  const mvals = () => { const o = {}; document.querySelectorAll('#mf [id^=m-]').forEach(e => { o[e.id.slice(2)] = e.value; }); return o; };

  const picksNow = id => {
    const t = term(), d = data(t), l = list(t, d);
    if (id) return d.saved.find(v => v.id === id).picks;
    if (d.mode === 'auto') { const r = result(l, d), b = r.list[Math.min(chosen, r.list.length - 1)]; return b ? b.picks.map(p => Object.assign({}, p, { name: l.find(c => c.code === p.code).name, color: l.find(c => c.code === p.code).color })) : []; }
    return ready(l).flatMap(c => { const g = c.groups.find(x => x.id === d.pick[c.code]); return g ? [Object.assign({ code: c.code, name: c.name, color: c.color, alt: [] }, g)] : []; });
  };
  let icsFor = '';

  const act = {
    'tk-sub'(b) { sub = b.dataset.k; render(); },
    'tk-mode'(b) { edit(d => { if (b.dataset.k === 'pick' && d.mode === 'auto' && !Object.keys(d.pick).length) picksNow().forEach(p => { d.pick[p.code] = p.id; }); d.mode = b.dataset.k; }); },
    'tk-import': importDlg, 'tk-manual'() { rows = 1; manualDlg(); }, 'tk-mrow'() { const v = mvals(); rows++; manualDlg(v); },
    'tk-parse'() { draft = $('#tk-raw').value; parsed = BK.parseMyBK(draft); off = new Set(); if (!parsed.courses.length) return App.toast(parsed.warnings[0] || 'Hãy dán nội dung trang đăng ký môn trước.'); previewDlg(); },
    'tk-add': addClasses,
    'tk-codes'() { const t = term(), d = data(t); App.copy(list(t, d).filter(c => !c.groups.length && c.plan).map(c => c.code).join('\n'), 'Đã sao chép mã môn'); },
    'tk-opt'(b) { chosen = +b.dataset.i; render(); }, 'tk-more'() { more += 3; render(); },
    'tk-go'() { const d = data(term()), r = result(list(term(), d), d); App.toast(r.list.length ? `Đã xếp xong, phương án tốt nhất cần ${r.list[0].days} ngày lên trường` : 'Chưa tìm được lịch phù hợp'); chosen = 0; render(); $('.tr2').scrollIntoView({ block: 'start', behavior: 'smooth' }); },
    'tk-lock'(b) { const { code, g } = b.dataset; edit(d => { if (d.lock[code] === g) delete d.lock[code]; else d.lock[code] = g; }); },
    'tk-unlock'() { edit(d => { d.lock = {}; }); },
    'tk-pick'(b) {
      const { code, g } = b.dataset, t = term(), l = list(t, data(t)), me = l.find(c => c.code === code).groups.find(x => x.id === g);
      if (data(t).pick[code] === g) return edit(d => { delete d.pick[code]; });
      const hit = picksNow().find(p => p.code !== code && BK.groupsClash(p, me));
      if (hit) return App.toast(`${code} ${g} trùng giờ với ${hit.code} ${hit.id}. Bỏ lớp đó trước hoặc chọn lớp khác.`);
      edit(d => { d.pick[code] = g; });
    },
    'tk-fold'(b) { shut[b.dataset.code] = !b.dataset.shut; render(); },
    'tk-save'() { const p = picksNow(), auto = data(term()).mode === 'auto'; edit(d => { d.saved.unshift({ id: Math.random().toString(36).slice(2, 9), name: `Lịch ${d.saved.length + 1}`, auto, picks: p.map(({ ix, own, bits, ...x }) => x) }); }, 'Đã lưu. Xem lại ở mục Lịch đã lưu.'); },
    'tk-use'(b) { edit(d => { const v = d.saved.find(x => x.id === b.dataset.id); d.pick = {}; v.picks.forEach(p => { d.pick[p.code] = p.id; const c = d.courses.find(x => x.code === p.code); const g = { id: p.id, reg: p.reg, cap: p.cap, lang: p.lang, gv: p.gv, s: p.s }; if (!c) d.courses.push({ code: p.code, name: p.name, credits: null, groups: [g] }); else if (!c.groups.some(x => x.id === p.id)) c.groups.push(g); }); d.mode = 'pick'; }); sub = 'xep'; render(); },
    'tk-del'(b) { edit(d => { d.saved = d.saved.filter(x => x.id !== b.dataset.id); }, 'Đã xóa lịch'); },
    'tk-drop'(b) { edit(d => { const c = b.dataset.code; d.courses = d.courses.filter(x => x.code !== c); delete d.lock[c]; delete d.pick[c]; }, 'Đã xóa các lớp của môn này'); },
    'tk-toplan'(b) { const c = data(term()).courses.find(x => x.code === b.dataset.code), k = keyOf(term()); App.change(() => { const s = S(); if (!s.cur.courses[c.code]) s.custom[c.code] = { code: c.code, name: c.name, credits: c.credits || 0, pre: '', block: null }; s.terms.find(t => keyOf(t) === k).items.push({ id: Math.random().toString(36).slice(2, 9), code: c.code, g: '' }); }, 'Đã thêm vào kế hoạch'); },
    'tk-copy'(b) { App.copy(picksNow(b.dataset.id).map(p => `${p.code} ${p.id}`).join('\n'), 'Đã sao chép mã lớp'); },
    'tk-ics'(b) { icsFor = b.dataset.id || ''; App.open('Xuất lịch .ics', `<p>File này mở được bằng Google Calendar, Apple Calendar và Outlook. Tuần học tính theo số tuần trên trang đăng ký, nên cần biết ngày bắt đầu tuần 1.</p><label class="f">Thứ Hai của tuần 1<input type="date" id="ics-d" value="${S().tkb.monday && S().tkb.monday[keyOf(term())] || ''}"></label><button class="btn go" data-act="tk-ics2">Tạo file lịch</button>`); },
    async 'tk-ics2'() {
      const v = $('#ics-d').value, m = /^(\d+)-(\d+)-(\d+)$/.exec(v);
      if (!m) return App.toast('Hãy chọn ngày.');
      const day = new Date(+m[1], m[2] - 1, +m[3]);
      if (day.getDay() !== 1) return App.toast('Ngày này không phải thứ Hai.');
      const s = S(); (s.tkb.monday = s.tkb.monday || {})[keyOf(term())] = v; App.save();
      const p = picksNow(icsFor), txt = BK.ics(p, Object.fromEntries(p.map(x => [x.code, x.name])), day);
      if (!p.some(x => x.s.some(y => y.weeks.length))) return App.toast('Các lớp này không có tuần học nên chưa tạo lịch được.');
      if (await App.saveFile(`tkb-${keyOf(term())}.ics`, txt, 'text/calendar')) App.close(); else App.copy(txt, 'Không tải file được ở đây, đã sao chép nội dung .ics');
    },
    'tk-help'() { App.open('Lấy danh sách lớp từ MyBK', `<ol style="margin:0;padding-left:22px;display:grid;gap:8px"><li>Mở <a href="https://mybk.hcmut.edu.vn/my/index.action" target="_blank" rel="noopener">MyBK</a>, chọn “1. Đăng ký Môn học” trong “Ứng dụng cho sinh viên”.</li><li>Chọn đợt có đuôi _D2 của học kỳ cần xếp, ví dụ ${keyOf(term())}_D2.</li><li>Kéo xuống cuối trang, bấm “ĐĂNG KÝ/ HIỆU CHỈNH”.</li><li>Nhập mã môn, nhấn Enter, rồi bấm vào môn vừa tìm để mở toàn bộ danh sách lớp.</li><li>Bấm ra ngoài ô tìm kiếm, Ctrl + A rồi Ctrl + C.</li><li>Quay lại đây, bấm “Nhập môn”, dán vào và xem danh sách lớp. Lặp lại cho từng môn.</li></ol><p class="s dim">Sĩ số là số lúc bạn sao chép, không tự cập nhật. Xếp xong vẫn phải đăng ký trên trang của trường.</p><p class="s dim">Cách bố trí phần này phỏng theo <a href="https://planner.brainstorm-challenge.id.vn/huong-dan" target="_blank" rel="noopener">HCMUT Planner</a>.</p>`); }
  };

  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'tk-term') { S().tkb.key = t.value; week = 0; App.save(); render(); }
    else if (t.id === 'wk') { week = +t.value; render(); }
    else if (d.use) edit(x => { if (t.checked) delete x.skip[d.use]; else x.skip[d.use] = true; });
    else if (d.pf) edit(x => { x.pf[d.pf] = t.type === 'checkbox' ? t.checked : d.pf === 'campus' ? +t.value : t.value; });
    else if (d.off) edit(x => { x.pf.off = t.checked ? x.pf.off.concat(d.off) : x.pf.off.filter(z => z !== d.off); });
    else if (d.tr) edit(x => { x.pf.tracks = t.checked ? x.pf.tracks.concat(d.tr) : x.pf.tracks.filter(z => z !== d.tr); });
    else if (/^ft-/.test(t.id)) { if (t.id === 'ft-cs') ft.cs = +t.value; else if (t.id === 'ft-tr') ft.tr = t.value; else ft.full = t.checked; previewDlg(); }
    else if (d.imp) { if (t.checked) off.delete(d.imp); else off.add(d.imp); const y = $('#dlg').scrollTop; previewDlg(); $('#dlg').scrollTop = y; }
  });
  document.addEventListener('input', e => { if (e.target.id === 'tk-raw') draft = e.target.value; });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'mf') return;
    e.preventDefault();
    const v = mvals(), code = v.code.trim().toUpperCase(), ses = [];
    for (let k = 0; k < rows; k++) { const a = +v['a' + k], b = +v['b' + k]; if (b < a) return App.toast(`Buổi ${k + 1}: tiết kết thúc phải sau tiết bắt đầu.`); ses.push({ day: +v['d' + k], from: a, to: b, room: v['r' + k].trim(), cs: +v['c' + k] || null, weeks: [] }); }
    edit(d => { if (d.demo) { d.courses = []; d.lock = {}; d.pick = {}; delete d.demo; } let c = d.courses.find(x => x.code === code); if (!c) d.courses.push(c = { code, name: App.course(code).name, credits: null, groups: [] }); const id = v.g.trim().toUpperCase(); c.groups = c.groups.filter(g => g.id !== id).concat({ id, reg: 0, cap: 0, lang: '', gv: '', s: ses }); }, `Đã thêm ${code} ${v.g.trim().toUpperCase()}`);
    App.close();
  });

  /* Lớp mẫu cho học kỳ 3 của chương trình mẫu: "nhóm|thứ:từ-đến:phòng[:tuần]" */
  const SAMPLE = {
    MT2013: ['L01|2:2-3:H1-301|4:2-3:H1-301', 'L02|3:4-5:H1-302|5:4-5:H1-302', 'L03|2:8-9:H1-303|4:8-9:H1-303', 'CC01|6:2-3:B4-401|3:2-3:B4-401'],
    EN1025: ['L01|4:4-5:H2-201', 'L02|2:10-11:H2-201', 'L03|6:8-9:H2-202'],
    LA1007: ['L01|2:4-6:H6-105', 'L02|4:10-12:H6-105', 'L03|5:2-4:H6-106', 'L04|3:8-10:H6-107'],
    CI1007: ['L01_L01|2:2-3:H3-401|6:2-6:H3-TD:2,4,6,10,12', 'L02_L03|4:4-5:H3-401|4:8-12:H3-TD:3,5,7,11,13', 'L02_L04|4:4-5:H3-401|2:8-12:H3-TD:2,4,6,10,12'],
    CI2003: ['L01|2:2-4:H1-205', 'L02|4:7-9:H1-205', 'L03|5:8-10:H1-206', 'L04|2:10-12:H1-206'],
    CI2095: ['L01|4:2-3:H2-302', 'L02|2:7-8:H2-302', 'L03|6:4-5:H2-303'],
    MT1005: ['L01|2:5-6:H1-101|4:6-6:H1-101', 'L02|3:2-3:H1-102|5:2-3:H1-102', 'L03|4:10-12:H1-103', 'L04|2:5-6:H1-104|4:5-6:H1-104']
  };
  function sample() {
    const all = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16], d = blank();
    let k = 0;
    d.demo = true;
    d.courses = Object.entries(SAMPLE).map(([code, gs]) => ({ code, name: code, credits: null, groups: gs.map(x => { const [id, ...s] = x.split('|'), cap = 80; k++; return { id, reg: k % 7 === 0 ? cap : 30 + k * 11 % 47, cap, lang: 'V', gv: '', s: s.map(y => { const [day, p, room, w] = y.split(':'), [a, b] = p.split('-'); return { day: +day, from: +a, to: +b, room, cs: room[0] === 'H' ? 2 : 1, weeks: w ? w.split(',').map(Number) : all }; }) }; }) }));
    return d;
  }

  return { render, act, sample, keyOf: t => keyOf(t) };
})();
