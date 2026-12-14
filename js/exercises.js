/*
 * Cargas máximas (1RM): 4 por grupo.
 * bw: true -> elevações: 1RM = lastro máximo (kg acrescentados ao peso corporal).
 */
window.RM_GROUPS = ['Principais', 'Pernas', 'Peito', 'Costas', 'Ombros', 'Braços'];
window.RM_LIFTS = [
  { key: 'front_squat', name: 'Front Squat', group: 'Principais' },
  { key: 'bench', name: 'Supino plano', group: 'Principais' },
  { key: 'military_press', name: 'Press militar', group: 'Principais' },
  { key: 'pullup', name: 'Elevações com peso', group: 'Principais', bw: true },

  { key: 'hip_thrust', name: 'Hip Thrust', group: 'Pernas' },
  { key: 'leg_press', name: 'Leg Press', group: 'Pernas' },
  { key: 'leg_ext', name: 'Leg Extension', group: 'Pernas' },
  { key: 'leg_curl', name: 'Leg Curl', group: 'Pernas' },

  { key: 'incline_db', name: 'Incline DB Press (por halter)', group: 'Peito' },
  { key: 'chest_press', name: 'Chest Press máquina', group: 'Peito' },
  { key: 'cable_fly', name: 'Cable Fly', group: 'Peito' },
  { key: 'pec_deck', name: 'Pec Deck', group: 'Peito' },

  { key: 'row_barbell_supported', name: 'Remada barra apoiada', group: 'Costas' },
  { key: 'row_supported', name: 'Remada apoiada', group: 'Costas' },
  { key: 'row_cable', name: 'Remada cabo', group: 'Costas' },
  { key: 'row_uni', name: 'Remada unilateral (por halter)', group: 'Costas' },

  { key: 'db_shoulder_press', name: 'DB Shoulder Press (por halter)', group: 'Ombros' },
  { key: 'shoulder_press_seated', name: 'Shoulder Press sentado', group: 'Ombros' },
  { key: 'lat_raise', name: 'Elevação lateral (por halter)', group: 'Ombros' },
  { key: 'reverse_fly', name: 'Reverse Fly', group: 'Ombros' },

  { key: 'curl_ez', name: 'Curl EZ', group: 'Braços' },
  { key: 'curl_hammer', name: 'Curl martelo (por halter)', group: 'Braços' },
  { key: 'tri_rope', name: 'Tríceps corda', group: 'Braços' },
  { key: 'tri_overhead', name: 'Extensão tríceps acima cabeça', group: 'Braços' },
];

/*
 * Exercício do plano -> 1RM usada.
 * k: chave da 1RM · f: fator (variante estimada a partir da 1RM base)
 * main: usa a % da semana (front squat e supino) · power: carga leve, velocidade
 * null: RIR e técnica, sem %.
 */
