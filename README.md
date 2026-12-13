![HR60 — One Minute. One Heart. One Metric.](assets/hr60-banner-clean.png)

# HR60

App de desktop (Electron) + companheiro móvel (**HR60Play**) para o **DEV Presage SmartSpectra SDK Challenge — Round Two**.

A câmera lê o seu pulso e a sua frequência respiratória durante um treino moderado a forte (por exemplo, 2 minutos de remo, esteira ou bike indoor) e continua a medir durante 60 segundos depois de parar. No fim, a app mostra a queda da frequência cardíaca e da respiração no 1.º minuto, registra esforço percebido (RPE), sintomas e contexto de temperatura/umidade, e aceita sessões gravadas pelo celular via **HR60Play**.

> **Apenas informação/educação.** Isto não é um diagnóstico nem aconselhamento médico. Interprete o resultado com o seu cardiologista e nunca altere nem pare medicação por conta própria.

## Quick Start (English — for DEV Challenge Judges)

> **Educational / informational tool only** — no medical diagnosis, no treatment advice.

### Prerequisites
- **Node.js 20 LTS+**
- **`ffmpeg` and `ffprobe`** in your `PATH` (recommended for uploaded/mobile videos: `winget install Gyan.FFmpeg` on Windows, `brew install ffmpeg` on macOS, `apt install ffmpeg` on Linux)

### Install & Run
```bash
git clone https://github.com/eduardocfarias/recuperacao-em-1-minuto.git
cd recuperacao-em-1-minuto
npm install
npm run smoke   # headless verification (no API key or camera needed)
npm start       # builds renderer and launches HR60 desktop (Electron)
```

### 3 Ways to Test
1. **Without an API key or webcam (Simulation mode):** run `npm start` without `.env` (or with `DEMO_MODE=1`). The app starts in `SIMULATION` mode with a realistic exercise/recovery curve so you can test the full UI flow.
2. **With a SmartSpectra API key (Real mode — live camera or sample video):**
   - Get a free challenge key at <https://physiology.presagetech.com> (promo code `PRESAGEDEV26`).
   - Copy `.env.example` to `.env` and set `SMARTSPECTRA_API_KEY=...` (with `DEMO_MODE=0`).
   - Run `npm start` and either use your live webcam or choose **"Accept — upload recorded video"** with the included sample video `videosTeste/exemplo-recuperacao-63s.mp4` (`00:00 → 01:02`).
3. **With the HR60Play mobile companion:** open **https://hr60play.web.app** on your phone (or run `npm run hr60play` locally), create a test account, record a 60 s recovery video, and either:
   - **Auto-sync:** sign in with the same account inside **HR60 → Menu → HR60Play Sync** (checks every 5 min or on demand via **"Check for new workouts"**), or
   - **Manual import:** download `.json` + video on your phone and attach both in **"Upload recorded video"**.

---

## Como foi construído

Este app foi construído por **duas IAs e uma pessoa**: Eduardo Farias, com a ajuda dos assistentes de IA Bossa (Muse) e um segundo agente de IA.

O conhecimento por trás dele não veio das IAs — veio da experiência vivida do Eduardo, que sofreu um infarto, tem 3 stents e hoje corre maratonas. Foi esse conhecimento, adquirido muito antes das IAs, que deu origem à ferramenta: uma forma de nos monitorizarmos com o que temos mais próximo — a câmara do computador ou do celular que já carregamos connosco.

As IAs foram as ferramentas. A ideia, a história e o teste real são humanos.

## O que faz

