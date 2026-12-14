# Tactical Hybrid — app de treino

Web app instalável no telemóvel (PWA) com o plano **Tactical Hybrid · Hypertrophy Edition** (24 semanas, AM + PM).
Funciona offline e guarda os dados apenas no telemóvel de cada atleta.

## Separadores
- **Missão** — treino do dia (AM musculação / PM engine), com os kg de cada série calculados a partir das cargas máximas, registo dos kg usados e ✔ de sessão cumprida.
- **Plano** — os 6 blocos, as 24 semanas com progresso, % de carga por semana, ritmos de Engine e regras.
- **Cargas Máx** — editar a 1RM de cada exercício (principais, pernas, peito, costas, ombros, braços), com calculadora de 1RM (peso × reps) e tabela de %.
- **Diário** — sono, energia, RPE AM/PM, dor e peso médio por semana; histórico de alterações de 1RM.

## Como as cargas são calculadas
- **Principais** (Front squat e supino e variantes): % da semana (ex.: S01 55–60%). Variantes sem 1RM própria são estimadas (pause front squat 90% FS, pause bench 95%, close-grip 90%).
- **Acessórios**: 8–12 reps 55–75% · 12–15 reps 45–65% · 15–20 reps 35–55%.
- **Pull-ups, core, lunges, potência**: RIR e técnica, sem %.
- Arredondamento configurável (1 / 2 / 2,5 / 5 kg) nas definições.

## Mudar o nome da app
Editar `APP_NAME` em `js/config.js` e `name`/`short_name` em `manifest.webmanifest`.

## Atualizar o plano a partir de um PDF
```
pdftotext -layout plano.pdf plan.txt
python3 tools/parse_pdf.py plan.txt plan.json
```
e regenerar `data/plan.js` (ver início do ficheiro). Exercícios novos têm de ser adicionados a `js/exercises.js`.

## Publicar
É um site estático: basta servir a pasta (ex.: GitHub Pages). No telemóvel, abrir o link e "Adicionar ao ecrã principal".
Testar localmente: `python3 -m http.server` e abrir http://localhost:8000.
