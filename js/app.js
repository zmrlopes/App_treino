(() => {
  'use strict';

  const PLAN = window.PLAN;
  const CFG = window.APP_CONFIG;
  const LIFTS = window.RM_LIFTS;
  const LIFT = Object.fromEntries(LIFTS.map(l => [l.key, l]));
  const EX_MAP = window.EX_MAP;
  const DAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];
  const DAY_FULL = { SEG: 'Segunda', TER: 'Terça', QUA: 'Quarta', QUI: 'Quinta', SEX: 'Sexta', 'SÁB': 'Sábado', DOM: 'Domingo' };
  const GROUPS = ['Principais', 'Pernas', 'Peito', 'Costas', 'Ombros', 'Braços'];
  const STORE_KEY = 'th_state_' + PLAN.id;

  // ------------------------------------------------------------------ state
  const defaults = () => ({
    athlete: '',
    startDate: '',        // YYYY-MM-DD (segunda-feira da semana 1)
    rounding: 2.5,
    rm: {},               // key -> kg
    rmHistory: [],        // {key, kg, date}
    done: {},             // "w-d-am" -> true
    used: {},             // "w-d-i" -> kg usados
    logs: {},             // week -> {sono, energia, rpeAm, rpePm, dor, peso}
  });
  let S = load();
  function load() {
    try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); }
    catch (e) { return defaults(); }
  }
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }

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

  // 1RM efectivo (próprio ou estimado a partir do lift base)
  function rmFor(key) {
    if (!key) return null;
    if (S.rm[key]) return { kg: S.rm[key], est: false };
    const l = LIFT[key];
    if (l && l.derive && S.rm[l.derive.from]) return { kg: S.rm[l.derive.from] * l.derive.factor, est: true, from: LIFT[l.derive.from].name };
    return null;
  }
  function repsLow(reps) { const m = String(reps).match(/\d+/); return m ? parseInt(m[0], 10) : null; }
  function accessoryPct(reps) {
    const lo = repsLow(reps);
    if (lo == null) return null;
    return (PLAN.accessoryPct.find(r => lo >= r.min) || null);
  }
  // Prescrição de carga para um exercício numa semana
  function prescription(ex, w) {
    const key = EX_MAP[ex.name];
    if (key === undefined || key === null) return { kind: 'rir' };
    const lift = LIFT[key];
    if (lift.power) return { kind: 'power', key };
    let pct, src;
    if (lift.main) { pct = w.pct; src = 'semana'; }
    else { const a = accessoryPct(ex.reps); if (!a) return { kind: 'rir', key }; pct = a.pct; src = a.label; }
    const rm = rmFor(key);
    if (!rm) return { kind: 'needrm', key, pct, src, main: !!lift.main };
    const step = S.rounding || 2.5;
    return { kind: 'kg', key, pct, src, main: !!lift.main, est: rm.est, lo: roundTo(rm.kg * pct[0] / 100, step), hi: roundTo(rm.kg * pct[1] / 100, step) };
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
    $('#brandSub').textContent = S.athlete ? 'OPERADOR · ' + S.athlete : CFG.APP_TAGLINE;
    document.title = CFG.APP_NAME;
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  }
  function go(tab) { ui.tab = tab; render(); window.scrollTo(0, 0); }

  function render() {
    renderChrome();
    const v = $('#view');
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
          <div class="hero-week"><small>BLOCO ${w.block} · ${esc(b.name.toUpperCase())}</small>SEMANA ${pad(wn)}</div>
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
      <button class="check ${done ? 'on' : ''}" data-check="${wn}-${di}-${slot}" aria-label="Marcar ${slot.toUpperCase()} como feito"><svg viewBox="0 0 24 24"><path d="M4 12.5 9.5 18 20 6"/></svg></button>
    </div>`;
    let body;
    if (slot === 'am' && d.am.kind === 'lift') {
      body = d.am.ex.map((ex, i) => {
        const p = prescription(ex, w);
        let target;
        if (p.kind === 'kg') target = `<span class="target"><b>${fmtKg(p.lo)}–${fmtKg(p.hi)}</b> kg</span><span class="target rir">${p.pct[0]}–${p.pct[1]}%${p.est ? ' · est.' : ''}</span>`;
        else if (p.kind === 'needrm') target = `<span class="target set" data-rm="${p.key}">＋ definir 1RM · ${p.pct[0]}–${p.pct[1]}%</span>`;
        else if (p.kind === 'power') target = `<span class="target rir">Carga leve · velocidade</span>`;
        else target = `<span class="target rir">RIR ${w.rir} · técnica</span>`;
        const usedKey = `${wn}-${di}-${i}`;
        const showLog = p.kind !== 'rir' || /pull-up|lunge|step-up|split/i.test(ex.name);
        return `<div class="ex">
          <div class="ex-name">${esc(ex.name)}${p.main ? '<span class="ex-main-badge">PRINCIPAL</span>' : ''}</div>
          <div class="ex-scheme">${ex.sets}×${esc(ex.reps)}</div>
          ${ex.note ? `<div class="muted" style="grid-column:1/-1;font-size:15px">${esc(ex.note)}</div>` : ''}
          <div class="ex-target">${target}
            ${showLog ? `<label class="log-input"><input inputmode="decimal" placeholder="—" data-used="${usedKey}" value="${S.used[usedKey] || ''}"><span>KG</span></label>` : ''}
          </div>
        </div>`;
      }).join('');
    } else {
      const text = slot === 'am' ? d.am.text : d.pm;
      body = `<div class="session-text">${highlight(text)}</div>`;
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
    document.querySelectorAll('[data-used]').forEach(inp => inp.onchange = () => {
      const n = parseNum(inp.value); if (n) S.used[inp.dataset.used] = n; else delete S.used[inp.dataset.used]; save();
    });
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => openRmSheet(b.dataset.rm));
    const gl = $('#goLoads'); if (gl) gl.onclick = () => { ui.rmGroup = 'Principais'; go('cargas'); };
    const rp = $('#restPeso'); if (rp) rp.onchange = () => { const n = parseNum(rp.value); S.logs[ui.week] = Object.assign({}, S.logs[ui.week], { peso: n || '' }); save(); toast('Peso registado'); };
    const td = $('#toDiary'); if (td) td.onclick = () => { ui.diaryWeek = ui.week; go('diario'); };
  }

  // ------------------------------------------------------------------ PLANO
  function viewPlan() {
    const pos = currentPos();
    const blocks = PLAN.blocks.map(b => `<div class="card block-card"><div class="block-stripe" style="background:${b.color}"></div>
      <div class="b-n">BLOCO ${b.n}</div><div class="b-name">${esc(b.name)}</div><div class="b-w">SEM ${b.weeks}</div></div>`).join('');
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
      <div class="blocks">${blocks}</div>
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
  function bindPlan() {
    document.querySelectorAll('[data-week]').forEach(b => b.onclick = () => { ui.week = +b.dataset.week; ui.day = 0; go('missao'); });
  }

  // ------------------------------------------------------------------ CARGAS MÁX
  function viewLoads() {
    const pos = currentPos(); const w = weekObj(pos.week);
    const counts = Object.fromEntries(GROUPS.map(g => [g, LIFTS.filter(l => l.group === g && S.rm[l.key]).length]));
    const totals = Object.fromEntries(GROUPS.map(g => [g, LIFTS.filter(l => l.group === g).length]));
    const fs = rmFor('front_squat'), bp = rmFor('bench');
    const sumCard = (label, rm) => `<div class="stat"><div class="stat-l">${label}</div><div class="stat-v">${rm ? fmtKg(rm.kg) + ' <small>KG</small>' : '<small>— por definir</small>'}</div>
      ${rm ? `<div class="stat-l" style="color:var(--orange);margin-top:3px">S${pad(pos.week)}: ${fmtKg(roundTo(rm.kg * w.pct[0] / 100, S.rounding))}–${fmtKg(roundTo(rm.kg * w.pct[1] / 100, S.rounding))} kg</div>` : ''}</div>`;

    const list = LIFTS.filter(l => l.group === ui.rmGroup).map(l => {
      const own = S.rm[l.key];
      const eff = rmFor(l.key);
      const sub = [];
      if (!own && eff && eff.est) sub.push(`<span class="est">≈ ${fmtKg(eff.kg)} kg estimado (${Math.round(l.derive.factor * 100)}% ${esc(eff.from)})</span>`);
      if (l.main && eff) sub.push(`<span class="wkload">S${pad(pos.week)} → ${fmtKg(roundTo(eff.kg * w.pct[0] / 100, S.rounding))}–${fmtKg(roundTo(eff.kg * w.pct[1] / 100, S.rounding))} kg</span>`);
      if (l.power) sub.push('<span>Potência: carga leve</span>');
      const last = [...S.rmHistory].reverse().find(h => h.key === l.key);
      if (last) sub.push(`<span>atualizado ${last.date.slice(8, 10)}/${last.date.slice(5, 7)}</span>`);
      sub.push(`<button class="calc-link" data-calc="${l.key}">calcular 1RM</button>`);
      return `<div class="rm">
        <div class="rm-name">${esc(l.name)}</div>
        <div class="stepper">
          <button data-step="${l.key}" data-d="-1" aria-label="menos">−</button>
          <input inputmode="decimal" data-rmin="${l.key}" value="${own ? fmtKg(own) : ''}" placeholder="${eff ? fmtKg(eff.kg) : '—'}" aria-label="1RM ${esc(l.name)}">
          <span class="unit">KG</span>
          <button data-step="${l.key}" data-d="1" aria-label="mais">+</button>
        </div>
        <div class="rm-sub">${sub.join('')}</div>
      </div>`;
    }).join('');

    return `
      <div class="section-title" style="margin-top:4px">Cargas máximas · 1RM</div>
      <div class="rm-summary">${sumCard('Front Squat', fs)}${sumCard('Supino', bp)}</div>
      <p class="muted" style="margin:12px 2px 14px;font-size:15px;line-height:1.35">A app calcula os kg de cada série a partir destes valores: principais pela % da semana, acessórios pela faixa de reps (8–12: 55–75% · 12–15: 45–65% · 15–20: 35–55%). Sem 1RM conhecida → RIR e técnica.</p>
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
      const key = b.dataset.step, cur = S.rm[key] || (rmFor(key) ? roundTo(rmFor(key).kg, 2.5) : 0);
      const next = Math.max(0, cur + (+b.dataset.d) * 2.5);
      setRm(key, next || null); render();
    });
    document.querySelectorAll('[data-calc]').forEach(b => b.onclick = () => openRmSheet(b.dataset.calc));
    $('#exportBtn').onclick = exportData;
    $('#importBtn').onclick = () => $('#importFile').click();
    $('#importFile').onchange = importData;
  }

  // Folha (bottom sheet) para definir 1RM com calculadora
  function openRmSheet(key) {
    const l = LIFT[key], eff = rmFor(key);
    openSheet(`
      <h3>${esc(l.name)}</h3>
      <p>Introduz diretamente a tua 1RM, ou calcula-a a partir de uma série recente (peso × repetições até ~10 reps).</p>
      <div class="set-row"><label>1RM (kg)</label>
        <div class="stepper" style="width:100%"><input id="shRm" inputmode="decimal" style="flex:1;width:auto" value="${S.rm[key] ? fmtKg(S.rm[key]) : ''}" placeholder="${eff ? fmtKg(eff.kg) : '—'}"><span class="unit">KG</span></div>
      </div>
      <div class="section-title" style="margin-top:6px">Calculadora</div>
      <div class="calc-grid">
        <div><label>Peso levantado</label><div class="stepper"><input id="cW" inputmode="decimal" style="width:100%" placeholder="kg"></div></div>
        <div><label>Repetições</label><div class="stepper"><input id="cR" inputmode="numeric" style="width:100%" placeholder="reps"></div></div>
      </div>
      <div class="calc-result"><div class="l">1RM estimada</div><div class="v" id="cOut">—</div><div class="l" id="cFormula">Epley / Brzycki (média)</div></div>
      <table class="pct-table" id="cPct"></table>
      <div class="row"><button class="btn ghost" data-close style="flex:1">Cancelar</button><button class="btn orange" id="shSave" style="flex:1.4">Guardar</button></div>
    `);
    const out = $('#cOut'), rmIn = $('#shRm');
    const pctTable = kg => {
      $('#cPct').innerHTML = kg ? [95, 90, 85, 80, 75, 70, 65, 60, 55, 50].map(p => `<tr><td>${p}%</td><td>${fmtKg(roundTo(kg * p / 100, S.rounding))} kg</td></tr>`).join('') : '';
    };
    const calc = () => {
      const w = parseNum($('#cW').value), r = parseNum($('#cR').value);
      if (!w || !r) { out.textContent = '—'; pctTable(parseNum(rmIn.value)); return; }
      const est = r === 1 ? w : (w * (1 + r / 30) + w * 36 / (37 - Math.min(r, 36))) / 2;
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
      <div class="section-title">Zona de perigo</div>
      <button class="btn danger block" id="stReset">Apagar todos os dados</button>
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
    $('#stReset').onclick = () => {
      if (confirm('Apagar cargas, registos e progresso? Esta ação não pode ser desfeita.')) {
        localStorage.removeItem(STORE_KEY); S = load(); ui.week = null; closeSheet(); render();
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
        S = Object.assign(defaults(), data.state); save(); render(); toast('Dados importados');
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

  // ------------------------------------------------------------------ boot
  document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
    if (b.dataset.tab === 'missao' && ui.tab === 'missao') { ui.week = null; }
    if (b.dataset.tab === 'diario') ui.diaryWeek = null;
    go(b.dataset.tab);
  });
  $('#btnSettings').onclick = openSettings;
  $('.sheet-backdrop').onclick = closeSheet;
  render();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
  }
})();