1. **Consentimento** — explica o uso da câmara, o processamento local, a ausência de gravação/armazenamento e a ausência de diagnóstico. A câmara só liga depois de aceitar. Aqui escolhe-se também o **perfil** (sedentário / cardiopata / atleta), guardado apenas neste computador: muda só o texto e a sugestão de ritmo do exercício — nunca thresholds nem conselhos médicos personalizados.
2. **Exercício** — pulso ao vivo (número grande), HRV (RMSSD), gráfico da curva e temporizador, durante o treino moderado a forte.
3. **Recuperação** — contagem decrescente de 60 segundos, com o pulso a continuar a ser medido.
4. **Resultado (HR60 Recovery Performance Card)** — pulso máximo, pulso aos 60 s e queda no 1.º minuto **em bpm e em % do pulso máximo** (queda ÷ pico × 100, apenas a descrição aritmética do que foi medido, não uma pontuação de saúde), **recuperação da respiração** (pico, 60 s e queda quando o SDK entrega leitura confiável; senão exibe `"não medido"`, sem inventar), registro pós-teste (**esforço percebido 0–10, como você se sentiu, sintomas com aviso médico imediato para sinais de alerta, temperatura e umidade**), barras comparativas, jornada de consistência (sem classificação clínica nem competição), gráfico de evolução local (`localStorage`, apenas testes reais, com botão **Limpar histórico**), referência do estudo (queda ≤ 12 bpm associada ao dobro do risco de morte) e aviso de segurança.
5. **Subir vídeo gravado (+ sessão `.json` do HR60Play)** — alternativa ao modo ao vivo, para quem treina sem computador por perto (ver secção abaixo).

## Subir vídeo gravado

Grave o treino no celular (remo, esteira ou bike indoor) e analise-o depois no PC:

1. **Grave:** filme o seu rosto durante o esforço moderado a forte e continue a filmar por 1 minuto parado, de frente para a câmera, depois de parar. O vídeo precisa de ter pelo menos 60 segundos de recuperação.
2. **Aceite o consentimento** no ecrã inicial e escolha **"Aceito — subir vídeo gravado"**.
3. **Escolha o vídeo** (mp4, mov, webm, mkv — ou use o vídeo de exemplo incluído em `videosTeste/exemplo-recuperacao-63s.mp4`, marcando `00:00 → 01:02`).
4. **Marque a janela de recuperação:** defina **Início da recuperação** (quando parou o esforço) e **Fim da recuperação** (pelo menos 60 s depois).
5. **Analise:** toque em **"Analisar recuperação selecionada"**. O app extrai o trecho selecionado e mede o pulso com o SmartSpectra SDK, mostrando o resultado (pico, pulso aos 60 s, queda em bpm e em %).

**Como funciona por dentro:** quando `ffmpeg` e `ffprobe` estão disponíveis no sistema, o processo principal (`scripts/analyze-file.js`) detecta automaticamente a rotação do celular (`90°`/`270°`), enquadra o vídeo em `640×640` com margem (evitando erros de enquadramento em close-ups e no remo indoor) e envia quadros RGBA em ritmo exato de **30,00 fps** via `process.hrtime.bigint()` com timestamps Unix epoch em microssegundos diretamente ao SmartSpectra SDK (`useCustomInput()` + `sendFrame()`, `cardioMetrics` + `breathingMetrics`), suportando `.mp4`, `.mov` (H.264/HEVC), `.webm` e `.mkv`. Em seguida, `src/recovery-rppg.js` combina o `arterialPressureTrace` e as âncoras confiáveis de `pulseRate` do SmartSpectra com extração cromática POS/CHROM (imune a flicker de iluminação e ao pulso de keyframe H.264 de 1 Hz) e rastreamento espectral simétrico consciente de sub-harmónicos (`f/2`), removendo automaticamente segundos iniciais de desaceleração e segundos finais ao tocar no celular para encerrar a gravação, enquanto `src/breathing.js` resume a recuperação respiratória apenas quando há leituras confiáveis (`stable` ou `confidence >= 45`). Se `ffmpeg` não estiver instalado, o app usa automaticamente o fallback `<canvas>.captureStream(30)` no renderer.

**Integração opcional com HR60Play (`.json`):** na mesma tela de upload, você pode anexar o arquivo `.json` exportado pelo **HR60Play** (e/ou preencher manualmente temperatura e umidade). Quando presente, o resultado exibe atividade, duração, distância GPS, velocidade média, altitude máxima, clima, RPE, sintomas e como você se sentiu; sem `.json`, o app funciona normalmente como antes.

