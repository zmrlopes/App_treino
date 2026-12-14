/*
 * Catálogo de cargas máximas (1RM).
 * Cada entrada do arsenal tem uma chave, um nome e um grupo.
 * `main: true`  -> carga calculada pela % da semana (tabela "Percentagens de carga por semana").
 * `derive`      -> se o atleta não tiver 1RM desta variante, estima-se a partir de outro exercício.
 * `power: true` -> exercício de potência: carga leve e velocidade, sem % sugerida.
 */
window.RM_LIFTS = [
  // ---- PRINCIPAIS ----
  { key: 'front_squat', name: 'Front Squat', group: 'Principais', main: true },
  { key: 'pause_front_squat', name: 'Pause Front Squat (2 s)', group: 'Principais', main: true, derive: { from: 'front_squat', factor: 0.9 } },
  { key: 'bench', name: 'Bench Press (Supino)', group: 'Principais', main: true },
  { key: 'pause_bench', name: 'Pause Bench Press (2 s)', group: 'Principais', main: true, derive: { from: 'bench', factor: 0.95 } },
  { key: 'cg_bench', name: 'Close-grip Bench Press', group: 'Principais', main: true, derive: { from: 'bench', factor: 0.9 } },

  // ---- PERNAS ----
  { key: 'hip_thrust', name: 'Hip Thrust (barra)', group: 'Pernas' },
  { key: 'leg_press', name: 'Leg Press', group: 'Pernas' },
  { key: 'leg_press_uni', name: 'Leg Press unilateral', group: 'Pernas' },
  { key: 'hack_squat', name: 'Hack Squat', group: 'Pernas' },
  { key: 'leg_ext', name: 'Leg Extension', group: 'Pernas' },
  { key: 'leg_ext_uni', name: 'Leg Extension unilateral', group: 'Pernas' },
  { key: 'leg_curl_lying', name: 'Leg Curl deitado', group: 'Pernas' },
  { key: 'leg_curl_seated', name: 'Leg Curl sentado', group: 'Pernas' },
  { key: 'leg_curl_uni', name: 'Leg Curl unilateral', group: 'Pernas' },
  { key: 'glute_bridge', name: 'Glute Bridge', group: 'Pernas' },
  { key: 'glute_bridge_machine', name: 'Glute Bridge máquina', group: 'Pernas' },
  { key: 'calf_standing', name: 'Gémeos em pé', group: 'Pernas' },
  { key: 'calf_seated', name: 'Gémeos sentado', group: 'Pernas' },

  // ---- PEITO ----
  { key: 'incline_db', name: 'Incline DB Press (por halter)', group: 'Peito' },
  { key: 'incline_bench', name: 'Incline Bench Press', group: 'Peito' },
  { key: 'chest_press', name: 'Chest Press máquina', group: 'Peito' },
  { key: 'cable_fly', name: 'Cable Fly', group: 'Peito' },
  { key: 'fly_uni', name: 'Fly unilateral polia', group: 'Peito' },
  { key: 'low_high_fly', name: 'Low-to-high Fly', group: 'Peito' },
  { key: 'pec_deck', name: 'Pec Deck', group: 'Peito' },

  // ---- COSTAS ----
  { key: 'row_supported', name: 'Remada apoiada', group: 'Costas' },
  { key: 'row_barbell_supported', name: 'Remada barra apoiada', group: 'Costas' },
  { key: 'row_cable', name: 'Remada cabo', group: 'Costas' },
  { key: 'row_uni', name: 'Remada unilateral', group: 'Costas' },
  { key: 'tbar', name: 'T-bar apoiada', group: 'Costas' },

  // ---- OMBROS ----
  { key: 'db_shoulder_press', name: 'DB Shoulder Press (por halter)', group: 'Ombros' },
  { key: 'shoulder_press_seated', name: 'Shoulder Press sentado', group: 'Ombros' },
  { key: 'shoulder_press_machine', name: 'Shoulder Press máquina', group: 'Ombros' },
  { key: 'military_press', name: 'Military Press', group: 'Ombros' },
  { key: 'arnold_press', name: 'Arnold Press', group: 'Ombros' },
  { key: 'push_press', name: 'Push Press', group: 'Ombros', power: true },
  { key: 'db_push_press', name: 'DB Push Press', group: 'Ombros', power: true },
  { key: 'lat_raise', name: 'Elevação lateral', group: 'Ombros' },
  { key: 'lat_raise_cable', name: 'Elevação lateral cabo', group: 'Ombros' },
  { key: 'reverse_fly', name: 'Reverse Fly', group: 'Ombros' },

  // ---- BRAÇOS ----
  { key: 'curl_ez', name: 'Curl EZ', group: 'Braços' },
  { key: 'curl_scott', name: 'Curl Scott', group: 'Braços' },
  { key: 'curl_cable', name: 'Curl cabo', group: 'Braços' },
  { key: 'curl_incline', name: 'Curl inclinado', group: 'Braços' },
  { key: 'curl_hammer', name: 'Curl martelo', group: 'Braços' },
  { key: 'tri_rope', name: 'Tríceps corda', group: 'Braços' },
  { key: 'tri_bar', name: 'Tríceps barra', group: 'Braços' },
  { key: 'tri_uni', name: 'Tríceps unilateral', group: 'Braços' },
  { key: 'tri_overhead', name: 'Extensão tríceps acima cabeça', group: 'Braços' },
  { key: 'tri_rope_ext', name: 'Extensão tríceps corda', group: 'Braços' },
];

