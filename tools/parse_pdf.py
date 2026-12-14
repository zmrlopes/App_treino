import re, json, sys
txt = open(sys.argv[1], encoding='utf-8').read().split('\n')
DAYS = ['SEG','TER','QUA','QUI','SEX','SÁB','DOM']
weeks = []
i = 0
while i < len(txt):
    m = re.search(r'SEMANA (\d+) / (.+)', txt[i])
    if not m: i += 1; continue
    wk = {'n': int(m.group(1)), 'phase': m.group(2).strip()}
    b = re.match(r'Bloco (\d) • RIR (\d) • (.+?) • Data', txt[i+1])
    wk['block'] = int(b.group(1)); wk['rir'] = int(b.group(2)); wk['type'] = b.group(3)
    j = i + 2
    while 'PM — Engine' not in txt[j]: j += 1
    pmcol = txt[j].index('PM — Engine'); j += 1
    days = []; cur = None
    while 'Registo:' not in txt[j]:
        line = txt[j]
        if line.strip():
            tok = line[:11].strip()
            if tok in DAYS:
                cur = {'d': tok, 'am': [], 'pm': []}; days.append(cur)
            left = line[11:pmcol].strip(); right = line[pmcol:].strip()
            # some long left lines spill: if no big gap, split on 3+ spaces
            if len(line) > pmcol and line[pmcol-1] != ' ':
                parts = re.split(r'\s{3,}', line[11:].strip())
                left = parts[0]; right = parts[1] if len(parts) > 1 else ''
            if left: cur['am'].append(left)
            if right: cur['pm'].append(right)
        j += 1
    # cargas
    k = j
    while 'CARGAS S' not in txt[k]: k += 1
    c = txt[k]
    pm = re.search(r'\| (.+?): (\d+)–(\d+)%', c)
    wk['mainLabel'] = pm.group(1); wk['pct'] = [int(pm.group(2)), int(pm.group(3))]
    wk['days'] = days
    weeks.append(wk); i = k + 1

def join_pm(lines):
    s = ' '.join(lines)
    return re.sub(r'\s+', ' ', s).strip()
def is_ex(l):
    return re.search(r'\d+×\d', l) is not None
for wk in weeks:
    for d in wk['days']:
        am = d['am']
        if am and all(is_ex(x) for x in am) and d['d'] not in ('SÁB','DOM'):
            exs = []
            for l in am:
                mm = re.match(r'(.+?) (\d+)×(\S+)(.*)$', l)
                exs.append({'name': mm.group(1).strip(), 'sets': int(mm.group(2)), 'reps': mm.group(3).strip(), 'note': mm.group(4).strip()})
            d['am'] = {'kind': 'lift', 'ex': exs}
        else:
            d['am'] = {'kind': 'text', 'text': join_pm(am) or 'Descanso completo'}
        pmt = join_pm(d['pm'])
        d['pm'] = pmt
    if not any(d['d']=='DOM' for d in wk['days']):
        wk['days'].append({'d':'DOM','am':{'kind':'text','text':'Descanso completo'},'pm':'Peso médio: ____ kg'})
json.dump(weeks, open(sys.argv[2],'w',encoding='utf-8'), ensure_ascii=False, indent=1)
names = sorted({e['name'] for w in weeks for d in w['days'] if d['am']['kind']=='lift' for e in d['am']['ex']})
print(len(weeks), 'weeks'); print('\n'.join(names))
for w in weeks:
    for d in w['days']:
        if d['am']['kind']=='text': print(w['n'], d['d'], 'AM:', d['am']['text'][:100])
