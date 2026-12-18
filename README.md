# KAPANGA TRAIN — app de treino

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

## Modo PT (administrador)
Primeira vez: abrir **…/App_treino/#pt** (o botão não aparece aos alunos). Depois de criado o PIN, fica em ⚙ Definições → **Modo PT** nesse telemóvel.
- Criar alunos e, para cada um, alterar por semana/dia: exercícios AM (nome, séries, reps, nota, 1RM associada), sessões PM, % de carga e RIR.
- "Copiar este dia para as outras semanas do bloco" e "Repor dia original".
- **Importar de PDF**: "Novo aluno a partir de PDF" ou ⋯ → "Importar plano de um PDF". O PDF tem de seguir o mesmo modelo do plano original (páginas `SEMANA 01 …`, linha `Bloco N · RIR x · …`, `CARGAS … a–b% 1RM` e tabela Dia / AM / PM) e ter texto (não digitalizado). A leitura é feita no telemóvel com pdf.js (`lib/pdfjs`, `js/pdfimport.js`); semanas em falta ficam como o plano base e exercícios novos aparecem com RIR até lhes ligar uma 1RM no editor.
- **Enviar**: gera um link (WhatsApp, partilhar ou copiar). O aluno abre-o e carrega em "Instalar plano"; as cargas e registos dele mantêm-se.
- O link leva apenas as diferenças em relação ao plano base (`js/plancodec.js`), comprimidas.
- **Comentários dos alunos**: no treino, cada exercício (e cada sessão AM/PM em texto) tem um botão 💬. O aluno escreve (ex.: "não consigo fazer squat, dor no joelho") e envia por WhatsApp; a mensagem leva um link `#c=…`. O PT abre o link no telemóvel do Modo PT: o comentário fica guardado no aluno, aparece em "Comentários por resolver" e marcado na semana/dia do editor. O PT altera o exercício, marca "Resolvido" e reenvia o plano. Em "O teu WhatsApp" o PT põe o número dele, que segue com o plano para o WhatsApp do aluno abrir logo na conversa certa.
- O PIN só impede o acesso casual a partir deste telemóvel; não é uma proteção forte.
