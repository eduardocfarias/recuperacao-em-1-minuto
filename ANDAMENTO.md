# Andamento — Recuperação em 1 minuto (HR60)

Registro de atualizações entre agentes para manter o `main` sincronizado.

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

## 2026-12-10 — Tela inicial compacta em 2 colunas (sem scroll)
- **Layout:** `#screen-consent` reorganizado em grade de 2 colunas (`.consent-grid`): à esquerda ficam perfil, aceite e botões de ação; à direita ficam o resumo de privacidade/não-diagnóstico e o acordeão expansível `Mais detalhes (perfil, desafio e FAQ)`.
- **Altura:** banner superior limitado a `88px` (`object-fit: cover`) e espaçamentos ajustados para caber na janela padrão (`1100×800`) sem rolagem vertical.
- **Texto de consentimento:** atualizado nos 4 idiomas (`pt`, `en`, `es`, `zh`) para incluir explicitamente o envio de vídeo gravado (upload) além da webcam ao vivo (`consent.intro`, `consent.liLocal`, `consent.liConsent`, `consent.check`).
- **Arquivos:** `index.html`, `styles.css`, `src/i18n.js`, `dist/renderer.bundle.js`.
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
