/*
 * Planos personalizados por aluno.
 * O PT só guarda as DIFERENÇAS em relação ao plano base (data/plan.js),
 * para o link que envia ao aluno ser curto.
 *
 * Formato das alterações (ov):
 * { "5": { p: [65,70], r: 3, d: { "0": { a: { ex: [[nome, séries, reps, nota, rm]] } | { tx: "texto" }, p: "texto PM" } } } }
 *   chave = número da semana; d = dias (0 = SEG … 6 = DOM); rm = chave de 1RM, '-' = sem 1RM, '' = automático
 */
window.PlanCodec = (() => {
  const BASE = JSON.parse(JSON.stringify(window.PLAN.weeks));
  const clone = o => JSON.parse(JSON.stringify(o));

  const exToArr = e => { const a = [e.name, e.sets, e.reps, e.note || '', e.rm || '']; while (a.length > 3 && !a[a.length - 1]) a.pop(); return a; };
  const arrToEx = a => ({ name: a[0] || '', sets: +a[1] || 1, reps: String(a[2] || ''), note: a[3] || '', rm: a[4] || '' });
  const amToOv = am => am.kind === 'lift' ? { ex: am.ex.map(exToArr) } : { tx: am.text };
  const ovToAm = a => a.ex ? { kind: 'lift', ex: a.ex.map(arrToEx) } : { kind: 'text', text: a.tx || '' };
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

  // Plano base + alterações -> semanas efetivas
  function merge(ov) {
    const weeks = clone(BASE);
    Object.entries(ov || {}).forEach(([wn, o]) => {
      const w = weeks[wn - 1]; if (!w || !o) return;
      if (o.p) w.pct = o.p.slice(0, 2).map(Number);
      if (o.r != null) w.rir = +o.r;
      Object.entries(o.d || {}).forEach(([di, od]) => {
        const d = w.days[di]; if (!d || !od) return;
        if (od.a) d.am = ovToAm(od.a);
        if (od.p != null) d.pm = od.p;
      });
    });
    return weeks;
  }

  // Grava um dia/semana editado, removendo o que ficou igual ao plano base
  function setDay(ov, wn, di, day) {
    const b = BASE[wn - 1].days[di];
    const o = ov[wn] = ov[wn] || {}; o.d = o.d || {};
    const od = {};
    if (!same(amToOv(day.am), amToOv(b.am))) od.a = amToOv(day.am);
    if (day.pm !== b.pm) od.p = day.pm;
    if (Object.keys(od).length) o.d[di] = od; else delete o.d[di];
    tidy(ov, wn);
  }
  function setWeek(ov, wn, pct, rir) {
    const b = BASE[wn - 1];
    const o = ov[wn] = ov[wn] || {};
    if (same(pct, b.pct)) delete o.p; else o.p = pct;
    if (rir === b.rir) delete o.r; else o.r = rir;
    tidy(ov, wn);
  }
  function tidy(ov, wn) {
    const o = ov[wn]; if (!o) return;
    if (o.d && !Object.keys(o.d).length) delete o.d;
    if (!Object.keys(o).length) delete ov[wn];
  }
  function count(ov) {
    let n = 0;
    Object.values(ov || {}).forEach(o => { if (o.p) n++; if (o.r != null) n++; n += Object.keys(o.d || {}).length; });
    return n;
  }
  function isDayChanged(ov, wn, di) { return !!(ov[wn] && ov[wn].d && ov[wn].d[di]); }

  // ---- link: JSON -> deflate -> base64url
  const b64 = bytes => { let s = ''; bytes.forEach(c => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
  async function pipe(bytes, stream) {
    const out = new Blob([bytes]).stream().pipeThrough(stream);
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  async function encode(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === 'function') return '1' + b64(await pipe(raw, new CompressionStream('deflate-raw')));
    return '0' + b64(raw);
  }
  // respostas rápidas dos comentários: vão no link só como número
  const QUICK = ['Não consigo fazer este exercício', 'Tenho dor / lesão', 'Não tenho este equipamento', 'Carga demasiado pesada', 'Carga demasiado leve', 'Não sei executar'];
  // comentários: formato curto '2' + base64(JSON [idAluno, nome, [[chave, texto|nº, t36]]])
  function encodeNotes(sid, name, items) {
    const arr = [sid || '', sid ? '' : (name || ''), items.map(([k, tx, t]) => {
      const q = QUICK.indexOf(tx);
      return [k, q >= 0 ? q : tx, Math.round(t / 1000).toString(36)];
    })];
    return '2' + b64(new TextEncoder().encode(JSON.stringify(arr)));
  }
  async function decode(code) {
    code = String(code).trim();
    const m = code.match(/[#&?][pc]=([A-Za-z0-9_-]+)/); if (m) code = m[1];
    const kind = code[0], bytes = unb64(code.slice(1));
    if (kind === '2') {
      const [s, a, items] = JSON.parse(new TextDecoder().decode(bytes));
      if (!Array.isArray(items)) throw new Error('link inválido');
      return { v: 1, k: 'c', s, a, c: items.map(([k, tx, t]) => [String(k), '', typeof tx === 'number' ? (QUICK[tx] || '') : String(tx), parseInt(t, 36) * 1000]) };
    }
    const raw = kind === '1' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
    const obj = JSON.parse(new TextDecoder().decode(raw));
    if (!obj || obj.v !== 1) throw new Error('link inválido');
    if (obj.k === 'c' ? !Array.isArray(obj.c) : typeof obj.w !== 'object') throw new Error('link inválido');
    return obj;
  }

  return { QUICK, encodeNotes, BASE, merge, setDay, setWeek, count, isDayChanged, encode, decode, clone, same };
})();