**Limite honesto e trava de qualidade:** o SmartSpectra SDK precisa confirmar rosto válido no vídeo e o sinal precisa atingir relação sinal-ruído mínima e consistência fisiológica. Se o vídeo tiver reflexo especular intenso de suor/luz direta, flicker forte de lâmpada ou movimento excessivo, o app **recusa exibir um resultado** em vez de apresentar números errados. Da mesma forma, se não houver leituras respiratórias confiáveis suficientes, a respiração exibe **`não medido`** em vez de estimar. O vídeo fica só neste computador e não é enviado para lado nenhum.

## HR60Play — app web companheiro de celular (`hr60play/`)

O **HR60Play** é uma SPA leve e sem instalação (em `hr60play/`), publicada em **https://hr60play.web.app** (Firebase Hosting), feita para rodar no navegador do celular durante o treino:

1. **Durante o treino:** coleta **GPS** (`watchPosition` — distância, velocidade média e altitude máxima), confirmação de movimento por **acelerômetro/giroscópio** (`devicemotion` / `deviceorientation`) e **clima ambiente** via **Open-Meteo** (sem chave de API).
2. **Recuperação (60 s):** guia a gravação de 62 s na câmera frontal (`MediaRecorder`, preferindo MP4 com fallback WebM) e permite também seguir sem vídeo se a pessoa preferir gravar na câmera nativa do celular.
3. **Check-in e envio automático (Firebase):** com conta autenticada e consentimento explícito para nuvem, salva uma cópia local segura em **IndexedDB** (para nunca perder o treino se cair a internet) e envia automaticamente `treinos/<uid>/<YYYY-MM-DD_HH-MM-SS>/video.mp4` + `session.json` para o **Firebase Storage**, registrando `status: "uploaded"` no **Firestore** (`treinos/<YYYY-MM-DD_HH-MM-SS>`).
4. **Análise automática (5 em 5 min) ou manual no HR60 desktop e prévia/alertas no celular:** conectado à mesma conta em **Menu → Sincronização HR60Play**, o app desktop permite alternar entre **sincronização automática a cada 5 minutos** e **sincronização manual** (pelo botão **"Verificar novos treinos"**), baixa os arquivos para a pasta local de treinos, marca `processing`, executa o mesmo pipeline `scripts/analyze-file.js` + `src/recovery-rppg.js` + `src/breathing.js`, salva no histórico local e publica `done` (ou `failed` com motivo claro, mantendo os arquivos) no Firestore. O **HR60Play** acompanha via `onSnapshot` (`enviado → analisando → pronto` ou `falhou`), exibe banner/alerta e notificação do navegador (quando ativada) em caso de erro de leitura ou resultado pronto, e mostra a prévia ao vivo no celular.
5. **Fluxo manual preservado:** baixar `.json` + vídeo no celular e subir manualmente em **"Subir vídeo gravado"** continua funcionando 100%.

**Limites honestos da sincronização e do navegador móvel:**
- **Escuta no Electron (polling de 5 em 5 min + modo manual):** o processo principal do HR60 desktop consulta o Firestore via REST a cada 5 minutos quando a sincronização automática está ativada (em vez de manter WebSocket persistente no main process), podendo também ser alternado para modo somente manual com verificação imediata pelo botão **"Verificar novos treinos"**. O HR60 desktop precisa estar aberto com `SMARTSPECTRA_API_KEY` configurada no `.env` para analisar os treinos recebidos (`DEMO_MODE=1` recusa publicar resultados fictícios).
- **Regras de privacidade (`firestore.rules` e `storage.rules`):** apenas o usuário autenticado lê/escreve seus próprios treinos (`ownerUid == request.auth.uid` e `treinos/<uid>/`). Nenhuma chave privada fica no repositório (`/__/firebase/init.json` é carregado dinamicamente).
- **Infraestrutura Firebase ativa (`hr60play`):** Authentication (E-mail/senha), Firestore (`(default)` + `firestore.rules`), Storage (`storage.rules`) e Hosting (`https://hr60play.web.app`) estão ativos no projeto `hr60play`.

Para testar localmente no PC:

