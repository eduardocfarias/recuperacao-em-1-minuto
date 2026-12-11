# Prompt de construção — Sincronização HR60Play → HR60 desktop (upload automático, análise e prévia)

> Este arquivo é um prompt para o agente de desenvolvimento construir a sincronização
> entre o HR60Play (web) e o HR60 desktop.
> Leia antes de começar: `RESUMO-PARA-OUTRO-AGENTE.md` e `ANDAMENTO.md` neste mesmo repositório.
> Repositório: https://github.com/eduardocfarias/recuperacao-em-1-minuto
> Prazo do challenge: 27 de dezembro de 2026, 23:59 PST (28 de dezembro, 04:59 BRT).

## Entendimento do pedido (confirmar com o Eduardo se algo divergir)

1. O HR60Play já existe e está publicado em **https://hr60play.web.app** (Firebase Hosting,
   projeto Firebase `hr60play`, pasta `hr60play/` neste repositório).
2. Hoje o HR60Play só gera os arquivos para transferência manual. O pedido é automatizar:
   ao terminar um treino, o HR60Play envia sozinho o vídeo (mp4) e o JSON da sessão para
   o servidor.
3. No servidor os arquivos ficam numa pasta determinada, `treinos/`, com uma subpasta por
   treino nomeada com data e hora.
4. O HR60 desktop fica "escutando": quando aparece um treino novo, ele baixa o mp4 e o
   JSON, processa a análise de recuperação e guarda o resultado.
5. Ao finalizar, o resultado é enviado para um e-mail e também para um local onde o
   HR60Play mostra a prévia ao cliente.

## Arquitetura (usar o Firebase do projeto `hr60play`, sem trocar de provedor)

- **Firebase Storage** para os arquivos; **Firestore** para os metadados e o resultado.
- Se Storage/Firestore ainda não estiverem habilitados no projeto `hr60play`, habilitar
  e registrar a configuração em `firebase.json` / documentação, sem expor chaves secretas.
- Não criar outro servidor nem outro provedor sem falar com o Eduardo antes.

## Parte 1 — HR60Play: upload automático ao terminar o treino

- Ao terminar a gravação (fim dos 60 segundos + check-in), o HR60Play envia
  automaticamente os dois arquivos para o Storage, sem o usuário precisar baixar nada:
  - `treinos/<YYYY-MM-DD_HH-MM-SS>/video.mp4`
  - `treinos/<YYYY-MM-DD_HH-MM-SS>/session.json`
  - A data-hora é a do fim do treino, no horário local do celular.
- Mostrar progresso do envio na tela e, se a internet falhar, tentar de novo
  automaticamente e avisar o usuário; nunca perder o treino: manter os arquivos no
  aparelho até o envio confirmar.
- Depois do envio, criar um documento no Firestore, coleção `treinos`, id igual ao nome
  da pasta (`<YYYY-MM-DD_HH-MM-SS>`), com: `status: "uploaded"`, atividade, início e fim,
  caminhos dos arquivos, temperatura, umidade, esforço percebido, como se sentiu,
  sintomas e `createdAt`.
- Antes do primeiro envio, pedir consentimento explícito para enviar o vídeo e os dados
  para o servidor (o vídeo mostra o rosto: é dado de saúde). Sem consentimento, não enviar.
- Manter funcionando o fluxo manual atual (baixar os arquivos e subir no HR60 pelo
  seletor de arquivo). O automático é um acréscimo, não uma substituição.

## Parte 2 — HR60 desktop: escutar, baixar e analisar

- No HR60 desktop, criar um "observador de treinos": ao abrir o app (e com um botão
  "Verificar novos treinos"), ele procura no Firestore documentos `treinos` com
  `status: "uploaded"`.
