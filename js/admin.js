/*
 * Modo PT (administrador): o PT cria alunos, ajusta o plano de cada um
 * (exercícios AM, sessões PM, % de carga e RIR por semana) e envia-lhes um link.
 * Os dados do PT ficam só no telemóvel do PT (localStorage 'kapanga_admin').
 */
window.ADMIN = (() => {
  const KEY = 'kapanga_admin';
  const PC = window.PlanCodec;
  const A = { unlocked: false, sid: null, week: 1, day: 0 };
  let AD = load();

  function load() {
    try { return Object.assign({ pin: '', students: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return { pin: '', students: [] }; }
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(AD)); }
  const app = () => window.APP;
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const student = () => AD.students.find(s => s.id === A.sid);
  const touch = st => { st.updated = new Date().toISOString(); save(); };
  const openNotes = st => (st.notes || []).filter(n => !n.ok);
  const fmtDate = iso => iso ? new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' }) : '—';

  async function hashPin(pin) {
    const data = new TextEncoder().encode('kapanga:' + pin);
    if (window.crypto && crypto.subtle) {
      const h = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0; data.forEach(b => { h = (h * 31 + b) | 0; }); return 'x' + h;
  }

  // ------------------------------------------------------------------ entrada (PIN)
  function open() {
    const { esc, openSheet, closeSheet, toast } = app();
    if (A.unlocked) return enter();
    const first = !AD.pin;
    openSheet(`
      <h3>🔒 Modo PT</h3>
      <p>${first ? 'Primeira vez: escolhe um PIN (mínimo 4 dígitos) para proteger o modo PT neste telemóvel.' : 'Introduz o PIN do PT.'}</p>
      <div class="set-row"><input class="txt-input" id="pinA" type="password" inputmode="numeric" autocomplete="off" placeholder="PIN"></div>
      ${first ? '<div class="set-row"><input class="txt-input" id="pinB" type="password" inputmode="numeric" autocomplete="off" placeholder="Repetir PIN"></div>' : ''}
      <div class="row"><button class="btn ghost" data-close style="flex:1">Cancelar</button><button class="btn orange" id="pinGo" style="flex:1.4">Entrar</button></div>`);
    setTimeout(() => $('#pinA').focus(), 50);
    const go = async () => {
      const a = $('#pinA').value.trim();
      if (first) {
        if (!/^\d{4,}$/.test(a)) { toast('PIN com 4 ou mais dígitos'); return; }
        if (a !== $('#pinB').value.trim()) { toast('Os PINs não coincidem'); return; }
        AD.pin = await hashPin(a); save();
      } else if (await hashPin(a) !== AD.pin) { toast('PIN errado'); $('#pinA').value = ''; return; }
      A.unlocked = true; closeSheet(); enter();
    };
    $('#pinGo').onclick = go;
    $('#pinA').onkeydown = e => { if (e.key === 'Enter' && !first) go(); };
  }
  function enter() {
    A.sid = null;
    if (A.goto) { const [w, d] = A.goto.k.split('-').map(Number); A.sid = A.goto.sid; A.week = w || 1; A.day = d || 0; A.goto = null; }
    app().setTab('admin'); app().render(); window.scrollTo(0, 0);
  }
  function exit() { A.unlocked = false; A.sid = null; app().go('missao'); }

  // ------------------------------------------------------------------ vistas
  function view() { return A.sid && student() ? viewEditor() : viewList(); }
  function bind() { return A.sid && student() ? bindEditor() : bindList(); }

  function viewList() {
    const { esc } = app();
    const cards = AD.students.map(st => {
      const n = PC.count(st.w), nc = openNotes(st).length;
      return `<div class="card adm-st">
        <div class="adm-st-top"><div><div class="adm-st-name">${esc(st.name)}${nc ? ` <span class="pill orange">💬 ${nc}</span>` : ''}</div>
          <div class="muted mono" style="font-size:13px">${n} alteraç${n === 1 ? 'ão' : 'ões'} · editado ${fmtDate(st.updated)}${st.sent ? ' · enviado ' + fmtDate(st.sent) : ''}</div></div></div>
        <div class="adm-st-act">
          <button class="btn" data-edit="${st.id}">Editar</button>
          <button class="btn orange" data-send="${st.id}">Enviar</button>
          <button class="btn ghost" data-more="${st.id}" aria-label="Mais opções">⋯</button>
        </div></div>`;
    }).join('');
    return `
      <div class="card corner mission-hero adm-hero">
        <div class="hero-top"><div class="hero-week"><small>ADMINISTRADOR</small>MODO PT</div>
          <button class="btn ghost" id="admExit">Sair</button></div>
        <p class="muted" style="margin:10px 0 0;font-size:15px;line-height:1.35">Cria um aluno, ajusta o plano dele e carrega em <b>Enviar</b> para lhe mandares um link por WhatsApp. O aluno abre o link e o plano fica instalado na app dele.</p>
      </div>
      ${inbox()}
      <div class="section-title">Alunos</div>
      ${cards || '<p class="muted" style="text-align:center;padding:10px">Ainda não há alunos.</p>'}
      <div class="adm-new"><button class="btn orange" id="admNew">＋ Novo aluno</button><button class="btn" id="admNewPdf">📄 Novo aluno a partir de PDF</button></div>
      <input type="file" id="admPdfFile" accept="application/pdf,.pdf" hidden>
      <div class="section-title">O teu WhatsApp</div>
      <div class="set-row"><input class="txt-input" id="admPhone" inputmode="tel" placeholder="Ex.: 351912345678" value="${esc(AD.phone || '')}"></div>
      <p class="muted" style="font-size:13px;margin-top:6px">Vai junto com o plano: quando o aluno comenta um exercício, o WhatsApp abre já na tua conversa. Indicativo do país sem + nem espaços.</p>
      <div class="section-title">Segurança</div>
      <button class="btn ghost block" id="admPin">Mudar PIN</button>
      <p class="muted" style="font-size:13px;margin-top:10px">Os alunos e planos ficam guardados apenas neste telemóvel. Usa <b>⋯ → Exportar</b> para guardar uma cópia.</p>`;
  }
  function bindList() {
    const { openSheet, closeSheet, toast, esc } = app();
    $('#admExit').onclick = exit;
    $('#admNew').onclick = () => askName('Novo aluno', '', name => {
      const st = { id: 's' + Date.now().toString(36), name, w: {}, updated: new Date().toISOString() };
      AD.students.push(st); save(); A.sid = st.id; A.week = 1; A.day = 0; app().render(); window.scrollTo(0, 0);
    });
    $('#admNewPdf').onclick = () => pickPdf(null);
    $('#admPhone').onchange = () => {
      const v = $('#admPhone').value.replace(/\D/g, '');
      if (v && v.length < 9) { toast('Número inválido'); return; }
      AD.phone = v; save(); $('#admPhone').value = v; toast(v ? 'Número guardado — reenvia o plano aos alunos' : 'Número removido');
    };
    $$('[data-gonote]').forEach(b => b.onclick = () => { const [sid, k] = b.dataset.gonote.split('|'); A.goto = { sid, k }; enter(); });
    $$('[data-edit]').forEach(b => b.onclick = () => { A.sid = b.dataset.edit; A.week = 1; A.day = 0; app().render(); window.scrollTo(0, 0); });
    $$('[data-send]').forEach(b => b.onclick = () => send(b.dataset.send));
    $$('[data-more]').forEach(b => b.onclick = () => {
      const st = AD.students.find(s => s.id === b.dataset.more);
      openSheet(`<h3>${esc(st.name)}</h3>
        <div class="stack">
          <button class="btn block" id="mPdf">📄 Importar plano de um PDF</button>
          <button class="btn ghost block" id="mRen">Mudar nome</button>
          <button class="btn ghost block" id="mDup">Duplicar (novo aluno com este plano)</button>
          <button class="btn ghost block" id="mMe">Testar este plano neste telemóvel</button>
          <button class="btn ghost block" id="mExp">Exportar alunos (ficheiro)</button>
          <button class="btn ghost block" id="mImp">Importar alunos (ficheiro)</button>
          <button class="btn danger block" id="mDel">Apagar aluno</button>
          <button class="btn ghost block" data-close>Fechar</button>
        </div><input type="file" id="mFile" accept="application/json" hidden>`);
      $('#mPdf').onclick = () => { closeSheet(); pickPdf(st.id); };
      $('#mRen').onclick = () => askName('Mudar nome', st.name, name => { st.name = name; touch(st); app().render(); });
      $('#mDup').onclick = () => askName('Nome do novo aluno', st.name + ' (cópia)', name => {
        AD.students.push({ id: 's' + Date.now().toString(36), name, w: PC.clone(st.w), updated: new Date().toISOString() }); save(); app().render();
      });
      $('#mMe').onclick = () => {
        app().applyCustomTo({ w: PC.clone(st.w), n: st.name, t: Date.now(), recv: new Date().toLocaleDateString('pt-PT') });
        closeSheet(); toast('Plano aplicado a este telemóvel'); exit();
      };
      $('#mExp').onclick = () => {
        const blob = new Blob([JSON.stringify({ app: 'kapanga-admin', exported: new Date().toISOString(), students: AD.students }, null, 1)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kapanga-alunos.json'; a.click();
      };
      $('#mImp').onclick = () => $('#mFile').click();
      $('#mFile').onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          try {
            const d = JSON.parse(r.result); if (!Array.isArray(d.students)) throw 0;
            d.students.forEach(s => { if (!AD.students.some(x => x.id === s.id)) AD.students.push(s); });
            save(); closeSheet(); app().render(); toast('Alunos importados');
          } catch (err) { toast('Ficheiro inválido'); }
        };
        r.readAsText(f);
      };
      $('#mDel').onclick = () => {
        if (confirm(`Apagar ${st.name}? O plano dele deixa de estar guardado aqui.`)) {
          AD.students = AD.students.filter(s => s !== st); save(); closeSheet(); app().render();
        }
      };
    });
    $('#admPin').onclick = () => { AD.pin = ''; save(); A.unlocked = false; open(); };
  }
  function askName(title, value, cb) {
    const { openSheet, closeSheet, esc, toast } = app();
    openSheet(`<h3>${esc(title)}</h3>
      <div class="set-row"><input class="txt-input" id="askN" value="${esc(value)}" placeholder="Nome do aluno"></div>
      <div class="row"><button class="btn ghost" data-close style="flex:1">Cancelar</button><button class="btn orange" id="askOk" style="flex:1.4">OK</button></div>`);
    setTimeout(() => $('#askN').focus(), 50);
    $('#askOk').onclick = () => { const n = $('#askN').value.trim(); if (!n) { toast('Escreve um nome'); return; } closeSheet(); cb(n); };
  }

  // ------------------------------------------------------------------ comentários dos alunos
  function inbox() {
    const { esc, noteWhere } = app();
    const items = AD.students.flatMap(st => openNotes(st).map(n => ({ st, n }))).sort((a, b) => b.n.t - a.n.t);
    if (!items.length) return '';
    return `<div class="section-title">Comentários por resolver</div>
      ${items.map(({ st, n }) => `<button class="card adm-note" data-gonote="${st.id}|${n.k}">
        <div class="adm-note-h"><b>${esc(st.name)}</b><span class="muted mono">${esc(noteWhere(n.k))}</span></div>
        <div><b>${esc(n.ex)}</b>: ${esc(n.tx)}</div></button>`).join('')}`;
  }
  function hasData() { return !!AD.pin || AD.students.length > 0; }
  function receiveComments(obj) {
    const { openSheet, closeSheet, esc, toast, noteWhere } = app();
    const attach = st => {
      st.notes = st.notes || [];
      const weeks = PC.merge(st.w);
      obj.c.forEach(c => { if (!c[1]) c[1] = app().noteLabel(c[0], weeks) || 'Exercício'; });
      let added = 0;
      obj.c.forEach(([k, ex, tx, t]) => {
        if (!/^\d+-\d+-(\d+|am|pm)$/.test(k)) return;
        if (st.notes.some(n => n.k === k && n.t === t)) return;
        st.notes.push({ k, ex: String(ex || ''), tx: String(tx || ''), t: +t || Date.now(), ok: false }); added++;
      });
      touch(st);
      openSheet(`<h3>💬 ${esc(st.name)}</h3>
        <p>${added ? `${added} comentário${added > 1 ? 's' : ''} novo${added > 1 ? 's' : ''} guardado${added > 1 ? 's' : ''} no aluno.` : 'Estes comentários já estavam guardados.'}</p>
        ${obj.c.map(c => `<p>• ${esc(noteWhere(c[0]))} · <b>${esc(c[1])}</b>: ${esc(c[2])}</p>`).join('')}
        <div class="row"><button class="btn ghost" data-close style="flex:1">Fechar</button><button class="btn orange" id="cGo" style="flex:1.4">Ver e alterar</button></div>`);
      $('#cGo').onclick = () => { closeSheet(); A.goto = { sid: st.id, k: obj.c[0][0] }; open(); };
    };
    let st = AD.students.find(x => obj.s && x.id === obj.s)
      || AD.students.find(x => obj.a && x.name.trim().toLowerCase() === String(obj.a).trim().toLowerCase());
    if (st) return attach(st);
    openSheet(`<h3>Comentários de ${esc(obj.a || 'aluno')}</h3>
      <p>A que aluno pertencem?</p>
      <div class="stack">${AD.students.map(x => `<button class="btn block" data-pick="${x.id}">${esc(x.name)}</button>`).join('')}
        <button class="btn orange block" id="cNew">＋ Criar aluno "${esc(obj.a || 'Aluno')}"</button>
        <button class="btn ghost block" data-close>Cancelar</button></div>`);
    $$('[data-pick]').forEach(b => b.onclick = () => attach(AD.students.find(x => x.id === b.dataset.pick)));
    $('#cNew').onclick = () => {
      const nst = { id: 's' + Date.now().toString(36), name: String(obj.a || 'Aluno'), w: {} };
      AD.students.push(nst); attach(nst);
    };
  }

  // ------------------------------------------------------------------ importar PDF
  function pickPdf(sid) {
    const inp = $('#admPdfFile');
    if (!inp) return;
    inp.value = '';
    inp.onchange = () => { const f = inp.files[0]; if (f) importPdf(f, sid); };
    inp.click();
  }
  async function importPdf(file, sid) {
    const { openSheet, closeSheet, esc, toast, EX_MAP } = app();
    openSheet('<h3>A ler o PDF…</h3><p>Isto pode demorar alguns segundos.</p>');
    let res;
    try { res = await window.PdfImport.fromFile(await file.arrayBuffer()); }
    catch (e) {
      openSheet(`<h3>Não foi possível ler o PDF</h3><p>O ficheiro parece danificado ou não é um PDF válido.</p><p class="muted mono" style="font-size:12px">${esc(String(e && e.message || e))}</p><button class="btn ghost block" data-close>Fechar</button>`);
      return;
    }
    const weeks = res.weeks.filter(w => w.n >= 1 && w.n <= PC.BASE.length).sort((a, b) => a.n - b.n);
    if (!weeks.length) {
      openSheet(`<h3>Formato não reconhecido</h3><p>Não encontrei semanas neste PDF. O importador lê PDFs feitos no mesmo modelo do plano (páginas "SEMANA 01 …" com a tabela Dia / AM / PM). PDFs digitalizados (fotografias) não têm texto para ler.</p><button class="btn ghost block" data-close>Fechar</button>`);
      return;
    }
    // guardar só as diferenças em relação ao plano base
    const w = {};
    weeks.forEach(wk => {
      const b = PC.BASE[wk.n - 1];
      PC.setWeek(w, wk.n, wk.pct || b.pct, Number.isFinite(wk.rir) ? wk.rir : b.rir);
      wk.days.forEach(d => {
        const di = b.days.findIndex(x => x.d === d.d);
        if (di >= 0) PC.setDay(w, wk.n, di, { d: d.d, am: d.am, pm: d.pm });
      });
    });
    const unknown = [...new Set(weeks.flatMap(wk => wk.days.flatMap(d => d.am && d.am.kind === 'lift' ? d.am.ex.map(e => e.name) : [])))]
      .filter(n => !(n in EX_MAP));
    const missing = PC.BASE.map((_, i) => i + 1).filter(n => !weeks.some(wk => wk.n === n));
    const extra = res.weeks.length - weeks.length;
    const nDays = weeks.reduce((a, wk) => a + wk.days.length, 0);
    const changes = PC.count(w);
    const st = sid ? AD.students.find(s => s.id === sid) : null;
    const guess = file.name.replace(/\.pdf$/i, '').replace(/^Tactical[_ -]?Hybrid[_ -]?/i, '').replace(/_+/g, ' ').trim();
    openSheet(`
      <h3>PDF lido ✔</h3>
      <div class="adm-sum">
        <div><b class="mono">${weeks.length}</b><small>semanas</small></div>
        <div><b class="mono">${nDays}</b><small>dias</small></div>
        <div><b class="mono">${changes}</b><small>diferenças</small></div>
      </div>
      <p>${changes ? `${changes} alteraç${changes === 1 ? 'ão' : 'ões'} em relação ao plano base.` : 'Este PDF é igual ao plano base (sem alterações).'}</p>
      ${missing.length ? `<p>⚠ Semanas que não estão no PDF (ficam como o plano base): ${missing.join(', ')}</p>` : ''}
      ${extra > 0 ? `<p>⚠ ${extra} semana(s) além da ${PC.BASE.length} foram ignoradas.</p>` : ''}
      ${res.warnings.length ? `<p>⚠ ${res.warnings.map(esc).join('<br>')}</p>` : ''}
      ${unknown.length ? `<p>Exercícios novos (aparecem ao aluno com "RIR" até lhes ligares uma 1RM no editor):<br><b>${unknown.map(esc).join(', ')}</b></p>` : ''}
      ${st ? `<p><b>Atenção:</b> substitui o plano atual de ${esc(st.name)}.</p>`
           : `<div class="set-row"><input class="txt-input" id="pdfName" value="${esc(guess)}" placeholder="Nome do aluno"></div>`}
      <div class="row"><button class="btn ghost" data-close style="flex:1">Cancelar</button><button class="btn orange" id="pdfOk" style="flex:1.4">${st ? 'Substituir plano' : 'Criar aluno'}</button></div>`);
    $('#pdfOk').onclick = () => {
      let target = st;
      if (!target) {
        const name = $('#pdfName').value.trim(); if (!name) { toast('Escreve um nome'); return; }
        target = { id: 's' + Date.now().toString(36), name, w: {} }; AD.students.push(target);
      }
      target.w = w; target.src = file.name; touch(target);
      closeSheet(); A.sid = target.id; A.week = 1; A.day = 0; app().render(); window.scrollTo(0, 0);
      toast('Plano importado do PDF');
    };
  }

  // ------------------------------------------------------------------ editor
  function viewEditor() {
    const { esc, pad, DAYS, DAY_FULL, LIFTS, LIFT, EX_MAP } = app();
    const st = student(), weeks = PC.merge(st.w), w = weeks[A.week - 1], base = PC.BASE[A.week - 1];
    const block = window.PLAN.blocks[w.block - 1];
    const d = w.days[A.day];
    const wChanged = st.w[A.week] && (st.w[A.week].p || st.w[A.week].r != null);
    const pend = openNotes(st);
    const noteAt = (wn, di) => pend.some(n => n.k.startsWith(`${wn}-${di}-`));
    const dayChips = w.days.map((dd, i) => `<button class="day ${i === A.day ? 'sel' : ''}" data-aday="${i}">${dd.d}<span class="dots">${PC.isDayChanged(st.w, A.week, i) ? '<i class="on chg"></i>' : '<i></i>'}${noteAt(A.week, i) ? '<i class="note"></i>' : ''}</span></button>`).join('');
    const changedWeeks = new Set(Object.keys(st.w).map(Number));
    const noteWeeks = new Set(pend.map(n => +n.k.split('-')[0]));
    const weekStrip = window.PLAN.weeks.map(x => `<button class="adm-wk ${x.n === A.week ? 'on' : ''} ${changedWeeks.has(x.n) ? 'chg' : ''} ${noteWeeks.has(x.n) ? 'note' : ''}" data-aweek="${x.n}">${pad(x.n)}</button>`).join('');
    const dayNotes = (st.notes || []).map((n, idx) => ({ n, idx })).filter(({ n }) => n.k.startsWith(`${A.week}-${A.day}-`));
    const notesBox = dayNotes.length ? `<div class="card adm-notes">
      ${dayNotes.map(({ n, idx }) => `<div class="adm-nrow ${n.ok ? 'ok' : ''}">
        <div><div><b>💬 ${esc(n.ex)}</b>${/-(am|pm)$/.test(n.k) ? '' : ` <span class="muted mono" style="font-size:12px">exercício ${+n.k.split('-')[2] + 1}</span>`}</div>
          <div>${esc(n.tx)}</div><div class="muted mono" style="font-size:12px">${new Date(n.t).toLocaleDateString('pt-PT')}${n.ok ? ' · resolvido' : ''}</div></div>
        <button class="btn ${n.ok ? 'ghost' : ''}" data-nres="${idx}">${n.ok ? 'Reabrir' : 'Resolvido ✔'}</button></div>`).join('')}
      ${dayNotes.some(({ n }) => !n.ok) ? '<p class="muted" style="font-size:13px;margin:8px 0 0">Altera o exercício em baixo, marca como resolvido e carrega em <b>Enviar</b> para o aluno receber o plano novo.</p>' : ''}
      </div>` : '';
    const rmOpts = sel => `<option value="" ${!sel ? 'selected' : ''}>Auto</option><option value="-" ${sel === '-' ? 'selected' : ''}>Sem 1RM (RIR)</option>` +
      LIFTS.map(l => `<option value="${l.key}" ${sel === l.key ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
    const autoLabel = name => { const m = EX_MAP[name]; return m ? `auto: ${esc(LIFT[m.k].name)}${m.f && m.f !== 1 ? ' ×' + String(m.f).replace('.', ',') : ''}${m.main ? ' · % semana' : ''}` : 'auto: sem 1RM → RIR'; };

    let am;
    if (d.am.kind === 'lift') {
      am = d.am.ex.map((ex, i) => `<div class="adm-ex" data-i="${i}">
        <div class="adm-ex-top"><span class="adm-num">${i + 1}</span><input class="txt-input adm-name" list="exList" data-f="name" value="${esc(ex.name)}" placeholder="Exercício">
          <div class="adm-ctrl"><button data-mv="${i}" data-dir="-1" aria-label="Subir">↑</button><button data-mv="${i}" data-dir="1" aria-label="Descer">↓</button><button data-del="${i}" aria-label="Remover">✕</button></div></div>
        <div class="adm-ex-row">
          <label>Séries<input class="txt-input" data-f="sets" inputmode="numeric" value="${ex.sets}"></label>
          <label>Reps<input class="txt-input" data-f="reps" value="${esc(ex.reps)}" placeholder="8–12"></label>
          <label class="adm-rm">1RM <small>${ex.rm ? '' : autoLabel(ex.name)}</small><select class="txt-input" data-f="rm">${rmOpts(ex.rm)}</select></label>
        </div>
        <input class="txt-input adm-note" data-f="note" value="${esc(ex.note || '')}" placeholder="Nota (opcional): ex. pausa 2 s, tempo 3-1-1">
      </div>`).join('') + `<button class="btn ghost block" id="admAddEx">＋ Adicionar exercício</button>`;
    } else {
      am = `<textarea class="txt-input adm-text" id="admAmText" rows="4" placeholder="Ex.: AMRAP 12 min…">${esc(d.am.text)}</textarea>`;
    }
    const names = [...new Set(PC.BASE.flatMap(x => x.days.flatMap(dd => dd.am.kind === 'lift' ? dd.am.ex.map(e => e.name) : [])))].sort();

    return `
      <div class="row" style="margin-bottom:10px"><button class="btn ghost" id="admBack">‹ Alunos</button><span class="spacer"></span><button class="btn orange" id="admSend">Enviar</button></div>
      <div class="card corner mission-hero">
        <div class="block-stripe" style="background:${block.color}"></div>
        <div class="hero-week"><small>ALUNO · ${PC.count(st.w)} ALTERAÇÕES</small>${esc(st.name.toUpperCase())}</div>
        <div class="adm-weeks">${weekStrip}</div>
        <div class="hero-top" style="margin-top:12px;align-items:center">
          <div><div class="hero-phase" style="margin:0">Semana ${pad(A.week)} · ${esc(w.phase)}</div><div class="muted mono" style="font-size:12px">BLOCO ${w.block} · ${esc(block.name.toUpperCase())}</div></div>
          <div class="week-nav"><button id="aPrev">‹</button><button id="aNext">›</button></div>
        </div>
        <div class="adm-week-f">
          <label>% 1RM mín<input class="txt-input" id="aPctLo" inputmode="numeric" value="${w.pct[0]}"></label>
          <label>% 1RM máx<input class="txt-input" id="aPctHi" inputmode="numeric" value="${w.pct[1]}"></label>
          <label>RIR<input class="txt-input" id="aRir" inputmode="numeric" value="${w.rir}"></label>
        </div>
        <div class="muted" style="font-size:13px;margin-top:6px">% para front squat e supino. Plano base: ${base.pct[0]}–${base.pct[1]}% · RIR ${base.rir} ${wChanged ? '· <button class="calc-link" id="aWeekReset">repor</button>' : ''}</div>
      </div>

      <div class="days">${dayChips}</div>
      <div class="section-title">${DAY_FULL[d.d]} ${PC.isDayChanged(st.w, A.week, A.day) ? '<span class="pill orange">Alterado</span>' : ''}</div>
      ${notesBox}

      <div class="card session">
        <div class="session-head"><div class="session-tag">AM</div><div class="session-title">Musculação / CrossFit</div>
          <div class="radio-row adm-kind"><button class="${d.am.kind === 'lift' ? 'on' : ''}" data-kind="lift">Exercícios</button><button class="${d.am.kind === 'text' ? 'on' : ''}" data-kind="text">Texto</button></div></div>
        <div class="adm-body">${am}</div>
      </div>
      <div class="card session">
        <div class="session-head"><div class="session-tag">PM</div><div class="session-title">Engine / CrossFit</div></div>
        <div class="adm-body"><textarea class="txt-input adm-text" id="admPm" rows="4">${esc(d.pm)}</textarea></div>
      </div>

      <div class="stack" style="margin-top:14px">
        <button class="btn ghost block" id="admCopyBlock">Copiar este dia para as outras semanas do bloco ${w.block}</button>
        ${PC.isDayChanged(st.w, A.week, A.day) ? '<button class="btn danger block" id="admResetDay">Repor dia original</button>' : ''}
      </div>
      <datalist id="exList">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }

  // lê o dia atual a partir do formulário
  function collectDay() {
    const st = student(), w = PC.merge(st.w)[A.week - 1], d = PC.clone(w.days[A.day]);
    if (d.am.kind === 'lift') {
      d.am.ex = [...$$('.adm-ex')].map(row => {
        const g = f => row.querySelector(`[data-f="${f}"]`).value.trim();
        return { name: g('name'), sets: Math.max(1, parseInt(g('sets'), 10) || 1), reps: g('reps'), note: g('note'), rm: g('rm') };
      }).filter(e => e.name);
    } else d.am.text = $('#admAmText').value.trim();
    d.pm = $('#admPm').value.trim();
    return d;
  }
  function saveDay(d) { const st = student(); PC.setDay(st.w, A.week, A.day, d); touch(st); }
  function rerender() { const y = window.scrollY; app().render(); window.scrollTo(0, y); }

  function bindEditor() {
    const { toast } = app();
    const st = student();
    $('#admBack').onclick = () => { A.sid = null; app().render(); window.scrollTo(0, 0); };
    $('#admSend').onclick = () => send(st.id);
    $('#aPrev').onclick = () => { if (A.week > 1) { A.week--; rerender(); } };
    $('#aNext').onclick = () => { if (A.week < 24) { A.week++; rerender(); } };
    $$('[data-aweek]').forEach(b => b.onclick = () => { A.week = +b.dataset.aweek; rerender(); });
    $$('[data-aday]').forEach(b => b.onclick = () => { A.day = +b.dataset.aday; rerender(); });
    $$('[data-nres]').forEach(b => b.onclick = () => { const n = st.notes[+b.dataset.nres]; n.ok = !n.ok; touch(st); rerender(); });

    const saveWeek = () => {
      const lo = parseInt($('#aPctLo').value, 10), hi = parseInt($('#aPctHi').value, 10), rir = parseInt($('#aRir').value, 10);
      if (!(lo > 0 && hi >= lo && hi <= 100) || !(rir >= 0 && rir <= 10)) { toast('Valores inválidos'); rerender(); return; }
      PC.setWeek(st.w, A.week, [lo, hi], rir); touch(st); rerender(); toast('Semana atualizada');
    };
    ['#aPctLo', '#aPctHi', '#aRir'].forEach(s => { $(s).onchange = saveWeek; });
    const wr = $('#aWeekReset'); if (wr) wr.onclick = () => { const b = PC.BASE[A.week - 1]; PC.setWeek(st.w, A.week, b.pct, b.rir); touch(st); rerender(); };

    // qualquer alteração de campo grava o dia
    $$('.adm-ex [data-f], #admAmText, #admPm').forEach(el => { el.onchange = () => { saveDay(collectDay()); rerender(); }; });
    $$('[data-mv]').forEach(b => b.onclick = () => {
      const d = collectDay(), i = +b.dataset.mv, j = i + (+b.dataset.dir);
      if (j < 0 || j >= d.am.ex.length) return;
      [d.am.ex[i], d.am.ex[j]] = [d.am.ex[j], d.am.ex[i]]; saveDay(d); rerender();
    });
    $$('[data-del]').forEach(b => b.onclick = () => { const d = collectDay(); d.am.ex.splice(+b.dataset.del, 1); saveDay(d); rerender(); });
    const add = $('#admAddEx'); if (add) add.onclick = () => {
      const d = collectDay(); d.am.ex.push({ name: 'Novo exercício', sets: 3, reps: '8–12', note: '', rm: '' }); saveDay(d); rerender();
      const rows = $$('.adm-ex'); const last = rows[rows.length - 1]; if (last) { const n = last.querySelector('.adm-name'); n.focus(); n.select(); }
    };
    $$('[data-kind]').forEach(b => b.onclick = () => {
      const d = collectDay(), k = b.dataset.kind;
      if (k === d.am.kind) return;
      if (k === 'text') d.am = { kind: 'text', text: d.am.ex.map(e => `${e.name} ${e.sets}×${e.reps}${e.note ? ' ' + e.note : ''}`).join('\n') };
      else d.am = { kind: 'lift', ex: [{ name: 'Novo exercício', sets: 3, reps: '8–12', note: '', rm: '' }] };
      saveDay(d); rerender();
    });
    $('#admCopyBlock').onclick = () => {
      const d = collectDay(), w = PC.merge(st.w)[A.week - 1];
      const others = window.PLAN.weeks.filter(x => x.block === w.block && x.n !== A.week).map(x => x.n);
      if (!confirm(`Copiar ${d.d} da semana ${A.week} para as semanas ${others.join(', ')}?\n(Nas descargas confirma depois as séries.)`)) return;
      others.forEach(n => PC.setDay(st.w, n, A.day, d)); touch(st); rerender(); toast('Dia copiado para o bloco');
    };
    const rd = $('#admResetDay'); if (rd) rd.onclick = () => {
      PC.setDay(st.w, A.week, A.day, PC.clone(PC.BASE[A.week - 1].days[A.day])); touch(st); rerender(); toast('Dia reposto');
    };
  }

  // ------------------------------------------------------------------ enviar ao aluno
  async function send(id) {
    const { openSheet, esc, toast } = app();
    const st = AD.students.find(s => s.id === id);
    const code = await PC.encode({ v: 1, n: st.name, s: st.id, ph: AD.phone || '', t: Date.now(), w: st.w });
    const url = location.origin + location.pathname + '#p=' + code;
    const msg = `💪 ${window.APP_CONFIG.APP_NAME} — ${st.name}, o teu plano de treino está pronto. Abre este link no telemóvel:\n${url}`;
    openSheet(`
      <h3>Enviar a ${esc(st.name)}</h3>
      <p>${PC.count(st.w)} alterações ao plano base. O aluno abre o link e carrega em <b>Instalar plano</b>; as cargas e registos dele mantêm-se.</p>
      <div class="stack">
        <a class="btn orange block" id="sWa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>
        ${navigator.share ? '<button class="btn block" id="sShare">Partilhar…</button>' : ''}
        <button class="btn ghost block" id="sCopy">Copiar link</button>
      </div>
      <p class="muted" style="font-size:13px;margin-top:12px">iPhone com a app no ecrã principal: se o plano não aparecer, o aluno copia o link e cola-o em ⚙ Definições → "Recebeste um link do PT?".</p>
      <button class="btn ghost block" data-close style="margin-top:6px">Fechar</button>`);
    const mark = () => { st.sent = new Date().toISOString(); save(); };
    $('#sWa').onclick = mark;
    const sh = $('#sShare'); if (sh) sh.onclick = async () => { try { await navigator.share({ title: window.APP_CONFIG.APP_NAME, text: msg }); mark(); } catch (e) { /* cancelado */ } };
    $('#sCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(url); } catch (e) { prompt('Copia o link:', url); }
      mark(); toast('Link copiado');
    };
  }

  return { open, view, bind, hasData, receiveComments };
})();