```bash
npm run hr60play   # abre servidor estático em http://localhost:4173
```

**Limites honestos no navegador do celular:**
- **Sem sensor de clima no aparelho:** celulares comuns não possuem sensor de temperatura/umidade do ar — usamos Open-Meteo via GPS ou entrada manual; sem dados, o campo fica `null` (`"não informado"`).
- **O que não é medido no celular:** o HR60Play não mede suor, temperatura corporal nem batimento direto sem sensor próprio.
- **HTTPS obrigatório em celulares reais:** navegadores móveis exigem contexto seguro (**HTTPS**, ex.: GitHub Pages ou túnel HTTPS) para liberar câmera (`getUserMedia`), GPS e sensores de movimento (`DeviceMotionEvent.requestPermission()` no iOS).
- **GPS em ambiente fechado e formato de vídeo:** em treinos indoor (esteira/remo/bike), o GPS pode não ter sinal (`null`), e o `MediaRecorder` varia entre `.mp4` (Safari/iOS) e `.webm` (Chrome/Android) — ambos suportados no upload do HR60.

**Só com liberação médica:** todo exercício aqui precisa de validação de um profissional médico — ver o aviso no ecrã de exercício e no FAQ.

## Requisitos

- Node.js 20 LTS (ou superior)
- `ffmpeg` e `ffprobe` no `PATH` (recomendado para o upload de vídeo em qualquer formato/rotação; ex.: `winget install Gyan.FFmpeg` no Windows, `brew install ffmpeg` no macOS, `apt install ffmpeg` no Linux)
- Uma chave de API SmartSpectra (ver abaixo) — **não é precisa para testar em modo SIMULAÇÃO**
- Webcam (só para o modo ao vivo)

## Instalação

```bash
git clone https://github.com/eduardocfarias/recuperacao-em-1-minuto.git
cd recuperacao-em-1-minuto
npm install
```

Isto descarrega o SDK `@smartspectra/node-sdk` e os runtimes nativos (algumas centenas de MB, é normal).

## Obter a chave da API

1. Crie conta em <https://physiology.presagetech.com>
2. Código do desafio (2 meses grátis de SmartSpectra Premium, resgatar até **2027-01-04**): `PRESAGEDEV26`
3. Copie o ficheiro de exemplo e preencha a chave:

```bash
cp .env.example .env
# editar .env: SMARTSPECTRA_API_KEY=...
```

A chave vive no `.env`, é lida pelo processo principal e **nunca** é embutida no código nem enviada para o repositório (`.gitignore` cobre o `.env`).

## Correr

```bash
npm start        # igual a npm run dev
```

- **Com chave no `.env`:** modo real, com a câmara.
- **Sem chave, ou com `DEMO_MODE=1` no `.env`:** modo **SIMULAÇÃO** — uma curva de pulso plausível (sobe no exercício, cai na recuperação) para testar o fluxo completo e gravar o vídeo de demonstração. A interface mostra sempre o selo `SIMULAÇÃO`.

Não há botão de alternância na interface: o modo é decidido pelo `.env`, para a demonstração ser inequívoca. Para gravar o vídeo de demonstração, deixe `DEMO_MODE=1`.

## Teste de fumo (sem janela, sem chave, sem câmara)

```bash
npm run smoke
```

Verifica a curva simulada, a sintaxe dos ficheiros, os scripts e a geração do bundle do renderer.

## Consentimento e tratamento de dados (para a submissão DEV)

