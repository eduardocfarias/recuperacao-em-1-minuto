# Recuperação em 1 minuto

App de desktop (Electron) para o **DEV Presage SmartSpectra SDK Challenge — Round Two**.

A webcam lê o seu pulso durante um treino moderado a forte (por exemplo, 2 minutos de remo, esteira ou bike indoor) e continua a medir durante 60 segundos depois de parar. No fim, a app mostra a queda da frequência cardíaca no 1.º minuto, ao lado da referência educativa do episódio Memento Mori sobre recuperação cardíaca.

> **Apenas informação/educação.** Isto não é um diagnóstico nem aconselhamento médico. Interprete o resultado com o seu cardiologista e nunca altere nem pare medicação por conta própria.

## Como foi construído

Este app foi construído por **duas IAs e uma pessoa**: Eduardo Farias, com a ajuda dos assistentes de IA Bossa (Muse) e um segundo agente de IA.

O conhecimento por trás dele não veio das IAs — veio da experiência vivida do Eduardo, que sofreu um infarto, tem 3 stents e hoje corre maratonas. Foi esse conhecimento, adquirido muito antes das IAs, que deu origem à ferramenta: uma forma de nos monitorizarmos com o que temos mais próximo — a câmara do computador ou do celular que já carregamos connosco.

As IAs foram as ferramentas. A ideia, a história e o teste real são humanos.

## O que faz

1. **Consentimento** — explica o uso da câmara, o processamento local, a ausência de gravação/armazenamento e a ausência de diagnóstico. A câmara só liga depois de aceitar. Aqui escolhe-se também o **perfil** (sedentário / cardiopata / atleta), guardado apenas neste computador: muda só o texto e a sugestão de ritmo do exercício — nunca thresholds nem conselhos médicos personalizados.
2. **Exercício** — pulso ao vivo (número grande), HRV (RMSSD), gráfico da curva e temporizador, durante o treino moderado a forte.
3. **Recuperação** — contagem decrescente de 60 segundos, com o pulso a continuar a ser medido.
4. **Resultado (HR60 Recovery Performance Card)** — pulso máximo, pulso aos 60 s e queda no 1.º minuto **em bpm e em % do pulso máximo** (queda ÷ pico × 100, apenas a descrição aritmética do que foi medido, não uma pontuação de saúde), barras comparativas, jornada de consistência (sem classificação clínica nem competição), gráfico de evolução local (`localStorage`, apenas testes reais, com botão **Limpar histórico**), referência do estudo (queda ≤ 12 bpm associada ao dobro do risco de morte) e aviso de segurança.
5. **Subir vídeo gravado** — alternativa ao modo ao vivo, para quem treina sem computador por perto (ver secção abaixo).

## Subir vídeo gravado

Grave o treino no celular (remo, esteira ou bike indoor) e analise-o depois no PC:

1. **Grave:** filme o seu rosto durante o esforço moderado a forte e continue a filmar por 1 minuto parado, de frente para a câmera, depois de parar. O vídeo precisa de ter pelo menos 60 segundos de recuperação.
2. **Aceite o consentimento** no ecrã inicial e escolha **"Aceito — subir vídeo gravado"**.
3. **Escolha o vídeo** (mp4, mov, webm, mkv — ou use o vídeo de exemplo incluído em `videosTeste/exemplo-recuperacao-63s.mp4`, marcando `00:00 → 01:02`).
4. **Marque a janela de recuperação:** defina **Início da recuperação** (quando parou o esforço) e **Fim da recuperação** (pelo menos 60 s depois).
5. **Analise:** toque em **"Analisar recuperação selecionada"**. O app extrai o trecho selecionado e mede o pulso com o SmartSpectra SDK, mostrando o resultado (pico, pulso aos 60 s, queda em bpm e em %).

**Como funciona por dentro:** quando `ffmpeg` e `ffprobe` estão disponíveis no sistema, o processo principal (`scripts/analyze-file.js`) detecta automaticamente a rotação do celular (`90°`/`270°`), enquadra o vídeo em `640×640` com margem (evitando erros de enquadramento em close-ups e no remo indoor) e envia quadros RGBA em ritmo exato de **30,00 fps** via `process.hrtime.bigint()` com timestamps Unix epoch em microssegundos diretamente ao SmartSpectra SDK (`useCustomInput()` + `sendFrame()`, `cardioMetrics`), suportando `.mp4`, `.mov` (H.264/HEVC), `.webm` e `.mkv`. Em seguida, `src/recovery-rppg.js` combina o `arterialPressureTrace` e as âncoras confiáveis de `pulseRate` do SmartSpectra com extração cromática POS/CHROM (imune a flicker de iluminação e ao pulso de keyframe H.264 de 1 Hz) e rastreamento espectral simétrico consciente de sub-harmónicos (`f/2`), removendo automaticamente segundos iniciais de desaceleração e segundos finais ao tocar no celular para encerrar a gravação. Se `ffmpeg` não estiver instalado, o app usa automaticamente o fallback `<canvas>.captureStream(30)` no renderer.

**Limite honesto e trava de qualidade:** o SmartSpectra SDK precisa confirmar rosto válido no vídeo e o sinal precisa atingir relação sinal-ruído mínima e consistência fisiológica. Se o vídeo tiver reflexo especular intenso de suor/luz direta, flicker forte de lâmpada ou movimento excessivo, o app **recusa exibir um resultado** em vez de apresentar números errados. O vídeo fica só neste computador e não é enviado para lado nenhum.

**Só com liberação médica:** todo exercício aqui precisa de validação de um profissional médico — ver o aviso no ecrã de exercício e no FAQ.

## Requisitos

- Node.js 20 LTS (ou superior)
- `ffmpeg` e `ffprobe` no `PATH` (recomendado para o upload de vídeo em qualquer formato/rotação; ex.: `winget install Gyan.FFmpeg` no Windows, `brew install ffmpeg` no macOS, `apt install ffmpeg` no Linux)
- Uma chave de API SmartSpectra (ver abaixo) — **não é precisa para testar em modo SIMULAÇÃO**
- Webcam (só para o modo ao vivo)

## Instalação

```bash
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
- **Armazenamento apenas local:** o perfil escolhido (`recuperacao:perfil`) e o resumo numérico dos testes reais concluídos (`recuperacao:historico`: pico, pulso aos 60 s, queda e data, para o gráfico de evolução) ficam guardados exclusivamente no `localStorage` deste computador — nunca são enviados a servidores externos e podem ser apagados a qualquer momento pelo botão **Limpar histórico**.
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

## Prazo do desafio

Submissões até **27 de dezembro de 2026, 23h59 PST** (28 de dezembro, 04h59 BRT). Vencedores anunciados a 14 de janeiro de 2027.

## Estrutura

```
main.js                 processo principal (janela, IPC, chave do .env)
preload.js              ponte do SDK + ponte própria (contextBridge)
index.html / styles.css interface em pt-BR
src/renderer.js         lógica do fluxo, UI e integração ao vivo do SDK
src/recovery-rppg.js    fusão espectral SmartSpectra + POS/CHROM (JS puro)
src/demo-pulse.js       simulador de pulso (modo SIMULAÇÃO)
scripts/analyze-file.js pipeline nativo ffmpeg + SmartSpectra useCustomInput()
scripts/smoke-test.js   teste de fumo headless
```

## Licença

MIT