window.EX_MAP = {
  'Front squat': { k: 'front_squat', main: true },
  'Front squat técnico': { k: 'front_squat', main: true },
  'Front squat dinâmico': { k: 'front_squat', main: true },
  'Pause front squat (2 s)': { k: 'front_squat', f: 0.9, main: true },
  'Bench press': { k: 'bench', main: true },
  'Speed bench press': { k: 'bench', main: true },
  'Pause bench press (2 s)': { k: 'bench', f: 0.95, main: true },
  'Close-grip bench press': { k: 'bench', f: 0.9, main: true },
  'Incline bench press': { k: 'bench', f: 0.8 },
  'Military press': { k: 'military_press' },
  'Pull-up estrita (+ carga se apto)': { k: 'pullup' },
  'Weighted pull-up (se apto)': { k: 'pullup' },

  'Hip thrust': { k: 'hip_thrust' },
  'Hip thrust barra': { k: 'hip_thrust' },
  'Hip thrust com pausa': { k: 'hip_thrust', f: 0.9 },
  'Hip thrust rápido': { k: 'hip_thrust', f: 0.8 },
  'Glute bridge': { k: 'hip_thrust', f: 0.8 },
  'Leg press': { k: 'leg_press' },
  'Leg press moderado': { k: 'leg_press' },
  'Leg press unilateral': { k: 'leg_press', f: 0.5 },
  'Leg extension': { k: 'leg_ext' },
  'Leg extension pausa 1 s': { k: 'leg_ext', f: 0.9 },
  'Leg extension unilateral': { k: 'leg_ext', f: 0.5 },
  'Leg curl deitado': { k: 'leg_curl' },
  'Leg curl sentado': { k: 'leg_curl' },
  'Leg curl unilateral': { k: 'leg_curl', f: 0.5 },

  'Incline DB press': { k: 'incline_db' },
  'Chest press máquina': { k: 'chest_press' },
  'Cable fly': { k: 'cable_fly' },
  'Low-to-high fly': { k: 'cable_fly' },
  'Fly unilateral polia': { k: 'cable_fly', f: 0.5 },
  'Pec deck': { k: 'pec_deck' },

  'Remada barra apoiada': { k: 'row_barbell_supported' },
  'T-bar apoiada': { k: 'row_barbell_supported', est: true },
  'Remada apoiada': { k: 'row_supported' },
  'Remada cabo': { k: 'row_cable' },
  'Remada unilateral': { k: 'row_uni' },

  'DB shoulder press': { k: 'db_shoulder_press' },
  'Arnold press': { k: 'db_shoulder_press', f: 0.85 },
  'Shoulder press sentado': { k: 'shoulder_press_seated' },
  'Shoulder press máquina': { k: 'shoulder_press_seated', est: true },
  'Elevação lateral': { k: 'lat_raise' },
  'Reverse fly': { k: 'reverse_fly' },
  'Push press': { k: 'military_press', power: true },
  'Push press técnico': { k: 'military_press', power: true },
  'DB push press': { k: 'db_shoulder_press', power: true },

  'Curl EZ': { k: 'curl_ez' },
  'Curl Scott': { k: 'curl_ez', f: 0.85 },
  'Curl martelo': { k: 'curl_hammer' },
  'Curl inclinado': { k: 'curl_hammer', f: 0.8 },
  'Tríceps corda': { k: 'tri_rope' },
  'Extensão tríceps corda': { k: 'tri_rope' },
  'Tríceps unilateral': { k: 'tri_rope', f: 0.5 },
  'Extensão tríceps unilateral': { k: 'tri_rope', f: 0.5 },
  'Tríceps acima cabeça': { k: 'tri_overhead' },
  'Extensão tríceps acima cabeça': { k: 'tri_overhead' },

  // Sem 1RM própria: RIR e técnica prevalecem
  'Hack squat': null, 'Glute bridge máquina': null, 'Gémeos em pé': null, 'Gémeos sentado': null,
  'Elevação lateral cabo': null, 'Curl cabo': null, 'Tríceps barra': null,
  'Reverse lunge': null, 'Walking lunge': null, 'Deficit reverse lunge': null, 'Bulgarian split squat': null,
  'Step-up halteres': null, 'Box jump baixo': null, 'Lançamento bola medicinal peito': null,
  'Ab wheel': null, 'Cable crunch': null, 'Dead bug': null, 'Hanging knee raise': null,
  'Pallof press': null, 'Prancha': null, 'Prancha lateral': null,
};

/* Blocos: quadro inicial do PDF */
window.BLOCK_INFO = {
  1: { obj: ['Recuperar tolerância a volume', 'Corrigir desequilíbrios', 'Reconstruir capacidade aeróbica', 'Voltar à técnica olímpica'],
       foco: ['Base aeróbica (Z2)', 'Força básica', 'Técnica / Mobilidade', 'Consistência'],
       int: 'Baixa-moderada', vol: 'Médio', testes: ['Teste base aeróbico (20\' row)', '5RM Back Squat', 'Fran Time Trial'], deload: 'Semana 4' },
  2: { obj: ['Construir motor', 'Aumentar work capacity', 'Mais massa útil'],
       foco: ['Hipertrofia funcional', 'Volume em acessórios', 'Work capacity', 'Zona 2 + Threshold'],
       int: 'Moderada', vol: 'Alto', testes: ['1RM Front Squat (estimado)', 'Cindy Time Trial', 'Teste de corrida 5K'], deload: 'Semana 8' },
  3: { obj: ['Aumentar ceiling de força', 'Melhorar limiar de lactato', 'Construir base de potência'],
       foco: ['Força máxima (85–95%)', 'Aeróbico (Z2 + Threshold)', 'Lifting pesado', 'Gymnastic strength'],
       int: 'Alta', vol: 'Alto', testes: ['1RM Back Squat', '1RM Clean & Jerk', 'Teste 2K Row'], deload: 'Semana 12' },
  4: { obj: ['Explosividade', 'Repeat sprint ability', 'Tolerância ao lactato'],
       foco: ['Potência (olímpicos)', 'HIIT / Intervals', 'Engine misto', 'Skills avançadas'],
       int: 'Muito alta', vol: 'Alto', testes: ['Teste Intervals 1K/1K', 'Grace Time Trial', 'Teste 500m Row Sprint'], deload: 'Semana 16' },
  5: { obj: ['Simular competição', 'Fatigue resistance', 'Transições eficientes', 'Estratégia de prova'],
       foco: ['WODs longos', 'Chippers / Benchmark', 'Duplo / Triplo metabólico', 'Pacing + Transições'],
       int: 'Muito alta', vol: 'Muito alto', testes: ['WOD Benchmark', 'Teste Chipper', 'Simulado de competição'], deload: 'Semana 20' },
  6: { obj: ['Manter fitness', 'Reduzir fadiga', 'Maximizar performance', 'Chegar fresco'],
       foco: ['Manutenção de força', 'WODs curtos e intensos', 'Qualidade > Quantidade', 'Recuperação ativa'],
       int: 'Alta', vol: 'Baixo-médio', testes: ['Simulado final', 'Teste de potência', 'Avaliação subjetiva'], deload: 'Semanas 23–24 (taper)' },
};