- **O que é recolhido:** imagens da webcam (modo ao vivo) ou do vídeo gravado que o utilizador escolhe subir (modo upload), processadas localmente pelo SDK SmartSpectra para extrair pulso, traço arterial e HRV. Nenhum vídeo ou imagem é gravado, enviado ou guardado. O vídeo subido fica apenas neste computador como URL local temporária e é descartado ao sair do ecrã.
- **Armazenamento apenas local:** o perfil escolhido (`recuperacao:perfil`) e o resumo dos testes reais concluídos (`recuperacao:historico`: pico, pulso aos 60 s, queda, respiração quando medida, RPE, sintomas, texto opcional "como você se sentiu", temperatura/umidade e resumo do HR60Play, para o gráfico de evolução e lista local) ficam guardados exclusivamente no `localStorage` deste computador — nunca são enviados a servidores externos e podem ser apagados a qualquer momento pelo botão **Limpar histórico**. No **HR60Play**, a consulta opcional de clima envia apenas latitude/longitude arredondadas para `api.open-meteo.com` quando o usuário inicia o treino ou solicita atualização via GPS.
- **Consentimento:** a câmara ou a análise de vídeo só começam depois de o utilizador aceitar explicitamente no ecrã de consentimento. Pode parar a qualquer momento.
- **Finalidade:** apenas mostrar a recuperação da frequência cardíaca como informação educativa.
- **O que NÃO faz:** não diagnostica, não trata, não decide sobre saúde, não monitoriza ninguém sem consentimento.
- **Segurança:** o resultado deve ser interpretado com um cardiologista; nunca alterar nem parar medicação por conta própria.

## Próximos passos (após o desafio)

1. **Importar o treino do relógio** (Garmin, Coros, Amazfit/Zepp) e comparar o pulso do relógio com o da câmara.
2. **Ligar o relógio ao vivo**, com autorização do utilizador, uma ligação por marca.
3. **Comparar câmara e relógio** lado a lado.
4. **Histórico e evolução** das medições.
5. **Resumo para o cardiologista** (Medicina 3.0).
6. **Versão na web** — o app a correr no navegador, sem instalar nada, hospedado gratuitamente (GitHub Pages, Netlify ou Vercel), adaptado ao SDK de navegador da Presage, com a chave da API protegida por um servidor, nunca exposta no navegador. Isto é depois do desafio — a versão de computador continua a ser a principal para a submissão.

## Guided Voice Narration (60s Recovery — Offline & Multi-language)

During the 60-second recovery phase (in both **HR60** desktop and **HR60Play** mobile web), `speechGuide` (`src/speech-guide.js` / `hr60play/speech-guide.js`) uses the device's native `window.speechSynthesis` (100% offline, zero network/paid TTS calls) to speak prompts at **0 s** (`holdStill`), **30 s**, **10 s**, and **60 s** (`done`) while showing the same text in a high-contrast banner on screen (`#voice-banner` / `#hp-voice-banner`) with an optional repeat button.

- **Supported BCP-47 locales & rates:** `pt` → `pt-BR` (`0.9`), `en` → `en-US` (`0.9`), `es` → `es-ES` (`0.9`), `zh` → `zh-CN` (`0.8`), with prefix fallback for regional variants (`pt-PT`, `en-GB`, `es-MX`, `zh-TW`).
- **Voice fallback cascade:** exact `lang` match → prefix match → system default voice → visual-only banner with localized `rest.voice.unavailable` notice.
- **Language-change rule during rest:** the active UI language is locked at the start of the 60 s rest until completion/abort so a breathless user is not confused mid-recovery; aborting or leaving the recovery screen calls `speechSynthesis.cancel()` immediately.

### Manual Test Checklist (9 Acceptance Criteria × 4 Languages)

Run in **HR60** (`npm start`) and **HR60Play** (`https://hr60play.web.app`), switching the header language selector for each pass (`PT`, `EN`, `ES`, `中文`):

- [ ] **pt-BR:** All 4 prompts speak in Portuguese at 0 s, 30 s, 10 s, and 0 s (±500 ms) matching the large on-screen caption.
- [ ] **en:** All 4 prompts speak in English at the 4 milestones.
- [ ] **es:** All 4 prompts speak in Spanish at the 4 milestones.
- [ ] **zh:** All 4 prompts speak in Mandarin (`zh-CN`, rate `0.8`) at the 4 milestones.
- [ ] **Clean abort:** Stopping/skipping recovery or leaving the screen halts speech immediately (`speechSynthesis.cancel()`) in any language.
- [ ] **Offline:** Works with Wi-Fi/mobile data turned off (native OS/browser voices only).
- [ ] **Missing voice fallback:** If a language voice (e.g. `zh-CN`) is not installed, the localized `rest.voice.unavailable` notice appears and the large visual captions continue normally.
- [ ] **Zero paid/network TTS:** Network tab shows zero external TTS/API calls during the 60 s rest.
- [ ] **Visual accessibility:** High-contrast caption updates synchronously with each spoken milestone in the active UI language.

