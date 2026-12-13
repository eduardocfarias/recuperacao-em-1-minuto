# Prompt — Botão de ajuda no alerta médico + contato de confiança (desktop e HR60Play)

Ideia do Eduardo (2026-12-13): quando a pessoa marca sintoma de alerta no check-in
(dor no peito, falta de ar incomum, tontura ou palpitação), o campo de
"Atenção médica importante" deve ter um botão de ajuda para avisar um parente
próximo com um toque. Para isso, precisa existir um campo/tela de cadastro do
contato de confiança no desktop (HR60) e no HR60Play.

## O que implementar

### 1. Cadastro do contato de confiança
- Novo campo/tela "Contato de confiança" no HR60 desktop (na área de perfil/
  configurações existente) e no HR60Play (na tela inicial ou em configurações):
  - Nome do parente próximo (ex.: "Maria, minha esposa")
  - Telefone com DDD (formato livre, normalizar para dígitos com código do país)
- Salvar localmente (localStorage nos dois; no desktop, junto ao perfil atual).
  Se houver sincronização de perfil já existente, reaproveitar; NÃO criar nova
  coleção no Firebase só para isso sem combinar antes no ANDAMENTO.md.
- Permitir editar e apagar o contato a qualquer momento. Texto curto explicando
  para que serve: "Usado apenas se você marcar um sintoma de alerta no teste.
  Nada é enviado sem você confirmar."
- 4 idiomas (pt/en/es/zh) via i18n existente, como o restante do app.

### 2. Botão de ajuda no alerta médico
- No campo de alerta que já existe ("Atenção médica importante: você marcou
  dor no peito..."), quando houver contato cadastrado, mostrar botão grande e
  claro: "Avisar [nome]" (WhatsApp).
- Ao tocar/clicar, abrir o WhatsApp (link wa.me/<telefone>?text=<mensagem>)
  com mensagem pronta e editável pela pessoa antes de enviar. NUNCA enviar
  automaticamente. A pessoa confirma o envio no WhatsApp.
- Mensagem sugerida (traduzir nos 4 idiomas):
  "Oi, [nome]. Estou fazendo meu teste de recuperação no HR60 e marquei um
  sintoma de alerta (dor no peito / falta de ar / tontura / palpitação).
  Pode me ligar agora, por favor? — [nome do usuário, se houver no perfil]"
  - Incluir o sintoma marcado, sem afirmar diagnóstico.
  - Não incluir números de batimento na mensagem (privacidade e simplicidade).
- Se NÃO houver contato cadastrado, mostrar no alerta um link discreto:
  "Cadastrar um contato de confiança para avisar com um toque" que leva à tela
  de cadastro. Sem bloquear nem esconder o alerta médico.
- O botão só aparece no alerta de sintoma. Nada muda nas telas normais.

### 3. Desktop
- Mesmo comportamento no HR60 desktop: se o check-in do desktop (ou a sessão
  sincronizada do HR60Play) trouxer sintoma de alerta, o alerta mostra o botão
  "Avisar [nome]" abrindo o WhatsApp Web (web.whatsapp.com/send?phone=...&text=...)
  no navegador padrão.
- Tela/campo de cadastro acessível a partir do menu/perfil, com os mesmos
  textos e nos 4 idiomas.

## Regras que não podem quebrar
- Nada é enviado sem a pessoa confirmar no WhatsApp. Sem alarme automático.
- Sem diagnóstico: a mensagem só relata o sintoma marcado e pede contato.
- Não quebrar o fluxo atual: alerta médico continua aparecendo antes de
  qualquer resultado; leitura instável continua sendo rejeitada sem número
  estimado.
- Não tocar no projeto hr60-agent (Sentry), que é separado.
- Atualizar o smoke test com as novas strings/chaves i18n, rodar os testes e
  registrar no ANDAMENTO.md (o que mudou, em quais arquivos, testes, o que falta).
- Publicar o HR60Play (firebase deploy) depois de testar, como de costume.

## Critério de pronto
1. Cadastro, edição e remoção do contato funcionam no desktop e no HR60Play.
2. Marcando dor no peito num teste fictício, o alerta mostra "Avisar [nome]" e
   o toque abre o WhatsApp com a mensagem pronta, sem enviar sozinho.
3. Sem contato cadastrado, o alerta mostra o convite discreto para cadastrar.
4. Smoke test passando; ANDAMENTO.md atualizado.
