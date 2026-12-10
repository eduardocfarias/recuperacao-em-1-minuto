# Resumo para o outro agente — Projeto HR60 / Recuperação em 1 minuto

## Quem está por trás

Eduardo Farias (eduardocfarias@gmail.com, @eduardocfarias) está construindo este app com a ajuda do seu assistente pessoal, Bossa (Muse). Bossa está ajudando Eduardo em tudo: código, textos, GitHub, submissão do desafio e vídeos.

## O projeto

App de desktop (Electron) "Recuperação em 1 minuto" (marca HR60 — Heart Rate Recovery) para o DEV Presage SmartSpectra SDK Challenge — Round Two.

A webcam (ou um vídeo gravado no celular) mede o pulso durante 2 minutos de treino moderado a forte (remo indoor, esteira ou bike indoor) e por 60 segundos depois de parar. O app mostra o pulso máximo, o pulso aos 60 s e a queda em bpm e em %.

Repositório público: https://github.com/eduardocfarias/recuperacao-em-1-minuto

## Regras que não mudam

- Apenas informação/educação. Nunca diagnóstico, nunca decisão médica.
- Todo exercício só com liberação de um profissional médico.
- Aquecimento leve de 3 a 5 minutos antes do esforço forte. Zona 2 não serve para o teste (leve demais). Panturrilha foi retirada do app (leve demais).
- Escalas no app: percepção de esforço 0–10 (alvo 5–7) e batimentos (máximo estimado = 220 menos a idade; vigoroso 77–95%).
- A chave da API SmartSpectra vive só no `.env` (nunca no repo, nunca em chat, nunca em commit).
- App em 4 idiomas (pt-BR, inglês, espanhol, mandarim), seletor com apenas as siglas BR/US/ES/CN (bandeiras não renderizam no Windows).
- Topo com a faixa HR60 em toda a largura (assets/hr60-banner.png).

## O que já está pronto (commitado e no GitHub, branch main)

- Fluxo completo: consentimento → treino → recuperação 60 s → resultado, ao vivo pela webcam e por upload de vídeo gravado (com corte no fim do treino).
- FAQ com embasamento científico: FDA 510(k) K254169, validação Presage, estudos de tom de pele/Fitzpatrick, Medicina 3.0.
- Roadmap pós-desafio: relógios (Garmin, Coros, Amazfit), histórico, resumo para o cardiologista e versão web gratuita.
- Exemplos de atividades (remo, esteira, bike) com roteiros de vídeo de 55–60 s.
- Correção de boot no Windows (botões ligam antes da config; fallback para simulação).
- Rascunho do post do DEV em `DEV-POST-DRAFT.md` (em inglês, tag #presagechallenge).

## O que falta

1. Testar a câmera de verdade no PC do Eduardo (modo real, DEMO_MODE=0).
2. Gravar o vídeo de demonstração: GoPro filma o treino; o celular, parado, grava só os 60 s de recuperação com o rosto enquadrado; em casa, subir o vídeo do celular no app e gravar a tela com OBS; juntar tudo em 3 vídeos (remo, esteira, bike).
3. Publicar o post no DEV com o vídeo, o link do GitHub e a seção de consentimento/dados.
4. Prazo do desafio: 27 dez 2026 23:59 PST (28 dez 04:59 BRT). Vencedores: 14 jan 2027. Prêmio: 10 × US$ 300 (categoria bem-estar: 3 vagas).

## Como coordenar

- Trabalhar sempre a partir do `main` do GitHub, com commit e push, para não conflitar com o trabalho do Bossa.
- Não pedir senhas ou chaves ao Eduardo em chat; a chave da API já está no `.env` dele.
- Perguntar ao Eduardo antes de mudar qualquer decisão já tomada acima.
- **Atualizações por escrito:** o outro agente também passa informações por escrito para o Bossa, para ele ficar atualizado de tudo. A cada trabalho, registrar num arquivo `ANDAMENTO.md` no repositório (ou mandar pelo Eduardo aqui no chat): o que mudou, em quais arquivos, se o teste passou, e o que ficou faltando. O Bossa lê antes de mexer e continua de onde o outro agente parou, sem refazer nada.