## Printable Cardiologist Summary ("Folha Pronta para o Cardiologista")

Both **HR60** (on the Result/Evolution history card) and **HR60Play** (under *Meus treinos na nuvem*) include a 1-click **"Gerar resumo para consulta"** (`PrintSummary`) modal (`src/print-summary.js` / `hr60play/print-summary.js`) using native `window.print()` (Save as PDF, 100% offline, zero paid libraries or server calls).

- **Repeating header & A4 print CSS:** `@page { size: A4; margin: 15mm; }`, `14pt` body, `18pt` title, `thead { display: table-header-group }` so the *"Registro pessoal de treino — não é diagnóstico médico"* disclaimer repeats on every page, and `break-inside: avoid` on table rows.
- **CJK font fallback:** `"Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "WenQuanYi Micro Hei", sans-serif` prevents "tofu" boxes when printing in Mandarin (`zh-CN`).

### Manual Test Checklist (11 Acceptance Criteria × 4 Languages)

Run across `PT`, `EN`, `ES`, and `中文` (including real A4 print preview and "Save as PDF"):

- [ ] **"Gerar resumo para consulta"** button is visible and opens the clean print sheet from history.
- [ ] **1 click → clean sheet** with zero app menus/buttons in print preview / PDF.
- [ ] **Disclaimer header** (*"Registro pessoal de treino — não é diagnóstico médico"*) appears at top and repeats at the top of every printed page.
- [ ] **7 mandatory columns** (`Data`, `Pico`, `Batimento após 1 min`, `Queda`, `Temperatura`, `Posição`, `Sintomas`) with body `>= 14pt` and title `>= 18pt`.
- [ ] **Missing values** always render as `—` (never blank or `null`).
- [ ] **Active UI language** (`pt-BR`, `en`, `es`, `zh`) formats dates and numbers by locale.
- [ ] **Mandarin printing** renders cleanly without "tofu" squares using CJK font fallbacks.
- [ ] **Offline** operation in both HR60 and HR60Play.
- [ ] **Empty history** renders the header + localized empty message (never a blank PDF).
- [ ] **Multi-page pagination** repeats the header and avoids splitting table rows.
- [ ] **Zero paid dependencies / zero server calls.**

## Prazo do desafio

Submissões até **27 de dezembro de 2026, 23h59 PST** (28 de dezembro, 04h59 BRT). Vencedores anunciados a 14 de janeiro de 2027.

## Estrutura

```
main.js                 processo principal (janela, IPC, chave do .env)
preload.js              ponte do SDK + ponte própria (contextBridge)
index.html / styles.css interface em pt/en/es/zh do HR60
src/renderer.js         lógica do fluxo, check-in, respiração e integração do SDK
src/recovery-rppg.js    fusão espectral SmartSpectra + POS/CHROM (JS puro)
src/breathing.js        validação e resumo da frequência respiratória (sem estimar)
src/session-json.js     parser/validador de sessões .json do HR60Play
src/cloud-sync.js       motor REST Firebase Auth/Firestore/Storage + watcher 5 min auto/manual (HR60 desktop)
src/demo-pulse.js       simulador de pulso e respiração (modo SIMULAÇÃO)
hr60play/               app web companheiro para celular (inclui cloud-sync.js + fila IndexedDB)
firestore.rules / storage.rules  regras fechadas por UID autenticado
firebase.json / .firebaserc      configuração Hosting + Firestore + Storage (`hr60play`)
scripts/analyze-file.js pipeline nativo ffmpeg + SmartSpectra useCustomInput()
scripts/serve-hr60play.js servidor estático local para testar o HR60Play
scripts/smoke-test.js   teste de fumo headless (HR60 + HR60Play)
```

## Licença

MIT
