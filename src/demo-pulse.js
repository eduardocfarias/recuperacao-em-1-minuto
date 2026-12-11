// Simulador de pulso para o modo SIMULAÇÃO (sem chave, sem câmara).
// Curva plausível: sobe durante o exercício, cai na recuperação.
// NÃO são dados reais — serve só para testar o fluxo, o temporizador e o ecrã
// de resultado, e para gravar o vídeo de demonstração.
// Lógica pura (sem DOM) para poder ser testada em Node: scripts/smoke-test.js

function makeDemoPulse() {
  let t = 0; // segundos desde o início da fase de exercício
  let peak = 0;
  let phase = 'exercise'; // 'exercise' | 'recovery'
  let recoveryStartPulse = 0;
  let recoveryT = 0;
  const resting = 68;
  const exercisePeak = 148; // pico típico de um esforço moderado
  const brResting = 14;
  const brExercisePeak = 28;
  let brPeak = brResting;
  let recoveryStartBr = brExercisePeak;

  function noise() {
    return (Math.random() - 0.5) * 4;
  }

  // Um "tick" por segundo. Devolve { pulse, hrvRmssd, peak, breathingRate }.
  function tick() {
    let pulse;
    let br;
    if (phase === 'exercise') {
      t += 1;
      // Sobe depressa no início e aproxima-se do pico (assíntota).
      pulse = resting + (exercisePeak - resting) * (1 - Math.exp(-t / 22)) + noise();
      br = brResting + (brExercisePeak - brResting) * (1 - Math.exp(-t / 24)) + noise() * 0.15;
    } else {
      recoveryT += 1;
      // Queda exponencial em direção ao repouso (constante de tempo longa:
      // uma queda realista no 1.º minuto é de ~15–35 bpm, não de 50+).
      pulse = resting + (recoveryStartPulse - resting) * Math.exp(-recoveryT / 100) + noise();
      br = (brResting + 1) + (recoveryStartBr - (brResting + 1)) * Math.exp(-recoveryT / 55) + noise() * 0.15;
    }
    pulse = Math.max(45, Math.min(190, Math.round(pulse)));
    if (pulse > peak) peak = pulse;
    const breathingRate = Math.max(10, Math.min(40, Math.round(br * 10) / 10));
    if (breathingRate > brPeak) brPeak = breathingRate;
    // HRV (RMSSD) simulado: cai com o esforço, recupera devagar.
    const hrvRmssd = Math.round(42 - (pulse - resting) * 0.28 + noise() * 2);
    return { pulse, hrvRmssd: Math.max(8, hrvRmssd), peak, breathingRate };
  }

  function startRecovery() {
    phase = 'recovery';
    recoveryStartPulse = peak;
    recoveryStartBr = Math.max(18, brPeak);
    recoveryT = 0;
  }

  function getPeak() {
    return peak;
  }

  return { tick, startRecovery, getPeak };
}

module.exports = { makeDemoPulse };
