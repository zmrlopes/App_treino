(() => {
  'use strict';

  const PLAN = window.PLAN;
  const CFG = window.APP_CONFIG;
  const LIFTS = window.RM_LIFTS;
  const LIFT = Object.fromEntries(LIFTS.map(l => [l.key, l]));
  const EX_MAP = window.EX_MAP;
  const DAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];
  const DAY_FULL = { SEG: 'Segunda', TER: 'Terça', QUA: 'Quarta', QUI: 'Quinta', SEX: 'Sexta', 'SÁB': 'Sábado', DOM: 'Domingo' };
  const GROUPS = window.RM_GROUPS;
  const BINFO = window.BLOCK_INFO;
  const STORE_KEY = 'th_state_' + PLAN.id;

  // ------------------------------------------------------------------ state
  const defaults = () => ({
    athlete: '',
    startDate: '',        // YYYY-MM-DD (segunda-feira da semana 1)
    rounding: 2.5,
    rm: {},               // key -> kg
    rmHistory: [],        // {key, kg, date}
    done: {},             // "w-d-am" -> true
    used: {},             // "w-d-i" -> [kg série 1, kg série 2, …]
    logs: {},             // week -> {sono, energia, rpeAm, rpePm, dor, peso}
    notes: {},            // "w-d-i" (ou "w-d-am"/"w-d-pm") -> {ex, tx, t, sent}  comentários para o PT
  });
  let S = load();
  // migração de chaves antigas de 1RM
  [['leg_curl_lying', 'leg_curl'], ['leg_curl_seated', 'leg_curl']].forEach(([a, b]) => { if (S.rm[a] && !S.rm[b]) S.rm[b] = S.rm[a]; });
  // cargas usadas: antes era um número por exercício, agora uma lista por série
  Object.keys(S.used).forEach(k => { if (!Array.isArray(S.used[k])) S.used[k] = [S.used[k]]; });
  function load() {
    try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); }
    catch (e) { return defaults(); }
  }
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  // Plano personalizado enviado pelo PT (só as diferenças em relação ao plano base)
  function applyCustom() { PLAN.weeks = window.PlanCodec.merge(S.custom ? S.custom.w : null); }
  applyCustom();
  if (!S.notes) S.notes = {};

  const ui = { tab: 'missao', week: null, day: null, rmGroup: 'Principais', diaryWeek: null };

  // ------------------------------------------------------------------ helpers
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtKg = n => (Math.round(n * 10) / 10).toString().replace('.', ',');
  const parseNum = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? n : null; };
  const roundTo = (n, step) => Math.round(n / step) * step;
  const pad = n => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const weekObj = n => PLAN.weeks[n - 1];
  const blockOf = n => PLAN.blocks[weekObj(n).block - 1];
  const isDeload = w => /Descarga/i.test(w.type);

  function nextMonday() {
    const d = new Date(); const dow = (d.getDay() + 6) % 7;
    if (dow !== 0) d.setDate(d.getDate() + (7 - dow));
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function thisMonday() {
    const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function currentPos() {
    const dayIdx = (new Date().getDay() + 6) % 7;
    if (!S.startDate) return { week: 1, day: dayIdx, started: false };
    const start = new Date(S.startDate + 'T00:00:00');
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const diff = Math.floor((now - start) / 86400000);
    if (diff < 0) return { week: 1, day: 0, started: false, daysTo: -diff };
    const w = Math.floor(diff / 7) + 1;
    if (w > PLAN.weeksTotal) return { week: PLAN.weeksTotal, day: 6, finished: true, started: true };
    return { week: w, day: diff % 7, started: true };
  }

  // 1RM guardada
  function rmFor(key) {
    if (!key || !S.rm[key]) return null;
    return { kg: S.rm[key] };
  }
  // Peso corporal: definido em Cargas Máx, ou último peso médio do diário
  function bodyweight() {
    if (S.bw) return S.bw;
    for (let n = PLAN.weeksTotal; n >= 1; n--) { const p = (S.logs[n] || {}).peso; if (p) return +p; }
    return null;
  }
  function repsRange(reps) {
    const m = String(reps).match(/(\d+)(?:–(\d+))?/);
    return m ? [parseInt(m[1], 10), parseInt(m[2] || m[1], 10)] : null;
  }
  function accessoryPct(reps) {
    const r = repsRange(reps);
    if (!r) return null;
    return (PLAN.accessoryPct.find(a => r[0] >= a.min) || null);
  }
  // % 1RM a partir de reps + RIR (Epley invertido), para faixas fora da tabela
  function pctFromReps(reps, rir) {
    const r = repsRange(reps); if (!r) return null;
    const p = n => Math.round(100 / (1 + (n + rir) / 30));
    return [p(r[1]), p(r[0])];
  }
  // Prescrição de carga para um exercício numa semana
  function prescription(ex, w) {
    const m = ex.rm === '-' ? null : ex.rm ? { k: ex.rm } : EX_MAP[ex.name];
    if (!m) return { kind: 'rir' };
    const lift = LIFT[m.k], f = m.f || 1;
    if (!lift) return { kind: 'rir' };
    if (m.power) return { kind: 'power', key: m.k };
    let pct, src;
    if (m.main) { pct = w.pct; src = 'semana'; }
    else if (lift.bw) { pct = pctFromReps(ex.reps, w.rir); src = 'reps+RIR'; }
    else {
      const a = accessoryPct(ex.reps);
      if (a) { pct = a.pct; src = a.label; } else { pct = pctFromReps(ex.reps, w.rir); src = 'reps+RIR'; }
    }
    if (!pct) return { kind: 'rir', key: m.k };
    const est = f !== 1 || !!m.est;
    const rm = rmFor(m.k);
    if (!rm) return { kind: 'needrm', key: m.k, pct, src, main: !!m.main };
    const step = S.rounding || 2.5;
    if (lift.bw) {
      const bw = bodyweight();
      if (!bw) return { kind: 'needbw', key: m.k, pct };
      const total = (bw + rm.kg) * f;
      return { kind: 'lastro', key: m.k, pct, lo: Math.max(0, roundTo(total * pct[0] / 100 - bw, step)), hi: Math.max(0, roundTo(total * pct[1] / 100 - bw, step)) };
    }
    const base = rm.kg * f;
    return { kind: 'kg', key: m.k, pct, src, main: !!m.main, est, f, lo: roundTo(base * pct[0] / 100, step), hi: roundTo(base * pct[1] / 100, step) };
  }
  // cargas registadas no mesmo exercício (mesmo dia) na semana anterior com registo
  function prevUsed(wn, di, name) {
    for (let n = wn - 1; n >= 1; n--) {
      const d = weekObj(n).days[di];
      if (!d || d.am.kind !== 'lift') continue;
      const i = d.am.ex.findIndex(e => e.name === name);
      if (i < 0) continue;
      const u = (S.used[`${n}-${di}-${i}`] || []).filter(Boolean);
      if (u.length) return `S${pad(n)} · ` + u.map(fmtKg).join(' / ');
    }
    return '';
  }
  function dayProgress(wn, d) {
    return { am: !!S.done[`${wn}-${d}-am`], pm: !!S.done[`${wn}-${d}-pm`] };
  }
  function weekProgress(wn) {
    let done = 0, total = 0;
    weekObj(wn).days.forEach((d, i) => {
      if (d.d === 'DOM') return;
      total += 2; const p = dayProgress(wn, i); done += (p.am ? 1 : 0) + (p.pm ? 1 : 0);
    });
    return total ? done / total : 0;
  }
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 1700);
  }
  function highlight(text) {
    return esc(text).replace(/\b(AMRAP|EMOM|RPE \d+(–\d+)?(\/10)?|Z2|RIR \d|\d+×\d+\s?(min|s|m|cal)?|\d+ min|\d:\d\d–\d:\d\d)/g, '<span class="kw">$1</span>');
  }

  // ------------------------------------------------------------------ chrome
  function renderChrome() {
    $('#brandName').textContent = CFG.APP_NAME;
    $('#brandSub').textContent = ui.tab === 'admin' ? 'MODO PT · ADMINISTRADOR' : S.athlete ? 'OPERADOR · ' + S.athlete : CFG.APP_TAGLINE;
    document.title = CFG.APP_NAME;
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  }
  function go(tab) { ui.tab = tab; render(); window.scrollTo(0, 0); }

  function render() {
    renderChrome();
    const v = $('#view');
    document.body.classList.toggle('admin-mode', ui.tab === 'admin');
    if (ui.tab === 'admin') { v.innerHTML = window.ADMIN.view(); window.ADMIN.bind(); return; }
    if (!S.startDate) { v.innerHTML = viewOnboard(); bindOnboard(); return; }
    if (ui.tab === 'missao') { v.innerHTML = viewMission(); bindMission(); }
    else if (ui.tab === 'plano') { v.innerHTML = viewPlan(); bindPlan(); }
    else if (ui.tab === 'cargas') { v.innerHTML = viewLoads(); bindLoads(); }
    else if (ui.tab === 'diario') { v.innerHTML = viewDiary(); bindDiary(); }
  }

  // ------------------------------------------------------------------ onboarding
  function viewOnboard() {
    return `
    <div class="card corner onboard">
      <img src="img/kapanga-logo.jpg" alt="Kapanga" class="ob-logo">
      <h2>${esc(CFG.APP_NAME)}</h2>
      <div class="tag">${esc(CFG.APP_TAGLINE)} · ${PLAN.weeksTotal} semanas</div>
      <div class="stack">
        <div class="set-row"><label>Nome / indicativo</label><input class="txt-input" id="obName" placeholder="ex.: LOPES" value="${esc(S.athlete)}"></div>
        <div class="set-row"><label>Início da semana 1 (segunda-feira)</label>
          <input class="txt-input" type="date" id="obStart" value="${thisMonday()}">
          <div class="radio-row"><button data-d="${thisMonday()}">Esta semana</button><button data-d="${nextMonday()}">Próxima segunda</button></div>
        </div>
        <button class="btn orange block" id="obGo">Iniciar operação ▸</button>
        <p class="muted" style="text-align:center;margin:4px 0 0;font-size:15px">A seguir define as tuas cargas máximas (1RM) no separador <b>Cargas Máx</b>.</p>
      </div>
    </div>`;
  }
  function bindOnboard() {
    document.querySelectorAll('.radio-row button[data-d]').forEach(b => b.onclick = () => { $('#obStart').value = b.dataset.d; });
    $('#obGo').onclick = () => {
      const d = $('#obStart').value;
      if (!d) { toast('Escolhe a data de início'); return; }
      S.athlete = $('#obName').value.trim().toUpperCase();
      S.startDate = d; save();
      ui.tab = 'cargas'; render(); toast('Define as cargas máximas');
    };
  }

  // ------------------------------------------------------------------ MISSÃO
  function viewMission() {
    const pos = currentPos();
    if (ui.week == null) { ui.week = pos.week; ui.day = pos.day; }
    const wn = ui.week, w = weekObj(wn), b = blockOf(wn), d = w.days[ui.day];
    const isCurrentWeek = wn === pos.week && pos.started;

    const mainMissing = !rmFor('front_squat') || !rmFor('bench');
    const daysHtml = w.days.map((dd, i) => {
      const p = dayProgress(wn, i);
      const dots = dd.d === 'DOM' ? '<i></i>' : `<i class="${p.am ? 'on' : ''}"></i><i class="${p.pm ? 'on' : ''}"></i>`;
      return `<button class="day ${i === ui.day ? 'sel' : ''} ${isCurrentWeek && i === pos.day ? 'today' : ''}" data-day="${i}">${dd.d}<span class="dots">${dots}</span></button>`;
    }).join('');

    let status = '';
    if (!pos.started && pos.daysTo) status = `<span class="pill">Início em ${pos.daysTo} dia${pos.daysTo > 1 ? 's' : ''}</span>`;
    else if (pos.finished) status = `<span class="pill green">Plano concluído</span>`;
    else if (isCurrentWeek) status = `<span class="pill green">Semana atual</span>`;

    return `
    <div class="card corner mission-hero">
      <div class="block-stripe" style="background:${b.color}"></div>
      <div class="hero-top">
        <div>
          <div class="hero-week"><small id="blockInfo" class="block-link">BLOCO ${w.block} · ${esc(b.name.toUpperCase())} ⓘ</small>SEMANA ${pad(wn)}</div>
          <div class="hero-phase">${esc(w.phase)} ${isDeload(w) ? '<span class="pill orange">Descarga</span>' : ''}</div>
        </div>
        <div class="week-nav">
          <button id="wPrev" aria-label="Semana anterior">‹</button>
          <button id="wNext" aria-label="Semana seguinte">›</button>
        </div>
      </div>
      <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">${status}</div>
      <div class="hero-stats">
        <div class="stat"><div class="stat-l">RIR</div><div class="stat-v">${w.rir}</div></div>
        <div class="stat"><div class="stat-l">% 1RM princ.</div><div class="stat-v">${w.pct[0]}–${w.pct[1]}</div></div>
        <div class="stat"><div class="stat-l">Progresso</div><div class="stat-v">${Math.round(weekProgress(wn) * 100)}%</div></div>
      </div>
    </div>

    ${mainMissing ? `<div class="alert" id="goLoads"><svg width="26" height="26" viewBox="0 0 24 24" fill="#e0862e"><path d="M1 21h22L12 2 1 21Zm12-3h-2v-2h2v2Zm0-4h-2v-4h2v4Z"/></svg>
      <div><b>CARGAS MÁXIMAS EM FALTA</b><div class="muted">Define o 1RM de Front Squat e Supino para veres os kg de cada série.</div></div></div>` : ''}

    <div class="days">${daysHtml}</div>

    <div class="section-title">${DAY_FULL[d.d]}${isCurrentWeek && ui.day === pos.day ? ' · Hoje' : ''}</div>
    ${d.d === 'DOM' ? viewRestDay(wn) : viewSession(wn, w, d, 'am') + viewSession(wn, w, d, 'pm')}
    `;
  }
  function viewRestDay(wn) {
    const log = S.logs[wn] || {};
    return `<div class="card corner session"><div class="session-head"><div class="session-tag">⛺</div><div class="session-title">Descanso completo<br><span class="muted" style="text-transform:none;font-weight:500">Recuperar. Registar peso médio da semana.</span></div></div>
      <div class="form"><div class="field"><label>Peso médio<small>kg desta semana</small></label>
      <div class="stepper"><input id="restPeso" inputmode="decimal" placeholder="—" value="${log.peso || ''}"><span class="unit">KG</span></div></div></div>
      <div style="padding:0 14px 14px"><button class="btn ghost block" id="toDiary">Abrir diário da semana</button></div></div>`;
  }
  function viewSession(wn, w, d, slot) {
    const di = w.days.indexOf(d);
    const done = !!S.done[`${wn}-${di}-${slot}`];
    const head = `<div class="session-head">
      <div class="session-tag">${slot.toUpperCase()}</div>
      <div class="session-title">${slot === 'am' ? 'Musculação / CrossFit' : 'Engine / CrossFit'}</div>
      ${slot === 'pm' || d.am.kind !== 'lift' ? noteBtn(`${wn}-${di}-${slot}`, slot === 'am' ? 'Sessão AM' : 'Sessão PM') : ''}
      <button class="check ${done ? 'on' : ''}" data-check="${wn}-${di}-${slot}" aria-label="Marcar ${slot.toUpperCase()} como feito"><svg viewBox="0 0 24 24"><path d="M4 12.5 9.5 18 20 6"/></svg></button>
    </div>`;
    let body;
    if (slot === 'am' && d.am.kind === 'lift') {
      body = d.am.ex.map((ex, i) => {
        const p = prescription(ex, w);
        let target;
        if (p.kind === 'kg') target = `<span class="target"><b>${fmtKg(p.lo)}–${fmtKg(p.hi)}</b> kg</span><span class="target rir">${p.pct[0]}–${p.pct[1]}%${p.est ? ` · ≈ ${esc(LIFT[p.key].name)}${p.f !== 1 ? ' ×' + fmtKg(p.f) : ''}` : ''}</span>`;
        else if (p.kind === 'lastro') target = p.hi > 0 ? `<span class="target"><b>+${fmtKg(p.lo)}–${fmtKg(p.hi)}</b> kg lastro</span>` : `<span class="target"><b>Peso corporal</b></span>`;
        else if (p.kind === 'needbw') target = `<span class="target set" data-gobw="1">＋ definir peso corporal</span>`;
        else if (p.kind === 'needrm') target = `<span class="target set" data-rm="${p.key}">＋ definir 1RM · ${p.pct[0]}–${p.pct[1]}%</span>`;
        else if (p.kind === 'power') target = `<span class="target rir">Carga leve · velocidade</span>`;
        else target = `<span class="target rir">RIR ${w.rir} · técnica</span>`;
        const usedKey = `${wn}-${di}-${i}`;
        const showLog = !/prancha|dead bug|hanging knee|box jump|ab wheel|lançamento/i.test(ex.name);
        const used = S.used[usedKey] || [];
        const unit = p.kind === 'lastro' || p.kind === 'needbw' ? '+kg' : 'kg';
        const sugg = p.kind === 'kg' || (p.kind === 'lastro' && p.hi > 0) ? fmtKg(p.lo) : '';
        const prev = prevUsed(wn, di, ex.name);
        const nSets = Math.max(1, Math.min(10, ex.sets || 1));
        let ph = sugg;
        const setsHtml = Array.from({ length: nSets }, (_, si) => {
          const v = used[si];
          const html = `<label class="set-in ${v ? 'filled' : ''}"><span>S${si + 1}</span><input inputmode="decimal" placeholder="${ph || '—'}" data-sugg="${sugg}" data-used="${usedKey}" data-set="${si}" value="${v ? fmtKg(v) : ''}" aria-label="Série ${si + 1} kg"></label>`;
          if (v) ph = fmtKg(v);
          return html;
        }).join('');
        const allDone = used.filter(Boolean).length >= nSets;
        return `<div class="ex ${allDone ? 'tick' : ''}">
          <div class="ex-name">${esc(ex.name)}${p.main ? '<span class="ex-main-badge">PRINCIPAL</span>' : ''}</div>
          <div class="ex-scheme">${ex.sets}×${esc(ex.reps)}${/^s(\/lado)?$/.test(ex.note) ? ' ' + esc(ex.note) : ''}</div>
          ${ex.note && !/^s(\/lado)?$/.test(ex.note) ? `<div class="muted" style="grid-column:1/-1;font-size:15px">${esc(ex.note)}</div>` : ''}
          <div class="ex-target">${target}
          </div>
          ${showLog ? `<div class="sets-log"><div class="sets-row" style="--n:${nSets}">${setsHtml}</div>
            <div class="sets-meta"><span>${unit} por série</span>${prev ? `<span>Semana anterior: ${prev}</span>` : ''}</div></div>` : ''}
          ${S.notes[usedKey] ? noteView(usedKey, ex.name) : `<div class="ex-actions"><button class="note-cta" data-note="${usedKey}" data-label="${esc(ex.name)}">💬 Comentar para o PT</button></div>`}
        </div>`;
      }).join('');
    } else {
      const text = slot === 'am' ? d.am.text : d.pm;
      body = `<div class="session-text">${highlight(text)}</div>${noteView(`${wn}-${di}-${slot}`)}`;
    }
    return `<div class="card session ${done ? 'done' : ''}">${head}${body}</div>`;
  }
  function bindMission() {
    $('#wPrev').onclick = () => { if (ui.week > 1) { ui.week--; render(); } };
    $('#wNext').onclick = () => { if (ui.week < PLAN.weeksTotal) { ui.week++; render(); } };
    document.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { ui.day = +b.dataset.day; render(); });
    document.querySelectorAll('[data-check]').forEach(b => b.onclick = () => {
      const k = b.dataset.check; S.done[k] = !S.done[k]; if (!S.done[k]) delete S.done[k]; save(); render();
      if (S.done[k]) toast('Missão cumprida ✔');
    });
    document.querySelectorAll('[data-used]').forEach(inp => {
      // toque num campo vazio: preenche com a sugestão (carga da série anterior ou alvo)
      inp.onfocus = () => { if (!inp.value && inp.placeholder && inp.placeholder !== '—') { inp.value = inp.placeholder; inp.select(); } };
      inp.onchange = inp.onblur = () => {
        const k = inp.dataset.used, si = +inp.dataset.set, n = parseNum(inp.value);
        if ((n || null) === (((S.used[k] || [])[si]) || null)) return;
        const arr = (S.used[k] || []).slice(); arr[si] = n || null;
        while (arr.length && !arr[arr.length - 1]) arr.pop();
        if (arr.length) S.used[k] = arr; else delete S.used[k];
        save();
        // atualiza no sítio (sem redesenhar, para não perder o foco na série seguinte)
        const inputs = [...document.querySelectorAll(`[data-used="${k}"]`)];
        let ph = inputs[0].dataset.sugg || '';
        inputs.forEach((el, j) => {
          const v = (S.used[k] || [])[j];
          el.parentElement.classList.toggle('filled', !!v);
          if (j !== si || v) el.value = v ? fmtKg(v) : '';
          el.placeholder = ph || '—';
          if (v) ph = fmtKg(v);
        });
        const filled = (S.used[k] || []).filter(Boolean).length;
        inp.closest('.ex').classList.toggle('tick', filled >= inputs.length);
      };
    });
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => openRmSheet(b.dataset.rm));
    document.querySelectorAll('[data-note]').forEach(b => b.onclick = () => openNoteSheet(b.dataset.note, b.dataset.label));
    document.querySelectorAll('[data-sendnotes]').forEach(b => b.onclick = sendNotes);
    document.querySelectorAll('[data-gobw]').forEach(b => b.onclick = () => { ui.rmGroup = 'Principais'; go('cargas'); });
    const bi = $('#blockInfo'); if (bi) bi.onclick = () => openBlockSheet(weekObj(ui.week).block);
    const gl = $('#goLoads'); if (gl) gl.onclick = () => { ui.rmGroup = 'Principais'; go('cargas'); };
    const rp = $('#restPeso'); if (rp) rp.onchange = () => { const n = parseNum(rp.value); S.logs[ui.week] = Object.assign({}, S.logs[ui.week], { peso: n || '' }); save(); toast('Peso registado'); };
    const td = $('#toDiary'); if (td) td.onclick = () => { ui.diaryWeek = ui.week; go('diario'); };
  }

  // ------------------------------------------------------------------ comentários para o PT
  function noteBtn(key, label) {
    const n = S.notes[key];
    return `<button class="note-btn ${n ? (n.sent ? 'on' : 'warn') : ''}" data-note="${key}" data-label="${esc(label)}" aria-label="Comentário para o PT">💬</button>`;
  }
  function noteView(key, exName) {
    const n = S.notes[key];
    if (!n) return '';
    const other = exName && n.ex && n.ex !== exName ? `<span class="muted"> (sobre ${esc(n.ex)})</span>` : '';
    return `<div class="ex-note" data-note="${key}" data-label="${esc(exName || n.ex || '')}"><span>💬 ${esc(n.tx)}${other}</span>
      ${n.sent ? '<small class="ok">Enviado ao PT ✔</small>' : '<small class="pend">Por enviar · toca para enviar</small>'}</div>`;
  }
  const NOTE_QUICK = window.PlanCodec.QUICK;
  // nome do exercício a partir da chave "semana-dia-índice" (ou -am/-pm) num plano
  function noteLabel(key, weeks) {
    const [wn, di, i] = key.split('-');
    const d = ((weeks || PLAN.weeks)[+wn - 1] || { days: [] }).days[+di];
    if (!d) return '';
    if (i === 'am' || i === 'pm') return 'Sessão ' + i.toUpperCase();
    return d.am && d.am.kind === 'lift' && d.am.ex[+i] ? d.am.ex[+i].name : '';
  }
  function noteWhere(key) {
    const [wn, di] = key.split('-').map(Number);
    const d = (PLAN.weeks[wn - 1] || {}).days ? PLAN.weeks[wn - 1].days[di] : null;
    return `Semana ${pad(wn)} · ${d ? DAY_FULL[d.d] : ''}`;
  }
  function openNoteSheet(key, label) {
    const n = S.notes[key];
    openSheet(`
      <h3>Comentário para o PT</h3>
      <p class="muted" style="margin-top:-4px">${esc(noteWhere(key))} · <b>${esc(label)}</b></p>
      <div class="note-quick">${NOTE_QUICK.map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <textarea class="txt-input" id="noteTx" rows="4" placeholder="Ex.: não consigo fazer squat por dor no joelho esquerdo">${esc(n ? n.tx : '')}</textarea>
      <div class="stack" style="margin-top:10px">
        <button class="btn orange block" id="noteSend">Guardar e enviar ao PT</button>
        <button class="btn ghost block" id="noteSave">Só guardar</button>
        ${n ? '<button class="btn danger block" id="noteDel">Apagar comentário</button>' : ''}
      </div>`);
    const tx = $('#noteTx');
    document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
      tx.value = tx.value.trim() ? tx.value.trim() + '. ' + b.dataset.q : b.dataset.q; tx.focus();
    });
    const store = () => {
      const v = tx.value.trim();
      if (!v) { toast('Escreve o comentário'); return false; }
      if (!n || n.tx !== v) S.notes[key] = { ex: label, tx: v, t: Date.now(), sent: false };
      save(); return true;
    };
    $('#noteSave').onclick = () => { if (store()) { closeSheet(); render(); toast('Comentário guardado'); } };
    $('#noteSend').onclick = () => { if (store()) { render(); sendNotes(); } };
    const del = $('#noteDel'); if (del) del.onclick = () => { delete S.notes[key]; save(); closeSheet(); render(); };
  }
  async function sendNotes() {
    const keys = Object.keys(S.notes).filter(k => !S.notes[k].sent);
    if (!keys.length) { toast('Não há comentários por enviar'); return; }
    const who = S.athlete || (S.custom && S.custom.n) || 'Aluno';
    const code = window.PlanCodec.encodeNotes(S.custom && S.custom.s || '', who, keys.map(k => [k, S.notes[k].tx, S.notes[k].t]));
    const url = location.origin + location.pathname + '#c=' + code;
    const lines = keys.map(k => `• ${noteWhere(k)} · ${S.notes[k].ex}: ${S.notes[k].tx}`).join('\n');
    const msg = `💬 ${CFG.APP_NAME} — comentário de ${who}:\n${lines}\n\nAbrir no Modo PT:\n${url}`;
    const ph = (S.custom && S.custom.ph || '').replace(/\D/g, '');
    openSheet(`
      <h3>Enviar ao PT</h3>
      <p>${keys.length} comentário${keys.length > 1 ? 's' : ''} por enviar. O PT recebe a mensagem no WhatsApp e abre o link para ver e alterar o plano.</p>
      <div class="stack">
        <a class="btn orange block" id="nWa" href="https://wa.me/${ph}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp${ph ? ' do PT' : ''}</a>
        ${navigator.share ? '<button class="btn block" id="nShare">Partilhar…</button>' : ''}
        <button class="btn ghost block" id="nCopy">Copiar mensagem</button>
      </div>
      ${ph ? '' : '<p class="muted" style="font-size:13px;margin-top:10px">No WhatsApp escolhe a conversa com o teu PT.</p>'}
      <button class="btn ghost block" data-close style="margin-top:6px">Fechar</button>`);
    const mark = () => { keys.forEach(k => { if (S.notes[k]) S.notes[k].sent = true; }); save(); render(); };
    $('#nWa').onclick = () => { mark(); setTimeout(closeSheet, 300); };
    const sh = $('#nShare'); if (sh) sh.onclick = async () => { try { await navigator.share({ text: msg }); mark(); closeSheet(); } catch (e) { /* cancelado */ } };
    $('#nCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(msg); } catch (e) { prompt('Copia a mensagem:', msg); }
      mark(); toast('Mensagem copiada — cola-a no WhatsApp do PT');
    };
  }
  // link de comentários aberto neste telemóvel
  async function receiveComments(code) {
    let obj;
    try { obj = await window.PlanCodec.decode(code); if (obj.k !== 'c' || !Array.isArray(obj.c)) throw 0; }
    catch (e) { toast('Link inválido'); return; }
    if (window.ADMIN && window.ADMIN.hasData()) { window.ADMIN.receiveComments(obj); return; }
    obj.c.forEach(c => { if (!c[1]) c[1] = noteLabel(c[0]); });
    openSheet(`<h3>Comentários de ${esc(obj.a || 'aluno')}</h3>
      <p>Este link é para o PT abrir no telemóvel onde usa o <b>Modo PT</b>.</p>
      ${obj.c.map(c => `<p>• ${esc(noteWhere(c[0]))} · <b>${esc(c[1])}</b>: ${esc(c[2])}</p>`).join('')}
      <button class="btn ghost block" data-close>Fechar</button>`);
  }

  // ------------------------------------------------------------------ PLANO
  function viewPlan() {
    const pos = currentPos();
    const curBlock = pos.started ? weekObj(pos.week).block : 0;
    const blocks = PLAN.blocks.map(b => blockCard(b, b.n === curBlock)).join('');
    const weeks = PLAN.weeks.map(w => {
      const p = Math.round(weekProgress(w.n) * 100);
      return `<button class="wk ${pos.started && w.n === pos.week ? 'current' : ''} ${isDeload(w) ? 'deload' : ''}" data-week="${w.n}">
        <span class="stripe" style="background:${PLAN.blocks[w.block - 1].color}"></span>
        <div class="wk-n">${pad(w.n)}</div><div class="wk-t">${isDeload(w) ? 'Descarga' : 'RIR ' + w.rir}</div>
        <div class="bar"><i style="width:${p}%"></i></div></button>`;
    }).join('');
    const pctRows = PLAN.blocks.map(b => {
      const ws = PLAN.weeks.filter(w => w.block === b.n);
      return `<tr><td>B${b.n}</td>${ws.map(w => `<td${isDeload(w) ? ' class="muted"' : ''}><small class="muted">S${pad(w.n)}</small><br>${w.pct.join('–')}</td>`).join('')}</tr>`;
    }).join('');
    const engine = PLAN.engine.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
    return `
      <div class="section-title" style="margin-top:4px">Blocos da operação</div>
      <div class="blocks-x">${blocks}</div>
      <button class="btn ghost block" id="pdfChart" style="margin-top:10px">Ver quadro original do PDF</button>
      <div class="section-title">Progressão de carga · % 1RM</div>
      <div class="card" style="padding:12px 10px 8px">${loadChart(pos)}</div>
      <div class="section-title">24 semanas</div>
      <div class="weeks">${weeks}</div>
      <div class="section-title">% carga por semana</div>
      <div class="card"><table class="tbl"><thead><tr><th>Bloco</th><th colspan="4">% 1RM estimada · por semana</th></tr></thead><tbody>${pctRows}</tbody></table></div>
      <div class="section-title">Engine · ritmos</div>
      <div class="card"><table class="tbl"><thead><tr><th>Duração</th><th>Row/500</th><th>Bike/1000</th><th>Ski/500</th></tr></thead><tbody>${engine}</tbody></table></div>
      <div class="section-title">Regras de empenhamento</div>
      <div class="card corner"><ul class="notes">${PLAN.notes.map(n => `<li>${esc(n)}</li>`).join('')}
        ${PLAN.accessoryPct.map(a => `<li>Acessórios ${a.label}: ${a.pct[0]}–${a.pct[1]}% 1RM</li>`).join('')}</ul></div>`;
  }
  function blockCard(b, current) {
    const i = BINFO[b.n];
    const list = (t, arr) => `<div class="bi-h">${t}</div><ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    return `<div class="card block-detail ${current ? 'current' : ''}">
      <div class="bd-head" style="background:${b.color}"><div class="b-n">BLOCO ${b.n} · SEM ${b.weeks}</div><div class="b-name">${esc(b.name)}</div>${current ? '<span class="pill green">Atual</span>' : ''}</div>
      <div class="bd-body">
        ${list('Objetivos', i.obj)}${list('Foco', i.foco)}
        <div class="bd-iv"><div><div class="bi-h">Intensidade</div><b>${esc(i.int)}</b></div><div><div class="bi-h">Volume</div><b>${esc(i.vol)}</b></div></div>
        ${list('Testes chave', i.testes)}
        <div class="bd-deload"><span class="bi-h">Deload</span> ${esc(i.deload)}</div>
      </div></div>`;
  }
  function openBlockSheet(n) {
    openSheet(blockCard(PLAN.blocks[n - 1], false) + '<button class="btn ghost block" data-close style="margin-top:12px">Fechar</button>');
  }
  // Gráfico: faixa de % 1RM (front squat e supino) por semana
  function loadChart(pos) {
    const W = 340, H = 190, L = 30, R = 6, T = 10, B = 34, max = 90, min = 30;
    const bw = (W - L - R) / 24;
    const Y = v => T + (max - v) / (max - min) * (H - T - B);
    let g = '';
    [40, 50, 60, 70, 80, 90].forEach(v => { g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="ch-grid"/><text x="${L - 5}" y="${Y(v) + 3.5}" class="ch-ax" text-anchor="end">${v}</text>`; });
    let bars = '', labels = '';
    PLAN.weeks.forEach((w, i) => {
      const x = L + i * bw + 1.5, wd = bw - 3, y1 = Y(w.pct[1]), y0 = Y(w.pct[0]);
      const dl = isDeload(w), cur = pos.started && w.n === pos.week;
      bars += `<g class="ch-bar" data-tip="S${pad(w.n)} · ${w.pct[0]}–${w.pct[1]}% 1RM${dl ? ' · descarga' : ''}">
        <rect x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/>
        <rect x="${x}" y="${y1}" width="${wd}" height="${Math.max(3, y0 - y1)}" rx="2" fill="${dl ? '#6b705c' : '#e0862e'}"/>
        ${cur ? `<path d="M${x + wd / 2 - 4} ${y1 - 8} h8 l-4 5 z" fill="#e6dcc0"/>` : ''}
        ${dl ? `<text x="${x + wd / 2}" y="${y1 - 3}" class="ch-d" text-anchor="middle">D</text>` : ''}</g>`;
    });
    PLAN.blocks.forEach(b => {
      const i0 = (b.n - 1) * 4, x0 = L + i0 * bw, x1 = x0 + 4 * bw;
      labels += `<line x1="${x0 + 2}" x2="${x1 - 2}" y1="${H - B + 8}" y2="${H - B + 8}" stroke="${b.color}" stroke-width="3"/>
        <text x="${(x0 + x1) / 2}" y="${H - B + 22}" class="ch-ax" text-anchor="middle">B${b.n}</text>`;
    });
    return `<div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Percentagem de 1RM por semana">${g}${bars}${labels}</svg><div class="ch-tip" id="chTip"></div></div>
      <div class="row mono muted" style="font-size:12px;gap:14px;padding:4px 6px 0;flex-wrap:wrap"><span><i class="lg" style="background:#e0862e"></i>Desenvolvimento</span><span><i class="lg" style="background:#6b705c"></i>D · Descarga</span><span>▼ semana atual</span></div>`;
  }
  function bindPlan() {
    $('#pdfChart').onclick = () => openSheet(`<h3>Quadro do plano</h3><p>Rode o telemóvel ou faça zoom para ler.</p>
      <div class="pdf-img"><img src="img/blocos-pdf.jpg" alt="Quadro de blocos do PDF"></div>
      <button class="btn ghost block" data-close style="margin-top:12px">Fechar</button>`);
    const tip = $('#chTip');
    document.querySelectorAll('.ch-bar').forEach(g => {
      const show = () => { const r = g.getBoundingClientRect(), pr = g.ownerSVGElement.getBoundingClientRect();
        tip.textContent = g.dataset.tip; tip.style.left = Math.min(Math.max(r.left - pr.left + r.width / 2, 60), pr.width - 60) + 'px'; tip.classList.add('show'); };
      g.addEventListener('mouseenter', show); g.addEventListener('click', show);
      g.addEventListener('mouseleave', () => tip.classList.remove('show'));
    });
    document.querySelectorAll('[data-week]').forEach(b => b.onclick = () => { ui.week = +b.dataset.week; ui.day = 0; go('missao'); });
  }

  // ------------------------------------------------------------------ CARGAS MÁX
  function viewLoads() {
    const pos = currentPos(); const w = weekObj(pos.week);
    const counts = Object.fromEntries(GROUPS.map(g => [g, LIFTS.filter(l => l.group === g && S.rm[l.key]).length]));
    const totals = Object.fromEntries(GROUPS.map(g => [g, LIFTS.filter(l => l.group === g).length]));
    const weekLoad = kg => `S${pad(pos.week)}: ${fmtKg(roundTo(kg * w.pct[0] / 100, S.rounding))}–${fmtKg(roundTo(kg * w.pct[1] / 100, S.rounding))} kg`;
    const isMainKey = k => k === 'front_squat' || k === 'bench';
    const sumCard = l => { const rm = rmFor(l.key); return `<div class="stat"><div class="stat-l">${esc(l.name)}</div><div class="stat-v">${rm ? (l.bw ? '+' : '') + fmtKg(rm.kg) + ' <small>KG</small>' : '<small>— por definir</small>'}</div>
      ${rm && isMainKey(l.key) ? `<div class="stat-l" style="color:var(--orange);margin-top:3px">${weekLoad(rm.kg)}</div>` : ''}${rm && l.bw ? '<div class="stat-l" style="margin-top:3px">lastro máximo</div>' : ''}</div>`; };
    const bw = bodyweight();

    const list = LIFTS.filter(l => l.group === ui.rmGroup).map(l => {
      const own = S.rm[l.key];
      const eff = rmFor(l.key);
      const sub = [];
      if (isMainKey(l.key) && eff) sub.push(`<span class="wkload">${weekLoad(eff.kg)}</span>`);
      if (l.bw) sub.push(`<span class="est">kg de lastro (acima do peso corporal)</span>`);
      const last = [...S.rmHistory].reverse().find(h => h.key === l.key);
      if (last) sub.push(`<span>atualizado ${last.date.slice(8, 10)}/${last.date.slice(5, 7)}</span>`);
      sub.push(`<button class="calc-link" data-calc="${l.key}">calcular 1RM</button>`);
      return `<div class="rm">
        <div class="rm-name">${esc(l.name)}</div>
        <div class="stepper">
          <button data-step="${l.key}" data-d="-1" aria-label="menos">−</button>
          <input inputmode="decimal" data-rmin="${l.key}" value="${own ? fmtKg(own) : ''}" placeholder="${eff ? fmtKg(eff.kg) : '—'}" aria-label="1RM ${esc(l.name)}">
          <span class="unit">${l.bw ? '+KG' : 'KG'}</span>
          <button data-step="${l.key}" data-d="1" aria-label="mais">+</button>
        </div>
        <div class="rm-sub">${sub.join('')}</div>
      </div>`;
    }).join('');

    return `
      <div class="section-title" style="margin-top:4px">Cargas máximas · 1RM</div>
      <div class="rm-summary">${LIFTS.filter(l => l.group === 'Principais').map(sumCard).join('')}</div>
      <div class="card" style="margin-top:10px"><div class="form"><div class="field"><label>Peso corporal<small>${S.bw ? 'para calcular o lastro das elevações' : bw ? 'último peso do diário: ' + fmtKg(bw) + ' kg' : 'para calcular o lastro das elevações'}</small></label>
        <div class="stepper"><input id="bwIn" inputmode="decimal" value="${S.bw ? fmtKg(S.bw) : ''}" placeholder="${bw ? fmtKg(bw) : '—'}"><span class="unit">KG</span></div></div></div></div>
      <p class="muted" style="margin:12px 2px 14px;font-size:15px;line-height:1.35">4 cargas máximas por grupo. Front squat e supino seguem a % da semana; os acessórios a faixa de reps (8–12: 55–75% · 12–15: 45–65% · 15–20: 35–55%). Variantes (pausa, unilateral, inclinado…) são estimadas a partir destes valores.</p>
      <div class="seg">${GROUPS.map(g => `<button class="${g === ui.rmGroup ? 'on' : ''}" data-group="${g}">${g}<span class="cnt">${counts[g]}/${totals[g]}</span></button>`).join('')}</div>
      <div class="card corner rm-list">${list}</div>
      <div class="section-title">Backup</div>
      <div class="row"><button class="btn ghost" id="exportBtn" style="flex:1">Exportar</button><button class="btn ghost" id="importBtn" style="flex:1">Importar</button></div>
      <input type="file" id="importFile" accept="application/json" hidden>`;
  }
  function setRm(key, kg) {
    if (kg) {
      kg = Math.round(kg * 10) / 10; S.rm[key] = kg;
      const last = S.rmHistory[S.rmHistory.length - 1], date = todayISO();
      if (last && last.key === key && last.date === date) last.kg = kg; else S.rmHistory.push({ key, kg, date });
    }
    else delete S.rm[key];
    save();
  }
  function bindLoads() {
    document.querySelectorAll('[data-group]').forEach(b => b.onclick = () => { ui.rmGroup = b.dataset.group; render(); });
    document.querySelectorAll('[data-rmin]').forEach(inp => inp.onchange = () => {
      setRm(inp.dataset.rmin, parseNum(inp.value)); render(); toast('Carga máxima guardada');
    });
    document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
      const key = b.dataset.step, cur = S.rm[key] || 0;
      const next = Math.max(0, cur + (+b.dataset.d) * 2.5);
      setRm(key, next || null); render();
    });
    document.querySelectorAll('[data-calc]').forEach(b => b.onclick = () => openRmSheet(b.dataset.calc));
    $('#bwIn').onchange = () => { S.bw = parseNum($('#bwIn').value) || null; save(); render(); toast('Peso corporal guardado'); };
    $('#exportBtn').onclick = exportData;
    $('#importBtn').onclick = () => $('#importFile').click();
    $('#importFile').onchange = importData;
  }

  // Folha (bottom sheet) para definir 1RM com calculadora
  function openRmSheet(key) {
    const l = LIFT[key], eff = rmFor(key);
    openSheet(`
      <h3>${esc(l.name)}</h3>
      <p>${l.bw ? 'Elevações: introduz o lastro máximo (kg acrescentados ao corpo) para 1 repetição, ou calcula-o a partir de uma série recente.' : 'Introduz diretamente a tua 1RM, ou calcula-a a partir de uma série recente (peso × repetições até ~10 reps).'}</p>
      <div class="set-row"><label>${l.bw ? 'Lastro máximo 1RM (kg)' : '1RM (kg)'}</label>
        <div class="stepper" style="width:100%"><input id="shRm" inputmode="decimal" style="flex:1;width:auto" value="${S.rm[key] ? fmtKg(S.rm[key]) : ''}" placeholder="${eff ? fmtKg(eff.kg) : '—'}"><span class="unit">KG</span></div>
      </div>
      <div class="section-title" style="margin-top:6px">Calculadora</div>
      <div class="calc-grid">
        <div><label>${l.bw ? 'Lastro usado' : 'Peso levantado'}</label><div class="stepper"><input id="cW" inputmode="decimal" style="width:100%" placeholder="kg"></div></div>
        <div><label>Repetições</label><div class="stepper"><input id="cR" inputmode="numeric" style="width:100%" placeholder="reps"></div></div>
      </div>
      <div class="calc-result"><div class="l">1RM estimada</div><div class="v" id="cOut">—</div><div class="l" id="cFormula">Epley / Brzycki (média)</div></div>
      <table class="pct-table" id="cPct"></table>
      <div class="row"><button class="btn ghost" data-close style="flex:1">Cancelar</button><button class="btn orange" id="shSave" style="flex:1.4">Guardar</button></div>
    `);
    const out = $('#cOut'), rmIn = $('#shRm');
    const pctTable = kg => {
      $('#cPct').innerHTML = kg && !l.bw ? [95, 90, 85, 80, 75, 70, 65, 60, 55, 50].map(p => `<tr><td>${p}%</td><td>${fmtKg(roundTo(kg * p / 100, S.rounding))} kg</td></tr>`).join('') : '';
    };
    const calc = () => {
      const w = parseNum($('#cW').value), r = parseNum($('#cR').value);
      if (l.bw && !bodyweight()) { out.textContent = 'Define o peso corporal'; return; }
      if (!w || !r) { out.textContent = '—'; pctTable(parseNum(rmIn.value)); return; }
      const bwKg = l.bw ? (bodyweight() || 0) : 0, tot = w + bwKg;
      const est = (r === 1 ? tot : (tot * (1 + r / 30) + tot * 36 / (37 - Math.min(r, 36))) / 2) - bwKg;
      const v = Math.round(est * 2) / 2;
      out.textContent = fmtKg(v) + ' kg'; rmIn.value = fmtKg(v); pctTable(v);
      $('#cFormula').textContent = r > 10 ? 'Atenção: >10 reps reduz a precisão' : 'Epley / Brzycki (média)';
    };
    $('#cW').oninput = calc; $('#cR').oninput = calc; rmIn.oninput = () => pctTable(parseNum(rmIn.value));
    pctTable(S.rm[key] || (eff && eff.kg));
    $('#shSave').onclick = () => { setRm(key, parseNum(rmIn.value)); closeSheet(); render(); toast('Carga máxima guardada'); };
  }

  // ------------------------------------------------------------------ DIÁRIO
  function viewDiary() {
    const pos = currentPos();
    if (ui.diaryWeek == null) ui.diaryWeek = pos.week;
    const wn = ui.diaryWeek, log = S.logs[wn] || {};
    const scale = (field, max) => `<div class="scale">${Array.from({ length: max }, (_, i) => i + 1).map(n => `<button class="${+log[field] === n ? 'on' : ''}" data-scale="${field}" data-v="${n}">${n}</button>`).join('')}</div>`;
    const pesoHist = PLAN.weeks.map(w => (S.logs[w.n] || {}).peso).map(Number);
    const pts = pesoHist.map((v, i) => [i, v]).filter(p => p[1] > 0);
    let spark = '<p class="muted" style="padding:4px 0">Regista o peso médio ao domingo para veres a evolução.</p>';
    if (pts.length >= 2) {
      const vals = pts.map(p => p[1]), mn = Math.min(...vals) - 0.5, mx = Math.max(...vals) + 0.5;
      const X = i => 8 + i / 23 * 284, Y = v => 80 - (v - mn) / (mx - mn) * 70;
      spark = `<svg class="spark" viewBox="0 0 300 90" preserveAspectRatio="none"><polyline fill="none" stroke="#e0862e" stroke-width="2" points="${pts.map(p => `${X(p[0])},${Y(p[1])}`).join(' ')}"/>${pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3" fill="#e6dcc0"/>`).join('')}</svg>
      <div class="row mono muted" style="font-size:13px"><span>${fmtKg(vals[0])} kg</span><span class="spacer"></span><span>${fmtKg(vals[vals.length - 1])} kg</span></div>`;
    }
    const hist = PLAN.weeks.filter(w => S.logs[w.n] && Object.values(S.logs[w.n]).some(v => v !== '' && v != null)).map(w => {
      const l = S.logs[w.n];
      return `<div class="hist-row"><b>S${pad(w.n)}</b><span>${[l.sono && `Sono ${l.sono}h`, l.energia && `Energia ${l.energia}/10`, (l.rpeAm || l.rpePm) && `RPE ${l.rpeAm || '–'}/${l.rpePm || '–'}`, l.dor && `Dor ${l.dor}/10`, l.peso && `${fmtKg(l.peso)} kg`].filter(Boolean).join(' · ')}</span></div>`;
    }).join('');
    const rmHist = [...S.rmHistory].reverse().slice(0, 8).map(h => `<div class="hist-row"><b>${h.date.slice(8, 10)}/${h.date.slice(5, 7)}</b><span>${esc(LIFT[h.key] ? LIFT[h.key].name : h.key)} → ${fmtKg(h.kg)} kg</span></div>`).join('');
    return `
      <div class="card corner mission-hero">
        <div class="hero-top"><div class="hero-week"><small>RELATÓRIO</small>SEMANA ${pad(wn)}</div>
        <div class="week-nav"><button id="dPrev">‹</button><button id="dNext">›</button></div></div>
      </div>
      <div class="card session"><div class="form">
        <div class="field"><label>Sono<small>horas por noite (média)</small></label><div class="stepper"><input data-num="sono" inputmode="decimal" value="${log.sono || ''}" placeholder="—"><span class="unit">H</span></div></div>
        <div class="field"><label>Energia<small>1 = sem energia · 10 = no máximo</small></label>${scale('energia', 10)}</div>
        <div class="field"><label>RPE AM<small>esforço percebido musculação</small></label>${scale('rpeAm', 10)}</div>
        <div class="field"><label>RPE PM<small>esforço percebido engine</small></label>${scale('rpePm', 10)}</div>
        <div class="field"><label>Dor<small>0–10 · articulações / músculos</small></label>${scale('dor', 10)}</div>
        <div class="field"><label>Peso médio<small>kg</small></label><div class="stepper"><input data-num="peso" inputmode="decimal" value="${log.peso || ''}" placeholder="—"><span class="unit">KG</span></div></div>
      </div></div>
      <div class="section-title">Evolução do peso</div>
      <div class="card" style="padding:12px 14px">${spark}</div>
      ${hist ? `<div class="section-title">Registos</div><div class="card history">${hist}</div>` : ''}
      ${rmHist ? `<div class="section-title">Alterações de 1RM</div><div class="card history">${rmHist}</div>` : ''}`;
  }
  function bindDiary() {
    const wn = ui.diaryWeek;
    const upd = (k, v) => { S.logs[wn] = Object.assign({}, S.logs[wn], { [k]: v }); save(); };
    $('#dPrev').onclick = () => { if (ui.diaryWeek > 1) { ui.diaryWeek--; render(); } };
    $('#dNext').onclick = () => { if (ui.diaryWeek < PLAN.weeksTotal) { ui.diaryWeek++; render(); } };
    document.querySelectorAll('[data-scale]').forEach(b => b.onclick = () => {
      const k = b.dataset.scale, v = +b.dataset.v; upd(k, (S.logs[wn] || {})[k] === v ? '' : v); render();
    });
    document.querySelectorAll('[data-num]').forEach(inp => inp.onchange = () => { upd(inp.dataset.num, parseNum(inp.value) || ''); render(); toast('Registado'); });
  }

  // ------------------------------------------------------------------ settings
  function openSettings() {
    openSheet(`
      <h3>Definições</h3>
      <div class="set-row"><label>Nome / indicativo</label><input class="txt-input" id="stName" value="${esc(S.athlete)}"></div>
      <div class="set-row"><label>Início da semana 1</label><input class="txt-input" type="date" id="stStart" value="${S.startDate}"></div>
      <div class="set-row"><label>Arredondar cargas a</label>
        <div class="radio-row">${[1, 2, 2.5, 5].map(v => `<button class="${S.rounding === v ? 'on' : ''}" data-round="${v}">${fmtKg(v)} kg</button>`).join('')}</div></div>
      <div class="row" style="margin-top:6px"><button class="btn ghost" data-close style="flex:1">Fechar</button><button class="btn orange" id="stSave" style="flex:1.4">Guardar</button></div>
      <div class="section-title">Plano de treino</div>
      <p style="margin-top:0">${S.custom ? `<span class="pill green">Personalizado pelo PT</span> recebido a ${esc(S.custom.recv || '')}${S.custom.n ? ' · ' + esc(S.custom.n) : ''}` : '<span class="pill">Plano base</span> igual ao PDF'}</p>
      <div class="set-row"><label>Recebeste um link do PT? Cola-o aqui</label>
        <div class="row"><input class="txt-input" id="stCode" placeholder="https://…#p=…" style="flex:1"><button class="btn" id="stImport">OK</button></div></div>
      ${S.custom ? '<button class="btn ghost block" id="stBase">Voltar ao plano base</button>' : ''}
      ${window.ADMIN.hasData() ? '<div class="section-title">Personal trainer</div><button class="btn ghost block" id="stAdmin">🔒 Modo PT (administrador)</button>' : ''}
      <div class="section-title">Zona de perigo</div>
      <button class="btn danger block" id="stReset">Apagar todos os dados</button>
      <p class="muted mono" style="text-align:center;font-size:12px;margin-top:12px">Versão ${CFG.APP_VERSION || ''}</p>
      <p class="muted" style="font-size:14px;margin-top:12px">${esc(CFG.APP_NAME)} · ${esc(PLAN.title)} ${esc(PLAN.edition)} · dados guardados apenas neste telemóvel.</p>
    `);
    let round = S.rounding;
    document.querySelectorAll('[data-round]').forEach(b => b.onclick = () => {
      round = +b.dataset.round; document.querySelectorAll('[data-round]').forEach(x => x.classList.toggle('on', x === b));
    });
    $('#stSave').onclick = () => {
      S.athlete = $('#stName').value.trim().toUpperCase();
      if ($('#stStart').value) S.startDate = $('#stStart').value;
      S.rounding = round; save(); ui.week = null; closeSheet(); render(); toast('Definições guardadas');
    };
    $('#stImport').onclick = () => { const c = $('#stCode').value.trim(); if (c) { closeSheet(); receivePlan(c); } };
    const sb = $('#stBase'); if (sb) sb.onclick = () => {
      if (confirm('Voltar ao plano base do PDF? As alterações do PT deixam de aparecer.')) { delete S.custom; save(); applyCustom(); closeSheet(); render(); toast('Plano base reposto'); }
    };
    const sa = $('#stAdmin'); if (sa) sa.onclick = () => { closeSheet(); window.ADMIN.open(); };
    $('#stReset').onclick = () => {
      if (confirm('Apagar cargas, registos e progresso? Esta ação não pode ser desfeita.')) {
        localStorage.removeItem(STORE_KEY); S = load(); applyCustom(); ui.week = null; closeSheet(); render();
      }
    };
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ app: CFG.APP_NAME, plan: PLAN.id, exported: new Date().toISOString(), state: S }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `${PLAN.id}-${(S.athlete || 'atleta').toLowerCase()}-${todayISO()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function importData(e) {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result); if (!data.state) throw new Error();
        S = Object.assign(defaults(), data.state); save(); applyCustom(); render(); toast('Dados importados');
      } catch (err) { toast('Ficheiro inválido'); }
    };
    r.readAsText(f);
  }

  // ------------------------------------------------------------------ sheet
  function openSheet(html) {
    $('#sheetBody').innerHTML = html;
    $('#sheet').classList.remove('hidden'); $('#sheet').setAttribute('aria-hidden', 'false');
    document.querySelectorAll('#sheet [data-close]').forEach(b => b.onclick = closeSheet);
  }
  function closeSheet() { $('#sheet').classList.add('hidden'); $('#sheet').setAttribute('aria-hidden', 'true'); }

  // ------------------------------------------------------------------ plano recebido do PT
  async function receivePlan(code) {
    let obj;
    try { obj = await window.PlanCodec.decode(code); }
    catch (e) { toast('Link inválido'); return; }
    if (obj.k === 'c') return receiveComments(code);
    const n = window.PlanCodec.count(obj.w);
    openSheet(`
      <h3>Plano do PT</h3>
      <p>O teu PT enviou-te um plano personalizado${obj.n ? ' para <b>' + esc(obj.n) + '</b>' : ''}: ${n} alteraç${n === 1 ? 'ão' : 'ões'} ao plano base.
      As tuas cargas máximas, registos e progresso mantêm-se.</p>
      <div class="row"><button class="btn ghost" data-close style="flex:1">Cancelar</button><button class="btn orange" id="rcvOk" style="flex:1.4">Instalar plano</button></div>`);
    $('#rcvOk').onclick = () => {
      S.custom = { w: obj.w, n: obj.n || '', s: obj.s || '', ph: obj.ph || '', t: obj.t || 0, recv: new Date().toLocaleDateString('pt-PT') };
      if (!S.athlete && obj.n) S.athlete = String(obj.n).toUpperCase();
      save(); applyCustom(); closeSheet(); ui.week = null; ui.tab = 'missao'; render(); toast('Plano do PT instalado ✔');
    };
  }
  function checkHash() {
    // link do PT: …/App_treino/#pt abre o Modo PT (o botão nas definições só aparece depois de ativado)
    if (/^#pt$/i.test(location.hash)) { history.replaceState(null, '', location.pathname + location.search); window.ADMIN.open(); return; }
    const m = location.hash.match(/[#&]([pc])=([A-Za-z0-9_-]+)/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (m[1] === 'c') receiveComments(m[2]); else receivePlan(m[2]);
  }

  // API usada pelo modo PT (js/admin.js)
  window.APP = {
    get state() { return S; }, LIFTS, LIFT, EX_MAP, DAYS, DAY_FULL,
    esc, fmtKg, pad, toast, openSheet, closeSheet, render, go, noteWhere, noteLabel,
    setTab: t => { ui.tab = t; }, applyCustomTo: obj => { S.custom = obj; save(); applyCustom(); ui.week = null; },
  };

  // ------------------------------------------------------------------ boot
  document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
    if (b.dataset.tab === 'missao' && ui.tab === 'missao') { ui.week = null; }
    if (b.dataset.tab === 'diario') ui.diaryWeek = null;
    go(b.dataset.tab);
  });
  $('#btnSettings').onclick = openSettings;
  $('.sheet-backdrop').onclick = closeSheet;
  render();
  checkHash();
  window.addEventListener('hashchange', checkHash);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // quando há uma versão nova publicada, recarrega sozinha
    const hadSW = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadSW || reloaded || document.querySelector('#sheet:not(.hidden)')) return;
      reloaded = true; location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
  }
})();
