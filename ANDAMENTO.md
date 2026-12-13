# Andamento — HR60 & HR60Play

Registro de atualizações entre agentes para manter o `main` sincronizado.

## 2026-12-12 — Novo projeto separado: agente do desafio Sentry (responsabilidade da Bossa)

- Eduardo decidiu entrar também no **Sentry Agent Tracing Challenge** no DEV (gratuito, prazo 2026-12-27 23:59 PST, US$ 1.000 × 3, #sentrychallenge).
- O agente é um **projeto separado** (`hr60-agent`, fora deste repositório): um companheiro de treino que lê os dados da sessão já calculados pelo HR60, busca temperatura/umidade/sensação térmica, compara a queda de recuperação com a média pessoal do Eduardo e contextualiza o resultado. Informação apenas, nunca diagnóstico.
- **Divisão de trabalho combinada com o Eduardo:** essa parte é toda da Bossa — o outro agente não mexe no projeto do Sentry. Em troca, a Bossa não altera código do HR60 nem do HR60Play por causa do agente; no máximo lê o `session.json` que o HR60Play já gera. Qualquer mudança no HR60 continua combinada entre os três, registrada aqui.
- Conta Sentry gratuita criada pelo Eduardo em 2026-12-12, projeto Node.js `hr60-agent` (team #eduardo-farias). Primeiro rastreamento real enviado na mesma noite com a sessão de 2026-12-12 18:43 (89 → 71 bpm, queda de 18 bpm) e clima real do Rio via Open-Meteo.
- Neste repositório, a Bossa só sincronizou o `DEV-POST-DRAFT.md` com o post publicado (vídeo do teste real de 2026-12-12 + prints de resultado e treinos sincronizados). Nenhum código do app foi alterado.

## 2026-12-12 — Layout mobile corrigido + visor retrato com guia oval e malha facial no HR60Play
- **Layout mobile (`hr60play/index.html`, `hr60play/styles.css`):**
  - Corrigida quebra do e-mail da conta (`eduardocfarias@gmail.com` em linha própria acima dos botões), título da gravação sem quebrar `"s"` isolado e barra de 5 etapas compacta em coluna (número + rótulo) para caber sem cortes em telas estreitas.
- **Visor retrato (3:4) + guia oval e malha facial ao vivo (`hr60play/face-guide.js`, `hr60play/cloud-sync.js`, `hr60play/app.js`):**
  - Visor da câmera alterado para formato retrato (`aspect-ratio: 3 / 4`) com `<canvas id="hp-face-overlay">` sobreposto (cantoneiras + guia oval + malha geométrica via MediaPipe `FaceLandmarker` quando disponível, com fallback automático para a guia oval estática).
  - O efeito visual fica apenas no visor (`pointer-events: none`); o `MediaRecorder` grava o `camStream` puro para não interferir na leitura do SmartSpectra SDK no HR60 desktop.

## 2026-12-11 — README atualizado para jurados do concurso
- Adicionada seção **Quick Start (English — for DEV Challenge Judges)** no topo do `README.md` com `git clone`, `npm install`, `npm run smoke`, `npm start` e os 3 modos de teste (simulação, vídeo de exemplo `videosTeste/exemplo-recuperacao-63s.mp4`/webcam e HR60Play).
- Adicionado `git clone` na seção em português e corrigidas as notas de status do Storage (já ativo com `storage.rules`) e do intervalo de sincronização (`5 min auto/manual`).

## 2026-12-11 — Sincronização 5 min (auto/manual) + notificações de erro no HR60Play
- **HR60 desktop (`src/cloud-sync.js`, `main.js`, `preload.js`, `index.html`, `styles.css`, `src/i18n.js`, `src/renderer.js`):**
  - Intervalo de verificação automática ajustado de 30 s para **5 minutos** (`DEFAULT_POLL_MS = 300_000 ms`).
  - Adicionado alternador **Sincronização automática a cada 5 minutos** (`#cloud-autosync-toggle`, persistido em `hr60-cloud-session.json`), permitindo escolher entre monitoramento automático (5 em 5 min) e somente manual via botão **"Verificar novos treinos"**, nos 4 idiomas (`pt`, `en`, `es`, `zh`).
- **HR60Play (`hr60play/cloud-sync.js`, `hr60play/index.html`, `hr60play/styles.css`, `hr60play/app.js`):**
  - Adicionada escuta global em tempo real (`subscribeMyTreinos`) para os treinos do usuário autenticado.
  - Quando a leitura falha (`status: "failed"`) ou termina (`status: "done"`), exibe banner de alerta no topo (`#hp-cloud-notify-banner`), mostra o selo **`Falhou`** + motivo exato (`errorReason`) na lista **"Meus treinos na nuvem"** e dispara notificação do navegador (`Notification API`) quando o usuário ativa **"Ativar alertas"**.

## 2026-12-11 — Fase 3: Sincronização automática HR60Play → HR60 desktop (Firebase)
### O que mudou
- **Arquitetura & Segurança (`firebase.json`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`):**
  - Criado Web App `HR60Play` (`1:152783099337:web:eb6182faafc39a744ec418`) no projeto Firebase `hr60play`.
  - Configuradas regras fechadas por dono autenticado (`request.auth != null && ownerUid == request.auth.uid` no Firestore; `request.auth.uid == uid` e limite 120 MB em `treinos/<uid>/<sessao>/` no Storage). Nenhuma chave privada ou `AIzaSy...` foi colocada no código: o app web e o desktop leem a config pública via `/__/firebase/init.json`.
- **HR60Play — Upload automático, fila offline e prévia ao vivo (`hr60play/cloud-sync.js`, `hr60play/index.html`, `hr60play/styles.css`, `hr60play/app.js`):**
  - Autenticação Firebase (E-mail/Senha) na tela inicial + lista **"Meus treinos na nuvem"**.
  - Checkbox de consentimento explícito na etapa de check-in antes de enviar vídeo com rosto e dados de saúde para a nuvem.
  - Fila offline em **IndexedDB** (`hr60play-offline-db`) guarda vídeo + JSON antes do envio e só remove após confirmação `status: "uploaded"` no Firestore; reenvia automaticamente ao reconectar (`online`) ou com backoff (`5 s → 15 s → 30 s`) e botão manual.
  - Upload para `treinos/<uid>/<YYYY-MM-DD_HH-MM-SS>/video.mp4` (ou `.webm` fallback) e `session.json` + documento `treinos/<YYYY-MM-DD_HH-MM-SS>` com barra de progresso.
  - Escuta em tempo real (`onSnapshot`) exibindo progresso (`1. Enviado → 2. Analisando → 3. Pronto`) e a prévia completa (pico, pulso aos 60 s, queda bpm/%, respiração ou `"não medido"`, resumo educativo e aviso médico), mantendo o download/compartilhamento manual funcionando. Traduzido nos 4 idiomas (`pt`, `en`, `es`, `zh`).
- **HR60 desktop — Observador 30 s e análise automática (`src/cloud-sync.js`, `main.js`, `preload.js`, `index.html`, `styles.css`, `src/i18n.js`, `src/renderer.js`):**
  - Motor REST Node (`FirebaseCloudSync`) usando `safeStorage` do Electron para cifrar o `refreshToken` localmente, verificando a cada 30 s (mais botão **"Verificar novos treinos"**) documentos com `status: "uploaded"`.
  - Baixa `video.*` e `session.json` para `<userData>/treinos/<sessao>/`, marca `processing`, roda `scripts/analyze-file.js` + portão de qualidade honesto (`evaluatePulseSamples`), grava `done` (com pulso, queda bpm/%, respiração, clima, RPE e resumo em texto simples) ou `failed` com motivo claro sem apagar os arquivos, e salva automaticamente no `localStorage` (`recuperacao:historico`, deduplicado por `sessionId`) com toast + tela **Menu → Sincronização HR60Play**.

### Deploy e limitações honestas
- **Hosting (`https://hr60play.web.app`) e `/__/firebase/init.json`:** publicados e respondendo HTTP `200`.
- **Firestore (`(default)` + `firestore.rules`):** habilitado, banco criado e regras publicadas com sucesso (`firebase deploy --only firestore:rules --project hr60play`).
- **Storage (`storage.rules`):** bucket criado no plano Blaze e regras compiladas e publicadas com sucesso (`firebase deploy --only storage --project hr60play`).
- **Authentication:** requer apenas confirmar o provedor **E-mail/senha** ativo no Console (`https://console.firebase.google.com/project/hr60play/authentication/providers`) antes do primeiro login.
- **Limitação do Electron:** usa polling REST a cada 30 s no processo principal em vez de `onSnapshot` gRPC para evitar dependências nativas extras; o HR60 desktop precisa estar aberto com chave real no `.env` (`DEMO_MODE=1` recusa publicar resultados simulados).

### Testes após as edições
- `npm run build:renderer` (`587.8 kb`) + `esbuild hr60play/cloud-sync.js` + `npm run smoke` passaram **100%** (cobrindo `src/cloud-sync.js`, regras fechadas, zero segredos no código, todas as chaves HTML/i18n nos 4 idiomas no HR60 e no HR60Play, e `boot-test.js`).

## 2026-12-11 — Publicação do HR60Play no Firebase Hosting
- Criado o projeto Firebase **`hr60play`** e configurados `firebase.json` e `.firebaserc` apontando para `hr60play/`.
- **URL pública HTTPS (pronta para celular):** https://hr60play.web.app (`firebase deploy --only hosting --project hr60play`).

## 2026-12-11 — Fase 2: Ideias 2, 8 e 9 no HR60 + app companheiro HR60Play
### Parte A — Melhorias no HR60 Desktop
- **Ideia 2 — Recuperação da respiração (`src/breathing.js`, `scripts/analyze-file.js`, `main.js`, `src/demo-pulse.js`, `src/renderer.js`, `index.html`, `styles.css`, `src/i18n.js`):**
  - Habilitado `breathingMetrics` junto com `cardioMetrics` no modo ao vivo (`src/renderer.js`), no analisador nativo (`scripts/analyze-file.js`) e no fallback `<canvas>`.
  - Validação honesta em `src/breathing.js` (`stable === true` ou `confidence >= 45`, mínimo de 2 amostras e janela >= 10 s); sem leitura confiável suficiente, o resultado exibe `"não medido"` (nos 4 idiomas) em vez de estimar.
  - Exibição de respiração ao vivo durante exercício/recuperação e bloco dedicado (`pico`, `60 s`, `queda`) no `#screen-result` em `pt`, `en`, `es` e `zh`.
- **Ideias 8 e 9 — Check-in pós-teste, alerta médico e clima (`index.html`, `styles.css`, `src/renderer.js`, `src/i18n.js`, `src/session-json.js`):**
  - Adicionados na tela de resultado (e temperatura/umidade também opcionais no upload): escala de esforço percebido (**RPE 0–10**), campo curto `"Como você se sentiu"`, checklist de sintomas (`cansaço`, `falta de ar incomum`, `tontura`, `dor no peito`, `palpitação`, `nenhum`) e temperatura (`°C`) / umidade (`%`) com contexto educativo (`"o calor piora a recuperação"`).
  - Seleção de sintoma de alerta (`dor_no_peito`, `falta_de_ar`, `tontura` ou `palpitacao`) exibe imediatamente `#symptom-redflag-alert` reforçando procurar avaliação médica e **não repetir o teste sem liberação médica**.
  - Todos os registros são salvos apenas localmente no `localStorage` (`recuperacao:historico`, nunca enviados a servidores) e exibidos em `#history-log-list`.
  - Mantido o nome oficial **HR60** no título da janela (`main.js`, `index.html`), traduções (`src/i18n.js`) e `README.md`, mantendo o seletor `BR`, `US`, `ES`, `CN` (sem alterar `DEV-POST-DRAFT.md` nem `.env`).

### Parte B — HR60Play (`hr60play/`) e integração `.json`
- **Novo app web mobile sem instalação (`hr60play/index.html`, `hr60play/styles.css`, `hr60play/app.js`, `hr60play/manifest.webmanifest`):**
  - 5 etapas móveis em 4 idiomas (`pt`, `en`, `es`, `zh` com seletor `BR`, `US`, `ES`, `CN`): preparação/consentimento médico → treino ao vivo com **GPS** (Haversine `distanceKm`, `avgSpeedKmh`, `maxAltitudeM`), confirmação de **acelerômetro/giroscópio** e **Open-Meteo** sem chave → gravação guiada de **62 s** na câmera frontal (`MediaRecorder`, com opção honesta de seguir sem vídeo caso grave na câmera nativa) → check-in pós-teste (RPE, sensação, sintomas com alerta vermelho, clima com entrada manual) → exportação do `.json` (`app: "HR60Play"`, `version: 1`) + vídeo via download e Web Share API.
  - Novo script `npm run hr60play` (`scripts/serve-hr60play.js`) para servir localmente durante testes.
- **Integração no HR60 (`src/session-json.js`, `index.html`, `src/renderer.js`):**
  - Aceita arquivo `.json` opcional na tela `#screen-upload`, valida esquema `HR60Play` v1 sem fabricar campos ausentes (`null`), pré-preenche clima/RPE/sensação/sintomas e exibe `#hr60play-summary-card` no `#screen-result`. Sem `.json`, tudo funciona exatamente como antes.

### Limites honestos documentados (`ANDAMENTO.md` e `README.md`)
- O celular **não** possui sensor de temperatura/umidade do ar (usa Open-Meteo por GPS ou entrada manual; sem dados grava `null` / `"não informado"`), nem mede suor, temperatura corporal ou pulso direto sem sensor.
- Em celulares reais, câmera (`getUserMedia`), GPS e sensores (`DeviceMotionEvent.requestPermission()` no iOS) exigem **HTTPS** (ex.: GitHub Pages ou túnel HTTPS). Em treinos indoor sem sinal GPS, distância/velocidade/altitude ficam `null`. O formato gravado pelo navegador varia entre `.mp4` (Safari) e `.webm` (Chrome).

### Testes executados após as edições
- **`npm run build:renderer` + `npm run smoke`:** passaram **todos os checks** (respiração, simulador, parser JSON HR60Play, sintomas de alerta, sintaxe de todos os módulos JS/HR60Play, completude de todas as chaves i18n em `pt`/`en`/`es`/`zh` tanto no HR60 quanto no HR60Play, e `scripts/boot-test.js`).
- **Validação ao vivo com SmartSpectra SDK (`scripts/analyze-file.js videosTeste/exemplo-recuperacao-63s.mp4 0 62`):**
  - **Pulso:** `136 → 115 bpm` (`meanRidgeConf = 0,243`, `maxLateRise = 0`, `okRatio = 0,889`, `tracePts = 1824`, `ssReliable = 41`) — zero regressão.
  - **Respiração:** `22,5 → 23,5 resp/min` (`drop = −1`, `sampleCount = 24`, `spanSec = 29`) sem falhas de enquadramento.
  - **Nota:** teste interativo do `hr60play/` em aparelho celular físico por HTTPS fica pronto para o Eduardo validar em campo (câmera/GPS/Web Share variam conforme navegador do aparelho).

## 2026-12-11 — Tela de upload "Clássico Moderno" com vídeo e progresso ao vivo
- **Layout (`index.html`, `styles.css`, `src/i18n.js`):** aplicada a moldura `.consent-hero.upload-hero` com a arte lateral `assets/hero-runner.jpg`, subtítulo `upload.subtitle` nos 4 idiomas, caixa de pulso em destaque rosado (`#fef2f2`) com coração pulsante (`@keyframes pulseBeat`) e controles deslizantes em vermelho (`#dc2626`).
- **Feedback dinâmico durante a análise (`src/renderer.js`):** ao iniciar a análise nativa, a pré-visualização do vídeo reproduz o trecho `[Início → Fim]` em sincronia (1x, mudo) e o selo `#upload-live-badge` exibe o contador ao vivo (`A analisar… X s / Y s`) desde o segundo 0 antes mesmo do primeiro BPM estabilizar.

## 2026-12-11 — Tradução completa do seletor de arquivo e hints do SDK (`pt`/`en`/`es`/`zh`)
- **Seletor de arquivo traduzível (`index.html`, `styles.css`, `src/renderer.js`, `src/i18n.js`):** substituído o texto nativo fixo do SO no `<input type="file">` pelo botão `#btn-upload-pick` (`upload.pickBtn`) e rótulo `#upload-file-name` (`upload.noFile`), traduzindo corretamente em `pt`, `en`, `es` e `zh`.
- **Mensagens do SmartSpectra SDK (`src/i18n.js`, `scripts/analyze-file.js`, `src/renderer.js`):** adicionada função `translateSdkHint(code, rawHint)` com traduções para todos os `ValidationCode` (`0..17`, incluindo `"Hold still and record."`), aplicada tanto no upload quanto na webcam ao vivo.

## 2026-12-11 — Vídeos demonstrativos lado a lado (Aparelho + Celular) com HUD instrutivo
- **Vídeos editados (`midia/remo.mp4`, `midia/Esteira.mp4`, `midia/bike.mp4`):**
  - Sincronizados e compostos lado a lado os vídeos da vista geral do aparelho com os vídeos gravados pelo celular (`RemoCel`, `esteiraCel`, `bikeCel`), permitindo ver simultaneamente o posicionamento no aparelho e o enquadramento do rosto na câmera frontal.
  - Adicionado HUD animado (FASE 1 · Esforço moderado a forte → transição `PAREI · INÍCIO DA RECUPERAÇÃO` no segundo exato de parada → FASE 2 · Recuperação 60 s regressiva), dicas de posicionamento/iluminação e barra de progresso bifásica na base.
  - Otimizados para H.264 `+faststart` (~15–25 MB cada) para reprodução instantânea na app e compatibilidade com o limite do GitHub.
- **Tela `#screen-activities` (`index.html`, `styles.css`, `src/i18n.js`):**
  - Removidos os roteiros textuais antigos (`Como fazer` / `O que mostrar no vídeo` / `Roteiro 55–60 s`) e substituídos pela grade visual `.activities-grid` com os 3 vídeos reais em destaque (`640×480` com rolagem vertical) e legendas atualizadas nos 4 idiomas (`pt`, `en`, `es`, `zh`).

## 2026-12-11 — Calibração de precisão real (SmartSpectra SDK + fusão espectral HRR60) validada contra Garmin
### Diagnóstico e descobertas em vídeos reais
- **Ground truth Garmin (`activity 25357920798`):** na gravação `VID_20261210_204906.mp4` (Esteira 1), o pulso real do Eduardo no Garmin caiu de **163–164 bpm → 117 bpm** (`−46 bpm`) nos 60 s finais.
- **Causa 1 — Quantização do timer Windows (`setInterval(33)`):** no Windows, `setInterval(..., 33)` dispara a cada ~46,9 ms (~21,3 fps reais em vez de 30,00 fps). Corrigido em `scripts/analyze-file.js` com loop compensado por `process.hrtime.bigint()` a exatos **30,00 fps** e timestamps Unix epoch em microssegundos.
- **Causa 2 — Travamento sub-harmónico (`f/2`) e keyframes H.264 de 1,00 s (`60 bpm`):** vídeos MP4 de celular gravam I-frames a cada 1,00 s (`60 bpm`) e, logo após esforço forte (135–165 bpm), o rastreador de pulso em repouso do SDK frequentemente trava em `f/2` (60–80 bpm) até o pulso cair abaixo de ~110 bpm — mesmo quando o `arterialPressureTrace` do próprio SDK já contém a crista real de recuperação.
- **Causa 3 — Trava de queda muito baixa para atletas:** a trava anterior (`drop > 45 bpm` / `> 40%`) rejeitaria a própria recuperação real do Eduardo (`−46 bpm`). Ajustada em `src/renderer.js` para `last < 45 || drop > 65 || dropPct > 0.48`.

### O que mudou
- **Novo módulo `src/recovery-rppg.js` (JS puro, zero dependências externas):**
  - Extrai sinal cromático facial inclusivo (Fitzpatrick I–VI, rejeitando brilho especular de suor/luz direta) + energia de movimento nos mesmos quadros RGBA enviados ao SmartSpectra SDK.
  - Recorta automaticamente segundos iniciais ainda em desaceleração pós-esforço e os últimos 1–3 s quando a pessoa estica o braço para encerrar a gravação no celular.
  - Funde o `arterialPressureTrace` (30 Hz) e âncoras de alta confiança (`conf >= 65%`, alinhadas ao centro da janela `t - 5 s`, sem multiplicação em cadeia e protegidas contra sub-harmónicos `f/2`) do SmartSpectra com POS + CHROM via rastreador Viterbi simétrico (zero viés de queda — pulso plano 148 bpm mantém `drop = 0` no smoke test).
  - Portão duplo honesto: exige validação facial real do SmartSpectra (`okRatio >= 0.35`, `tracePts >= 250` ou `ssReliable >= 3`) + relação sinal-ruído espectral (`meanRidgeConf >= 0.20`) + consistência fisiológica (`maxLateRise <= 18 bpm`).
- **Pipeline de upload (`scripts/analyze-file.js`, `main.js`, `src/renderer.js`):** ritmo exato 30,00 fps via `hrtime`, progresso em tempo real, remoção de `Buffer.concat` por chunk e integração da fusão espectral também no modo **webcam ao vivo** (filtrando leituras `conf < 40` em `startRealSdk()`).
- **Transparência de privacidade (`index.html`, `src/i18n.js`, `README.md`, `DEV-POST-DRAFT.md`):** atualizados os textos de consentimento nos 4 idiomas (`pt`, `en`, `es`, `zh`) e a documentação para refletir com exatidão que nenhuma imagem/vídeo é gravado ou enviado e apenas o resumo numérico local (`recuperacao:historico`) fica no `localStorage` com botão **Limpar histórico**; removidas menções obsoletas a "Meu contexto".
- **`.gitignore`:** adicionado `*.zip` (evitando subir `sss.zip` de 221 MB) e removida pasta vazia `videosTeste/novos/`.

### Validação ao vivo ponta a ponta (`scripts/analyze-file.js` + SmartSpectra SDK real)
- **Esteira 1 (`VID_20261210_204906.mp4`, `60..132s`):** **`155 → 117 bpm` (`−38 bpm`, `−24,5%`)**, `okRatio = 79,8%` — **0,0 bpm de erro aos 60 s** vs Garmin (`163 → 117 bpm`) e **0,0 bpm de variação** em execução repetida (`155 → 117` nas duas rodadas).
- **Esteira 2 (`VID_20261210_224024.mp4`, `60..125s`):** **`140 → 94 bpm` (`−46 bpm`, `−32,9%`)**, `okRatio = 91,7%`, `maxLateRise = 2`.
- **Remo indoor (`VID_20261210_224404.mp4`, `60..122s`):** **`136 → 115 bpm` (`−21 bpm`, `−15,4%`)**, `okRatio = 88,5%`, `maxLateRise = 0`.
- **Bike indoor (`VID_20261210_224834.mp4`, `60..125s`):** recusado honestamente (`low-snr`, `conf = 0,172`) devido a brilho especular de suor + flicker de 63 bpm medido diretamente na parede de fundo.
- **Testes automatizados (`scripts/smoke-test.js`):** adicionados testes de honestidade espectral (pulso constante 148 bpm com artefato 1 Hz → `drop = 0`; rampa 162→117 bpm → rastreia queda real) e syntax check de `src/recovery-rppg.js`.

## 2026-12-10 — Melhorias de UX/UI e navegação (commit `a6976e0` / integrado em `feca5e2`)

### O que mudou
- **Menu expansível lateral (drawer):** botão `☰ Menu` + indicador da seção atual na barra superior fixa, com abertura/fechamento, backdrop, tecla `Esc` e destaque do item ativo.
- **Telas focadas:** `#screen-faq`, `#screen-activities` e `#screen-roadmap` passaram a abrir como telas dedicadas a partir do menu (ou do link de FAQ no consentimento), com botão `← Voltar ao teste` que retorna exatamente à etapa ativa do fluxo.
- **Painel ao vivo em 2 colunas:** na tela de exercício, pulso (BPM), HRV, pré-visualização da câmera, gráfico ao vivo, cronômetro e botão de parar ficaram lado a lado acima da dobra (`.live-dashboard`).
- **Acordeões expansíveis (`<details class="info-accordion">`):** orientações extensas (aquecimento, escala de esforço 0–10, estimativa de FC e checklist de gravação no upload) foram organizadas em acordeões com ícones `+`/`−`.
- **Destaque no resultado:** cartão de *Queda no 1.º minuto* destacado visualmente.
- **Idiomas:** chaves `nav.*` e `upload.checklistTitle` adicionadas nos 4 idiomas (`pt`, `en`, `es`, `zh`), mantendo siglas `BR/US/ES/CN`.

### Arquivos alterados
- `index.html`
- `styles.css`
- `src/renderer.js`
- `src/i18n.js`
- `dist/renderer.bundle.js` (recompilado via `esbuild`)

### Testes
- `npm run build:renderer`: OK (`dist\renderer.bundle.js`, ~451.7 kb).
- `npm run smoke` (inclui `scripts/boot-test.js`): **PASS** em todas as verificações (perfis, cálculo de queda em %, chaves i18n nos 4 idiomas, elementos HTML de upload/CSP, curva simulada, sintaxe Node e boot sem IPC).

### O que falta (próximos passos)
1. Testar a câmera real no PC do Eduardo (`DEMO_MODE=0` no `.env`, `npm start`) e validar pulso/HRV reais com `@smartspectra/node-sdk`.
2. Gravar os vídeos de demonstração (GoPro + celular nos 60 s de recuperação + upload no app com OBS para remo, esteira e bike).
3. Revisar e publicar o post no DEV (`DEV-POST-DRAFT.md`, tag `#presagechallenge`) até 27/12/2026 23:59 PST (28/12 04:59 BRT).

## 2026-12-10 — Marcadores de início e fim da recuperação no upload de vídeo
- **Upload (`#screen-upload`):** marcadores ajustados para **Início da recuperação** (`#upload-start-range`) e **Fim da recuperação** (`#upload-cut-range`), validando que o intervalo selecionado (`fim - início`) tenha pelo menos 60 s. Ao marcar o início da recuperação, o fim é ajustado automaticamente para `+60 s` (até o fim do vídeo). Painel ao lado do vídeo mostra janela de recuperação, intervalo `Início → Fim`, total analisado e total cortado fora.
- **Análise (`src/renderer.js`):** o vídeo agora é analisado desde o início do treino até 60 s após o fim do treino, permitindo que o SDK estabilize durante o esforço para capturar o pico real e depois acompanhe os 60 s de recuperação.
- **Idiomas:** chaves `upload.startLabel`, `upload.btnMarkStart`, `upload.statusExercise`, `upload.statusRecovery` adicionadas nos 4 idiomas (`pt`, `en`, `es`, `zh`).
- **Ajuda `?` no upload:** instruções de gravação, aviso médico, aquecimento e checklist movidos para o painel `#upload-help-panel` aberto pelo botão `?` (`#btn-upload-help`) ao lado do título, deixando o seletor de vídeo, marcadores e botão de análise logo no topo sem scroll.
- **Preload / Modo real (`main.js` e `src/renderer.js`):** alterado `sandbox: false` no `BrowserWindow` (mantendo `contextIsolation: true`) porque `@smartspectra/node-sdk/preload` requer acesso a `node_modules` e `process.env`; erros no upload agora aparecem inline abaixo do botão Analisar (`showUploadError`).
- **Upload em modo real (`src/renderer.js`):** substituído `<video>.captureStream()` por `<canvas>.captureStream(30)` (após `seeked` + `play()`), reduzindo o canvas para no máximo `640 px` (evita queda de FPS em vídeos 1080p/4K de celular), usando `requestAnimationFrame` + fallback `33 ms`, e parando a análise ao receber erro do SDK.
- **Upload nativo com `ffmpeg` + `useCustomInput()/sendFrame()` (`main.js`, `preload.js`, `scripts/analyze-file.js`, `src/renderer.js`):** substituído `useFile()` (que retorna `SmartSpectra input is unavailable` no binário Windows do SDK) por `ffprobe` + `ffmpeg` decodificando o trecho `Início → Fim` para RGBA (`<= 640px`, `30 fps`) e enviando via `useCustomInput()` + `sendFrame()`, sem ficheiro temporário, com fallback automático para `canvas.captureStream(30)` se `ffmpeg` não existir.
- **Correção validada com vídeo real (`videosTeste/VID_20261210_204906.mp4`, `69s → 132s`):**
  - Detecção automática de rotação `90°/270°` via `ffprobe` (`stream_side_data=rotation`) para não achatar vídeos verticais de celular.
  - Enquadramento automático dentro de `640×640` com margem inferior/lateral para evitar `ValidationCode 7 (Place more of the chest in view)` em close-ups de rosto.
  - Uso de `cardioMetrics` apenas (sem `breathingMetrics`) + `enableAccumulatedOutput: true` e coleta de todos os pontos de `pulseRate` dedupados por timestamp.
  - Resultado verificado em modo real: **49 amostras reais de pulso** emitidas pelo SDK SmartSpectra (pico `116 bpm`, final `65 bpm`).
- **Documentação e vídeo de exemplo (`README.md`, `.gitignore`, `videosTeste/exemplo-recuperacao-63s.mp4`):** documentado o requisito recomendado de `ffmpeg`/`ffprobe` e o fluxo completo de rotação + `pad 640×640`; adicionado vídeo de exemplo compacto de 63 s (`~3 MB`) para testes públicos no GitHub, mantendo o arquivo bruto `VID_*.mp4` (`335 MB`) fora do Git via `.gitignore`.
- **Tela de resultado (`index.html`):** removida a seção `Meu contexto` (notas e anexo de relatório médico) a pedido do Eduardo para manter o resultado limpo e focado apenas na medição e nos avisos educativos.
- **HR60 Performance Card e Evolução (`index.html`, `styles.css`, `src/renderer.js`, `src/i18n.js`):**
  - Tela de resultado transformada em **HR60 Recovery Performance Card** com barras comparativas (`Pulso máximo` vs `Pulso aos 60 s`), média pessoal e total de testes.
  - **Jornada de consistência (sem classificação clínica/competição):** 5 níveis baseados em regularidade (`01. Explorador` → `05. Jornada de excelência`), barra de progresso e conquistas desbloqueáveis.
  - **Gráfico de evolução (`#history-chart`):** histórico salvo apenas localmente (`localStorage` `recuperacao:historico`, somente medições reais, sem simulações) com botão `Limpar histórico` e aviso de condições semelhantes de teste.
  - Traduções completas nos 4 idiomas (`pt`, `en`, `es`, `zh`).
- **Trava de qualidade e consistência (`scripts/analyze-file.js`, `src/renderer.js`, `src/i18n.js`):**
  - Removido o fallback silencioso para amostras com `conf < 40` (`stable: false`).
  - Corrigido o bug que descartava `res.samples` quando tinha menos pontos que `uploadSamples` não filtrados.
  - Adicionada verificação de consistência (`isSignalConsistent`, mediana dos 3 últimos pontos confiáveis e trava para quedas irreais `> 45 bpm` / `> 40%` ou pulso final `< 48 bpm`): se houver oscilação forte ou leitura instável, o app recusa exibir o resultado e pede para refazer o teste (`upload.errUnstable`), sem gravar no histórico.
- **Selo de modo no topo (`styles.css`, `src/renderer.js`):** `#mode-badge` agora só é exibido quando o app está em modo de teste/simulação (`DEMO_MODE=1`); em modo real, fica oculto para manter o cabeçalho limpo.
- **Tela inicial com botão `?` (`index.html`, `styles.css`, `src/renderer.js`, `src/i18n.js`):** cartões de privacidade/regras movidos para o painel `#consent-help-panel` aberto pelo botão `?` (`#btn-consent-help`), liberando toda a largura da tela inicial para perfil, aceite e botões de ação.
- **Layout "Clássico Moderno" na tela inicial (`index.html`, `styles.css`, `assets/hero-runner.jpg`):** cartão hero com imagem editorial curva à direita (corredor ao amanhecer no Rio), cartões de perfil verticais (ícone acima do rótulo), aceite e botões de ação lado a lado à esquerda, mantendo o painel `?` expansível.
- **Testes:** `node --check scripts/analyze-file.js`, `npm run build:renderer` e `npm run smoke` passaram após as edições.

## 2026-12-10 — Nova seção "Sobre o desenvolvedor" no menu
- **Menu e tela (`#screen-about`):** adicionado item `Sobre o desenvolvedor` no menu expansível (`nav.about`), com a história real do Eduardo Correa Farias (`@eduardocfarias`) extraída de `Parametros_Clinicos_Eduardo_V2`:
  - Angioplastia em agosto/2021 (3 stents: ADA 95% e ACx 90%).
  - Evolução e dossiê de março/2026 (VO₂ máx 54,75 ml/kg/min / 15,64 METs, queda de −24 bpm no 1.º min, FEVE 58%, LDL 39 mg/dL, HbA1c 5,5%, 63 kg, 1,65 m).
  - Reversão de cardiopata para maratonista e preparação atual para os 10 km abaixo de 60 minutos com teto tático de 160 bpm e limite de 40 km/sem.
- **Idiomas:** traduções completas adicionadas em `pt`, `en`, `es` e `zh` em `src/i18n.js`.
- **Mídia pessoal (`midia/`):** adicionados o vídeo da Maratona do Rio 2022 (`midia/VID-20220619-WA0046.mp4`), a foto da chegada no Uphill da Serra dos Órgãos com 780 m de altimetria (`midia/imagem1.jpg`) e o comparativo lado a lado **Antes (~98 kg) e Depois (63 kg)** (`midia/antes.jpg` e `midia/depois.jpg`) no cartão 3, com legendas nos 4 idiomas.
- **Arquivos:** `index.html`, `styles.css`, `src/renderer.js`, `src/i18n.js`, `midia/`, `dist/renderer.bundle.js`.

## 2026-12-10 — Tela inicial compacta em 2 colunas (sem scroll)
- **Layout:** `#screen-consent` reorganizado em grade de 2 colunas (`.consent-grid`) e depois evoluído para o layout "Clássico Moderno" com arte editorial à direita (`assets/hero-runner.jpg`), sem scroll na janela padrão `1100×800`.
- **Altura:** banner superior limitado a `88px` (`object-fit: cover`) e espaçamentos ajustados nas telas de consentimento, upload e medição ao vivo.
- **Texto de consentimento:** atualizado nos 4 idiomas (`pt`, `en`, `es`, `zh`) para incluir explicitamente o envio de vídeo gravado (upload) além da webcam ao vivo (`consent.intro`, `consent.liLocal`, `consent.liConsent`, `consent.check`).
- **Arquivos:** `index.html`, `styles.css`, `src/i18n.js`, `dist/renderer.bundle.js`.


## 2026-12-13 — Teste rápido de "Luz e Câmera (5 s)" no HR60Play
- **Pré-checagem antes do treino (`hr60play/light-check.js`, `hr60play/index.html`, `hr60play/app.js`, `hr60play/styles.css`):**
  - Adicionado botão secundário **"Testar luz e câmera (5 s)"** (`#hp-btn-light-check`) na tela inicial `#hp-setup`, antes de iniciar o treino.
  - Durante 5 segundos (sem gravar vídeo nem salvar nada), analisa quadros em `<canvas>` oculto verificando luminosidade média, pixels estourados/reflexo especular na região central do rosto, oscilação rápida entre quadros (flicker de LED) e detecção facial pelo `FaceLandmarker` (`hr60play/face-guide.js`) quando ativo.
  - Ao terminar (ou ao fechar/refazer), para e libera imediatamente todas as trilhas da câmera (`stream.getTracks().forEach(tr => tr.stop())`), exibindo o resultado traduzido nos 4 idiomas (`pt`, `en`, `es`, `zh`) sem bloquear o treino.
- **Testes:** `npm run smoke` passou 100%, incluindo novos testes unitários de `hr60play/light-check.js`.

## 2026-12-13 — Botão de ajuda no alerta médico + Contato de confiança (HR60 e HR60Play)
- **Módulo compartilhado (`src/trusted-contact.js`, `hr60play/trusted-contact.js`):** normalização de telefone com DDD/DDI, persistência local (`localStorage`), montagem da mensagem de alerta nos 4 idiomas (`pt`, `en`, `es`, `zh`, sem diagnóstico e sem números de batimento) e geração de URL `wa.me` (celular) / `web.whatsapp.com/send` (desktop), sempre exigindo confirmação manual no WhatsApp.
- **HR60 Desktop (`index.html`, `src/renderer.js`, `src/i18n.js`):**
  - Novo item **Contato de confiança** no menu lateral e tela `#screen-trusted` para cadastrar, editar e remover o parente próximo.
  - Dentro do alerta médico `#symptom-redflag-alert`, exibe o botão **"Avisar [nome]"** (quando cadastrado) ou o convite discreto **"Cadastrar um contato de confiança para avisar com um toque"**.
- **HR60Play (`hr60play/index.html`, `hr60play/app.js`):**
  - Bloco expansível **Contato de confiança (ajuda em alerta)** (`#hp-trusted-details`) na tela inicial `#hp-setup`.
  - Dentro do alerta `#hp-redflag-alert`, exibe o botão **"Avisar [nome]"** abrindo `wa.me` ou o botão discreto para ir ao cadastro.
- **Testes:** `npm run smoke` e `firebase deploy --only hosting --project hr60play` executados após as alterações. Sem pendências.

## 2026-12-13 — Indicador de período do dia e dica de comparação no histórico (HR60 desktop)
- **Histórico local (`src/renderer.js`, `index.html`, `styles.css`, `src/i18n.js`):**
  - Adicionado `getDayPeriod(at)` que calcula localmente (sem alterar `localStorage` nem `session.json`) o período do dia a partir de `it.at`: **Manhã** (`05:00–11:59`), **Tarde** (`12:00–17:59`) e **Noite** (`18:00–04:59`).
  - Cada registro em `#history-log-list` exibe o selo `<span class="history-period-badge">` colorido por período junto à data/hora (sem inventar nada se `it.at` for inválido).
  - Quando há 2+ registros em períodos diferentes, exibe `#history-period-tip` com a dica educativa para comparar testes no mesmo período do dia, traduzida nos 4 idiomas (`pt`, `en`, `es`, `zh`).
- **Testes:** `npm run build:renderer` e `npm run smoke` executados e aprovados 100%.
