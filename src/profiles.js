// Perfis e cálculos — lógica pura (sem DOM), testável em Node.
// O perfil muda APENAS o texto e a sugestão de ritmo. Não muda nenhum valor
// de referência, não dá conselho médico personalizado e não altera thresholds.

const PROFILES = {
  sedentario: {
    label: 'Sedentário',
    exerciseAdvice:
      'Ritmo leve a moderado: comece devagar e suba o ritmo aos poucos, sem pressa. Se sentir cansaço, tontura ou falta de ar, pare e descanse. Faça este treino apenas se o seu médico já liberou exercício.',
  },
  cardiopata: {
    label: 'Cardiopata',
    exerciseAdvice:
      'Ritmo leve a moderado: comece devagar e suba o ritmo aos poucos, sem pressa. Se sentir dor no peito, falta de ar fora do normal ou palpitações, pare imediatamente e descanse. Faça este treino apenas se o seu médico já liberou exercício.',
  },
  atleta: {
    label: 'Atleta',
    exerciseAdvice:
      'Ritmo normal de treino: faça o seu treino moderado a forte no ritmo habitual, buscando a percepção de esforço entre 5 e 7.',
  },
};

// Queda em percentagem do pulso máximo: (queda ÷ pico) × 100.
// Apenas a descrição aritmética do que foi medido — não é uma pontuação de saúde.
function dropPercent(peak, end) {
  if (!peak || peak <= 0) return 0;
  return ((peak - end) / peak) * 100;
}

module.exports = { PROFILES, dropPercent };
