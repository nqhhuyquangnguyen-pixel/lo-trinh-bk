/* Chạy: node test.js [đường-dẫn-pdf]  (cần npm i pdfjs-dist@3.11.174 nếu muốn thử đọc PDF) */
const BK = require('./core.js'), assert = require('assert'), fs = require('fs');
const near = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok  ' + name); };

t('quy đổi điểm theo bảng', () => {
  for (const [v, l, p] of [[10, 'A+', 4], [9.5, 'A+', 4], [9.4, 'A', 4], [8.5, 'A', 4], [8.4, 'B+', 3.5], [8, 'B+', 3.5], [7.9, 'B', 3], [7, 'B', 3], [6.9, 'C+', 2.5], [6.5, 'C+', 2.5], [6.4, 'C', 2], [5.5, 'C', 2], [5.4, 'D+', 1.5], [5, 'D+', 1.5], [4.9, 'D', 1], [4, 'D', 1], [3.9, 'F', 0], [0, 'F', 0]])
    assert.deepStrictEqual([BK.grade(v).l, BK.grade(v).p], [l, p], String(v));
  assert.equal(BK.grade('8,45').l, 'A'); assert.equal(BK.grade('b+').p, 3.5); assert.equal(BK.grade('11'), null); assert.equal(BK.grade('abc'), null);
  assert.equal(BK.grade('MT').count, false);
});
t('GPA: học lại lấy điểm cao nhất, môn 0 tín chỉ không tính', () => {
  const r = BK.gpa([{ items: [{ code: 'A', cr: 4, g: '3' }, { code: 'B', cr: 3, g: '8.5' }, { code: 'PE', cr: 0, g: '10' }] }, { items: [{ code: 'A', cr: 4, g: '7' }, { code: 'C', cr: 2, g: '' }] }]);
  near(r.terms[0].g4, 12 / 7); near(r.terms[1].g4, 3); near(r.cum.g4, (4 * 3 + 3 * 4) / 7); assert.equal(r.cum.earned, 7);
  const f = [{ items: [{ code: 'A', cr: 4, g: '3' }, { code: 'B', cr: 3, g: '8.5' }] }];
  near(BK.gpa(f).cum.g4, 12 / 7); near(BK.gpa(f, { countF: false }).cum.g4, 4);
});
t('mục tiêu GPA', () => near(BK.needed(3.2, { cr: 60, sum: 180 }, 72), (3.2 * 132 - 180) / 72));
t('điều kiện môn', () => {
  const c = BK.parseCond('AND(HT[CI3043], HT[CI3243], SHT[CI3427])');
  assert.equal(c.kids.length, 3);
  const w = new Map([['CI3043', [{ t: 1 }]], ['CI3243', [{ t: 3 }]], ['CI3427', [{ t: 3 }]]]);
  assert.deepStrictEqual(BK.condIssues(c, 3, w).map(i => i.code), ['CI3243']);
  assert.equal(BK.condIssues(BK.parseCond('OR(TQ[X],HT[CI3043])'), 3, w).length, 0);
  assert.equal(BK.condIssues(BK.parseCond('TQ[A]'), 2, new Map([['A', [{ t: 1, pass: false }]]]))[0].failed, true);
});
t('đọc dữ liệu MyBK dạng bảng và dạng mỗi ô một dòng', () => {
  const tab = 'STT\t\tMã MH\tTên MH\tSố tín chỉ\n1\t\tCO2007\tKiến trúc máy tính\t4.0\t\t\nCO2007 - Kiến trúc máy tính\nNhóm lớp\tDK/ Sĩ số\nL01_L02\t34/40\tV\tL01\tNguyễn A\tL02\t\t80\t\nThứ\tTiết\tPhòng\nThứ 2\t- 2 3 4 - - - - - - - - - - - -\tA4-409\t1\t\t1234567-90123456--------------\nThứ 6\t- - - - - - - 8 9 10 11 12 - - - -\tH6-202\t2\t\t-----6---0-2-4----------------\nChủ nhật\t- 2 3 - -\tHANGOUT_TUONGTAC\t\t\t123-----------';
  for (const raw of [tab, tab.replace(/\t+/g, '\n')]) {
    const r = BK.parseMyBK(raw), g = r.courses[0].groups[0];
    assert.equal(r.courses.length, 1); assert.equal(g.id, 'L01_L02'); assert.equal(g.cap, 40);
    assert.deepStrictEqual(g.s.map(s => [s.day, s.from, s.to, s.room, s.cs]), [[2, 2, 4, 'A4-409', 1], [6, 8, 12, 'H6-202', 2], [8, 2, 3, 'HANGOUT_TUONGTAC', null]]);
    assert.deepStrictEqual(g.s[1].weeks, [6, 10, 12, 14]);
  }
  assert.equal(BK.weekText([1, 2, 3, 6, 9, 10]), '1-3, 6, 9-10');
});
t('chép cả trang: nhận ra phiếu đăng ký ở cuối', () => {
  const r = BK.parseMyBK('Nguyễn Văn A (2612345)\nChọn môn học đăng ký\nSTT\t\tMã MH\tTên MH\tSố tín chỉ\tBB/TC\n1\t\tSP1007\tPháp luật\t2.0\t\nSP1007 - Pháp luật\nNhóm lớp\tDK/ Sĩ số\nA01\t44/120\tV\tA01\t\t\t\t-1\nThứ 4\t- 2 3 - - -\tB4-505\t1\t\t1234567-90123----\nPhiếu đăng ký\n(HK261_D2) Đăng ký bổ sung\nDanh sách đã đăng ký\n1\tCO2013 - Hệ cơ sở dữ liệu\t4.0\nNhóm lớp\tDK/ Sĩ số\nL05_L09\t40/40\tV\tL05\t\tL09\t\t80\nThứ 2\t- - - 4 5 6 - -\tH2-407\t2\t\t1234567-90123456---');
  assert.deepStrictEqual(r.courses.map(c => [c.code, c.credits, c.groups.length, !!c.groups[0].mine, c.groups[0].s.length]), [['SP1007', 2, 1, false, 1], ['CO2013', 4, 1, true, 1]]);
  assert.equal(BK.solve(r.courses, { seats: true }, 3).list.length, 1);
});
t('xếp lịch khớp với duyệt vét cạn', () => {
  let seed = 7; const R = k => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % k;
  for (let c = 0; c < 300; c++) {
    const cs = [0, 1, 2, 3].map(i => ({ code: 'M' + i, groups: Array.from({ length: 2 + R(4) }, (_, j) => ({ id: 'L0' + j, reg: 0, cap: 9, s: Array.from({ length: 1 + R(2) }, () => { const f = 1 + R(9); return { day: 2 + R(3), from: f, to: f + 1 + R(3), cs: 1 + R(2), weeks: R(3) ? [1, 2, 3, 4] : R(2) ? [1, 3] : [2, 4] }; }) })) }));
    let all = []; const pf = [{ compact: true }, { fewDays: true, noEarly: true }, { fewDays: true, compact: true, oneCampus: true, part: 'pm' }][c % 3];
    for (const a of cs[0].groups) for (const b of cs[1].groups) for (const d of cs[2].groups) for (const e of cs[3].groups) {
      const p = [a, b, d, e];
      if (p.some((x, i) => p.some((y, j) => j > i && BK.groupsClash(x, y)))) continue;
      all.push(BK.score(p, pf).cost);
    }
    const r = BK.solve(cs, pf, 5);
    all.sort((x, y) => x - y);
    assert.equal(!!r.list.length, !!all.length);
    if (all.length) near(r.list[0].cost, all[0]);
    r.list.forEach((x, i) => assert(x.cost >= all[i] - 1e-9 && !x.picks.some((a, j) => x.picks.some((b, k) => k > j && BK.groupsClash(a, b)))));
  }
});

async function readPdf(file) {
  const pdfjs = require(process.env.PDFJS || 'pdfjs-dist/legacy/build/pdf.js');
  const d = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise, pages = [];
  for (let i = 1; i <= d.numPages; i++) pages.push((await (await d.getPage(i)).getTextContent()).items);
  return BK.parseCurriculum(pages);
}
module.exports = { readPdf };
(async () => {
  for (const f of process.argv.slice(2)) {
    const c = await readPdf(f);
    console.log(`\n${f}\n`, c.meta, `\n  ${Object.keys(c.courses).length} môn, ${c.blocks.length} khối, ${c.plan.length} học kỳ, khớp tín chỉ ${c.checked && c.checked.ok}/${c.checked && c.checked.all}`, c.tracks, c.warnings);
  }
  console.log(`\n${n} nhóm kiểm thử đạt`);
})();
