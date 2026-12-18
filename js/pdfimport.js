/*
 * Importar o plano de um aluno a partir do PDF do PT (mesmo modelo do Tactical Hybrid).
 * Lê o PDF no próprio telemóvel com pdf.js (lib/pdfjs) e devolve as semanas
 * no mesmo formato de data/plan.js.
 */
window.PdfImport = (() => {
  const DAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];
  let pdfjsP = null;

  function loadPdfjs() {
    if (!pdfjsP) {
      const base = new URL('lib/pdfjs/', document.baseURI).href;
      pdfjsP = import(base + 'pdf.min.mjs').then(m => {
        m.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
        return m;
      });
    }
    return pdfjsP;
  }

  // PDF -> páginas -> linhas [{y, cells:[{x, s}]}]
  async function readPages(buf, pdfjs) {
    pdfjs = pdfjs || await loadPdfjs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const tc = await (await doc.getPage(n)).getTextContent();
      pages.push(tc.items.filter(it => it.str && it.str.trim() !== '' || it.str === ' ')
        .map(it => ({ x: it.transform[4], y: it.transform[5], w: it.width || 0, s: it.str })));
    }
    return pages;
  }

  // agrupa por linha (y) e junta fragmentos da mesma coluna
  function toLines(items, cols) {
    const rows = [];
    items.slice().sort((a, b) => b.y - a.y || a.x - b.x).forEach(it => {
      let r = rows.find(r => Math.abs(r.y - it.y) < 2.5);
      if (!r) { r = { y: it.y, items: [] }; rows.push(r); }
      r.items.push(it);
    });
    rows.sort((a, b) => b.y - a.y);
    return rows.map(r => {
      const parts = cols ? cols.map(() => '') : [''];
      const last = cols ? cols.map(() => null) : [null];
      r.items.sort((a, b) => a.x - b.x).forEach(it => {
        let c = 0;
        if (cols) for (let i = cols.length - 1; i >= 0; i--) if (it.x >= cols[i] - 4) { c = i; break; }
        const prev = last[c];
        const gap = prev ? it.x - (prev.x + prev.w) : 0;
        parts[c] += (prev && gap > 1.2 && !/\s$/.test(parts[c]) && !/^\s/.test(it.s) ? ' ' : '') + it.s;
        last[c] = it;
      });
      return { y: r.y, parts: parts.map(p => p.replace(/\s+/g, ' ').trim()) };
    });
  }

  const isEx = l => /\d+×\d/.test(l);
  const join = arr => arr.join(' ').replace(/\s+/g, ' ').trim();

  // linhas de texto -> semanas no formato do plano
  function parse(pages) {
    const weeks = [], warnings = [];
    pages.forEach((items, pi) => {
      const flat = toLines(items, null).map(l => l.parts[0]);
      const ti = flat.findIndex(l => /^SEMANA \d+/.test(l));
      if (ti < 0) return;
      const m = flat[ti].match(/^SEMANA (\d+) \/ (.+)$/);
      const b = (flat.find(l => /^Bloco \d/.test(l)) || '').match(/Bloco (\d+) • RIR (\d+) • (.+?)(?: • Data|$)/);
      const cargas = flat.find(l => /^CARGAS S\d+/.test(l)) || '';
      const pm = cargas.match(/\| (.+?): (\d+)–(\d+)%/);
      // colunas: x de "AM" e "PM" no cabeçalho da tabela
      const headY = (items.find(it => it.s.trim() === 'Dia') || {}).y;
      const amIt = items.find(it => it.s.trim() === 'AM' && Math.abs(it.y - headY) < 2);
      const pmIt = items.find(it => it.s.trim() === 'PM' && Math.abs(it.y - headY) < 2);
      if (!m || !b || headY == null || !amIt || !pmIt) { warnings.push(`Página ${pi + 1}: formato não reconhecido`); return; }
      const lines = toLines(items.filter(it => it.y < headY - 2), [0, amIt.x, pmIt.x]);
      const days = []; let cur = null;
      for (const l of lines) {
        const [dc, am, pmTxt] = l.parts;
        if (/^Registo:|^CARGAS/.test(dc)) break;
        if (DAYS.includes(dc)) { cur = { d: dc, am: [], pm: [] }; days.push(cur); }
        if (!cur) continue;
        if (am) cur.am.push(am);
        if (pmTxt) cur.pm.push(pmTxt);
      }
      const outDays = days.map(d => {
        let amOut;
        if (d.am.length && d.am.every(isEx) && d.d !== 'SÁB' && d.d !== 'DOM') {
          amOut = { kind: 'lift', ex: d.am.map(l => {
            const mm = l.match(/^(.+?) (\d+)×(\S+)(.*)$/);
            return { name: mm[1].trim(), sets: +mm[2], reps: mm[3].trim(), note: mm[4].trim() };
          }) };
        } else amOut = { kind: 'text', text: join(d.am) || 'Descanso completo' };
        return { d: d.d, am: amOut, pm: join(d.pm) };
      });
      if (!outDays.some(d => d.d === 'DOM')) outDays.push({ d: 'DOM', am: { kind: 'text', text: 'Descanso completo' }, pm: 'Peso médio: ____ kg' });
      if (outDays.length !== 7) warnings.push(`Semana ${m[1]}: ${outDays.length} dias lidos`);
      weeks.push({ n: +m[1], phase: m[2].trim(), block: +b[1], rir: +b[2], type: b[3].trim(),
        mainLabel: pm ? pm[1] : '', pct: pm ? [+pm[2], +pm[3]] : null, days: outDays });
    });
    return { weeks, warnings };
  }

  async function fromFile(buf, pdfjs) { return parse(await readPages(buf, pdfjs)); }
  return { fromFile, parse, readPages };
})();
