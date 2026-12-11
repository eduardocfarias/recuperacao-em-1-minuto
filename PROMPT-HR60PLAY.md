# Prompt de construção — HR60Play + melhorias no HR60 (ideias 2, 8 e 9)

> Este arquivo é um prompt para outra IA construir as melhorias abaixo no projeto HR60.
> Leia antes de começar: `RESUMO-PARA-OUTRO-AGENTE.md` e `ANDAMENTO.md` neste mesmo repositório.
> Repositório: https://github.com/eduardocfarias/recuperacao-em-1-minuto
> Prazo do challenge: 27 de dezembro de 2026, 23:59 PST (28 de dezembro, 04:59 BRT).

## Contexto

O HR60 (nome correto; "Recuperação em 1 minuto" era o nome V0, não usar mais) é um app
desktop (Electron) que mede a recuperação da frequência cardíaca em 1 minuto com a webcam,
usando o Presage SmartSpectra SDK. Protocolo: aquecimento leve 3–5 minutos, 2 minutos de
treino moderado a vigoroso (remo indoor, esteira ou bike indoor), depois 60 segundos parado
em frente à câmera. O app mostra pico, pulso aos 60 s, queda em bpm e em %.

O app já existe e funciona. Não reescreva o app do zero. Faça as melhorias abaixo por cima
do código atual, mantendo tudo o que já existe.

## Parte A — Melhorias no HR60 (fazer primeiro)

### Ideia 2 — Recuperação da respiração junto com a do coração
- O SDK já entrega frequência respiratória. Mostrar, na tela de resultado, a respiração no
  pico do esforço e aos 60 segundos, e a queda, igual ao que já existe para o pulso.
- Não inventar número: se o SDK não entregar respiração confiável na sessão, mostrar
  "não medido" em vez de estimar.
- Traduzir em pt-BR, inglês, espanhol e mandarim (seguir o padrão de `src/i18n.js`).

### Ideia 8 — Registrar como a pessoa se sentiu
- Depois do teste, na tela de resultado, adicionar: escala de esforço percebido (0–10),
  campo "como você se sentiu" e lista de sintomas (cansaço, falta de ar, tontura, dor no
  peito, palpitação, nenhum).
- Salvar junto com o resultado no histórico local (localStorage), nunca enviar para servidor.
- Se a pessoa marcar dor no peito, falta de ar incomum, tontura ou palpitação, mostrar um
  aviso destacado para procurar avaliação médica e não repetir o teste sem liberação médica.
- Traduzir nas 4 línguas.

### Ideia 9 — Registrar temperatura e umidade
- Na tela de resultado (e nas observações do upload), permitir registrar temperatura (°C) e
  umidade (%) do ambiente, com entrada manual.
- Mostrar esses valores junto ao resultado, como contexto ("o calor piora a recuperação"),
  sem afirmar relação causal individual.
- Traduzir nas 4 línguas.

## Parte B — HR60Play (app web companheiro de gravação)

Construir um app web mobile (uma página única, funciona no navegador do celular, sem
instalação) com o nome **HR60Play**. Objetivo: acompanhar o treino no celular, captar os
dados do aparelho e, no final, gerar um arquivo de sessão para subir no HR60 junto com o
vídeo da recuperação.

### O que o HR60Play deve captar (limites honestos — respeitar)
- GPS: distância, ritmo/velocidade média e altitude, durante o treino.
- Acelerômetro e giroscópio: registro simples de movimento (para confirmar que houve treino).
- Câmera: gravar o vídeo (o mesmo vídeo de 60 s que depois vai para o HR60).
- Temperatura e umidade do ar: **o celular NÃO tem sensor disso**. Obter do serviço de
  clima pela localização do GPS (ex.: Open-Meteo, sem chave) e, se não houver internet ou
  o serviço falhar, permitir entrada manual. Nunca inventar valores: se não houver dado,
  registrar como "não informado".
- NÃO prometer: suor (o celular não mede suor), temperatura corporal, nem leitura de
  batimento pelo celular sem sensor próprio.

### Fluxo do HR60Play
1. Abrir no celular, escolher a atividade (remo, esteira, bike, outra) e tocar "Começar".
2. Durante o treino: gravar GPS e movimento; mostrar tempo decorrido e distância.
3. Ao parar o treino: avisar para posicionar o rosto na câmera e gravar os 60 segundos
   de recuperação (mesmo protocolo do HR60).
4. No final: pedir esforço percebido (0–10), como se sentiu e sintomas (igual à ideia 8),
   temperatura e umidade (do clima ou manual).
5. Gerar um arquivo de sessão `.json` + o vídeo, para baixar/compartilhar do celular e
   subir no HR60.

### Formato do arquivo de sessão (JSON)
```json
{
  "app": "HR60Play",
  "version": 1,
  "activity": "remo | esteira | bike | outra",
  "startedAt": "2026-12-20T10:00:00-03:00",
  "endedAt": "2026-12-20T10:05:00-03:00",
  "gps": { "distanceKm": 0, "avgSpeedKmh": 0, "maxAltitudeM": 0 },
  "weather": { "temperatureC": 28, "humidityPct": 65, "source": "open-meteo | manual | null" },
  "rpe": 6,
  "feeling": "texto livre curto",
  "symptoms": ["cansaco"],
  "videoFile": "nome-do-video.mp4"
}
```
- Campos ausentes devem vir como `null`, nunca inventados.

### Integração no HR60
- Na tela "Subir vídeo gravado", aceitar também o arquivo `.json` da sessão junto com o vídeo.
- Quando o JSON estiver presente, mostrar no resultado: atividade, duração, distância,
  temperatura, umidade, esforço percebido, como se sentiu e sintomas.
- Sem o JSON, o HR60 continua funcionando exatamente como hoje (nada pode quebrar).

## Regras inegociáveis
- Nada de diagnóstico, tratamento ou decisão médica. Tudo é informação/educação; a
  interpretação é com o cardiologista. Manter todos os avisos de segurança e de liberação
  médica que já existem no app.
- Nunca alterar nem parar medicação por conta própria: esse aviso continua no app.
- Não tocar no arquivo `.env` e nunca versionar chave de API ou segredo.
- Manter o seletor de idioma com apenas as siglas BR, US, ES, CN (sem bandeiras e sem
  nomes de países).
- Não editar o post do DEV nem o `DEV-POST-DRAFT.md`.
- Manter o nome HR60 em todo lugar; não reintroduzir "Recuperação em 1 minuto" como nome.

## Coordenação e entrega
- Antes de começar: `git pull` (outro agente trabalha neste mesmo repositório).
- Ao terminar cada parte, rodar `npm run smoke` — precisa passar — e registrar o que mudou,
  em quais arquivos, se os testes passaram e o que falta, no arquivo `ANDAMENTO.md`.
- Fazer commit e push para `main` com mensagens claras em português.
- Se algo não for possível (ex.: um sensor não existe no navegador), escrever a limitação
  no `ANDAMENTO.md` e no README, sem inventar dado.
- Critério de pronto: ideias 2, 8 e 9 funcionando no HR60 com smoke test passando;
  HR60Play gravando uma sessão real no celular e o HR60 importando o JSON e mostrando os
  dados no resultado.