/* Nome do exercício no plano -> chave de 1RM (null = RIR e técnica, sem %). */
window.EX_MAP = {
  'Front squat': 'front_squat',
  'Front squat técnico': 'front_squat',
  'Front squat dinâmico': 'front_squat',
  'Pause front squat (2 s)': 'pause_front_squat',
  'Bench press': 'bench',
  'Speed bench press': 'bench',
  'Pause bench press (2 s)': 'pause_bench',
  'Close-grip bench press': 'cg_bench',

  'Hip thrust': 'hip_thrust',
  'Hip thrust barra': 'hip_thrust',
  'Hip thrust com pausa': 'hip_thrust',
  'Hip thrust rápido': 'hip_thrust',
  'Leg press': 'leg_press',
  'Leg press moderado': 'leg_press',
  'Leg press unilateral': 'leg_press_uni',
  'Hack squat': 'hack_squat',
  'Leg extension': 'leg_ext',
  'Leg extension pausa 1 s': 'leg_ext',
  'Leg extension unilateral': 'leg_ext_uni',
  'Leg curl deitado': 'leg_curl_lying',
  'Leg curl sentado': 'leg_curl_seated',
  'Leg curl unilateral': 'leg_curl_uni',
  'Glute bridge': 'glute_bridge',
  'Glute bridge máquina': 'glute_bridge_machine',
  'Gémeos em pé': 'calf_standing',
  'Gémeos sentado': 'calf_seated',

  'Incline DB press': 'incline_db',
  'Incline bench press': 'incline_bench',
  'Chest press máquina': 'chest_press',
  'Cable fly': 'cable_fly',
  'Fly unilateral polia': 'fly_uni',
  'Low-to-high fly': 'low_high_fly',
  'Pec deck': 'pec_deck',

  'Remada apoiada': 'row_supported',
  'Remada barra apoiada': 'row_barbell_supported',
  'Remada cabo': 'row_cable',
  'Remada unilateral': 'row_uni',
  'T-bar apoiada': 'tbar',

  'DB shoulder press': 'db_shoulder_press',
  'Shoulder press sentado': 'shoulder_press_seated',
  'Shoulder press máquina': 'shoulder_press_machine',
  'Military press': 'military_press',
  'Arnold press': 'arnold_press',
  'Push press': 'push_press',
  'Push press técnico': 'push_press',
  'DB push press': 'db_push_press',
  'Elevação lateral': 'lat_raise',
  'Elevação lateral cabo': 'lat_raise_cable',
  'Reverse fly': 'reverse_fly',

  'Curl EZ': 'curl_ez',
  'Curl Scott': 'curl_scott',
  'Curl cabo': 'curl_cable',
  'Curl inclinado': 'curl_incline',
  'Curl martelo': 'curl_hammer',
  'Tríceps corda': 'tri_rope',
  'Tríceps barra': 'tri_bar',
  'Tríceps unilateral': 'tri_uni',
  'Extensão tríceps unilateral': 'tri_uni',
  'Tríceps acima cabeça': 'tri_overhead',
  'Extensão tríceps acima cabeça': 'tri_overhead',
  'Extensão tríceps corda': 'tri_rope_ext',

  // Peso corporal / core / lunges / potência leve: RIR e técnica prevalecem
  'Pull-up estrita (+ carga se apto)': null,
  'Weighted pull-up (se apto)': null,
  'Reverse lunge': null,
  'Walking lunge': null,
  'Deficit reverse lunge': null,
  'Bulgarian split squat': null,
  'Step-up halteres': null,
  'Box jump baixo': null,
  'Lançamento bola medicinal peito': null,
  'Ab wheel': null,
  'Cable crunch': null,
  'Dead bug': null,
  'Hanging knee raise': null,
  'Pallof press': null,
  'Prancha': null,
  'Prancha lateral': null,
};
