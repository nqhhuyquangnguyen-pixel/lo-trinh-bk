/* Lõi tính toán: đọc CTĐT từ PDF, GPA, điều kiện môn, đọc dữ liệu MyBK, xếp thời khóa biểu.
   Không đụng tới DOM nên chạy được cả trong trình duyệt lẫn Node (xem test.js). */
(function (root) {
  'use strict';

  const nfc = s => String(s == null ? '' : s).normalize('NFC').replace(/\u00a0/g, ' ');
  const squash = s => nfc(s).replace(/\s+/g, ' ').trim();
  /** Bỏ dấu để so khớp/tìm kiếm. */
  const fold = s => nfc(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

  /* ───────────── 1. Đọc chương trình đào tạo từ PDF ───────────── */

  const CODE = /^[A-Z]{2,4}\d{3,4}[A-Z]?$|^[A-Z]+(?:_[A-Z0-9]+)+$/;

  /** Gom các mẩu chữ của một trang thành hàng: các dòng cách nhau dưới 1,45 cỡ chữ là cùng một hàng của bảng. */
  function pageRows(items) {
    const its = items
      .filter(i => i.str && i.str.trim())
      .map(i => ({ s: nfc(i.str), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]) || 10 }))
      .filter(i => !(/^\d+\s*\/\s*\d+$/.test(i.s.trim()) && i.y < 40))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [], hs = its.map(i => i.h).sort((a, b) => a - b), mid = hs[hs.length >> 1];
    let cur = null, last = null;
    for (const it of its) {
      if (!cur || last - it.y > 1.45 * mid) rows.push(cur = []);
      cur.push(it);
      last = it.y;
    }
    return rows;
  }

  /** Ghép chữ theo thứ tự đọc: từ trên xuống, trái sang phải. */
  function readText(items) {
    const lines = [];
    for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const l = lines.find(l => Math.abs(l.y - it.y) < it.h * 0.35);
      if (l) l.it.push(it); else lines.push({ y: it.y, it: [it] });
    }
    return squash(lines.map(l => {
      let out = '', end = null;
      for (const it of l.it.sort((a, b) => a.x - b.x)) {
        out += (end != null && it.x - end > it.h * 0.12 ? ' ' : '') + it.s;
        end = it.x + it.w;
      }
      return out;
    }).join(' '));
  }

  function splitName(t) {
    const i = t.search(/\s\/\s/);
    return i < 0 ? [t, ''] : [t.slice(0, i).trim(), t.slice(i + 3).trim()];
  }

  /** Tìm mép các cột từ hàng tiêu đề "STT | Mã học phần | Tên học phần | Tín chỉ | Điều kiện". */
  function headerCols(row) {
    const f = re => row.find(i => re.test(fold(i.s)));
    const stt = f(/^stt\b/), code = f(/^ma( (hoc|mon|so)\b|$)/), title = f(/^ten( (hoc|mon)\b|$)/), pre = f(/^dieu kien/);
    if (!stt || !code || !title) return null;
    const cr = row.filter(i => i.x > title.x + title.w && (!pre || i.x + i.w < pre.x));
    if (!cr.length) return null;
    const crL = Math.min(...cr.map(i => i.x)), crR = Math.max(...cr.map(i => i.x + i.w));
    return { stt: (stt.x + stt.w + code.x) / 2, code: code.x + code.w + 6, title: crL - 7, cr: crR + 7 };
  }

  /** Đọc biểu thức điều kiện: AND(HT[CI2133], OR(TQ[..], SHT[..])). */
  function parseCond(text) {
    const src = String(text || '').replace(/\s+/g, '');
    let p = 0;
    function node() {
      let m = /^(AND|OR)\(/i.exec(src.slice(p));
      if (m) {
        p += m[0].length;
        const kids = [];
        while (p < src.length && src[p] !== ')') {
          const k = node();
          if (!k) return null;
          kids.push(k);
          if (src[p] === ',' || src[p] === ';') p++;
        }
        p++;
        return { op: m[1].toUpperCase(), kids };
      }
      m = /^(TQ|HT|SHT|SH|KN)\[([^\]]+)\]/i.exec(src.slice(p));
      if (!m) return null;
      p += m[0].length;
      const t = m[1].toUpperCase();
      return { t: t === 'SH' ? 'SHT' : t, code: m[2].toUpperCase() };
    }
    const kids = [];
    while (p < src.length) {
      const k = node();
      if (!k) { p++; continue; }
      kids.push(k);
    }
    return !kids.length ? null : kids.length === 1 ? kids[0] : { op: 'AND', kids };
  }

  /**
   * pages: mảng các textContent.items của pdf.js, mỗi trang một phần tử.
   * Trả về { meta, blocks, courses, plan, tracks, warnings }.
   */
  function parseCurriculum(pages) {
    const cur = { meta: {}, blocks: [], courses: {}, plan: [], warnings: [] };
    readMeta(pages[0] || [], cur.meta);
    let cols = null, mode = '', block = null, term = null, group = null, last = null;

    for (const items of pages) {
      for (const row of pageRows(items)) {
        const h = headerCols(row);
        if (h) { cols = h; continue; }
        const text = readText(row), ft = fold(text);
        if (/^[a-z]\.\d+\.? cau truc chuong trinh/.test(ft)) { mode = 'struct'; continue; }
        if (/^[a-z]\.\d+\.? ke hoach giang day/.test(ft)) { mode = 'plan'; block = group = last = null; continue; }
        if (!mode || !cols) continue;

        const cell = { stt: [], code: [], title: [], cr: [], pre: [] };
        for (const it of row) {
          const c = it.x + Math.min(it.w, 24) / 2;
          cell[c < cols.stt ? 'stt' : c < cols.code ? 'code' : it.x < cols.title ? 'title' : c < cols.cr ? 'cr' : 'pre'].push(it);
        }
        const stt = readText(cell.stt), codeRaw = readText(cell.code).replace(/[\s*]/g, ''), cr = readText(cell.cr);
        const credits = /^\d+([.,]\d+)?$/.test(cr) ? parseFloat(cr.replace(',', '.')) : null;

        /* Học kỳ trong kế hoạch giảng dạy */
        const tm = /ke hoach giang day.*?hoc ky\s*(\d+)/.exec(ft);
        if (tm) {
          const head = squash(text.replace(/\s\d+$/, ''));
          const key = (/^(\S+)\s+-/.exec(head) || [])[1] || '';
          const yr = /h[oọ]c k[yỳ]\s*\d+\s*-\s*(\d{4})/i.exec(nfc(head));
          term = { n: +tm[1], year: yr ? +yr[1] : null, key, track: key.replace(/\.\d+$/, ''), title: head, credits, items: [] };
          cur.plan.push(term);
          group = last = null;
          continue;
        }

        /* Dòng môn học */
        if (CODE.test(codeRaw)) {
          const star = /\*/.test(text);
          const [name, en] = splitName(readText(cell.title).replace(/\*/g, '').trim());
          const pre = readText(cell.pre);
          const c = cur.courses[codeRaw] || (cur.courses[codeRaw] = { code: codeRaw, name, en, credits: credits || 0, pre, block: null });
          if (star) c.star = true;
          if (!c.pre && pre) c.pre = pre;
          last = c;
          if (mode === 'struct') {
            if (block) { block.courses.push(codeRaw); if (!c.block) c.block = block.id; }
          } else if (term) {
            if (stt || !group) { group = null; term.items.push({ code: codeRaw }); }
            else group.options.push(codeRaw);
          }
          continue;
        }

        /* Tên khối kiến thức: "B.3.1. Kiến thức ... (yêu cầu 3 tín chỉ)" */
        const bm = /^([A-Z](?:\.\d+)*)\.\s+(\D.*)$/.exec(text);
        if (mode === 'struct' && bm) {
          const [vi, en] = splitName(bm[2]);
          const rq = /\(\s*yêu cầu\s*(\d+)\s*(tín chỉ|môn học)\s*\)/i.exec(vi);
          block = {
            id: bm[1], name: squash(vi.replace(/\(\s*yêu cầu[^)]*\)/i, '')), en: squash(en.replace(/\(\s*require[^)]*\)/i, '')),
            needCr: rq && /tín/i.test(rq[2]) ? +rq[1] : null, needN: rq && /môn/i.test(rq[2]) ? +rq[1] : null, courses: []
          };
          cur.blocks.push(block);
          last = null;
          continue;
        }

        /* Nhóm tự chọn trong kế hoạch: có số thứ tự và tín chỉ nhưng không có mã môn */
        if (mode === 'plan' && term && credits != null) {
          const [name, en] = splitName(readText([...cell.code, ...cell.title]));
          if (name) { term.items.push(group = { group: name, en, credits, options: [] }); last = null; continue; }
        }

        /* Hàng bị ngắt sang trang sau: nối tiếp vào môn trước */
        if (last && !stt && credits == null && (cell.title.length || cell.pre.length) && !cell.code.length) {
          const more = readText(cell.title), p2 = readText(cell.pre);
          if (more) { if (last.en) last.en += ' ' + more; else [last.name, last.en] = splitName(last.name + ' ' + more); }
          if (p2 && !last.pre.includes(p2)) last.pre = squash(last.pre + ' ' + p2);
          continue;
        }
        if (mode === 'plan' && /^[A-Z]\.\s/.test(text)) { mode = ''; }
      }
    }

    for (const c of Object.values(cur.courses)) c.cond = parseCond(c.pre);
    cur.tracks = [...new Set(cur.plan.map(t => t.track))];
    check(cur);
    return cur;
  }

  function readMeta(items, meta) {
    const its = items.filter(i => i.str.trim()).map(i => ({ s: squash(i.str), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height }));
    const right = re => {
      const l = its.find(i => re.test(fold(i.s)));
      if (!l) return '';
      const r = its.filter(i => Math.abs(i.y - l.y) < 3 && i.x > l.x + l.w).sort((a, b) => a.x - b.x)[0];
      return r ? r.s : '';
    };
    meta.id = right(/^ma chuong trinh dao tao/);
    meta.major = right(/^nganh dao tao/);
    meta.year = +right(/^nam ap dung/) || null;
    meta.years = parseFloat(right(/^so nam dao tao/).replace(',', '.')) || null;
    meta.credits = +right(/^so tin chi yeu cau/) || null;
    meta.program = right(/^chuong trinh$/);
    meta.degree = right(/^van bang/);
    const kh = its.find(i => /^khoa /.test(fold(i.s)));
    meta.faculty = kh ? kh.s : '';
  }

  const itemCredits = (cur, it) => it.code ? (cur.courses[it.code] || {}).credits || 0 : it.credits || 0;

  /** Đối chiếu số tín chỉ đọc được với tổng ghi trong file để biết có sót môn không. */
  function check(cur) {
    const w = cur.warnings;
    if (!Object.keys(cur.courses).length) { w.push('Không tìm thấy bảng môn học. File có thể là ảnh quét hoặc khác định dạng CTĐT của trường.'); return; }
    cur.checked = { ok: 0, all: 0 };
    for (const t of cur.plan) {
      if (t.credits == null) continue;
      const sum = t.items.reduce((s, i) => s + itemCredits(cur, i), 0);
      cur.checked.all++;
      if (sum === t.credits) cur.checked.ok++;
      else w.push(`Học kỳ ${t.n}: đọc được ${sum} tín chỉ nhưng file ghi ${t.credits}.`);
    }
    const top = cur.blocks.filter(b => !b.id.includes('.') && b.needCr).reduce((s, b) => s + b.needCr, 0);
    cur.checked.blocks = top;
    if (cur.meta.credits && top && top !== cur.meta.credits) w.push(`Tổng yêu cầu các khối là ${top} tín chỉ, chương trình ghi ${cur.meta.credits}.`);
    if (!cur.plan.length) w.push('File không có kế hoạch giảng dạy theo học kỳ, các môn sẽ nằm ở danh sách chưa xếp.');
  }

  /* ───────────── 2. Điểm và GPA ───────────── */

  const SCALE = [
    { l: 'A+', lo: 9.5, hi: 10, p: 4.0 }, { l: 'A', lo: 8.5, hi: 9.4, p: 4.0 }, { l: 'B+', lo: 8.0, hi: 8.4, p: 3.5 },
    { l: 'B', lo: 7.0, hi: 7.9, p: 3.0 }, { l: 'C+', lo: 6.5, hi: 6.9, p: 2.5 }, { l: 'C', lo: 5.5, hi: 6.4, p: 2.0 },
    { l: 'D+', lo: 5.0, hi: 5.4, p: 1.5 }, { l: 'D', lo: 4.0, hi: 4.9, p: 1.0 }, { l: 'F', lo: 0, hi: 3.9, p: 0 }
  ];
  const RANKS = [[3.6, 'Xuất sắc'], [3.2, 'Giỏi'], [2.5, 'Khá'], [2.0, 'Trung bình'], [1.0, 'Yếu'], [0, 'Kém']];
  const rank = g => g == null ? '' : RANKS.find(r => round(g, 2) >= r[0])[1];
  const round = (x, d) => { const k = 10 ** d; return Math.round((x + 1e-9) * k) / k; };

  /** Nhận "8.5", "8,5", "85" không hợp lệ, "B+", "MT" (miễn), "Đ" (đạt). Trả về null nếu không đọc được. */
  function grade(v) {
    const s = String(v == null ? '' : v).trim().toUpperCase().replace(',', '.');
    if (!s) return null;
    if (/^(MT|M|Đ|DT|P)$/.test(s)) return { l: s === 'P' || s === 'DT' ? 'Đ' : s === 'M' ? 'MT' : s, pass: true, count: false };
    const L = SCALE.find(g => g.l === s);
    if (L) return { l: L.l, p: L.p, ten: null, pass: L.l !== 'F', count: true };
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const t = round(+s, 1);
    if (t > 10) return null;
    const g = SCALE.find(g => t >= g.lo);
    return { l: g.l, p: g.p, ten: t, pass: g.l !== 'F', count: true };
  }

  function mean(rows) {
    let c = 0, s = 0, c10 = 0, s10 = 0;
    for (const r of rows) {
      c += r.cr; s += r.cr * r.g.p;
      if (r.g.ten != null) { c10 += r.cr; s10 += r.cr * r.g.ten; }
    }
    return { cr: c, g4: c ? s / c : null, g10: c10 && c10 === c ? s10 / c10 : null, sum: s };
  }

  /**
   * terms: [{ items:[{ code, cr, g, skip }] }] theo thứ tự thời gian, g là chuỗi điểm.
   * Học lại hay học cải thiện (cùng mã): lấy lần có điểm cao nhất.
   */
  function gpa(terms, opt) {
    const o = Object.assign({ countF: true }, opt), best = new Map(), out = [];
    const better = (a, b) => !b || a.g.p > b.g.p || (a.g.p === b.g.p && (a.g.ten || 0) > (b.g.ten || 0));
    const snap = () => {
      const all = [...best.values()], cnt = all.filter(r => r.g.count && !r.skip && r.cr > 0 && (o.countF || r.g.pass));
      return Object.assign(mean(cnt), { earned: all.filter(r => r.g.pass).reduce((s, r) => s + r.cr, 0) });
    };
    for (const t of terms) {
      const rows = [];
      let reg = 0;
      for (const it of t.items) {
        reg += it.cr || 0;
        const g = grade(it.g);
        if (!g) continue;
        const r = { cr: it.cr || 0, g, skip: it.skip };
        if (g.count && !it.skip && r.cr > 0) rows.push(r);
        const b = best.get(it.code);
        if (!b || (g.pass && !b.g.pass) || (g.count && b.g.count && better(r, b))) best.set(it.code, r);
      }
      out.push(Object.assign(mean(rows), { reg, cum: snap() }));
    }
    return { terms: out, cum: snap() };
  }

  /** GPA trung bình cần đạt ở phần tín chỉ còn lại để chạm mục tiêu. */
  function needed(target, cum, left) {
    if (left <= 0) return null;
    return (target * (cum.cr + left) - cum.sum) / left;
  }

  /* ───────────── 3. Điều kiện môn và kế hoạch ───────────── */

  const COND_NAME = { TQ: 'Tiên quyết', HT: 'Học trước', SHT: 'Song hành', KN: 'Khuyến nghị' };

  /**
   * where: Map mã -> [{ t: số thứ tự học kỳ, pass: true|false|null }].
   * Trả về các điều kiện chưa thỏa; KN chỉ là gợi ý (soft).
   */
  function condIssues(cond, t, where) {
    if (!cond) return [];
    if (cond.op === 'OR') {
      const r = cond.kids.map(k => condIssues(k, t, where));
      return r.some(x => !x.some(i => !i.soft)) ? [] : [{ or: true, codes: r.flat().map(i => i.code), t: r.flat()[0].t, code: r.flat().map(i => i.code).join(' hoặc ') }];
    }
    if (cond.op) return cond.kids.flatMap(k => condIssues(k, t, where));
    const at = where.get(cond.code) || [];
    let ok;
    if (cond.t === 'TQ') ok = at.some(a => a.t < t && a.pass !== false);
    else if (cond.t === 'SHT') ok = at.some(a => a.t <= t);
    else ok = at.some(a => a.t < t);
    return ok ? [] : [{ t: cond.t, code: cond.code, soft: cond.t === 'KN', failed: cond.t === 'TQ' && at.some(a => a.t < t) }];
  }

  const condCodes = c => !c ? [] : c.op ? c.kids.flatMap(condCodes) : [c];

  /**
   * Xếp các môn còn lại vào những học kỳ tới: đủ điều kiện, không vượt trần tín chỉ,
   * ưu tiên môn mở đường cho nhiều môn khác rồi tới thứ tự của trường.
   * list: [{ code, cr, order, cond }], caps: trần tín chỉ từng học kỳ (lặp lại phần tử cuối nếu thiếu).
   */
  function autoPlan(list, done, caps, max) {
    /* Thử vài mức ưu tiên khác nhau cho môn mở đường, giữ cách ra trường sớm nhất và ít học kỳ lẻ nhất. */
    const cr = Object.fromEntries(list.map(c => [c.code, c.cr])), load = t => t.reduce((s, c) => s + cr[c], 0);
    return [1.5, 0, 0.7, 3, 6].map(b => planOnce(list, done, caps, max, b)).sort((a, b) => a.stuck.length - b.stuck.length || a.terms.length - b.terms.length || Math.min(...b.terms.map(load)) - Math.min(...a.terms.map(load)))[0];
  }

  function planOnce(list, done, caps, max, bias) {
    const where = new Map([...done].map(c => [c, [{ t: -1, pass: true }]]));
    const left = new Map(list.map(c => [c.code, c]));
    const depth = {}, dep = code => {
      if (depth[code] != null) return depth[code];
      depth[code] = 0;
      let d = 0;
      for (const o of left.values()) if (condCodes(o.cond).some(k => k.code === code && k.t !== 'KN')) d = Math.max(d, 1 + dep(o.code));
      return depth[code] = d;
    };
    list.forEach(c => dep(c.code));
    const terms = [], zeroMax = list.filter(c => !c.cr).length > 5 ? 2 : 1;
    for (let t = 0; left.size && t < (max || 24); t++) {
      const cap = caps[Math.min(t, caps.length - 1)], pick = [];
      let cr = 0, zero = 0, moved = true;
      const usable = (c, soft) => !condIssues(c.cond, t, where).some(i => (soft || !i.soft) && (left.has(i.code) || where.has(i.code) || !i.soft));
      for (const soft of [true, false]) {
        moved = true;
        while (moved) {
          moved = false;
          const cand = [...left.values()].filter(c => cr + c.cr <= cap && (c.cr || zero < zeroMax) && usable(c, soft))
            .sort((a, b) => (a.order - depth[a.code] * bias) - (b.order - depth[b.code] * bias) || b.cr - a.cr || a.order - b.order);
          if (cand.length) {
            const c = cand[0];
            pick.push(c.code); cr += c.cr; if (!c.cr) zero++; left.delete(c.code);
            where.set(c.code, [{ t, pass: null }]);
            moved = true;
          }
        }
        if (cr >= cap - 2) break;
      }
      terms.push(pick);
      if (!pick.length && t >= caps.length) break;
    }
    while (terms.length && !terms[terms.length - 1].length) terms.pop();
    return { terms, stuck: [...left.keys()] };
  }

  /* ───────────── 4. Đọc dữ liệu lớp dán từ trang đăng ký môn (MyBK) ───────────── */

  const GROUP = /^[A-Z]{1,4}\d{1,3}[A-Z]?(?:_[A-Z]{1,4}\d{1,3}[A-Z]?)?$/i;
  const DAY = /^(?:thứ\s*([2-7])|(chủ nhật|cn))$/i;

  const parseWeeks = s => [...s.trim()].flatMap((c, i) => /\d/.test(c) ? [i + 1] : []);

  function weekText(w) {
    if (!w.length) return 'chưa rõ tuần';
    const r = [];
    let a = w[0], b = a;
    for (const x of [...w.slice(1), NaN]) {
      if (x === b + 1) { b = x; continue; }
      r.push(a === b ? `${a}` : `${a}-${b}`);
      a = b = x;
    }
    return r.join(', ');
  }

  /**
   * Nhận cả hai kiểu dán: bảng còn dấu tab, hoặc mỗi ô một dòng (dán từ điện thoại).
   */
  function parseMyBK(raw) {
    const out = new Map(), warnings = [];
    const credits = {};
    let course = null, group = null, mine = false;
    const lines = nfc(raw).replace(/\r\n?/g, '\n').split('\n');
    const cellsOf = l => l.includes('\t') ? l.split('\t').map(squash) : l.trim().split(/\s{2,}/).map(squash);
    const session = (day, per, rest) => {
      const p = [...per.matchAll(/\d+/g)].map(m => +m[0]).filter(n => n >= 1 && n <= 17);
      const wi = rest.findIndex(c => /^[\d-]{8,}$/.test(c) && /-|\d{8}/.test(c));
      const weeks = wi >= 0 ? parseWeeks(rest[wi]) : [];
      if (!p.length) return;
      const between = rest.slice(0, wi < 0 ? rest.length : wi), room = between[0] || '';
      const cs = between.slice(1).find(c => /^[12]$/.test(c) || /^(CS|BK-?CS)\s*[12]$/i.test(c));
      const s = { day, from: Math.min(...p), to: Math.max(...p), room: room === '-' ? '' : room, cs: cs ? +/[12]/.exec(cs)[0] : /^H\d/i.test(room) ? 2 : null, weeks };
      const key = JSON.stringify([s.day, s.from, s.to, s.weeks, s.room]);
      if (!group.s.some(x => JSON.stringify([x.day, x.from, x.to, x.weeks, x.room]) === key)) group.s.push(s);
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const c = cellsOf(lines[i]);

      /* Chép cả trang thì cuối trang có "Phiếu đăng ký": các lớp đã đăng ký được đánh dấu riêng. */
      if (/^(danh sach da dang ky|phieu dang ky)/.test(fold(line))) { mine = true; course = group = null; continue; }

      const hi = c.findIndex(x => /^[A-Z]{2,4}\d{3,4}[A-Z]?\s*-\s*\S/.test(x));
      if (hi >= 0 && hi < 3) {
        const m = /^(\S+?)\s*-\s*(.+)$/.exec(c[hi]), cr = c.slice(hi + 1).find(x => /^\d+([.,]\d)?$/.test(x));
        course = out.get(m[1]) || { code: m[1], name: m[2], credits: credits[m[1]] ?? null, groups: [] };
        if (cr && course.credits == null) course.credits = parseFloat(cr.replace(',', '.'));
        out.set(m[1], course);
        group = null;
        continue;
      }
      const ci = c.findIndex(x => /^[A-Z]{2,4}\d{3,4}[A-Z]?$/.test(x));
      if (ci >= 0 && c.length > ci + 2) {
        const cr = c.slice(ci + 2).find(x => /^\d+([.,]\d)?$/.test(x));
        if (cr) { credits[c[ci]] = parseFloat(cr.replace(',', '.')); if (out.has(c[ci])) out.get(c[ci]).credits = credits[c[ci]]; continue; }
      }

      /* Dòng nhóm lớp: "L01_L02  34/80  V  ..." */
      let cells = c;
      if (GROUP.test(c[0]) && c.length === 1) {
        const nx = (lines[i + 1] || '').trim();
        if (/^\d+\s*\/\s*\d+$/.test(nx)) { cells = [c[0], nx, squash(lines[i + 2] || '')]; i += 1; }
      }
      if (GROUP.test(cells[0]) && /^\d+\s*\/\s*\d+$/.test(cells[1] || '')) {
        if (!course) { warnings.push(`Dòng ${i + 1}: nhóm ${cells[0]} không thuộc môn nào, đã bỏ qua.`); continue; }
        const [reg, cap] = cells[1].split('/').map(Number);
        group = { id: cells[0].toUpperCase(), reg, cap, lang: cells[2] || '', gv: squash([cells[4], cells[6]].filter(x => x && /[a-zà-ỹ]{2}/i.test(x)).join(' · ')), s: [] };
        if (mine) group.mine = true;
        course.groups = course.groups.filter(g => g.id !== group.id);
        course.groups.push(group);
        continue;
      }

      /* Dòng buổi học: "Thứ 2  - 2 3 4 - ...  B4-501  1  ...  1234567--" */
      const d = DAY.exec(c[0]);
      if (d && group) {
        const day = d[1] ? +d[1] : 8;
        if (c.length > 2) session(day, c[1], c.slice(2));
        else {
          const rest = [];
          let j = i + 1;
          while (j < lines.length && rest.length < 7) {
            const v = squash(lines[j]);
            if (v && (DAY.test(v) || GROUP.test(v) && /^\d+\s*\/\s*\d+$/.test(squash(lines[j + 1] || '')))) break;
            if (v) rest.push(v);
            j++;
            if (/^[\d-]{8,}$/.test(v)) break;
          }
          if (rest.length) { session(day, rest[0], rest.slice(1)); i = j - 1; }
        }
      }
    }
    const courses = [...out.values()];
    for (const c of courses) if (!c.groups.length) warnings.push(`${c.code}: chưa thấy nhóm lớp nào trong phần đã dán.`);
    if (!courses.length && raw.trim()) warnings.push('Không nhận ra môn nào. Hãy bấm mở môn trên trang đăng ký, chọn hết bảng (gồm dòng "Nhóm lớp") rồi sao chép lại.');
    return { courses, warnings };
  }

  /* ───────────── 5. Xếp thời khóa biểu ───────────── */

  const trackOf = id => (/^[A-Z]+/i.exec(id) || ['?'])[0].toUpperCase();
  const weekHit = (a, b) => !a.weeks.length || !b.weeks.length || a.weeks.some(w => b.weeks.includes(w));
  const slotHit = (a, b) => a.day === b.day && a.from <= b.to && b.from <= a.to;
  const clash = (a, b) => slotHit(a, b) && weekHit(a, b);
  const groupsClash = (g, h) => g.s.some(a => h.s.some(b => clash(a, b)));
  const partOf = p => p <= 6 ? 0 : p <= 12 ? 1 : 2;
  const START = p => p + 5;                       /* tiết 1 bắt đầu 6:00, mỗi tiết một giờ */
  const PERIOD = p => [`${START(p)}:00`, `${START(p)}:50`];

  /** Điểm phạt của một thời khóa biểu: càng thấp càng hợp yêu cầu. */
  function score(picks, pf) {
    const days = new Map();
    for (const g of picks) for (const s of g.s) { if (!days.has(s.day)) days.set(s.day, []); days.get(s.day).push(s); }
    let gap = 0, early = 0, move = 0, wrong = 0, late = 0;
    for (const l of days.values()) {
      l.sort((a, b) => a.from - b.from);
      for (let i = 1; i < l.length; i++) {
        if (!weekHit(l[i - 1], l[i])) continue;
        gap += Math.max(0, l[i].from - l[i - 1].to - 1);
        if (l[i].cs && l[i - 1].cs && l[i].cs !== l[i - 1].cs) move++;
      }
    }
    for (const g of picks) for (const s of g.s) {
      if (s.from <= 2) early++;
      if (s.to >= 13) late++;
      if (pf.part === 'am' && partOf(s.to) !== 0 || pf.part === 'pm' && partOf(s.from) !== 1) wrong++;
    }
    const full = picks.filter(g => !g.mine && g.cap && g.reg >= g.cap).length;
    const cost = days.size * (pf.fewDays ? 100 : 1) + gap * (pf.compact ? 3 : 0.4) + move * (pf.oneCampus ? 150 : 3) +
      early * (pf.noEarly ? 6 : 0) + wrong * (pf.part ? 5 : 0) + late * 0.5 + full * 8;
    return { cost, days: days.size, gap, early, late, wrong, move, full };
  }

  /**
   * courses: [{ code, groups }]; pf: { tracks:Set, off:Set('2-0'), campus, seats, lock:{code:id}, ban:Set('CODE|id') }.
   * Các nhóm cùng giờ, cùng cơ sở được gộp lại để không ra các phương án giống hệt nhau.
   */
  function solve(courses, pf, top) {
    const K = top || 20, reasons = [];
    const cols = courses.map(c => {
      let gs = c.groups.filter(g => g.s.length), n0 = gs.length;
      const why = [];
      const keep = (f, label) => { const k = gs.filter(f); if (k.length < gs.length) why.push(label); gs = k; };
      if (pf.lock && pf.lock[c.code]) gs = gs.filter(g => g.id === pf.lock[c.code]);
      else {
        if (pf.ban && pf.ban.size) keep(g => !pf.ban.has(c.code + '|' + g.id), 'nhóm đã loại');
        if (pf.tracks && pf.tracks.size && gs.some(g => pf.tracks.has(trackOf(g.id)))) keep(g => pf.tracks.has(trackOf(g.id)), 'chương trình');
        if (pf.off && pf.off.size) keep(g => !g.s.some(s => { for (let p = partOf(s.from); p <= partOf(s.to); p++) if (pf.off.has(s.day + '-' + p)) return true; return false; }), 'buổi nghỉ');
        if (pf.campus) keep(g => !g.s.some(s => s.cs && s.cs !== pf.campus), 'cơ sở');
        if (pf.seats) keep(g => g.mine || !g.cap || g.reg < g.cap, 'lớp đã đầy');
      }
      if (!gs.length) reasons.push(n0 ? `${c.code}: không nhóm nào thỏa yêu cầu (${why.join(', ') || 'nhóm đã khóa không còn'}).` : `${c.code}: dữ liệu không có nhóm nào kèm giờ học.`);
      const sig = new Map();
      for (const g of gs) {
        const k = g.s.map(s => [s.day, s.from, s.to, s.cs, s.weeks.join('.')].join()).sort().join('|') + (!g.mine && g.cap && g.reg >= g.cap ? 'F' : '');
        if (sig.has(k)) sig.get(k).alt.push(g.id); else sig.set(k, Object.assign({}, g, { code: c.code, alt: [] }));
      }
      return [...sig.values()];
    });
    if (reasons.length || !cols.length) return { list: [], reasons, nodes: 0, cut: false };
    cols.sort((a, b) => a.length - b.length);
    /* Tính sẵn từng cặp lớp có trùng giờ hay không để phần dò phía dưới chỉ còn tra bảng. */
    const flat = cols.flat(), N = flat.length, hit = new Uint8Array(N * N);
    flat.forEach((g, i) => { g.ix = i; });
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (flat[i].code !== flat[j].code && groupsClash(flat[i], flat[j])) hit[i * N + j] = hit[j * N + i] = 1;
    /* Cận dưới: số ngày và các khoản phạt riêng của từng lớp chỉ tăng khi chọn thêm môn, nên nhánh nào
       đã vượt phương án thứ K thì bỏ luôn. Nhờ vậy vẫn ra đúng K lịch tốt nhất mà không phải duyệt hết. */
    const DW = pf.fewDays ? 100 : 1;
    flat.forEach(g => { const x = score([g], pf); g.own = x.early * (pf.noEarly ? 6 : 0) + x.full * 8 + x.wrong * (pf.part ? 5 : 0) + x.late * 0.5; g.bits = g.s.reduce((m, y) => m | 1 << y.day, 0); });
    const count = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
    const best = [];
    let nodes = 0, cut = false, deepest = 0, blocker = null;
    (function go(i, picks, bits, own) {
      if (cut) return;
      if (i > deepest) deepest = i;
      if (i === cols.length) {
        const sc = score(picks, pf);
        if (best.length < K || sc.cost < best[best.length - 1].cost) {
          best.push(Object.assign({ picks: picks.slice() }, sc));
          best.sort((a, b) => a.cost - b.cost);
          if (best.length > K) best.pop();
        }
        return;
      }
      const next = [];
      for (const g of cols[i]) {
        nodes++;
        const bad = picks.find(p => hit[p.ix * N + g.ix]);
        if (bad) { if (i >= deepest) blocker = [g.code, bad.code]; continue; }
        const b2 = bits | g.bits, o2 = own + g.own;
        next.push([count(b2) * DW + o2, g, b2, o2]);
      }
      if (nodes > 3e6) { cut = true; return; }
      next.sort((a, b) => a[0] - b[0]);
      for (const [lb, g, b2, o2] of next) {
        if (best.length === K && lb >= best[K - 1].cost) break;
        picks.push(g); go(i + 1, picks, b2, o2); picks.pop();
      }
    })(0, [], 0, 0);
    if (!best.length && blocker) reasons.push(`Mọi cách chọn đều trùng giờ, vướng nhất ở ${blocker[0]} và ${blocker[1]}. Thử nới buổi nghỉ hoặc bỏ bớt một môn.`);
    return { list: best, reasons, nodes, cut };
  }

  /** File lịch .ics; monday là thứ Hai của tuần 1 (Date, giờ địa phương). */
  function ics(picks, names, monday) {
    const z = n => String(n).padStart(2, '0');
    const esc = s => String(s).replace(/([\\;,])/g, '\\$1');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BK Planner//VI', 'CALSCALE:GREGORIAN'];
    for (const g of picks) for (const s of g.s) for (const w of s.weeks) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (w - 1) * 7 + s.day - 2);
      const day = `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}`;
      L.push('BEGIN:VEVENT', `UID:${g.code}-${g.id}-${day}-${s.from}@bk-planner`, `DTSTAMP:${day}T000000Z`,
        `DTSTART;TZID=Asia/Ho_Chi_Minh:${day}T${z(START(s.from))}0000`, `DTEND;TZID=Asia/Ho_Chi_Minh:${day}T${z(START(s.to))}5000`,
        `SUMMARY:${esc(g.code + ' ' + (names[g.code] || ''))}`, `LOCATION:${esc([s.room, s.cs ? 'CS' + s.cs : ''].filter(Boolean).join(' '))}`,
        `DESCRIPTION:${esc('Nhóm ' + g.id + ', tiết ' + s.from + '-' + s.to)}`, 'END:VEVENT');
    }
    return L.concat('END:VCALENDAR').join('\r\n');
  }

  const api = { fold, squash, parseCurriculum, parseCond, condIssues, condCodes, COND_NAME, SCALE, RANKS, rank, round, grade, gpa, needed, autoPlan,
    parseMyBK, parseWeeks, weekText, trackOf, clash, slotHit, groupsClash, partOf, PERIOD, score, solve, ics, itemCredits };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BK = api;
})(typeof self !== 'undefined' ? self : this);
