# NOTES — Recuperação em 1 minuto

Estado: scaffold funcional v0.1.0 (2026-12-10).

## O que está feito

- Fluxo completo em 4 ecrãs (pt-BR): consentimento → exercício → recuperação 60 s → resultado, com número grande de pulso, HRV (RMSSD), gráfico da curva, temporizadores e ecrã de resultado com a referência educativa (queda ≤ 12 bpm, Cleveland Clinic / NEJM, 2.400+ pessoas, 6 anos) e o aviso de segurança intacto.
- **Perfil no início (sedentário / cardiopata / atleta)**, guardado apenas em localStorage. Muda só o texto e a sugestão de ritmo do treino: os perfis sedentário e cardiopata pedem ritmo leve a moderado (começar devagar), paragem e descanso em caso de mal-estar (dor no peito, falta de ar fora do normal ou palpitações no caso do cardiopata) e treino só se o médico já o liberou. Não muda nenhum threshold nem dá conselho médico personalizado.
- **Resultado nos dois sentidos:** queda em bpm (pico − pulso aos 60 s) e em percentagem do pulso máximo (queda ÷ pico × 100), identificada como simples descrição aritmética do medido, não uma pontuação de saúde.
- **Secção opcional "Meu contexto"** no ecrã de resultado: notas em texto livre (ex.: medicamentos, o que o médico disse) e referência a um ficheiro local (relatório do médico) — guarda-se apenas o nome do ficheiro, o conteúdo nunca é lido, analisado ou enviado. Texto explícito no ecrã: a app não mede placas, não verifica medicamentos e não diagnostica; dúvidas sobre medicamentos ou placas são com o cardiologista.
- Regras do desafio em destaque no ecrã de consentimento: sem diagnóstico, sem decisão médica, apenas informação de bem-estar, consentimento explícito e dados apenas locais.
- Integração com o SDK SmartSpectra segundo a documentação oficial v3.2.0: `bindSmartSpectraIpc` no main, preload do SDK + ponte própria (`window.recuperacao.getConfig`), renderer com `SmartSpectraSDK`, `requestedMetrics: [...breathingMetrics, ...cardioMetrics]`, eventos `streamAvailable` / `metrics` / `validationStatus` / `error`, `decodeMetrics`, `pulseRate.at(-1).value` e `hrv.at(-1).rmssd`.
- Chave da API no `.env` (`SMARTSPECTRA_API_KEY`), lida pelo processo principal e entregue ao renderer só em memória via IPC. `.env.example` e `.gitignore` incluídos. Nenhum segredo commitado.
- Modo SIMULAÇÃO (`DEMO_MODE=1` ou ausência de chave): curva de pulso plausível (sobe no exercício, cai na recuperação), com selo `SIMULAÇÃO` bem visível na interface. Permite testar o fluxo completo e gravar o vídeo de demonstração sem chave nem câmara.
- `npm run smoke`: teste headless que verifica a curva simulada, a sintaxe, os scripts e o bundle do renderer.
- README.md em pt-BR com setup, secção de consentimento e tratamento de dados para a submissão DEV.

## Divergência encontrada (documentada, não inventada)

- A documentação oficial lida a 2026-12-10 refere o SDK **v3.2.0**, mas essa versão **não existe no registo npm** (a mais antiga publicada é a 3.3.0; a estável atual é a 3.5.0). O scaffold usa `@smartspectra/node-sdk@^3.5.0` e Electron ^36. A superfície de API usada (main / preload / renderer) é a documentada para a v3.2.0; confirmar no teste com câmara real que os eventos e os campos de métricas se mantêm na 3.5.0.
- O clone do repositório oficial de exemplo (`electron-quickstart`) foi interrompido por uma verificação de segurança do ambiente; o scaffold foi escrito do zero a partir da documentação oficial, sem copiar ficheiros do repositório.

## O que NÃO foi testado (sem chave real nem câmara neste VM)

- Leitura real de pulso/HRV pela webcam.
- `decodeMetrics` com um buffer real (usa-se `@smartspectra/node-sdk/messages`, o subpath feito para bundlers).
- Comportamento com chave sem cardio ativado (o SDK pode recusar métricas de cardio; nesse caso o erro aparece na linha de estado).

## Verificado neste VM (2026-12-10)

- `npm install` OK; `npm run smoke` passa em todas as verificações (curva simulada, perfis, percentagem, sintaxe, bundle do renderer de ~337 KB).
- A janela Electron abre e fecha com saída limpa em modo SIMULAÇÃO: `SMOKE_WINDOW=1 xvfb-run -a npx electron . --no-sandbox --disable-gpu` → exit 0. (Os erros de dbus/GPU no log são ruído do VM sem ambiente gráfico real.)
- Correção do bundle: o entry point `@smartspectra/node-sdk` (main) puxa koffi/FFI e não pode ser empacotado para o browser; o renderer importa agora só de `@smartspectra/node-sdk/renderer` (que re-exporta as constantes) e de `@smartspectra/node-sdk/messages` (decodeMetrics) — ambos feitos para bundlers, segundo os comentários do próprio pacote.

## Próximos passos

1. Eduardo obtém a chave em https://physiology.presagetech.com (resgatar `PRESAGEDEV26` até 2027-01-04) e põe-na no `.env` com `DEMO_MODE=0`.
2. Teste com câmara real no PC: consentimento → exercício → recuperação → resultado; confirmar que o pulso ao vivo aparece e que a queda é calculada.
3. Gravar o vídeo de demonstração (pode ser em modo SIMULAÇÃO para o rascunho, mas a submissão deve mostrar o modo real).
4. Publicar o repositório público (GitHub) com instruções de setup.
5. Escrever o post na DEV com o template do desafio e a tag `#presagechallenge`.
6. Submeter até 2026-12-27 23:59 PST (2026-12-28 04:59 BRT).