- Para cada treino novo, nesta ordem:
  1. Baixar `video.mp4` e `session.json` para uma pasta local (ex.: pasta de treinos do app).
  2. Marcar o documento como `status: "processing"`.
  3. Rodar a análise com o pipeline que já existe (`scripts/analyze-file.js` e o módulo
     de recuperação): medir pico, pulso aos 60 s, queda em bpm e em %, respiração,
     com o mesmo portão de qualidade honesto que já existe (sem inventar resultado quando
     o sinal é fraco).
  4. Guardar o resultado no histórico local do HR60, como se o vídeo tivesse sido
     enviado manualmente.
- Se a análise falhar (vídeo sem rosto, luz fraca, erro de rede), marcar
  `status: "failed"` com o motivo em texto claro e não apagar os arquivos.
- O observador pode ser por escuta em tempo real (Firestore `onSnapshot`) ou verificação
  a cada 30 segundos; escolher o mais simples que funcione no Electron e documentar.

## Parte 3 — Resultado: e-mail + prévia no HR60Play

- Ao concluir a análise, escrever o resultado no documento do treino no Firestore:
  `status: "done"`, pico, pulso aos 60 s, queda em bpm e em %, respiração, esforço
  percebido, temperatura, umidade, data/hora da análise e um resumo em texto simples.
- **E-mail:** enviar o resultado para o e-mail do usuário (padrão: o e-mail configurado
  no HR60; se não houver, `eduardocfarias@gmail.com`, com o endereço editável nas
  configurações). Jeito preferido: Cloud Function do Firebase disparada quando o
  documento do treino muda para `status: "done"`.
  - Atenção: envio de e-mail por Cloud Function pode exigir o plano Blaze do Firebase.
    Se exigir, escrever isso no `ANDAMENTO.md` e no README e deixar o envio por e-mail
    como passo separado, sem travar o resto. Alternativa documentada: envio pelo desktop
    via SMTP com credenciais só no `.env` (nunca versionadas).
  - Nunca colocar senha, chave de API ou segredo no código nem no repositório.
- **Prévia no HR60Play:** na tela do treino, o HR60Play lê o documento do Firestore e
  mostra o andamento (`enviado → analisando → pronto`) e, quando pronto, a prévia:
  pico, pulso aos 60 s, queda em bpm e em %, respiração e um botão para ver o resultado
  completo no HR60. Se ainda estiver processando, mostrar "analisando, aguarde".

## Privacidade e segurança (inegociável)
- Vídeo com rosto + dados de saúde: o Storage e o Firestore NÃO podem ficar abertos ao
  público. Configurar regras para que só o dono (usuário autenticado ou dono do projeto)
  leia/escreva os treinos; documentar as regras em `firestore.rules` e `storage.rules`.
- Nada de diagnóstico, tratamento ou decisão médica. Manter todos os avisos de segurança
  e de liberação médica que já existem. Nunca alterar nem parar medicação por conta própria.
- Não tocar no arquivo `.env` e nunca versionar chave de API, senha ou segredo.
- Manter o seletor de idioma com apenas as siglas BR, US, ES, CN.
- Não editar o post do DEV nem o `DEV-POST-DRAFT.md`.
- Manter o nome HR60 / HR60Play em todo lugar.

## Coordenação e entrega
- Antes de começar: `git pull` (outros agentes trabalham neste mesmo repositório).
- Ao terminar cada parte, rodar `npm run smoke` — precisa passar — e registrar o que mudou,
  em quais arquivos, se os testes passaram e o que falta, no arquivo `ANDAMENTO.md`.
- Fazer commit e push para `main` com mensagens claras em português.
- Atualizar o README (pt-BR e demais línguas, se o trecho existir nelas) com o novo fluxo:
  gravar no HR60Play → envio automático → análise no HR60 desktop → e-mail + prévia.
- Se algo não for possível (ex.: e-mail exigir plano pago, escuta em tempo real não
  funcionar no Electron), escrever a limitação no `ANDAMENTO.md` e no README, com a
  alternativa adotada, sem inventar comportamento.
- Critério de pronto: gravar um treino no HR60Play, ver os arquivos em
  `treinos/<data-hora>/` no servidor, ver o HR60 desktop baixar e analisar sozinho,
  receber o resultado por e-mail e ver a prévia pronta no HR60Play.
