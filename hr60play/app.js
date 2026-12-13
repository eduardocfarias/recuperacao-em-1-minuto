// HR60Play — app web companheiro para celular (zero instalação, funciona direto no navegador).
// Capta GPS, movimento (acelerômetro/giroscópio), vídeo de 60 s da câmera frontal e clima via Open-Meteo.
// Campos ausentes são gravados como null — nunca fabricados.

(function () {
  const RED_FLAGS = new Set(['dor_no_peito', 'falta_de_ar', 'tontura', 'palpitacao']);
  const VALID_SYMPTOMS = ['cansaco', 'falta_de_ar', 'tontura', 'dor_no_peito', 'palpitacao', 'nenhum'];
  const REC_TARGET_SEC = 62;

  const STRINGS = {
    pt: {
      'hp.companion': 'Companheiro móvel HR60',
      'step.setup': 'Preparar',
      'step.workout': 'Treino',
      'step.recovery': '60 s',
      'step.checkin': 'Sentiu',
      'step.export': 'Enviar',
      'setup.helpTitle': 'Segurança médica e limites dos sensores',
      'setup.title': 'Preparar sessão',
      'setup.subtitle': 'Acompanhe seu treino no celular, grave os 60 segundos de recuperação e exporte o pacote (.json + vídeo) para analisar no HR60.',
      'setup.medicalWarning': '<strong>Só faça com liberação médica:</strong> nunca inicie esforço moderado a forte sem autorização do seu médico. Se sentir dor no peito, falta de ar incomum, tontura ou palpitação, pare imediatamente. Nunca altere medicações por conta própria.',
      'setup.honestLimits': '<strong>O que o celular mede de verdade:</strong> GPS (distância, velocidade e altitude quando há sinal), acelerômetro/giroscópio (movimento), câmera frontal (vídeo de 60 s) e clima pela internet via Open-Meteo (o celular não tem sensor de temperatura/umidade do ar). <strong>Não mede:</strong> suor, temperatura corporal nem batimento direto sem sensor.',
      'setup.chooseActivity': 'Escolha a atividade',
      'setup.consentCheck': 'Compreendo que isto é apenas informação/educação (não é diagnóstico), que os dados ficam no meu aparelho e que tenho liberação médica para treinar.',
      'setup.consentError': 'Confirme a caixa de consentimento acima para iniciar.',
      'setup.btnStart': 'Começar treino',
      'trusted.title': 'Contato de confiança (ajuda em alerta)',
      'trusted.hint': 'Usado apenas se você marcar um sintoma de alerta no teste. Nada é enviado sem você confirmar.',
      'trusted.nameLabel': 'Nome do parente próximo',
      'trusted.namePlaceholder': 'Ex.: Maria, minha esposa',
      'trusted.phoneLabel': 'Telefone com DDD (WhatsApp)',
      'trusted.phonePlaceholder': 'Ex.: (21) 99999-8888',
      'trusted.btnSave': 'Salvar contato',
      'trusted.btnClear': 'Remover',
      'trusted.savedOk': 'Contato salvo apenas neste aparelho.',
      'trusted.clearedOk': 'Contato removido.',
      'trusted.errInvalid': 'Informe o nome e um telefone válido com DDD.',
      'trusted.notSet': 'Não cadastrado',
      'trusted.btnNotify': 'Avisar {name}',
      'trusted.setupInvite': 'Cadastrar um contato de confiança para avisar com um toque',
      'trusted.waMessage': 'Oi, {contact}. Estou fazendo meu teste de recuperação no HR60 e marquei um sintoma de alerta ({symptoms}). Pode me ligar agora, por favor?{user}',
      'light.btnOpen': 'Testar luz e câmera (5 s)',
      'light.title': 'Teste rápido de luz e câmera',
      'light.subtitle': 'Olhe para a câmera por 5 segundos antes de suar — nada é gravado ou salvo.',
      'light.testing': 'Analisando iluminação… {s} s',
      'light.btnRetry': 'Refazer teste (5 s)',
      'light.btnClose': 'Fechar e continuar',
      'light.resOk': 'Iluminação boa para medir. Pode iniciar seu treino!',
      'light.resGlareFlicker': 'Muito reflexo ou luz piscando — mude de posição ou afaste da luz direta antes de começar.',
      'light.resDark': 'Ambiente muito escuro — vá para um local mais iluminado antes de começar.',
      'light.resNoFace': 'Rosto não enquadrado — ajuste a altura do celular.',
      'light.resNoFrames': 'Não foi possível ler quadros da câmera — verifique a permissão e tente novamente.',
      'activity.remo': 'Remo indoor',
      'activity.esteira': 'Esteira',
      'activity.bike': 'Bike indoor',
      'activity.outra': 'Outra',
      'workout.title': 'Treino em andamento',
      'workout.hint': 'Após 3–5 min de aquecimento leve, faça ~2 min de esforço moderado a forte (esforço 5–7 de 10). Quando parar, toque em "Parei" para gravar os 60 s de recuperação.',
      'workout.distance': 'Distância (GPS)',
      'workout.speed': 'Velocidade média',
      'workout.altitude': 'Altitude máxima',
      'workout.btnStop': 'Parei — ir para recuperação (60 s)',
      'workout.btnCancel': 'Cancelar sessão',
      'status.gpsWaiting': 'GPS: aguardando sinal…',
      'status.gpsActive': 'GPS ativo (±{acc} m)',
      'status.gpsUnavailable': 'GPS indisponível (ficará como não informado)',
      'status.motionWaiting': 'Movimento: aguardando sensor…',
      'status.motionDetected': 'Movimento detectado ({n} leituras)',
      'status.motionUnavailable': 'Acelerômetro/giroscópio indisponível neste navegador',
      'status.weatherWaiting': 'Clima: aguardando GPS…',
      'status.weatherFetching': 'Clima: consultando Open-Meteo…',
      'status.weatherOk': 'Clima (Open-Meteo): {temp} °C · {hum}%',
      'status.weatherUnavailable': 'Clima indisponível agora (pode preencher manualmente no final)',
      'recovery.title': 'Recuperação — gravar 60 s',
      'recovery.instruction': 'Fique parado, olhando para a câmera frontal, com luz difusa no rosto (evite luz forte atrás de você). Gravamos 62 s para garantir 60 s completos no HR60.',
      'recovery.recBadge': '● GRAVANDO',
      'recovery.btnRecord': 'Iniciar gravação (60 s)',
      'recovery.btnFinish': 'Encerrar gravação e continuar',
      'recovery.btnSkip': 'Continuar sem vídeo (gravei na câmera nativa)',
      'recovery.camError': 'Não foi possível acessar a câmera frontal aqui (em celulares, exige HTTPS e permissão de câmera). Você pode continuar e anexar o vídeo gravado na câmera nativa depois no HR60.',
      'recovery.faceHint': 'Alinhe o rosto no oval',
      'recovery.faceOk': 'Rosto alinhado — fique imóvel',
      'recovery.faceMove': 'Fique mais parado',
      'recovery.faceCenter': 'Centralize o rosto no oval',
      'rest.voice.holdStill': 'Fique parado e olhe para a câmera.',
      'rest.voice.30s': 'Faltam 30 segundos.',
      'rest.voice.10s': 'Faltam 10 segundos.',
      'rest.voice.done': 'Pronto, pode descansar!',
      'rest.voice.unavailable': 'Narração indisponível — acompanhe pelos avisos na tela.',
      'rest.voice.repeat': 'Repetir instrução',
      'summary.btnOpen': 'Gerar resumo para consulta',
      'summary.modalTitle': 'Compartilhar Resultado',
      'summary.shareBy': 'Compartilhar por:',
      'summary.shareAll': 'Compartilhar Tudo',
      'summary.btnCopyImage': 'Copiar imagem',
      'summary.imageReady': 'Imagem PNG copiada e salva! Cole ou anexe hr60-resumo-consulta.png.',
      'summary.btnPrint': 'Imprimir / Salvar PDF',
      'summary.btnShare': 'Compartilhar (WhatsApp, E-mail…)',
      'summary.btnShareImage': 'Compartilhar imagem (WhatsApp / E-mail)',
      'summary.btnDownloadImage': 'Baixar imagem (.png)',
      'summary.cardHighlight': 'Resumo do Treino',
      'summary.cardHistory': 'Registros anteriores',
      'summary.imageSaved': 'Imagem salva! Agora você pode anexar no WhatsApp ou E-mail.',
      'summary.tagline': 'TREINE COM CONSCIÊNCIA. EVOLUA COM SAÚDE.',
      'summary.btnCopy': 'Copiar resumo',
      'summary.btnWhatsapp': 'WhatsApp',
      'summary.btnEmail': 'E-mail',
      'summary.copied': 'Resumo copiado! Agora é só colar no mensageiro.',
      'summary.btnClose': 'Fechar',
      'summary.title': 'Registro pessoal de treino — não é diagnóstico médico',
      'summary.subtitle': 'Resumo para levar à consulta médica',
      'summary.patientLabel': 'Paciente',
      'summary.patientPlaceholder': 'Nome do paciente (opcional)',
      'summary.generatedAt': 'Gerado em',
      'summary.periodLabel': 'Período',
      'summary.period.last10': 'Últimos 10 testes',
      'summary.period.last30days': 'Últimos 30 dias',
      'summary.period.all': 'Todos',
      'summary.col.date': 'Data',
      'summary.col.peak': 'Pico',
      'summary.col.recovery1min': 'Batimento após 1 min',
      'summary.col.drop': 'Queda',
      'summary.col.temperature': 'Temperatura',
      'summary.col.position': 'Posição',
      'summary.col.symptoms': 'Sintomas',
      'summary.pos.standing': 'Em pé',
      'summary.pos.sitting': 'Sentado',
      'summary.footer': 'Este documento é um registro pessoal de treino gerado pelo app. Não substitui avaliação médica. Leve-o à consulta para discussão com seu médico.',
      'summary.empty': 'Nenhum teste registrado ainda.',
      'summary.tooManyHint': 'Muitos registros selecionados (pode passar de 20 páginas). Considere filtrar por "Últimos 30 dias" ou "Últimos 10 testes" antes de imprimir.',
      'summary.printBlocked': 'Use o menu → Imprimir → Salvar como PDF.',
      'checkin.title': 'Como você se sentiu e clima',
      'checkin.subtitle': 'Campos vazios ficam como "não informado" (null) no arquivo .json — nunca inventamos valores.',
      'checkin.rpeLabel': 'Esforço percebido (0–10)',
      'checkin.feelingLabel': 'Como você se sentiu?',
      'checkin.feelingPlaceholder': 'Ex.: esforço forte na subida, recuperei bem parado.',
      'checkin.symptomsLabel': 'Sintomas',
      'checkin.redflagAlert': '<strong>Atenção médica importante:</strong> você marcou dor no peito, falta de ar incomum, tontura ou palpitação. Procure avaliação médica e <strong>não repita o teste</strong> sem liberação médica.',
      'checkin.weatherTitle': 'Temperatura e umidade do ambiente',
      'checkin.btnWeather': 'Buscar via GPS',
      'checkin.tempLabel': 'Temperatura (°C)',
      'checkin.humidityLabel': 'Umidade (%)',
      'checkin.weatherHint': 'O celular não possui sensor de clima. Buscamos via Open-Meteo pelo GPS ou você pode digitar manualmente. O calor pode dificultar a recuperação.',
      'checkin.btnGenerate': 'Gerar arquivos da sessão',
      'symptom.cansaco': 'Cansaço',
      'symptom.falta_de_ar': 'Falta de ar incomum',
      'symptom.tontura': 'Tontura',
      'symptom.dor_no_peito': 'Dor no peito',
      'symptom.palpitacao': 'Palpitação',
      'symptom.nenhum': 'Nenhum',
      'export.title': 'Sessão pronta para o HR60',
      'export.subtitle': 'Envie estes dois arquivos para o computador e abra o HR60 em "Subir vídeo gravado".',
      'export.btnJson': 'Baixar sessão (.json)',
      'export.btnVideo': 'Baixar vídeo (60 s)',
      'export.btnShare': 'Compartilhar arquivos',
      'export.btnCopy': 'Copiar JSON',
      'export.btnNew': 'Nova sessão',
      'export.viewJson': 'Ver JSON da sessão',
      'export.notInformed': 'não informado',
      'export.copied': 'JSON copiado para a área de transferência.',
      'export.downloaded': 'Arquivo baixado.',
      'sum.activity': 'Atividade',
      'sum.duration': 'Duração',
      'sum.distance': 'Distância GPS',
      'sum.speed': 'Velocidade média',
      'sum.altitude': 'Altitude máxima',
      'sum.weather': 'Clima',
      'sum.rpe': 'Esforço (0–10)',
      'sum.symptoms': 'Sintomas',
      'sum.video': 'Vídeo',
      'footer': 'HR60Play — apenas informação/educação, não é diagnóstico. A interpretação é com seu cardiologista.',
      'cloud.accountTitle': 'Sincronização automática (Firebase)',
      'cloud.loggedOut': 'Desconectado',
      'cloud.loggedIn': 'Conectado',
      'cloud.accountHint': 'Entre com sua conta para enviar o vídeo (.mp4) e o JSON direto ao HR60 desktop e receber a prévia aqui no celular.',
      'cloud.emailPlaceholder': 'seu@email.com',
      'cloud.passwordPlaceholder': 'Senha (mín. 6 caracteres)',
      'cloud.btnSignIn': 'Entrar',
      'cloud.btnSignUp': 'Criar conta',
      'cloud.btnSignOut': 'Sair',
      'cloud.btnRetryPending': 'Reenviar pendentes',
      'cloud.retrying': 'Reenviando…',
      'cloud.sendingBanner': 'Estamos reenviando seus dados…',
      'cloud.retrySuccess': 'Dados reenviados com sucesso!',
      'cloud.confirmSignOut': 'Tem certeza que deseja sair do HR60Play?',
      'cloud.pendingCount': '{n} treino(s) salvo(s) offline aguardando envio.',
      'cloud.myWorkoutsTitle': 'Meus treinos na nuvem',
      'cloud.myWorkoutsEmpty': 'Nenhum treino enviado ainda.',
      'checkin.cloudConsent': '<strong>Envio automático para análise no HR60:</strong> autorizo enviar o vídeo do rosto e os dados desta sessão para minha conta privada no Firebase, para o meu HR60 desktop analisar e exibir a prévia aqui. Sem esta autorização, nada é enviado (você ainda pode baixar os arquivos).',
      'cloud.syncCardTitle': 'Sincronização & prévia do HR60',
      'cloud.stageUploaded': '1. Enviado',
      'cloud.stageProcessing': '2. Analisando',
      'cloud.stageDone': '3. Pronto',
      'cloud.btnSendRetry': 'Enviar agora / Tentar novamente',
      'cloud.btnSignInAndSend': 'Entrar e enviar agora',
      'cloud.btnEnableNotif': 'Ativar alertas',
      'cloud.notifActive': 'Alertas ativos',
      'cloud.stageFailed': 'Falhou',
      'cloud.notifyFailedTitle': 'HR60Play — Falha na leitura do vídeo',
      'cloud.notifyDoneTitle': 'HR60Play — Resultado pronto',
      'cloud.notifyFailedBanner': 'Erro na leitura de {id}: {reason}',
      'cloud.notifyDoneBanner': 'Resultado pronto para {id}: {peak} → {end} bpm.',
      'cloud.previewTitle': 'Prévia do resultado (HR60)',
      'cloud.prevPeak': 'Pulso máximo',
      'cloud.prevEnd': 'Pulso aos 60 s',
      'cloud.prevDrop': 'Queda em 1 min',
      'cloud.prevBreathing': 'Respiração',
      'cloud.notMeasured': 'não medido',
      'cloud.btnOpenHr60': 'Ver resultado completo no HR60',
      'cloud.openHr60Note': 'Resultado salvo e disponível na tela Resultado / Sincronização do seu app HR60 no computador.',
      'cloud.msgUploading': 'Enviando vídeo e JSON para treinos/{id}… {pct}%',
      'cloud.msgWaitingAnalysis': 'Enviado! Analisando no HR60 desktop, aguarde…',
      'cloud.msgProcessing': 'HR60 desktop está analisando o seu vídeo, aguarde…',
      'cloud.msgDone': 'Análise concluída pelo HR60.',
      'cloud.msgFailed': 'Análise não concluída no HR60.',
      'cloud.msgNoConsent': 'Envio automático desativado (sem consentimento de nuvem). Use os botões abaixo para baixar.',
      'cloud.msgNoAccount': 'Entre na sua conta HR60Play (etapa 1) para ativar o envio automático. Seus arquivos continuam prontos abaixo.',
      'cloud.msgNoVideo': 'Sem vídeo gravado nesta sessão — envie manualmente no HR60 ou baixe o .json abaixo.',
      'cloud.msgRetryScheduled': 'Falha na conexão; os arquivos estão salvos no aparelho e tentaremos novamente em {s} s.',
    },
    en: {
      'hp.companion': 'HR60 Mobile Companion',
      'step.setup': 'Prepare',
      'step.workout': 'Workout',
      'step.recovery': '60 s',
      'step.checkin': 'Check-in',
      'step.export': 'Send',
      'setup.helpTitle': 'Medical safety & sensor limits',
      'setup.title': 'Prepare session',
      'setup.subtitle': 'Track your workout on your phone, record the 60-second recovery video, and export the bundle (.json + video) to analyze in HR60.',
      'setup.medicalWarning': '<strong>Only with medical clearance:</strong> never start moderate-to-vigorous exercise without your doctor\'s approval. If you feel chest pain, unusual shortness of breath, dizziness, or palpitations, stop immediately. Never change medications on your own.',
      'setup.honestLimits': '<strong>What your phone actually measures:</strong> GPS (distance, speed, and altitude when signal is available), accelerometer/gyroscope (motion), front camera (60 s video), and ambient weather via Open-Meteo (phones have no air temp/humidity sensor). <strong>Does NOT measure:</strong> sweat, body temperature, or heart rate directly without a sensor.',
      'setup.chooseActivity': 'Choose activity',
      'setup.consentCheck': 'I understand this is information/education only (not a diagnosis), data stays on my device, and I have medical clearance to exercise.',
      'setup.consentError': 'Please confirm the consent checkbox above to begin.',
      'setup.btnStart': 'Start workout',
      'trusted.title': 'Trusted contact (alert help)',
      'trusted.hint': 'Used only if you mark a warning symptom in the test. Nothing is sent without your confirmation.',
      'trusted.nameLabel': 'Close family member / contact name',
      'trusted.namePlaceholder': 'E.g.: Maria, my wife',
      'trusted.phoneLabel': 'Phone number with area code (WhatsApp)',
      'trusted.phonePlaceholder': 'E.g.: +1 415 555 1234',
      'trusted.btnSave': 'Save contact',
      'trusted.btnClear': 'Remove',
      'trusted.savedOk': 'Contact saved locally on this device only.',
      'trusted.clearedOk': 'Contact removed.',
      'trusted.errInvalid': 'Enter a name and a valid phone number with area code.',
      'trusted.notSet': 'Not set',
      'trusted.btnNotify': 'Notify {name}',
      'trusted.setupInvite': 'Add a trusted contact to notify with one tap',
      'trusted.waMessage': 'Hi, {contact}. I am doing my recovery test on HR60 and marked a warning symptom ({symptoms}). Could you call me now, please?{user}',
      'light.btnOpen': 'Test light & camera (5 s)',
      'light.title': 'Quick light & camera check',
      'light.subtitle': 'Look at the camera for 5 seconds before working out — nothing is recorded or saved.',
      'light.testing': 'Checking lighting… {s} s',
      'light.btnRetry': 'Test again (5 s)',
      'light.btnClose': 'Close & continue',
      'light.resOk': 'Lighting looks good for measurement. You can start your workout!',
      'light.resGlareFlicker': 'Too much glare or flickering light — change position or move away from direct light before starting.',
      'light.resDark': 'Environment too dark — move to a brighter spot before starting.',
      'light.resNoFace': 'Face not framed — adjust your phone height.',
      'light.resNoFrames': 'Could not read camera frames — check permissions and try again.',
      'activity.remo': 'Indoor rower',
      'activity.esteira': 'Treadmill',
      'activity.bike': 'Indoor bike',
      'activity.outra': 'Other',
      'workout.title': 'Workout in progress',
      'workout.hint': 'After a 3–5 min light warm-up, do ~2 min of moderate-to-vigorous effort (5–7 out of 10). When you stop, tap "Stopped" to record the 60 s recovery.',
      'workout.distance': 'Distance (GPS)',
      'workout.speed': 'Average speed',
      'workout.altitude': 'Max altitude',
      'workout.btnStop': 'Stopped — go to recovery (60 s)',
      'workout.btnCancel': 'Cancel session',
      'status.gpsWaiting': 'GPS: waiting for signal…',
      'status.gpsActive': 'GPS active (±{acc} m)',
      'status.gpsUnavailable': 'GPS unavailable (stored as not reported)',
      'status.motionWaiting': 'Motion: waiting for sensor…',
      'status.motionDetected': 'Motion detected ({n} readings)',
      'status.motionUnavailable': 'Accelerometer/gyroscope unavailable in this browser',
      'status.weatherWaiting': 'Weather: waiting for GPS…',
      'status.weatherFetching': 'Weather: querying Open-Meteo…',
      'status.weatherOk': 'Weather (Open-Meteo): {temp} °C · {hum}%',
      'status.weatherUnavailable': 'Weather unavailable right now (you can enter manually at the end)',
      'recovery.title': 'Recovery — record 60 s',
      'recovery.instruction': 'Stand or sit still facing the front camera, with soft front lighting (avoid bright backlight). We record 62 s so HR60 always receives a full 60 s window.',
      'recovery.recBadge': '● RECORDING',
      'recovery.btnRecord': 'Start recording (60 s)',
      'recovery.btnFinish': 'Finish recording & continue',
      'recovery.btnSkip': 'Continue without video (used native camera)',
      'recovery.camError': 'Could not access the front camera here (on phones, HTTPS and camera permission are required). You can continue and attach a natively recorded video later in HR60.',
      'recovery.faceHint': 'Align your face in the oval',
      'recovery.faceOk': 'Face aligned — hold still',
      'recovery.faceMove': 'Hold a bit stiller',
      'recovery.faceCenter': 'Center your face in the oval',
      'rest.voice.holdStill': 'Stand still and look at the camera.',
      'rest.voice.30s': '30 seconds left.',
      'rest.voice.10s': '10 seconds left.',
      'rest.voice.done': 'Done, you can relax!',
      'rest.voice.unavailable': 'Voice unavailable — follow the on-screen prompts.',
      'rest.voice.repeat': 'Repeat prompt',
      'summary.btnOpen': 'Generate summary for doctor',
      'summary.modalTitle': 'Share Result',
      'summary.shareBy': 'Share via:',
      'summary.shareAll': 'Share All',
      'summary.btnCopyImage': 'Copy image',
      'summary.imageReady': 'PNG image copied and saved! Paste or attach hr60-resumo-consulta.png.',
      'summary.btnPrint': 'Print / Save PDF',
      'summary.btnShare': 'Share (WhatsApp, Email…)',
      'summary.btnShareImage': 'Share image (WhatsApp / Email)',
      'summary.btnDownloadImage': 'Download image (.png)',
      'summary.cardHighlight': 'Workout Summary',
      'summary.cardHistory': 'Previous records',
      'summary.imageSaved': 'Image saved! You can attach it in WhatsApp or Email.',
      'summary.tagline': 'TRAIN WITH AWARENESS. EVOLVE WITH HEALTH.',
      'summary.btnCopy': 'Copy summary',
      'summary.btnWhatsapp': 'WhatsApp',
      'summary.btnEmail': 'Email',
      'summary.copied': 'Summary copied! Paste it into any messenger.',
      'summary.btnClose': 'Close',
      'summary.title': 'Personal training record — not a medical diagnosis',
      'summary.subtitle': 'Summary to bring to your medical appointment',
      'summary.patientLabel': 'Patient',
      'summary.patientPlaceholder': 'Patient name (optional)',
      'summary.generatedAt': 'Generated on',
      'summary.periodLabel': 'Period',
      'summary.period.last10': 'Last 10 tests',
      'summary.period.last30days': 'Last 30 days',
      'summary.period.all': 'All',
      'summary.col.date': 'Date',
      'summary.col.peak': 'Peak',
      'summary.col.recovery1min': 'Heart rate after 1 min',
      'summary.col.drop': 'Drop',
      'summary.col.temperature': 'Temperature',
      'summary.col.position': 'Position',
      'summary.col.symptoms': 'Symptoms',
      'summary.pos.standing': 'Standing',
      'summary.pos.sitting': 'Sitting',
      'summary.footer': 'This document is a personal training record generated by the app. It does not replace medical evaluation. Bring it to your appointment to discuss with your doctor.',
      'summary.empty': 'No tests recorded yet.',
      'summary.tooManyHint': 'Many records selected (may exceed 20 pages). Consider filtering by "Last 30 days" or "Last 10 tests" before printing.',
      'summary.printBlocked': 'Use the browser menu → Print → Save as PDF.',
      'checkin.title': 'How you felt & weather',
      'checkin.subtitle': 'Blank fields stay "not reported" (null) in the .json file — we never invent values.',
      'checkin.rpeLabel': 'Perceived exertion (0–10)',
      'checkin.feelingLabel': 'How did you feel?',
      'checkin.feelingPlaceholder': 'E.g., strong effort on the climb, recovered smoothly while standing still.',
      'checkin.symptomsLabel': 'Symptoms',
      'checkin.redflagAlert': '<strong>Important medical warning:</strong> you selected chest pain, unusual shortness of breath, dizziness, or palpitations. Seek medical evaluation and <strong>do not repeat the test</strong> without medical clearance.',
      'checkin.weatherTitle': 'Ambient temperature and humidity',
      'checkin.btnWeather': 'Fetch via GPS',
      'checkin.tempLabel': 'Temperature (°C)',
      'checkin.humidityLabel': 'Humidity (%)',
      'checkin.weatherHint': 'Phones have no ambient weather sensor. We fetch via Open-Meteo from GPS or you can type manually. Heat can impair recovery.',
      'checkin.btnGenerate': 'Generate session files',
      'symptom.cansaco': 'Fatigue',
      'symptom.falta_de_ar': 'Unusual shortness of breath',
      'symptom.tontura': 'Dizziness',
      'symptom.dor_no_peito': 'Chest pain',
      'symptom.palpitacao': 'Palpitations',
      'symptom.nenhum': 'None',
      'export.title': 'Session ready for HR60',
      'export.subtitle': 'Transfer these two files to your computer and open HR60 under "Upload recorded video".',
      'export.btnJson': 'Download session (.json)',
      'export.btnVideo': 'Download video (60 s)',
      'export.btnShare': 'Share files',
      'export.btnCopy': 'Copy JSON',
      'export.btnNew': 'New session',
      'export.viewJson': 'View session JSON',
      'export.notInformed': 'not reported',
      'export.copied': 'JSON copied to clipboard.',
      'export.downloaded': 'File downloaded.',
      'sum.activity': 'Activity',
      'sum.duration': 'Duration',
      'sum.distance': 'GPS Distance',
      'sum.speed': 'Avg Speed',
      'sum.altitude': 'Max Altitude',
      'sum.weather': 'Weather',
      'sum.rpe': 'Exertion (0–10)',
      'sum.symptoms': 'Symptoms',
      'sum.video': 'Video',
      'footer': 'HR60Play — information/education only, not a diagnosis. Interpret results with your cardiologist.',
      'cloud.accountTitle': 'Automatic Sync (Firebase)',
      'cloud.loggedOut': 'Signed out',
      'cloud.loggedIn': 'Connected',
      'cloud.accountHint': 'Sign in with your account to send the video and JSON straight to HR60 desktop and get the preview back on your phone.',
      'cloud.emailPlaceholder': 'you@email.com',
      'cloud.passwordPlaceholder': 'Password (min. 6 chars)',
      'cloud.btnSignIn': 'Sign in',
      'cloud.btnSignUp': 'Create account',
      'cloud.btnSignOut': 'Sign out',
      'cloud.btnRetryPending': 'Retry pending',
      'cloud.retrying': 'Retrying…',
      'cloud.sendingBanner': 'Resending your data…',
      'cloud.retrySuccess': 'Data resent successfully!',
      'cloud.confirmSignOut': 'Are you sure you want to sign out of HR60Play?',
      'cloud.pendingCount': '{n} offline workout(s) waiting to upload.',
      'cloud.myWorkoutsTitle': 'My cloud workouts',
      'cloud.myWorkoutsEmpty': 'No uploaded workouts yet.',
      'checkin.cloudConsent': '<strong>Automatic upload for HR60 analysis:</strong> I authorize sending my face video and session data to my private Firebase account so my HR60 desktop app can analyze it and show the preview here. Without this consent, nothing is uploaded (you can still download the files).',
      'cloud.syncCardTitle': 'HR60 Sync & Live Preview',
      'cloud.stageUploaded': '1. Uploaded',
      'cloud.stageProcessing': '2. Analyzing',
      'cloud.stageDone': '3. Ready',
      'cloud.btnSendRetry': 'Upload now / Retry',
      'cloud.btnSignInAndSend': 'Sign in and upload now',
      'cloud.btnEnableNotif': 'Enable alerts',
      'cloud.notifActive': 'Alerts on',
      'cloud.stageFailed': 'Failed',
      'cloud.notifyFailedTitle': 'HR60Play — Video reading failed',
      'cloud.notifyDoneTitle': 'HR60Play — Result ready',
      'cloud.notifyFailedBanner': 'Reading error on {id}: {reason}',
      'cloud.notifyDoneBanner': 'Result ready for {id}: {peak} → {end} bpm.',
      'cloud.previewTitle': 'Result preview (HR60)',
      'cloud.prevPeak': 'Peak pulse',
      'cloud.prevEnd': 'Pulse at 60 s',
      'cloud.prevDrop': '1-minute drop',
      'cloud.prevBreathing': 'Breathing',
      'cloud.notMeasured': 'not measured',
      'cloud.btnOpenHr60': 'View full result in HR60',
      'cloud.openHr60Note': 'Result saved and available in the Result / Sync screen of your desktop HR60 app.',
      'cloud.msgUploading': 'Uploading video & JSON to treinos/{id}… {pct}%',
      'cloud.msgWaitingAnalysis': 'Uploaded! Analyzing on HR60 desktop, please wait…',
      'cloud.msgProcessing': 'HR60 desktop is analyzing your video, please wait…',
      'cloud.msgDone': 'Analysis complete on HR60.',
      'cloud.msgFailed': 'Analysis could not be completed on HR60.',
      'cloud.msgNoConsent': 'Automatic upload off (no cloud consent). Use the buttons below to download.',
      'cloud.msgNoAccount': 'Sign in to your HR60Play account (step 1) to enable auto-upload. Your files remain available below.',
      'cloud.msgNoVideo': 'No video recorded in this session — upload manually in HR60 or download the .json below.',
      'cloud.msgRetryScheduled': 'Connection failed; files remain safe on your device and will retry in {s} s.',
    },
    es: {
      'hp.companion': 'Compañero móvil HR60',
      'step.setup': 'Preparar',
      'step.workout': 'Entreno',
      'step.recovery': '60 s',
      'step.checkin': 'Sensación',
      'step.export': 'Enviar',
      'setup.helpTitle': 'Seguridad médica y límites de sensores',
      'setup.title': 'Preparar sesión',
      'setup.subtitle': 'Sigue tu entrenamiento en el móvil, graba los 60 segundos de recuperación y exporta el paquete (.json + vídeo) para analizar en HR60.',
      'setup.medicalWarning': '<strong>Solo con autorización médica:</strong> nunca inicies esfuerzo moderado a intenso sin permiso de tu médico. Si sientes dolor en el pecho, falta de aire inusual, mareo o palpitaciones, detente de inmediato. Nunca cambies medicación por tu cuenta.',
      'setup.honestLimits': '<strong>Qué mide realmente el móvil:</strong> GPS (distancia, velocidad y altitud cuando hay señal), acelerómetro/giroscopio (movimiento), cámara frontal (vídeo de 60 s) y clima por internet vía Open-Meteo (el móvil no tiene sensor de temperatura/humedad del aire). <strong>No mide:</strong> sudor, temperatura corporal ni pulso directo sin sensor.',
      'setup.chooseActivity': 'Elige la actividad',
      'setup.consentCheck': 'Entiendo que esto es solo información/educación (no es diagnóstico), que los datos permanecen en mi dispositivo y que tengo autorización médica.',
      'setup.consentError': 'Confirma la casilla de consentimiento arriba para comenzar.',
      'setup.btnStart': 'Comenzar entrenamiento',
      'trusted.title': 'Contacto de confianza (ayuda en alerta)',
      'trusted.hint': 'Se usa solo si marcas un síntoma de alerta en la prueba. Nada se envía sin tu confirmación.',
      'trusted.nameLabel': 'Nombre del familiar cercano',
      'trusted.namePlaceholder': 'Ej.: María, mi esposa',
      'trusted.phoneLabel': 'Teléfono con código de área (WhatsApp)',
      'trusted.phonePlaceholder': 'Ej.: +34 600 123 456',
      'trusted.btnSave': 'Guardar contacto',
      'trusted.btnClear': 'Eliminar',
      'trusted.savedOk': 'Contacto guardado solo en este dispositivo.',
      'trusted.clearedOk': 'Contacto eliminado.',
      'trusted.errInvalid': 'Ingresa el nombre y un teléfono válido con código de área.',
      'trusted.notSet': 'No registrado',
      'trusted.btnNotify': 'Avisar a {name}',
      'trusted.setupInvite': 'Registrar un contacto de confianza para avisar con un toque',
      'trusted.waMessage': 'Hola, {contact}. Estoy haciendo mi prueba de recuperación en HR60 y marqué un síntoma de alerta ({symptoms}). ¿Puedes llamarme ahora, por favor?{user}',
      'light.btnOpen': 'Probar luz y cámara (5 s)',
      'light.title': 'Prueba rápida de luz y cámara',
      'light.subtitle': 'Mira a la cámara durante 5 segundos antes de empezar — no se graba ni guarda nada.',
      'light.testing': 'Analizando iluminación… {s} s',
      'light.btnRetry': 'Repetir prueba (5 s)',
      'light.btnClose': 'Cerrar y continuar',
      'light.resOk': 'Buena iluminación para medir. ¡Ya puedes iniciar tu entrenamiento!',
      'light.resGlareFlicker': 'Demasiado reflejo o luz parpadeante — cambia de posición o aléjate de la luz directa antes de empezar.',
      'light.resDark': 'Ambiente muy oscuro — ve a un lugar más iluminado antes de empezar.',
      'light.resNoFace': 'Rostro no encuadrado — ajusta la altura del móvil.',
      'light.resNoFrames': 'No se pudieron leer fotogramas de la cámara — revisa los permisos e inténtalo de nuevo.',
      'activity.remo': 'Remo indoor',
      'activity.esteira': 'Cinta',
      'activity.bike': 'Bici estática',
      'activity.outra': 'Otra',
      'workout.title': 'Entrenamiento en curso',
      'workout.hint': 'Tras 3–5 min de calentamiento suave, haz ~2 min de esfuerzo moderado a intenso (5–7 sobre 10). Al parar, pulsa "Paré" para grabar los 60 s de recuperación.',
      'workout.distance': 'Distancia (GPS)',
      'workout.speed': 'Velocidad media',
      'workout.altitude': 'Altitud máxima',
      'workout.btnStop': 'Paré — ir a recuperación (60 s)',
      'workout.btnCancel': 'Cancelar sesión',
      'status.gpsWaiting': 'GPS: esperando señal…',
      'status.gpsActive': 'GPS activo (±{acc} m)',
      'status.gpsUnavailable': 'GPS no disponible (se guardará como no informado)',
      'status.motionWaiting': 'Movimiento: esperando sensor…',
      'status.motionDetected': 'Movimiento detectado ({n} lecturas)',
      'status.motionUnavailable': 'Acelerómetro/giroscopio no disponible en este navegador',
      'status.weatherWaiting': 'Clima: esperando GPS…',
      'status.weatherFetching': 'Clima: consultando Open-Meteo…',
      'status.weatherOk': 'Clima (Open-Meteo): {temp} °C · {hum}%',
      'status.weatherUnavailable': 'Clima no disponible ahora (puedes ingresarlo al final)',
      'recovery.title': 'Recuperación — grabar 60 s',
      'recovery.instruction': 'Quédate quieto mirando a la cámara frontal, con luz suave de frente (evita luz fuerte detrás). Grabamos 62 s para asegurar 60 s completos en HR60.',
      'recovery.recBadge': '● GRABANDO',
      'recovery.btnRecord': 'Iniciar grabación (60 s)',
      'recovery.btnFinish': 'Finalizar grabación y continuar',
      'recovery.btnSkip': 'Continuar sin vídeo (grabé con la cámara nativa)',
      'recovery.camError': 'No se pudo acceder a la cámara frontal aquí (en móviles requiere HTTPS y permiso). Puedes continuar y adjuntar después el vídeo grabado con tu cámara.',
      'recovery.faceHint': 'Alinea tu rostro en el óvalo',
      'recovery.faceOk': 'Rostro alineado — quédate quieto',
      'recovery.faceMove': 'Quédate más quieto',
      'recovery.faceCenter': 'Centra tu rostro en el óvalo',
      'rest.voice.holdStill': 'Quédate quieto y mira a la cámara.',
      'rest.voice.30s': 'Faltan 30 segundos.',
      'rest.voice.10s': 'Faltan 10 segundos.',
      'rest.voice.done': '¡Listo, puedes descansar!',
      'rest.voice.unavailable': 'Narración no disponible — sigue los avisos en pantalla.',
      'rest.voice.repeat': 'Repetir instrucción',
      'summary.btnOpen': 'Generar resumen para consulta',
      'summary.modalTitle': 'Compartir Resultado',
      'summary.shareBy': 'Compartir por:',
      'summary.shareAll': 'Compartir Todo',
      'summary.btnCopyImage': 'Copiar imagen',
      'summary.imageReady': '¡Imagen PNG copiada y guardada! Pégala o adjunta hr60-resumo-consulta.png.',
      'summary.btnPrint': 'Imprimir / Guardar PDF',
      'summary.btnShare': 'Compartir (WhatsApp, Correo…)',
      'summary.btnShareImage': 'Compartir imagen (WhatsApp / Correo)',
      'summary.btnDownloadImage': 'Descargar imagen (.png)',
      'summary.cardHighlight': 'Resumen del Entrenamiento',
      'summary.cardHistory': 'Registros anteriores',
      'summary.imageSaved': '¡Imagen guardada! Ya puedes adjuntarla en WhatsApp o Correo.',
      'summary.tagline': 'ENTRENA CON CONCIENCIA. EVOLUCIONA CON SALUD.',
      'summary.btnCopy': 'Copiar resumen',
      'summary.btnWhatsapp': 'WhatsApp',
      'summary.btnEmail': 'Correo',
      'summary.copied': '¡Resumen copiado! Pégalo en tu mensajero.',
      'summary.btnClose': 'Cerrar',
      'summary.title': 'Registro personal de entrenamiento — no es un diagnóstico médico',
      'summary.subtitle': 'Resumen para llevar a la consulta médica',
      'summary.patientLabel': 'Paciente',
      'summary.patientPlaceholder': 'Nombre del paciente (opcional)',
      'summary.generatedAt': 'Generado el',
      'summary.periodLabel': 'Período',
      'summary.period.last10': 'Últimas 10 pruebas',
      'summary.period.last30days': 'Últimos 30 días',
      'summary.period.all': 'Todos',
      'summary.col.date': 'Fecha',
      'summary.col.peak': 'Pico',
      'summary.col.recovery1min': 'Pulso tras 1 min',
      'summary.col.drop': 'Caída',
      'summary.col.temperature': 'Temperatura',
      'summary.col.position': 'Posición',
      'summary.col.symptoms': 'Síntomas',
      'summary.pos.standing': 'De pie',
      'summary.pos.sitting': 'Sentado',
      'summary.footer': 'Este documento es un registro personal de entrenamiento generado por la app. No sustituye la evaluación médica. Llévalo a tu consulta para comentarlo con tu médico.',
      'summary.empty': 'Aún no hay pruebas registradas.',
      'summary.tooManyHint': 'Muchos registros seleccionados (puede superar 20 páginas). Considera filtrar por "Últimos 30 días" o "Últimas 10 pruebas" antes de imprimir.',
      'summary.printBlocked': 'Usa el menú → Imprimir → Guardar como PDF.',
      'checkin.title': 'Cómo te sentiste y clima',
      'checkin.subtitle': 'Los campos vacíos quedan como "no informado" (null) en el .json — nunca inventamos valores.',
      'checkin.rpeLabel': 'Esfuerzo percibido (0–10)',
      'checkin.feelingLabel': '¿Cómo te sentiste?',
      'checkin.feelingPlaceholder': 'Ej.: esfuerzo fuerte al final, luego recuperé bien quieto.',
      'checkin.symptomsLabel': 'Síntomas',
      'checkin.redflagAlert': '<strong>Atención médica importante:</strong> marcaste dolor en el pecho, falta de aire inusual, mareo o palpitaciones. Busca evaluación médica y <strong>no repitas la prueba</strong> sin permiso médico.',
      'checkin.weatherTitle': 'Temperatura y humedad del ambiente',
      'checkin.btnWeather': 'Buscar vía GPS',
      'checkin.tempLabel': 'Temperatura (°C)',
      'checkin.humidityLabel': 'Humedad (%)',
      'checkin.weatherHint': 'El móvil no tiene sensor climático. Consultamos Open-Meteo vía GPS o puedes escribirlo manualmente. El calor puede dificultar la recuperación.',
      'checkin.btnGenerate': 'Generar archivos de la sesión',
      'symptom.cansaco': 'Cansancio',
      'symptom.falta_de_ar': 'Falta de aire inusual',
      'symptom.tontura': 'Mareo',
      'symptom.dor_no_peito': 'Dolor en el pecho',
      'symptom.palpitacao': 'Palpitaciones',
      'symptom.nenhum': 'Ninguno',
      'export.title': 'Sesión lista para HR60',
      'export.subtitle': 'Envía estos dos archivos al ordenador y abre HR60 en "Subir vídeo grabado".',
      'export.btnJson': 'Descargar sesión (.json)',
      'export.btnVideo': 'Descargar vídeo (60 s)',
      'export.btnShare': 'Compartir archivos',
      'export.btnCopy': 'Copiar JSON',
      'export.btnNew': 'Nueva sesión',
      'export.viewJson': 'Ver JSON de la sesión',
      'export.notInformed': 'no informado',
      'export.copied': 'JSON copiado al portapapeles.',
      'export.downloaded': 'Archivo descargado.',
      'sum.activity': 'Actividad',
      'sum.duration': 'Duración',
      'sum.distance': 'Distancia GPS',
      'sum.speed': 'Velocidad media',
      'sum.altitude': 'Altitud máxima',
      'sum.weather': 'Clima',
      'sum.rpe': 'Esfuerzo (0–10)',
      'sum.symptoms': 'Síntomas',
      'sum.video': 'Vídeo',
      'footer': 'HR60Play — solo información/educación, no es diagnóstico. Interprétalo con tu cardiólogo.',
      'cloud.accountTitle': 'Sincronización automática (Firebase)',
      'cloud.loggedOut': 'Desconectado',
      'cloud.loggedIn': 'Conectado',
      'cloud.accountHint': 'Inicia sesión con tu cuenta para enviar el vídeo y el JSON directamente a HR60 desktop y recibir la vista previa en tu móvil.',
      'cloud.emailPlaceholder': 'tu@correo.com',
      'cloud.passwordPlaceholder': 'Contraseña (mín. 6 caracteres)',
      'cloud.btnSignIn': 'Entrar',
      'cloud.btnSignUp': 'Crear cuenta',
      'cloud.btnSignOut': 'Cerrar sesión',
      'cloud.btnRetryPending': 'Reenviar pendientes',
      'cloud.retrying': 'Reenviando…',
      'cloud.sendingBanner': 'Estamos reenviando tus datos…',
      'cloud.retrySuccess': '¡Datos reenviados con éxito!',
      'cloud.confirmSignOut': '¿Estás seguro de que quieres salir de HR60Play?',
      'cloud.pendingCount': '{n} entrenamiento(s) guardado(s) offline pendientes de envío.',
      'cloud.myWorkoutsTitle': 'Mis entrenamientos en la nube',
      'cloud.myWorkoutsEmpty': 'Aún no hay entrenamientos enviados.',
      'checkin.cloudConsent': '<strong>Envío automático para análisis en HR60:</strong> autorizo enviar el vídeo del rostro y los datos de esta sesión a mi cuenta privada en Firebase para que mi app HR60 desktop los analice y muestre la vista previa aquí. Sin esta autorización, no se envía nada (aún puedes descargar los archivos).',
      'cloud.syncCardTitle': 'Sincronización y vista previa HR60',
      'cloud.stageUploaded': '1. Enviado',
      'cloud.stageProcessing': '2. Analizando',
      'cloud.stageDone': '3. Listo',
      'cloud.btnSendRetry': 'Enviar ahora / Reintentar',
      'cloud.btnSignInAndSend': 'Entrar y enviar ahora',
      'cloud.btnEnableNotif': 'Activar alertas',
      'cloud.notifActive': 'Alertas activas',
      'cloud.stageFailed': 'Falló',
      'cloud.notifyFailedTitle': 'HR60Play — Error al leer el vídeo',
      'cloud.notifyDoneTitle': 'HR60Play — Resultado listo',
      'cloud.notifyFailedBanner': 'Error de lectura en {id}: {reason}',
      'cloud.notifyDoneBanner': 'Resultado listo para {id}: {peak} → {end} bpm.',
      'cloud.previewTitle': 'Vista previa del resultado (HR60)',
      'cloud.prevPeak': 'Pulso máximo',
      'cloud.prevEnd': 'Pulso a los 60 s',
      'cloud.prevDrop': 'Caída en 1 min',
      'cloud.prevBreathing': 'Respiración',
      'cloud.notMeasured': 'no medido',
      'cloud.btnOpenHr60': 'Ver resultado completo en HR60',
      'cloud.openHr60Note': 'Resultado guardado y disponible en la pantalla Resultado / Sincronización de tu app HR60 en el ordenador.',
      'cloud.msgUploading': 'Enviando vídeo y JSON a treinos/{id}… {pct}%',
      'cloud.msgWaitingAnalysis': '¡Enviado! Analizando en HR60 desktop, espera…',
      'cloud.msgProcessing': 'HR60 desktop está analizando tu vídeo, espera…',
      'cloud.msgDone': 'Análisis completado por HR60.',
      'cloud.msgFailed': 'No se pudo completar el análisis en HR60.',
      'cloud.msgNoConsent': 'Envío automático desactivado (sin consentimiento en la nube). Usa los botones de abajo para descargar.',
      'cloud.msgNoAccount': 'Inicia sesión en tu cuenta HR60Play (paso 1) para activar el envío automático. Tus archivos siguen disponibles abajo.',
      'cloud.msgNoVideo': 'Sin vídeo grabado en esta sesión — súbelo manualmente en HR60 o descarga el .json abajo.',
      'cloud.msgRetryScheduled': 'Falló la conexión; los archivos siguen seguros en tu móvil y reintentaremos en {s} s.',
    },
    zh: {
      'hp.companion': 'HR60 手机伴侣',
      'step.setup': '准备',
      'step.workout': '训练',
      'step.recovery': '60秒',
      'step.checkin': '感受',
      'step.export': '发送',
      'setup.helpTitle': '医疗安全与传感器说明',
      'setup.title': '准备训练',
      'setup.subtitle': '用手机记录训练并拍摄 60 秒恢复视频，然后导出数据包（.json + 视频）在 HR60 中分析。',
      'setup.medicalWarning': '<strong>仅在获得医生许可后进行：</strong>未经医生同意切勿开始中高强度运动。若出现胸痛、异常呼吸困难、头晕或心悸请立即停止。切勿自行更改药物。',
      'setup.honestLimits': '<strong>手机实际可测：</strong>GPS（有信号时的距离、速度和海拔）、加速度计/陀螺仪（运动状态）、前置摄像头（60秒视频）以及通过 Open-Meteo 获取环境天气（手机没有空气温湿度传感器）。<strong>无法测量：</strong>出汗量、体温或无专用传感器时的直接心率。',
      'setup.chooseActivity': '选择运动项目',
      'setup.consentCheck': '我理解本工具仅供参考与科普（非医疗诊断），数据仅保存在本地设备，且我已获得医生运动许可。',
      'setup.consentError': '请先勾选上方同意框再开始。',
      'setup.btnStart': '开始训练',
      'trusted.title': '紧急联系人（警示求助）',
      'trusted.hint': '仅当您在测试中标记了警示症状时才会使用。未经您确认绝不会发送任何信息。',
      'trusted.nameLabel': '亲属或紧急联系人姓名',
      'trusted.namePlaceholder': '例如：家人',
      'trusted.phoneLabel': '含区号的电话号码（WhatsApp）',
      'trusted.phonePlaceholder': '例如：+86 138 0000 0000',
      'trusted.btnSave': '保存联系人',
      'trusted.btnClear': '删除',
      'trusted.savedOk': '联系人仅保存在当前设备本地。',
      'trusted.clearedOk': '联系人已删除。',
      'trusted.errInvalid': '请填写姓名和有效的含区号电话号码。',
      'trusted.notSet': '未设置',
      'trusted.btnNotify': '通知 {name}',
      'trusted.setupInvite': '添加紧急联系人以便一键通知',
      'trusted.waMessage': '你好，{contact}。我正在使用 HR60 进行恢复测试，并标记了警示症状（{symptoms}）。请现在给我打个电话好吗？{user}',
      'light.btnOpen': '测试光线与摄像头 (5 秒)',
      'light.title': '光线与摄像头快速测试',
      'light.subtitle': '运动前请面向摄像头 5 秒——不会录制或保存任何内容。',
      'light.testing': '正在检测光线… {s} 秒',
      'light.btnRetry': '重新测试 (5 秒)',
      'light.btnClose': '关闭并继续',
      'light.resOk': '光线良好，适合测量。可以开始训练了！',
      'light.resGlareFlicker': '反光过强或灯光闪烁——开始前请调整位置或避开直射光。',
      'light.resDark': '环境过暗——开始前请移至光线更充足的地方。',
      'light.resNoFace': '未检测到面部——请调整手机高度。',
      'light.resNoFrames': '无法读取摄像头画面——请检查权限后重试。',
      'activity.remo': '室内划船机',
      'activity.esteira': '跑步机',
      'activity.bike': '室内单车',
      'activity.outra': '其他',
      'workout.title': '训练进行中',
      'workout.hint': '轻度热身 3–5 分钟后，进行约 2 分钟中高强度运动（用力程度 5–7 分，满分 10）。停止后点击“我已停止”录制 60 秒恢复视频。',
      'workout.distance': '距离 (GPS)',
      'workout.speed': '平均速度',
      'workout.altitude': '最高海拔',
      'workout.btnStop': '我已停止 — 进入 60 秒恢复',
      'workout.btnCancel': '取消本次记录',
      'status.gpsWaiting': 'GPS：等待信号…',
      'status.gpsActive': 'GPS 已连接（±{acc} 米）',
      'status.gpsUnavailable': 'GPS 不可用（将记为未提供）',
      'status.motionWaiting': '运动传感器：等待读数…',
      'status.motionDetected': '已检测到运动（{n} 次读数）',
      'status.motionUnavailable': '此浏览器无法读取加速度计/陀螺仪',
      'status.weatherWaiting': '天气：等待 GPS…',
      'status.weatherFetching': '天气：正在请求 Open-Meteo…',
      'status.weatherOk': '天气（Open-Meteo）：{temp} °C · {hum}%',
      'status.weatherUnavailable': '暂无法获取天气（可在结束时手动填写）',
      'recovery.title': '恢复阶段 — 录制 60 秒',
      'recovery.instruction': '静止面对前置摄像头，保持面部柔和正面光线（避免逆光）。我们将录制 62 秒，以确保 HR60 获得完整 60 秒窗口。',
      'recovery.recBadge': '● 录制中',
      'recovery.btnRecord': '开始录制（60 秒）',
      'recovery.btnFinish': '结束录制并继续',
      'recovery.btnSkip': '无视频继续（使用系统相机拍摄）',
      'recovery.camError': '此处无法打开前置摄像头（手机端需 HTTPS 及相机权限）。您可继续流程，稍后在 HR60 中附加系统相机拍摄的视频。',
      'recovery.faceHint': '请将面部对准椭圆框',
      'recovery.faceOk': '已对准 — 请保持静止',
      'recovery.faceMove': '请尽量保持不动',
      'recovery.faceCenter': '请将面部移至椭圆框中央',
      'rest.voice.holdStill': '请保持不动，看着摄像头。',
      'rest.voice.30s': '还剩30秒。',
      'rest.voice.10s': '还剩10秒。',
      'rest.voice.done': '完成了，可以休息了！',
      'rest.voice.unavailable': '语音不可用 — 请查看屏幕提示。',
      'rest.voice.repeat': '重播提示',
      'summary.btnOpen': '生成就诊摘要',
      'summary.modalTitle': '分享结果',
      'summary.shareBy': '分享方式：',
      'summary.shareAll': '一键分享',
      'summary.btnCopyImage': '复制图片',
      'summary.imageReady': 'PNG 图片已复制并保存！可直接粘贴或作为附件发送。',
      'summary.btnPrint': '打印 / 保存 PDF',
      'summary.btnShare': '分享（微信、WhatsApp、邮件…）',
      'summary.btnShareImage': '分享图片（WhatsApp / 邮件）',
      'summary.btnDownloadImage': '下载图片 (.png)',
      'summary.cardHighlight': '训练摘要',
      'summary.cardHistory': '历史记录',
      'summary.imageSaved': '图片已保存！可在 WhatsApp 或邮件中直接发送。',
      'summary.tagline': '科学训练 · 健康进阶',
      'summary.btnCopy': '复制摘要',
      'summary.btnWhatsapp': 'WhatsApp',
      'summary.btnEmail': '邮件',
      'summary.copied': '摘要已复制！可直接粘贴发送。',
      'summary.btnClose': '关闭',
      'summary.title': '个人训练记录 — 非医学诊断',
      'summary.subtitle': '就诊时供医生参考的摘要',
      'summary.patientLabel': '患者姓名',
      'summary.patientPlaceholder': '患者姓名（可选）',
      'summary.generatedAt': '生成时间',
      'summary.periodLabel': '时间范围',
      'summary.period.last10': '最近10次',
      'summary.period.last30days': '最近30天',
      'summary.period.all': '全部',
      'summary.col.date': '日期',
      'summary.col.peak': '峰值',
      'summary.col.recovery1min': '1分钟后心率',
      'summary.col.drop': '下降',
      'summary.col.temperature': '体温',
      'summary.col.position': '体位',
      'summary.col.symptoms': '症状',
      'summary.pos.standing': '站立',
      'summary.pos.sitting': '坐姿',
      'summary.footer': '本文件为应用生成的个人训练记录，不能替代医学评估。请在就诊时携带并与您的医生讨论。',
      'summary.empty': '尚无测试记录。',
      'summary.tooManyHint': '所选记录较多（可能超过20页）。建议在打印前筛选“最近30天”或“最近10次”。',
      'summary.printBlocked': '请使用浏览器菜单 → 打印 → 另存为 PDF。',
      'checkin.title': '主观感受与环境天气',
      'checkin.subtitle': '留空字段在 .json 中将保持为 null（未提供），我们从不编造数据。',
      'checkin.rpeLabel': '主观用力程度（0–10）',
      'checkin.feelingLabel': '您感觉如何？',
      'checkin.feelingPlaceholder': '例如：最后阶段比较吃力，静止后恢复平稳。',
      'checkin.symptomsLabel': '症状',
      'checkin.redflagAlert': '<strong>重要医疗警示：</strong>您勾选了胸痛、异常呼吸困难、头晕或心悸。请尽快就医评估，<strong>未经医生许可切勿重复测试</strong>。',
      'checkin.weatherTitle': '环境温度与湿度',
      'checkin.btnWeather': '通过 GPS 获取',
      'checkin.tempLabel': '温度 (°C)',
      'checkin.humidityLabel': '湿度 (%)',
      'checkin.weatherHint': '手机没有空气温湿度传感器，我们通过 GPS 向 Open-Meteo 查询或由您手动输入。高温可能影响心率恢复。',
      'checkin.btnGenerate': '生成会话文件',
      'symptom.cansaco': '疲劳',
      'symptom.falta_de_ar': '异常呼吸困难',
      'symptom.tontura': '头晕',
      'symptom.dor_no_peito': '胸痛',
      'symptom.palpitacao': '心悸',
      'symptom.nenhum': '无',
      'export.title': '会话已就绪，可导入 HR60',
      'export.subtitle': '将这两个文件传至电脑，并在 HR60 中打开“上传录制视频”。',
      'export.btnJson': '下载会话 (.json)',
      'export.btnVideo': '下载视频 (60 秒)',
      'export.btnShare': '分享文件',
      'export.btnCopy': '复制 JSON',
      'export.btnNew': '开始新会话',
      'export.viewJson': '查看会话 JSON',
      'export.notInformed': '未提供',
      'export.copied': '已复制 JSON 到剪贴板。',
      'export.downloaded': '文件已下载。',
      'sum.activity': '运动项目',
      'sum.duration': '时长',
      'sum.distance': 'GPS 距离',
      'sum.speed': '平均速度',
      'sum.altitude': '最高海拔',
      'sum.weather': '天气',
      'sum.rpe': '主观用力 (0–10)',
      'sum.symptoms': '症状',
      'sum.video': '视频',
      'footer': 'HR60Play — 仅供参考和科普，不作诊断依据。请与您的心脏科医生共同解读。',
      'cloud.accountTitle': '自动云同步（Firebase）',
      'cloud.loggedOut': '未登录',
      'cloud.loggedIn': '已连接',
      'cloud.accountHint': '登录您的账号即可将视频与 JSON 直接传给电脑端 HR60，并在手机上查看实时结果预览。',
      'cloud.emailPlaceholder': 'you@email.com',
      'cloud.passwordPlaceholder': '密码（至少 6 位）',
      'cloud.btnSignIn': '登录',
      'cloud.btnSignUp': '注册',
      'cloud.btnSignOut': '退出',
      'cloud.btnRetryPending': '重传待发队列',
      'cloud.retrying': '正在重传…',
      'cloud.sendingBanner': '正在重新发送您的数据…',
      'cloud.retrySuccess': '数据已成功重新发送！',
      'cloud.confirmSignOut': '确定要退出 HR60Play 吗？',
      'cloud.pendingCount': '有 {n} 条离线记录等待上传。',
      'cloud.myWorkoutsTitle': '云端训练记录',
      'cloud.myWorkoutsEmpty': '暂无已上传记录。',
      'checkin.cloudConsent': '<strong>自动上传至 HR60 分析：</strong>我授权将包含人脸的视频和本次训练数据上传至我本人的 Firebase 私有账号，由我的电脑端 HR60 分析并在此显示预览。未勾选则绝不上传（您仍可本地下载文件）。',
      'cloud.syncCardTitle': 'HR60 同步与结果预览',
      'cloud.stageUploaded': '1. 已上传',
      'cloud.stageProcessing': '2. 分析中',
      'cloud.stageDone': '3. 已完成',
      'cloud.btnSendRetry': '立即发送 / 重试',
      'cloud.btnSignInAndSend': '登录并立即发送',
      'cloud.btnEnableNotif': '开启提醒',
      'cloud.notifActive': '提醒已开启',
      'cloud.stageFailed': '失败',
      'cloud.notifyFailedTitle': 'HR60Play — 视频读取失败',
      'cloud.notifyDoneTitle': 'HR60Play — 分析已完成',
      'cloud.notifyFailedBanner': '{id} 读取失败：{reason}',
      'cloud.notifyDoneBanner': '{id} 分析完成：{peak} → {end} bpm。',
      'cloud.previewTitle': '结果预览（HR60）',
      'cloud.prevPeak': '峰值心率',
      'cloud.prevEnd': '60 秒心率',
      'cloud.prevDrop': '1 分钟下降',
      'cloud.prevBreathing': '呼吸频率',
      'cloud.notMeasured': '未测得',
      'cloud.btnOpenHr60': '在 HR60 中查看完整结果',
      'cloud.openHr60Note': '结果已保存至电脑端 HR60 应用的“结果 / 云同步”页面。',
      'cloud.msgUploading': '正在上传视频与 JSON 至 treinos/{id}… {pct}%',
      'cloud.msgWaitingAnalysis': '已上传！电脑端 HR60 正在分析，请稍候…',
      'cloud.msgProcessing': '电脑端 HR60 正在分析您的视频，请稍候…',
      'cloud.msgDone': 'HR60 已完成分析。',
      'cloud.msgFailed': 'HR60 未能完成分析。',
      'cloud.msgNoConsent': '未开启自动上传（未授权云端上传）。请使用下方按钮手动下载。',
      'cloud.msgNoAccount': '请先在第 1 步登录您的 HR60Play 账号以启用自动上传；文件仍可从下方下载。',
      'cloud.msgNoVideo': '本次未录制视频 — 请在 HR60 手动上传或下载下方 .json。',
      'cloud.msgRetryScheduled': '网络异常；文件已安全保留在本机，将在 {s} 秒后自动重试。',
    },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STRINGS };
  }
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  const $ = (id) => document.getElementById(id);
  const STEPS = ['setup', 'workout', 'recovery', 'checkin', 'export'];
  let lang = 'pt';

  function t(key) {
    const dict = STRINGS[lang] || STRINGS.pt;
    return dict[key] !== undefined ? dict[key] : (STRINGS.pt[key] || key);
  }

  function applyLang(nextLang) {
    if (!STRINGS[nextLang]) nextLang = 'pt';
    lang = nextLang;
    try { window.localStorage.setItem('hr60play:lang', lang); } catch (_) {}
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : (lang === 'zh' ? 'zh-CN' : lang);
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    const sel = $('hp-lang-select');
    if (sel) sel.value = lang;
    const pill = $('hp-current-step-pill');
    if (pill) pill.textContent = t('step.' + currentStep);
    refreshStatusText();
    if (currentStep === 'export' && generatedSession) renderExportSummary();
  }

  function formatLocalIso(date) {
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(Math.abs(Math.trunc(n))).padStart(2, '0');
    const offMin = -d.getTimezoneOffset();
    const sign = offMin >= 0 ? '+' : '-';
    const hh = pad(Math.floor(Math.abs(offMin) / 60));
    const mm = pad(Math.abs(offMin) % 60);
    return (
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) +
      sign + hh + ':' + mm
    );
  }

  function fmtClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * (Math.sin(dLon / 2) ** 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Estado da sessão atual
  let currentStep = 'setup';
  let sessionActivity = 'remo';
  let startedAtDate = null;
  let endedAtDate = null;
  let workoutTimerId = null;

  // Sensores
  let gpsWatchId = null;
  let gpsState = 'waiting'; // 'waiting' | 'active' | 'unavailable'
  let gpsLastAcc = null;
  let gpsFixes = 0;
  let lastPoint = null;
  let totalDistanceM = 0;
  let maxAltitudeM = null;
  let firstCoords = null;

  let motionHandler = null;
  let orientHandler = null;
  let motionState = 'waiting'; // 'waiting' | 'detected' | 'unavailable'
  let motionSamples = 0;

  let weatherState = 'waiting'; // 'waiting' | 'fetching' | 'ok' | 'unavailable'
  let weatherTempC = null;
  let weatherHumidityPct = null;
  let weatherSource = null;

  let wakeLock = null;

  // Câmera e gravação
  let camStream = null;
  let mediaRecorder = null;
  let stopFaceGuide = null;
  let recChunks = [];
  let recTimerId = null;
  let recRemainingSec = REC_TARGET_SEC;
  let recordedBlob = null;
  let recordedFileName = null;
  const restVoice = (typeof window !== 'undefined' && window.HR60SpeechGuide)
    ? window.HR60SpeechGuide.createRestVoiceController({
        getLocale: () => lang,
        t,
        onPrompt: (text) => {
          const b = $('hp-voice-banner');
          const c = $('hp-voice-caption');
          if (c) c.textContent = text;
          if (b) b.classList.remove('hidden');
        },
        onUnavailable: () => {
          const b = $('hp-voice-banner');
          const u = $('hp-voice-unavailable');
          if (u) { u.textContent = t('rest.voice.unavailable'); u.classList.remove('hidden'); }
          if (b) b.classList.remove('hidden');
        },
      })
    : null;
  if (typeof window !== 'undefined' && window.HR60SpeechGuide) {
    window.HR60SpeechGuide.preloadVoices();
  }
  function formatSessionId(date) {
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(Math.max(0, Math.trunc(n))).padStart(2, '0');
    return (
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds())
    );
  }

  let rpeValue = null;
  let generatedSession = null;
  let currentSessionId = null;
  let currentVideoExt = 'mp4';
  let unsubscribeDoc = null;
  let unsubscribeList = null;
  let knownTreinoStatuses = new Map();
  let initialTreinosLoaded = false;
  let retryTimerId = null;
  let retryAttempt = 0;

  function showStep(step, opts) {
    if (step !== 'recovery' && restVoice && !(opts && opts.keepVoice)) restVoice.stop();
    currentStep = step;
    for (const s of STEPS) {
      const el = $('hp-' + s);
      if (el) el.classList.toggle('hidden', s !== step);
    }
    const idx = STEPS.indexOf(step);
    document.querySelectorAll('.hp-steps li').forEach((li, i) => {
      li.classList.toggle('active', i === idx);
      li.classList.toggle('done', i < idx);
    });
    const pill = $('hp-current-step-pill');
    if (pill) pill.textContent = t('step.' + step);
    window.scrollTo(0, 0);
  }

  function refreshStatusText() {
    const gEl = $('hp-gps-status');
    if (gEl) {
      gEl.classList.toggle('ok', gpsState === 'active');
      gEl.classList.toggle('warn', gpsState === 'unavailable');
      gEl.textContent = gpsState === 'active'
        ? t('status.gpsActive').replace('{acc}', String(Math.round(gpsLastAcc || 0)))
        : t(gpsState === 'unavailable' ? 'status.gpsUnavailable' : 'status.gpsWaiting');
    }
    const mEl = $('hp-motion-status');
    if (mEl) {
      mEl.classList.toggle('ok', motionState === 'detected');
      mEl.classList.toggle('warn', motionState === 'unavailable');
      mEl.textContent = motionState === 'detected'
        ? t('status.motionDetected').replace('{n}', String(motionSamples))
        : t(motionState === 'unavailable' ? 'status.motionUnavailable' : 'status.motionWaiting');
    }
    const wEl = $('hp-weather-status');
    if (wEl) {
      wEl.classList.toggle('ok', weatherState === 'ok');
      wEl.classList.toggle('warn', weatherState === 'unavailable');
      if (weatherState === 'ok' && weatherTempC !== null) {
        wEl.textContent = t('status.weatherOk')
          .replace('{temp}', String(weatherTempC))
          .replace('{hum}', weatherHumidityPct !== null ? String(weatherHumidityPct) : '—');
      } else {
        wEl.textContent = t(
          weatherState === 'fetching' ? 'status.weatherFetching'
            : (weatherState === 'unavailable' ? 'status.weatherUnavailable' : 'status.weatherWaiting')
        );
      }
    }
    const actPill = $('hp-workout-act-pill');
    if (actPill) actPill.textContent = t('activity.' + sessionActivity);
  }

  async function acquireWakeLock() {
    try {
      if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (_) { /* não suportado ou negado — segue normalmente */ }
  }

  function releaseWakeLock() {
    try {
      if (wakeLock && typeof wakeLock.release === 'function') wakeLock.release();
    } catch (_) {}
    wakeLock = null;
  }

  async function fetchOpenMeteo(lat, lon) {
    if (typeof fetch !== 'function' || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      weatherState = 'unavailable';
      refreshStatusText();
      return false;
    }
    weatherState = 'fetching';
    refreshStatusText();
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
    try {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' +
        encodeURIComponent(lat.toFixed(4)) +
        '&longitude=' + encodeURIComponent(lon.toFixed(4)) +
        '&current=temperature_2m,relative_humidity_2m';
      const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!resp.ok) throw new Error('http-' + resp.status);
      const data = await resp.json();
      const cur = data && data.current ? data.current : null;
      const tVal = cur && Number.isFinite(Number(cur.temperature_2m)) ? Math.round(Number(cur.temperature_2m) * 10) / 10 : null;
      const hVal = cur && Number.isFinite(Number(cur.relative_humidity_2m)) ? Math.round(Number(cur.relative_humidity_2m)) : null;
      if (tVal === null && hVal === null) throw new Error('empty-weather');
      weatherTempC = tVal;
      weatherHumidityPct = hVal;
      weatherSource = 'open-meteo';
      weatherState = 'ok';
      if ($('hp-temp') && tVal !== null && !$('hp-temp').value) $('hp-temp').value = String(tVal);
      if ($('hp-humidity') && hVal !== null && !$('hp-humidity').value) $('hp-humidity').value = String(hVal);
      refreshStatusText();
      return true;
    } catch (_) {
      weatherState = 'unavailable';
      refreshStatusText();
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function updateWorkoutGpsUi() {
    const dEl = $('hp-gps-distance');
    const sEl = $('hp-gps-speed');
    const aEl = $('hp-gps-altitude');
    const elapsedSec = startedAtDate ? Math.max(0, (Date.now() - startedAtDate.getTime()) / 1000) : 0;
    if (gpsFixes >= 1) {
      const distKm = Math.round((totalDistanceM / 1000) * 100) / 100;
      if (dEl) dEl.textContent = distKm.toFixed(2) + ' km';
      if (sEl) {
        if (gpsFixes >= 2 && elapsedSec >= 5 && totalDistanceM > 0) {
          const kmh = Math.round(((totalDistanceM / 1000) / (elapsedSec / 3600)) * 10) / 10;
          sEl.textContent = kmh.toFixed(1) + ' km/h';
        } else {
          sEl.textContent = '0.0 km/h';
        }
      }
      if (aEl) aEl.textContent = maxAltitudeM !== null ? Math.round(maxAltitudeM) + ' m' : '—';
    } else {
      if (dEl) dEl.textContent = '—';
      if (sEl) sEl.textContent = '—';
      if (aEl) aEl.textContent = '—';
    }
  }

  function startSensors() {
    gpsState = 'waiting';
    gpsFixes = 0;
    lastPoint = null;
    totalDistanceM = 0;
    maxAltitudeM = null;
    firstCoords = null;
    motionState = 'waiting';
    motionSamples = 0;
    weatherState = 'waiting';
    weatherTempC = null;
    weatherHumidityPct = null;
    weatherSource = null;

    if (navigator.geolocation && typeof navigator.geolocation.watchPosition === 'function') {
      gpsWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          const c = pos && pos.coords ? pos.coords : null;
          if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return;
          gpsState = 'active';
          gpsFixes += 1;
          gpsLastAcc = c.accuracy;
          if (Number.isFinite(c.altitude)) {
            maxAltitudeM = maxAltitudeM === null ? c.altitude : Math.max(maxAltitudeM, c.altitude);
          }
          const nowMs = pos.timestamp || Date.now();
          if (lastPoint && (!Number.isFinite(c.accuracy) || c.accuracy <= 60)) {
            const dt = (nowMs - lastPoint.ts) / 1000;
            const d = haversineMeters(lastPoint.lat, lastPoint.lon, c.latitude, c.longitude);
            if (dt > 0.4 && d >= 2 && d / dt <= 15) {
              totalDistanceM += d;
              lastPoint = { lat: c.latitude, lon: c.longitude, ts: nowMs };
            }
          } else if (!lastPoint && (!Number.isFinite(c.accuracy) || c.accuracy <= 80)) {
            lastPoint = { lat: c.latitude, lon: c.longitude, ts: nowMs };
          }
          if (!firstCoords) {
            firstCoords = { lat: c.latitude, lon: c.longitude };
            fetchOpenMeteo(c.latitude, c.longitude);
          }
          updateWorkoutGpsUi();
          refreshStatusText();
        },
        () => {
          if (gpsFixes === 0) {
            gpsState = 'unavailable';
            if (weatherState === 'waiting') weatherState = 'unavailable';
            refreshStatusText();
          }
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    } else {
      gpsState = 'unavailable';
      weatherState = 'unavailable';
    }

    if (typeof window.DeviceMotionEvent !== 'undefined') {
      motionHandler = (ev) => {
        const a = ev.acceleration || ev.accelerationIncludingGravity;
        if (!a) return;
        const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
        if (Number.isFinite(mag) && mag > 0.2) {
          motionSamples += 1;
          motionState = 'detected';
          if (motionSamples % 15 === 1) refreshStatusText();
        }
      };
      window.addEventListener('devicemotion', motionHandler);
    } else {
      motionState = 'unavailable';
    }

    if (typeof window.DeviceOrientationEvent !== 'undefined') {
      orientHandler = () => {
        motionSamples += 1;
        motionState = 'detected';
      };
      window.addEventListener('deviceorientation', orientHandler, { passive: true });
    }
    refreshStatusText();
  }

  function stopSensors() {
    if (gpsWatchId !== null && navigator.geolocation) {
      try { navigator.geolocation.clearWatch(gpsWatchId); } catch (_) {}
      gpsWatchId = null;
    }
    if (motionHandler) {
      window.removeEventListener('devicemotion', motionHandler);
      motionHandler = null;
    }
    if (orientHandler) {
      window.removeEventListener('deviceorientation', orientHandler);
      orientHandler = null;
    }
  }

  async function requestMotionPermissionsOnTap() {
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        await DeviceMotionEvent.requestPermission();
      }
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        await DeviceOrientationEvent.requestPermission();
      }
    } catch (_) { /* usuário negou ou não exigido */ }
  }

  function stopCamera(opts) {
    if (restVoice && !(opts && opts.keepVoice)) restVoice.stop();
    if (stopFaceGuide) { try { stopFaceGuide(); } catch (_) {} stopFaceGuide = null; }
    if (recTimerId) { clearInterval(recTimerId); recTimerId = null; }
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      try { mediaRecorder.stop(); } catch (_) {}
    }
    mediaRecorder = null;
    if (camStream) {
      for (const tr of camStream.getTracks()) {
        try { tr.stop(); } catch (_) {}
      }
      camStream = null;
    }
    const v = $('hp-cam-preview');
    if (v) v.srcObject = null;
  }

  async function initCameraPreview() {
    const errEl = $('hp-cam-error');
    const recBtn = $('hp-btn-rec-start');
    const stopBtn = $('hp-btn-rec-stop');
    const badge = $('hp-rec-badge');
    const bar = $('hp-rec-bar');
    if (errEl) errEl.classList.add('hidden');
    if (badge) badge.classList.add('hidden');
    if (stopBtn) stopBtn.classList.add('hidden');
    if (recBtn) { recBtn.classList.remove('hidden'); recBtn.disabled = false; }
    if ($('hp-voice-banner')) $('hp-voice-banner').classList.add('hidden');
    if ($('hp-voice-unavailable')) $('hp-voice-unavailable').classList.add('hidden');
    if (bar) bar.style.width = '0%';
    recRemainingSec = REC_TARGET_SEC;
    if ($('hp-rec-timer')) $('hp-rec-timer').textContent = fmtClock(REC_TARGET_SEC);

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
      if (errEl) { errEl.textContent = t('recovery.camError'); errEl.classList.remove('hidden'); }
      if (recBtn) recBtn.disabled = true;
      return;
    }
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      const v = $('hp-cam-preview');
      if (v) v.srcObject = camStream;
      const overlay = $('hp-face-overlay');
      const guidePill = $('hp-face-guide-pill');
      if (v && overlay && window.HR60PlayFaceGuide && typeof window.HR60PlayFaceGuide.startFaceGuide === 'function') {
        if (stopFaceGuide) { try { stopFaceGuide(); } catch (_) {} }
        stopFaceGuide = window.HR60PlayFaceGuide.startFaceGuide(v, overlay, (state) => {
          if (!guidePill) return;
          guidePill.classList.toggle('ok', state === 'ok');
          guidePill.textContent = t(
            state === 'ok' ? 'recovery.faceOk'
              : (state === 'move' ? 'recovery.faceMove'
                : (state === 'center' ? 'recovery.faceCenter' : 'recovery.faceHint'))
          );
        });
      }
    } catch (_) {
      if (errEl) { errEl.textContent = t('recovery.camError'); errEl.classList.remove('hidden'); }
      if (recBtn) recBtn.disabled = true;
    }
  }

  function pickRecorderMime() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    const candidates = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm;codecs=h264', 'video/webm'];
    for (const m of candidates) {
      if (MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  function startRecording60s() {
    if (!camStream) return;
    recChunks = [];
    recordedBlob = null;
    recordedFileName = null;
    const mime = pickRecorderMime();
    const opts = mime
      ? { mimeType: mime, videoBitsPerSecond: 2500000 }
      : { videoBitsPerSecond: 2500000 };
    try {
      mediaRecorder = new MediaRecorder(camStream, opts);
    } catch (_) {
      mediaRecorder = mime ? new MediaRecorder(camStream, { mimeType: mime }) : new MediaRecorder(camStream);
    }
    const chosenType = mediaRecorder.mimeType || mime || 'video/webm';
    const ext = chosenType.includes('mp4') ? 'mp4' : 'webm';
    currentVideoExt = ext;
    const stamp = formatLocalIso(new Date()).replace(/[:+]/g, '-').slice(0, 19);

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
    };
    mediaRecorder.onstop = () => {
      if (recChunks.length > 0) {
        recordedBlob = new Blob(recChunks, { type: chosenType });
        recordedFileName = 'hr60play-' + sessionActivity + '-' + stamp + '.' + ext;
      }
      const completed = recRemainingSec <= 0;
      stopCamera({ keepVoice: completed });
      showStep('checkin', { keepVoice: completed });
    };

    try {
      mediaRecorder.start(1000);
    } catch (_) {
      mediaRecorder.start();
    }
    if ($('hp-btn-rec-start')) $('hp-btn-rec-start').classList.add('hidden');
    if ($('hp-btn-rec-stop')) $('hp-btn-rec-stop').classList.remove('hidden');
    if ($('hp-rec-badge')) $('hp-rec-badge').classList.remove('hidden');

    recRemainingSec = REC_TARGET_SEC;
    if ($('hp-rec-timer')) $('hp-rec-timer').textContent = fmtClock(recRemainingSec);
    if (restVoice) restVoice.start();
    recTimerId = setInterval(() => {
      recRemainingSec -= 1;
      if ($('hp-rec-timer')) $('hp-rec-timer').textContent = fmtClock(Math.max(0, recRemainingSec));
      if ($('hp-rec-bar')) {
        const pct = Math.min(100, ((REC_TARGET_SEC - recRemainingSec) / REC_TARGET_SEC) * 100);
        $('hp-rec-bar').style.width = pct + '%';
      }
      if (restVoice) restVoice.tick(recRemainingSec);
      if (recRemainingSec <= 0) {
        clearInterval(recTimerId);
        recTimerId = null;
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          mediaRecorder.stop();
        }
      }
    }, 1000);
  }

  function selectedSymptoms() {
    const out = [];
    document.querySelectorAll('#hp-symptoms input[name="hp-symptom"]').forEach((cb) => {
      if (cb.checked && VALID_SYMPTOMS.includes(cb.value)) out.push(cb.value);
    });
    return out;
  }

  const LS_HP_TRUSTED = 'hr60play:contato_confianca';
  function refreshHpTrustedUi() {
    if (!window.HR60TrustedContact) return;
    const c = window.HR60TrustedContact.loadContact(window.localStorage, LS_HP_TRUSTED);
    const badge = $('hp-trusted-badge');
    if (badge) {
      badge.classList.toggle('ok', Boolean(c));
      badge.textContent = c ? c.name : t('trusted.notSet');
    }
    if ($('hp-trusted-name') && document.activeElement !== $('hp-trusted-name')) {
      $('hp-trusted-name').value = c ? c.name : '';
    }
    if ($('hp-trusted-phone') && document.activeElement !== $('hp-trusted-phone')) {
      $('hp-trusted-phone').value = c ? (c.rawPhone || c.phone) : '';
    }
    updateRedFlagBanner();
  }

  function updateRedFlagBanner() {
    const syms = selectedSymptoms();
    const hasFlag = syms.some((s) => RED_FLAGS.has(s));
    if ($('hp-redflag-alert')) $('hp-redflag-alert').classList.toggle('hidden', !hasFlag);
    const helpBtn = $('hp-btn-redflag-help');
    const setupBtn = $('hp-btn-redflag-setup');
    if (hasFlag && helpBtn && setupBtn && window.HR60TrustedContact) {
      const c = window.HR60TrustedContact.loadContact(window.localStorage, LS_HP_TRUSTED);
      if (c) {
        helpBtn.textContent = t('trusted.btnNotify').replace('{name}', c.name);
        helpBtn.classList.remove('hidden');
        setupBtn.classList.add('hidden');
      } else {
        helpBtn.classList.add('hidden');
        setupBtn.classList.remove('hidden');
      }
    }
    return hasFlag;
  }

  function buildFinalSessionObject() {
    const elapsedSec = startedAtDate && endedAtDate
      ? Math.max(0, (endedAtDate.getTime() - startedAtDate.getTime()) / 1000)
      : 0;
    const distanceKm = gpsFixes >= 1 ? Math.round((totalDistanceM / 1000) * 1000) / 1000 : null;
    const avgSpeedKmh = gpsFixes >= 2 && elapsedSec >= 5 && totalDistanceM > 0
      ? Math.round(((totalDistanceM / 1000) / (elapsedSec / 3600)) * 10) / 10
      : null;
    const maxAlt = maxAltitudeM !== null ? Math.round(maxAltitudeM) : null;

    const rawTemp = $('hp-temp') && $('hp-temp').value !== '' ? Number($('hp-temp').value) : NaN;
    const rawHum = $('hp-humidity') && $('hp-humidity').value !== '' ? Number($('hp-humidity').value) : NaN;
    const finalTemp = Number.isFinite(rawTemp) ? rawTemp : null;
    const finalHum = Number.isFinite(rawHum) ? rawHum : null;
    let finalSource = null;
    if (finalTemp !== null || finalHum !== null) {
      finalSource = weatherSource === 'open-meteo' &&
        finalTemp === weatherTempC &&
        finalHum === weatherHumidityPct
        ? 'open-meteo'
        : 'manual';
    }

    const feelingRaw = $('hp-feeling') ? $('hp-feeling').value.trim().slice(0, 240) : '';
    return {
      app: 'HR60Play',
      version: 1,
      activity: sessionActivity,
      startedAt: startedAtDate ? formatLocalIso(startedAtDate) : null,
      endedAt: endedAtDate ? formatLocalIso(endedAtDate) : null,
      gps: {
        distanceKm,
        avgSpeedKmh,
        maxAltitudeM: maxAlt,
      },
      weather: {
        temperatureC: finalTemp,
        humidityPct: finalHum,
        source: finalSource,
      },
      rpe: rpeValue,
      feeling: feelingRaw || null,
      symptoms: selectedSymptoms(),
      videoFile: recordedFileName || null,
    };
  }

  function renderExportSummary() {
    const grid = $('hp-export-summary');
    if (!grid || !generatedSession) return;
    while (grid.firstChild) grid.removeChild(grid.firstChild);
    const ni = t('export.notInformed');
    const durSec = generatedSession.startedAt && generatedSession.endedAt
      ? Math.max(0, Math.round((Date.parse(generatedSession.endedAt) - Date.parse(generatedSession.startedAt)) / 1000))
      : null;

    const wParts = [];
    if (generatedSession.weather.temperatureC !== null) wParts.push(generatedSession.weather.temperatureC + ' °C');
    if (generatedSession.weather.humidityPct !== null) wParts.push(generatedSession.weather.humidityPct + '%');

    const rows = [
      [t('sum.activity'), generatedSession.activity ? t('activity.' + generatedSession.activity) : ni],
      [t('sum.duration'), durSec !== null ? fmtClock(durSec) : ni],
      [t('sum.distance'), generatedSession.gps.distanceKm !== null ? generatedSession.gps.distanceKm.toFixed(2) + ' km' : ni],
      [t('sum.speed'), generatedSession.gps.avgSpeedKmh !== null ? generatedSession.gps.avgSpeedKmh.toFixed(1) + ' km/h' : ni],
      [t('sum.altitude'), generatedSession.gps.maxAltitudeM !== null ? generatedSession.gps.maxAltitudeM + ' m' : ni],
      [t('sum.weather'), wParts.length ? wParts.join(' · ') : ni],
      [t('sum.rpe'), generatedSession.rpe !== null ? (generatedSession.rpe + ' / 10') : ni],
      [t('sum.symptoms'), generatedSession.symptoms.length ? generatedSession.symptoms.map((s) => t('symptom.' + s)).join(', ') : ni],
      [t('sum.video'), generatedSession.videoFile || ni],
    ];
    for (const [label, val] of rows) {
      const tile = document.createElement('div');
      tile.className = 'hp-summary-tile';
      const s = document.createElement('span');
      s.textContent = label;
      const st = document.createElement('strong');
      st.textContent = val;
      tile.appendChild(s);
      tile.appendChild(st);
      grid.appendChild(tile);
    }

    const hasFlag = generatedSession.symptoms.some((s) => RED_FLAGS.has(s));
    if ($('hp-export-redflag')) $('hp-export-redflag').classList.toggle('hidden', !hasFlag);
    if ($('hp-json-preview')) $('hp-json-preview').textContent = JSON.stringify(generatedSession, null, 2);
    if ($('hp-btn-dl-video')) $('hp-btn-dl-video').classList.toggle('hidden', !recordedBlob);
    const shareSupported = typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
    if ($('hp-btn-share')) $('hp-btn-share').classList.toggle('hidden', !shareSupported);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 3000);
    const fb = $('hp-export-feedback');
    if (fb) { fb.textContent = t('export.downloaded'); fb.classList.remove('hidden'); }
  }

  window.addEventListener('DOMContentLoaded', () => {
    let savedLang = 'pt';
    try { savedLang = window.localStorage.getItem('hr60play:lang') || 'pt'; } catch (_) {}
    applyLang(savedLang);

    const langSel = $('hp-lang-select');
    if (langSel) {
      langSel.addEventListener('change', () => applyLang(langSel.value));
    }

    const helpPanel = $('hp-help-panel');
    const helpBtn = $('btn-hp-help');
    function toggleHelp(forceOpen) {
      if (!helpPanel || !helpBtn) return;
      const open = typeof forceOpen === 'boolean' ? forceOpen : helpPanel.classList.contains('hidden');
      helpPanel.classList.toggle('hidden', !open);
      helpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (helpBtn) helpBtn.addEventListener('click', () => toggleHelp());
    if ($('btn-hp-help-close')) $('btn-hp-help-close').addEventListener('click', () => toggleHelp(false));

    $('hp-btn-start').addEventListener('click', async () => {
      const consent = $('hp-consent-check');
      const err = $('hp-setup-error');
      if (!consent || !consent.checked) {
        if (err) { err.textContent = t('setup.consentError'); err.classList.remove('hidden'); }
        return;
      }
      if (err) err.classList.add('hidden');
      const picked = document.querySelector('input[name="hp-activity"]:checked');
      sessionActivity = picked ? picked.value : 'remo';
      await requestMotionPermissionsOnTap();
      await acquireWakeLock();
      startedAtDate = new Date();
      endedAtDate = null;
      recordedBlob = null;
      recordedFileName = null;
      generatedSession = null;
      showStep('workout');
      startSensors();
      $('hp-workout-clock').textContent = '00:00';
      if (workoutTimerId) clearInterval(workoutTimerId);
      workoutTimerId = setInterval(() => {
        $('hp-workout-clock').textContent = fmtClock((Date.now() - startedAtDate.getTime()) / 1000);
      }, 500);
    });

    $('hp-btn-cancel-workout').addEventListener('click', () => {
      if (workoutTimerId) { clearInterval(workoutTimerId); workoutTimerId = null; }
      stopSensors();
      stopCamera();
      releaseWakeLock();
      showStep('setup');
    });

    $('hp-btn-stop-workout').addEventListener('click', async () => {
      if (workoutTimerId) { clearInterval(workoutTimerId); workoutTimerId = null; }
      endedAtDate = new Date();
      stopSensors();
      showStep('recovery');
      await initCameraPreview();
    });

    $('hp-btn-rec-start').addEventListener('click', startRecording60s);
    if ($('hp-btn-voice-repeat')) {
      $('hp-btn-voice-repeat').addEventListener('click', () => {
        if (restVoice) restVoice.repeatLast();
      });
    }
    $('hp-btn-rec-stop').addEventListener('click', () => {
      if (recTimerId) { clearInterval(recTimerId); recTimerId = null; }
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      } else {
        stopCamera();
        showStep('checkin');
      }
    });
    $('hp-btn-rec-skip').addEventListener('click', () => {
      stopCamera();
      recordedBlob = null;
      recordedFileName = null;
      showStep('checkin');
    });

    document.querySelectorAll('#hp-rpe-scale .hp-rpe-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.getAttribute('data-rpe'));
        rpeValue = rpeValue === val ? null : val;
        if ($('hp-rpe-value')) $('hp-rpe-value').textContent = rpeValue !== null ? (rpeValue + ' / 10') : '—';
        document.querySelectorAll('#hp-rpe-scale .hp-rpe-btn').forEach((b) => {
          b.classList.toggle('active', Number(b.getAttribute('data-rpe')) === rpeValue);
        });
      });
    });

    document.querySelectorAll('#hp-symptoms input[name="hp-symptom"]').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.value === 'nenhum' && cb.checked) {
          document.querySelectorAll('#hp-symptoms input[name="hp-symptom"]').forEach((other) => {
            if (other !== cb) other.checked = false;
          });
        } else if (cb.value !== 'nenhum' && cb.checked) {
          document.querySelectorAll('#hp-symptoms input[name="hp-symptom"]').forEach((other) => {
            if (other.value === 'nenhum') other.checked = false;
          });
        }
        updateRedFlagBanner();
      });
    });

    $('hp-btn-fetch-weather').addEventListener('click', () => {
      if (firstCoords) {
        fetchOpenMeteo(firstCoords.lat, firstCoords.lon);
      } else if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            firstCoords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
            fetchOpenMeteo(firstCoords.lat, firstCoords.lon);
          },
          () => { weatherState = 'unavailable'; refreshStatusText(); },
          { timeout: 10000 }
        );
      }
    });

    $('hp-btn-generate').addEventListener('click', () => {
      releaseWakeLock();
      generatedSession = buildFinalSessionObject();
      currentSessionId = formatSessionId(endedAtDate || new Date());
      retryAttempt = 0;
      if (retryTimerId) { clearTimeout(retryTimerId); retryTimerId = null; }
      if (unsubscribeDoc) { try { unsubscribeDoc(); } catch (_) {} unsubscribeDoc = null; }
      renderExportSummary();
      showStep('export');
      handleExportCloudSync();
    });

    $('hp-btn-dl-json').addEventListener('click', () => {
      if (!generatedSession) return;
      const stamp = (generatedSession.endedAt || formatLocalIso(new Date())).replace(/[:+]/g, '-').slice(0, 19);
      const fname = 'hr60play-session-' + stamp + '.json';
      const blob = new Blob([JSON.stringify(generatedSession, null, 2)], { type: 'application/json' });
      triggerDownload(blob, fname);
    });

    $('hp-btn-dl-video').addEventListener('click', () => {
      if (!recordedBlob || !recordedFileName) return;
      triggerDownload(recordedBlob, recordedFileName);
    });

    $('hp-btn-copy-json').addEventListener('click', async () => {
      if (!generatedSession || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(JSON.stringify(generatedSession, null, 2));
        const fb = $('hp-export-feedback');
        if (fb) { fb.textContent = t('export.copied'); fb.classList.remove('hidden'); }
      } catch (_) {}
    });

    $('hp-btn-share').addEventListener('click', async () => {
      if (!generatedSession || typeof navigator.share !== 'function') return;
      const stamp = (generatedSession.endedAt || formatLocalIso(new Date())).replace(/[:+]/g, '-').slice(0, 19);
      const jsonFile = new File(
        [JSON.stringify(generatedSession, null, 2)],
        'hr60play-session-' + stamp + '.json',
        { type: 'application/json' }
      );
      const files = [jsonFile];
      if (recordedBlob && recordedFileName) {
        files.push(new File([recordedBlob], recordedFileName, { type: recordedBlob.type || 'video/mp4' }));
      }
      try {
        if (!navigator.canShare || navigator.canShare({ files })) {
          await navigator.share({ title: 'HR60Play', files });
        } else {
          await navigator.share({ title: 'HR60Play', files: [jsonFile] });
        }
      } catch (_) {}
    });

    $('hp-btn-new').addEventListener('click', () => {
      rpeValue = null;
      if ($('hp-rpe-value')) $('hp-rpe-value').textContent = '—';
      document.querySelectorAll('#hp-rpe-scale .hp-rpe-btn').forEach((b) => b.classList.remove('active'));
      if ($('hp-feeling')) $('hp-feeling').value = '';
      document.querySelectorAll('#hp-symptoms input[name="hp-symptom"]').forEach((cb) => { cb.checked = false; });
      if ($('hp-temp')) $('hp-temp').value = '';
      if ($('hp-humidity')) $('hp-humidity').value = '';
      if ($('hp-redflag-alert')) $('hp-redflag-alert').classList.add('hidden');
      if ($('hp-export-feedback')) $('hp-export-feedback').classList.add('hidden');
      if (unsubscribeDoc) { try { unsubscribeDoc(); } catch (_) {} unsubscribeDoc = null; }
      if (retryTimerId) { clearTimeout(retryTimerId); retryTimerId = null; }
      generatedSession = null;
      currentSessionId = null;
      recordedBlob = null;
      recordedFileName = null;
      showStep('setup');
    });

    // ---- Sincronização Firebase + Fila Offline + Prévia ao Vivo ----------
    function showNotifyBanner(isOk, text) {
      const banner = $('hp-cloud-notify-banner');
      const txt = $('hp-cloud-notify-text');
      if (!banner || !txt) return;
      txt.textContent = text;
      banner.classList.toggle('ok', Boolean(isOk));
      banner.classList.remove('hidden');
    }

    function pushBrowserNotification(title, body) {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(title, { body });
        }
      } catch (_) {}
    }

    function updateNotifButtonUi() {
      const btn = $('hp-btn-enable-notif');
      if (!btn) return;
      if (typeof Notification === 'undefined') {
        btn.classList.add('hidden');
        return;
      }
      const granted = Notification.permission === 'granted';
      btn.textContent = t(granted ? 'cloud.notifActive' : 'cloud.btnEnableNotif');
      btn.disabled = granted;
    }

    let lastCloudTreinos = [];
    function renderCloudWorkoutsList(items) {
      lastCloudTreinos = Array.isArray(items) ? items : [];
      const ul = $('hp-my-treinos-list');
      if (!ul) return;
      while (ul.firstChild) ul.removeChild(ul.firstChild);
      if (!items.length) {
        const li = document.createElement('li');
        li.textContent = t('cloud.myWorkoutsEmpty');
        ul.appendChild(li);
        return;
      }
      for (const tr of items.slice(0, 8)) {
        const sid = tr.id || tr.sessionId;
        const li = document.createElement('li');
        const row = document.createElement('div');
        row.className = 'hp-cloud-list-row';
        const left = document.createElement('span');
        left.textContent = sid + ' · ' + (tr.activity ? t('activity.' + tr.activity) : '');
        const right = document.createElement('strong');
        if (tr.status === 'done' && tr.result) {
          right.textContent = tr.result.peak + '→' + tr.result.end + ' bpm';
          right.style.color = '#166534';
        } else if (tr.status === 'failed') {
          right.textContent = t('cloud.stageFailed');
          right.style.color = '#b91c1c';
        } else {
          right.textContent = t('cloud.stage' + (tr.status === 'processing' ? 'Processing' : 'Uploaded'));
        }
        row.appendChild(left);
        row.appendChild(right);
        li.appendChild(row);
        if (tr.status === 'failed' && tr.errorReason) {
          const errLine = document.createElement('div');
          errLine.className = 'hp-cloud-list-err';
          errLine.textContent = tr.errorReason;
          li.appendChild(errLine);
        }
        ul.appendChild(li);
      }
    }

    function handleTreinosSnapshot(items) {
      renderCloudWorkoutsList(items);
      for (const tr of items) {
        const sid = tr.id || tr.sessionId;
        const prevStatus = knownTreinoStatuses.get(sid);
        knownTreinoStatuses.set(sid, tr.status);
        const transitioned = initialTreinosLoaded && prevStatus && prevStatus !== tr.status;
        if (!transitioned) continue;
        if (tr.status === 'failed') {
          const reason = tr.errorReason || t('cloud.msgFailed');
          showNotifyBanner(false, t('cloud.notifyFailedBanner').replace('{id}', sid).replace('{reason}', reason));
          pushBrowserNotification(t('cloud.notifyFailedTitle'), sid + ': ' + reason);
        } else if (tr.status === 'done' && tr.result) {
          showNotifyBanner(
            true,
            t('cloud.notifyDoneBanner')
              .replace('{id}', sid)
              .replace('{peak}', String(tr.result.peak))
              .replace('{end}', String(tr.result.end)),
          );
          pushBrowserNotification(t('cloud.notifyDoneTitle'), tr.result.summaryText || (sid + ': ' + tr.result.peak + '→' + tr.result.end + ' bpm'));
        }
      }
      initialTreinosLoaded = true;
    }

    function updateCloudAuthUi(user) {
      const headRow = $('hp-cloud-head-row');
      const badge = $('hp-cloud-badge');
      const outBox = $('hp-cloud-logged-out');
      const inBox = $('hp-cloud-logged-in');
      const uEmail = $('hp-auth-user-email');
      const signedIn = Boolean(user && user.uid);
      if (headRow) headRow.classList.toggle('hidden', signedIn);
      if (badge) {
        badge.classList.toggle('ok', signedIn);
        badge.textContent = t(signedIn ? 'cloud.loggedIn' : 'cloud.loggedOut');
      }
      if (outBox) outBox.classList.toggle('hidden', signedIn);
      if (inBox) inBox.classList.toggle('hidden', !signedIn);
      if (uEmail) uEmail.textContent = signedIn ? (user.email || user.uid) : '—';
      updateNotifButtonUi();
      if (unsubscribeList) { try { unsubscribeList(); } catch (_) {} unsubscribeList = null; }
      knownTreinoStatuses = new Map();
      initialTreinosLoaded = false;
      if (signedIn) {
        refreshMyCloudWorkouts();
        const cloud = window.HR60PlayCloud;
        if (cloud && typeof cloud.subscribeMyTreinos === 'function') {
          unsubscribeList = cloud.subscribeMyTreinos(handleTreinosSnapshot);
        }
      }
    }

    async function refreshMyCloudWorkouts() {
      const cloud = window.HR60PlayCloud;
      if (!cloud) return;
      const pend = await cloud.listPending();
      const pendBox = $('hp-pending-box');
      const pendTxt = $('hp-pending-text');
      if (pendBox && pendTxt) {
        pendBox.classList.toggle('hidden', !pend.length);
        if (pend.length) pendTxt.textContent = t('cloud.pendingCount').replace('{n}', String(pend.length));
      }
      if (!cloud.getUser()) return;
      try {
        const items = await cloud.listMyTreinos();
        renderCloudWorkoutsList(items);
      } catch (_) {}
    }

    function applyCloudStageUi(docData) {
      const st = docData && docData.status ? docData.status : 'uploaded';
      const pill = $('hp-cloud-stage-pill');
      const msgEl = $('hp-cloud-status-msg');
      const errEl = $('hp-cloud-error-msg');
      const prevBox = $('hp-preview-box');
      if (errEl) errEl.classList.add('hidden');
      document.querySelectorAll('#hp-stage-steps span').forEach((sp) => {
        const s = sp.getAttribute('data-stage');
        sp.classList.remove('active', 'done');
        if (st === 'uploaded') {
          if (s === 'uploaded') sp.classList.add('done');
          if (s === 'processing') sp.classList.add('active');
        } else if (st === 'processing') {
          if (s === 'uploaded') sp.classList.add('done');
          if (s === 'processing') sp.classList.add('active');
        } else if (st === 'done') {
          sp.classList.add('done');
        }
      });
      if (pill) {
        pill.classList.toggle('ok', st === 'done');
        pill.classList.toggle('warn', st === 'failed' || st === 'processing');
        pill.textContent = st === 'done' ? t('cloud.stageDone')
          : (st === 'processing' ? t('cloud.stageProcessing')
            : (st === 'failed' ? '!' : t('cloud.stageUploaded')));
      }
      if (st === 'uploaded' && msgEl) msgEl.textContent = t('cloud.msgWaitingAnalysis');
      if (st === 'processing' && msgEl) msgEl.textContent = t('cloud.msgProcessing');
      if (st === 'failed') {
        if (msgEl) msgEl.textContent = t('cloud.msgFailed');
        const reason = docData.errorReason || t('cloud.msgFailed');
        if (errEl) {
          errEl.textContent = reason;
          errEl.classList.remove('hidden');
        }
        if (currentSessionId) {
          showNotifyBanner(false, t('cloud.notifyFailedBanner').replace('{id}', currentSessionId).replace('{reason}', reason));
        }
      }
      if (st === 'done' && docData.result) {
        if (msgEl) msgEl.textContent = t('cloud.msgDone');
        const r = docData.result;
        const sign = (r.drop || 0) >= 0 ? '−' : '+';
        const pctStr = Number.isFinite(r.dropPct) ? String(r.dropPct).replace('.', ',') : '0,0';
        if ($('hp-prev-peak')) $('hp-prev-peak').textContent = r.peak + ' bpm';
        if ($('hp-prev-end')) $('hp-prev-end').textContent = r.end + ' bpm';
        if ($('hp-prev-drop')) $('hp-prev-drop').textContent = sign + Math.abs(r.drop || 0) + ' bpm (' + sign + pctStr + '%)';
        if ($('hp-prev-breathing')) {
          if (r.breathing && Number.isFinite(r.breathing.peak) && Number.isFinite(r.breathing.end)) {
            const bSign = r.breathing.drop >= 0 ? '−' : '+';
            $('hp-prev-breathing').textContent =
              String(r.breathing.peak).replace('.', ',') + ' → ' +
              String(r.breathing.end).replace('.', ',') + ' (' +
              bSign + String(Math.abs(r.breathing.drop)).replace('.', ',') + ')';
          } else {
            $('hp-prev-breathing').textContent = t('cloud.notMeasured');
          }
        }
        if ($('hp-prev-summary-text')) $('hp-prev-summary-text').textContent = r.summaryText || '';
        if (prevBox) prevBox.classList.remove('hidden');
      }
    }

    async function runCloudUpload(payload) {
      const cloud = window.HR60PlayCloud;
      const bar = $('hp-upload-bar');
      const msgEl = $('hp-cloud-status-msg');
      const errEl = $('hp-cloud-error-msg');
      const retryBtn = $('hp-btn-cloud-send');
      const exportAuth = $('hp-export-auth');
      if (!cloud) {
        if (errEl) {
          errEl.textContent = 'Módulo Firebase indisponível no momento. Recarregue a página ou baixe os arquivos abaixo.';
          errEl.classList.remove('hidden');
        }
        if (retryBtn) retryBtn.classList.remove('hidden');
        return false;
      }
      if (!cloud.getUser()) {
        if (msgEl) msgEl.textContent = t('cloud.msgNoAccount');
        if (exportAuth) exportAuth.classList.remove('hidden');
        if (retryBtn) retryBtn.classList.add('hidden');
        return false;
      }
      if (exportAuth) exportAuth.classList.add('hidden');
      if (errEl) errEl.classList.add('hidden');
      if (retryBtn) retryBtn.classList.add('hidden');
      try {
        await cloud.uploadTreino({
          ...payload,
          onProgress: (pct) => {
            if (bar) bar.style.width = pct + '%';
            if (msgEl) {
              msgEl.textContent = t('cloud.msgUploading')
                .replace('{id}', payload.sessionId)
                .replace('{pct}', String(pct));
            }
          },
        });
        if (bar) bar.style.width = '100%';
        applyCloudStageUi({ status: 'uploaded' });
        if (unsubscribeDoc) { try { unsubscribeDoc(); } catch (_) {} }
        unsubscribeDoc = cloud.subscribeTreino(payload.sessionId, (docData) => {
          applyCloudStageUi(docData);
        });
        refreshMyCloudWorkouts();
        return true;
      } catch (e) {
        console.error('[HR60Play] upload failed:', e);
        retryAttempt += 1;
        const delays = [5, 15, 30];
        const waitSec = delays[Math.min(delays.length - 1, retryAttempt - 1)];
        const detail = e && (e.code || e.message) ? ' (' + (e.code || e.message) + ')' : '';
        if (errEl) {
          errEl.textContent = t('cloud.msgRetryScheduled').replace('{s}', String(waitSec)) + detail;
          errEl.classList.remove('hidden');
        }
        if (retryBtn) retryBtn.classList.remove('hidden');
        if (retryTimerId) clearTimeout(retryTimerId);
        retryTimerId = setTimeout(() => { runCloudUpload(payload); }, waitSec * 1000);
        return false;
      }
    }

    async function handleExportCloudSync() {
      const cloud = window.HR60PlayCloud;
      const consent = $('hp-cloud-consent') && $('hp-cloud-consent').checked;
      const msgEl = $('hp-cloud-status-msg');
      const errEl = $('hp-cloud-error-msg');
      const retryBtn = $('hp-btn-cloud-send');
      const exportAuth = $('hp-export-auth');
      const prevBox = $('hp-preview-box');
      const bar = $('hp-upload-bar');
      if (errEl) errEl.classList.add('hidden');
      if (exportAuth) exportAuth.classList.add('hidden');
      if (prevBox) prevBox.classList.add('hidden');
      if (bar) bar.style.width = '0%';
      if ($('hp-open-hr60-note')) $('hp-open-hr60-note').classList.add('hidden');
      if (!consent) {
        if (msgEl) msgEl.textContent = t('cloud.msgNoConsent');
        if (retryBtn) retryBtn.classList.add('hidden');
        return;
      }
      if (!recordedBlob) {
        if (msgEl) msgEl.textContent = t('cloud.msgNoVideo');
        if (retryBtn) retryBtn.classList.add('hidden');
        return;
      }
      const payload = {
        sessionId: currentSessionId,
        session: generatedSession,
        videoBlob: recordedBlob,
        videoExt: currentVideoExt,
      };
      if (cloud) await cloud.savePending(payload);
      if (!cloud) {
        if (errEl) {
          errEl.textContent = 'Módulo Firebase ainda não carregou. Toque em "Enviar agora / Tentar novamente" ou baixe os arquivos abaixo.';
          errEl.classList.remove('hidden');
        }
        if (retryBtn) retryBtn.classList.remove('hidden');
        return;
      }
      if (!cloud.getUser()) {
        if (msgEl) msgEl.textContent = t('cloud.msgNoAccount');
        if (exportAuth) exportAuth.classList.remove('hidden');
        if (retryBtn) retryBtn.classList.add('hidden');
        return;
      }
      await runCloudUpload(payload);
    }

    function wireCloudUi() {
      const cloud = window.HR60PlayCloud;
      if (!cloud) return;
      cloud.onAuth((u) => {
        updateCloudAuthUi(u);
        if (u && u.uid && currentStep === 'export' && $('hp-export-auth') && !$('hp-export-auth').classList.contains('hidden')) {
          $('hp-export-auth').classList.add('hidden');
        }
      });
    }
    if (window.HR60PlayCloud) wireCloudUi();
    else window.addEventListener('hr60play-cloud-ready', wireCloudUi, { once: true });

    $('hp-btn-signin').addEventListener('click', async () => {
      const cloud = window.HR60PlayCloud;
      const errEl = $('hp-auth-error');
      if (errEl) errEl.classList.add('hidden');
      if (!cloud) {
        if (errEl) { errEl.textContent = 'Firebase ainda carregando. Aguarde 1 s e tente novamente.'; errEl.classList.remove('hidden'); }
        return;
      }
      try {
        await cloud.signIn($('hp-auth-email').value, $('hp-auth-password').value);
      } catch (e) {
        if (errEl) { errEl.textContent = e && e.message ? e.message : 'Auth error'; errEl.classList.remove('hidden'); }
      }
    });
    $('hp-btn-signup').addEventListener('click', async () => {
      const cloud = window.HR60PlayCloud;
      const errEl = $('hp-auth-error');
      if (errEl) errEl.classList.add('hidden');
      if (!cloud) {
        if (errEl) { errEl.textContent = 'Firebase ainda carregando. Aguarde 1 s e tente novamente.'; errEl.classList.remove('hidden'); }
        return;
      }
      try {
        await cloud.signUp($('hp-auth-email').value, $('hp-auth-password').value);
      } catch (e) {
        if (errEl) { errEl.textContent = e && e.message ? e.message : 'Auth error'; errEl.classList.remove('hidden'); }
      }
    });
    $('hp-btn-signout').addEventListener('click', async () => {
      if (!window.confirm(t('cloud.confirmSignOut'))) return;
      if (window.HR60PlayCloud) await window.HR60PlayCloud.signOut();
    });
    $('hp-btn-export-signin').addEventListener('click', async () => {
      const cloud = window.HR60PlayCloud;
      const errEl = $('hp-cloud-error-msg');
      if (errEl) errEl.classList.add('hidden');
      if (!cloud) {
        if (errEl) { errEl.textContent = 'Firebase ainda carregando. Tente novamente em instantes.'; errEl.classList.remove('hidden'); }
        return;
      }
      try {
        await cloud.signIn($('hp-export-email').value, $('hp-export-password').value);
        await handleExportCloudSync();
      } catch (e) {
        if (errEl) { errEl.textContent = e && e.message ? e.message : 'Auth error'; errEl.classList.remove('hidden'); }
      }
    });
    $('hp-btn-cloud-send').addEventListener('click', () => {
      if (generatedSession && recordedBlob && currentSessionId) {
        retryAttempt = 0;
        handleExportCloudSync();
      } else {
        const errEl = $('hp-cloud-error-msg');
        if (errEl) {
          errEl.textContent = t('cloud.msgNoVideo');
          errEl.classList.remove('hidden');
        }
      }
    });
    $('hp-btn-retry-pending').addEventListener('click', async () => {
      const cloud = window.HR60PlayCloud;
      const btn = $('hp-btn-retry-pending');
      const pendTxt = $('hp-pending-text');
      if (!cloud || !cloud.getUser()) return;
      if (btn) { btn.disabled = true; btn.textContent = t('cloud.retrying'); }
      if (pendTxt) pendTxt.textContent = t('cloud.sendingBanner');
      try {
        const items = await cloud.listPending();
        let failedMsg = '';
        let sentCount = 0;
        for (let i = 0; i < items.length; i += 1) {
          const p = items[i];
          try {
            await cloud.uploadTreino({
              ...p,
              onProgress: (pct) => {
                if (pendTxt) {
                  pendTxt.textContent = t('cloud.sendingBanner') + ' (' + (i + 1) + '/' + items.length + ') ' + pct + '%';
                }
              },
            });
            sentCount += 1;
          } catch (err) {
            if (err && err.message === 'VIDEO_REQUIRED' && p && p.sessionId) {
              await cloud.deletePending(p.sessionId);
            } else {
              failedMsg = err && err.message ? err.message : 'Upload error';
            }
          }
        }
        await refreshMyCloudWorkouts();
        if (failedMsg && pendTxt) {
          pendTxt.textContent = failedMsg;
        } else if (!failedMsg && sentCount > 0) {
          showCloudNotifyBanner(t('cloud.retrySuccess'), true);
        }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = t('cloud.btnRetryPending'); }
      }
    });
    $('hp-btn-open-hr60').addEventListener('click', () => {
      if ($('hp-open-hr60-note')) $('hp-open-hr60-note').classList.remove('hidden');
    });
    if ($('hp-btn-notify-close')) {
      $('hp-btn-notify-close').addEventListener('click', () => {
        if ($('hp-cloud-notify-banner')) $('hp-cloud-notify-banner').classList.add('hidden');
      });
    }
    if ($('hp-btn-print-summary') && typeof window !== 'undefined' && window.HR60PrintSummary) {
      const LS_HP_PATIENT = 'hr60play:paciente';
      const buildEntriesFromCloud = () => lastCloudTreinos
        .filter((tr) => tr && tr.status === 'done' && tr.result)
        .map((tr) => ({
          at: tr.endedAt ? Date.parse(tr.endedAt) : (tr.createdAt ? Date.parse(tr.createdAt) : Date.now()),
          peak: tr.result.peak,
          end: tr.result.end,
          drop: tr.result.drop,
          weather: tr.weather || null,
          symptoms: tr.symptoms || [],
          feeling: tr.feeling || null,
          position: tr.position || null,
        }));
      const renderHpSheet = () => {
        const sheet = $('hp-ps-sheet');
        if (!sheet) return;
        const period = $('hp-ps-period') ? $('hp-ps-period').value : 'last10';
        const patientName = $('hp-ps-patient-name') ? $('hp-ps-patient-name').value : '';
        const entries = buildEntriesFromCloud();
        const filtered = window.HR60PrintSummary.filterEntries(entries, period);
        if ($('hp-ps-too-many-hint')) $('hp-ps-too-many-hint').classList.toggle('hidden', filtered.length <= 120);
        sheet.innerHTML = window.HR60PrintSummary.buildPrintSheetHtml({
          entries,
          period,
          patientName,
          locale: lang,
          t,
          appVersion: 'HR60Play v0.1.0',
        });
      };
      $('hp-btn-print-summary').addEventListener('click', () => {
        const modal = $('hp-print-summary-modal');
        if (!modal) return;
        if ($('hp-ps-print-blocked')) $('hp-ps-print-blocked').classList.add('hidden');
        if ($('hp-ps-patient-name')) {
          try { $('hp-ps-patient-name').value = window.localStorage.getItem(LS_HP_PATIENT) || ''; } catch (_) {}
        }
        renderHpSheet();
        modal.classList.remove('hidden');
      });
      if ($('hp-btn-ps-close')) {
        $('hp-btn-ps-close').addEventListener('click', () => {
          if ($('hp-print-summary-modal')) $('hp-print-summary-modal').classList.add('hidden');
        });
      }
      if ($('hp-ps-period')) $('hp-ps-period').addEventListener('change', renderHpSheet);
      if ($('hp-ps-patient-name')) {
        $('hp-ps-patient-name').addEventListener('input', (ev) => {
          try { window.localStorage.setItem(LS_HP_PATIENT, ev.target.value || ''); } catch (_) {}
          renderHpSheet();
        });
      }
      const getHpShareText = () => {
        const period = $('hp-ps-period') ? $('hp-ps-period').value : 'last10';
        const patientName = $('hp-ps-patient-name') ? $('hp-ps-patient-name').value : '';
        return window.HR60PrintSummary.buildShareText({
          entries: buildEntriesFromCloud(),
          period,
          patientName,
          locale: lang,
          t,
        });
      };
      const showHpShareFeedback = (msg) => {
        const fb = $('hp-ps-feedback');
        if (!fb) return;
        fb.textContent = msg;
        fb.classList.remove('hidden');
      };
      const getHpCardOpts = () => ({
        entries: buildEntriesFromCloud(),
        period: $('hp-ps-period') ? $('hp-ps-period').value : 'last10',
        patientName: $('hp-ps-patient-name') ? $('hp-ps-patient-name').value : '',
        locale: lang,
        t,
      });
      const copyHpCardPng = async (blob) => {
        if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
          try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            return true;
          } catch (_) {}
        }
        return false;
      };
      const downloadHpCardPng = async (existingBlob) => {
        const blob = existingBlob || await window.HR60PrintSummary.summaryCardToBlob(getHpCardOpts());
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'hr60-resumo-consulta.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        return blob;
      };
      const shareHpCardImage = async (channel) => {
        try {
          const blob = await window.HR60PrintSummary.summaryCardToBlob(getHpCardOpts());
          const file = new File([blob], 'hr60-resumo-consulta.png', { type: 'image/png' });
          if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
            try {
              await navigator.share({
                title: t('summary.subtitle'),
                files: [file],
              });
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
            }
          }
          await copyHpCardPng(blob);
          await downloadHpCardPng(blob);
          showHpShareFeedback(t('summary.imageReady'));
          if (channel === 'wa') {
            window.open('https://web.whatsapp.com/', '_blank', 'noopener');
          } else if (channel === 'email') {
            window.location.href = 'mailto:?subject=' + encodeURIComponent(t('summary.subtitle'));
          }
        } catch (_) {}
      };
      if ($('hp-btn-ps-share-img')) {
        $('hp-btn-ps-share-img').addEventListener('click', () => shareHpCardImage('all'));
      }
      if ($('hp-btn-ps-wa')) {
        $('hp-btn-ps-wa').addEventListener('click', () => shareHpCardImage('wa'));
      }
      if ($('hp-btn-ps-email')) {
        $('hp-btn-ps-email').addEventListener('click', () => shareHpCardImage('email'));
      }
      if ($('hp-btn-ps-copy-img')) {
        $('hp-btn-ps-copy-img').addEventListener('click', async () => {
          try {
            const blob = await window.HR60PrintSummary.summaryCardToBlob(getHpCardOpts());
            const copied = await copyHpCardPng(blob);
            if (!copied) await downloadHpCardPng(blob);
            showHpShareFeedback(t('summary.imageReady'));
          } catch (_) {}
        });
      }
      if ($('hp-btn-ps-dl-img')) {
        $('hp-btn-ps-dl-img').addEventListener('click', async () => {
          await downloadHpCardPng();
          showHpShareFeedback(t('summary.imageSaved'));
        });
      }
      if ($('hp-btn-ps-print')) {
        $('hp-btn-ps-print').addEventListener('click', () => {
          if ($('hp-ps-print-blocked')) $('hp-ps-print-blocked').classList.add('hidden');
          try {
            if (typeof window.print !== 'function') throw new Error('no-print');
            window.print();
          } catch (_) {
            if ($('hp-ps-print-blocked')) $('hp-ps-print-blocked').classList.remove('hidden');
          }
        });
      }
    }
    let stopLightCheck = null;
    const closeLightCheck = () => {
      if (stopLightCheck) { try { stopLightCheck(); } catch (_) {} stopLightCheck = null; }
      if ($('hp-light-modal')) $('hp-light-modal').classList.add('hidden');
    };
    const startLightCheckRun = () => {
      const modal = $('hp-light-modal');
      const videoEl = $('hp-light-video');
      const overlayEl = $('hp-light-overlay');
      const timerEl = $('hp-light-timer');
      const statusEl = $('hp-light-status');
      const facePill = $('hp-light-face-pill');
      const retryBtn = $('hp-btn-light-retry');
      if (!modal || !window.HR60PlayLightCheck) return;
      stopCamera();
      if (stopLightCheck) { try { stopLightCheck(); } catch (_) {} stopLightCheck = null; }
      if (retryBtn) retryBtn.classList.add('hidden');
      if (statusEl) {
        statusEl.classList.remove('ok', 'warn');
        statusEl.textContent = t('light.testing').replace('{s}', '5');
      }
      if (timerEl) timerEl.textContent = '00:05';
      if (facePill) {
        facePill.classList.remove('ok');
        facePill.textContent = t('recovery.faceHint');
      }
      modal.classList.remove('hidden');
      stopLightCheck = window.HR60PlayLightCheck.startSession({
        videoEl,
        overlayEl,
        durationSec: 5,
        onTick: (sec) => {
          if (timerEl) timerEl.textContent = fmtClock(sec);
          if (sec > 0 && statusEl) {
            statusEl.textContent = t('light.testing').replace('{s}', String(sec));
          }
        },
        onFaceState: (state) => {
          if (!facePill) return;
          facePill.classList.toggle('ok', state === 'ok');
          facePill.textContent = t(
            state === 'ok' ? 'recovery.faceOk'
              : (state === 'move' ? 'recovery.faceMove'
                : (state === 'center' ? 'recovery.faceCenter' : 'recovery.faceHint'))
          );
        },
        onComplete: (res) => {
          stopLightCheck = null;
          if (statusEl) {
            statusEl.textContent = t(res.key);
            statusEl.classList.toggle('ok', Boolean(res.ok));
            statusEl.classList.toggle('warn', !res.ok);
          }
          if (retryBtn) retryBtn.classList.remove('hidden');
        },
        onError: (detail) => {
          stopLightCheck = null;
          if (statusEl) {
            statusEl.textContent = t('recovery.camError') + (detail ? ' (' + detail + ')' : '');
            statusEl.classList.remove('ok');
            statusEl.classList.add('warn');
          }
          if (retryBtn) retryBtn.classList.remove('hidden');
        },
      });
    };
    if ($('hp-btn-light-check')) {
      $('hp-btn-light-check').addEventListener('click', startLightCheckRun);
    }
    if ($('hp-btn-light-retry')) {
      $('hp-btn-light-retry').addEventListener('click', startLightCheckRun);
    }
    if ($('hp-btn-light-close')) {
      $('hp-btn-light-close').addEventListener('click', closeLightCheck);
    }

    if ($('hp-btn-trusted-save')) {
      $('hp-btn-trusted-save').addEventListener('click', () => {
        if (!window.HR60TrustedContact) return;
        const name = $('hp-trusted-name') ? $('hp-trusted-name').value : '';
        const phone = $('hp-trusted-phone') ? $('hp-trusted-phone').value : '';
        const errEl = $('hp-trusted-err');
        const okEl = $('hp-trusted-msg');
        if (errEl) errEl.classList.add('hidden');
        if (okEl) okEl.classList.add('hidden');
        const res = window.HR60TrustedContact.saveContact(window.localStorage, LS_HP_TRUSTED, { name, phone });
        if (!res.ok) {
          if (errEl) { errEl.textContent = t('trusted.errInvalid'); errEl.classList.remove('hidden'); }
          return;
        }
        if (okEl) { okEl.textContent = t('trusted.savedOk'); okEl.classList.remove('hidden'); }
        refreshHpTrustedUi();
      });
    }
    if ($('hp-btn-trusted-clear')) {
      $('hp-btn-trusted-clear').addEventListener('click', () => {
        if (!window.HR60TrustedContact) return;
        window.HR60TrustedContact.clearContact(window.localStorage, LS_HP_TRUSTED);
        if ($('hp-trusted-err')) $('hp-trusted-err').classList.add('hidden');
        if ($('hp-trusted-msg')) {
          $('hp-trusted-msg').textContent = t('trusted.clearedOk');
          $('hp-trusted-msg').classList.remove('hidden');
        }
        refreshHpTrustedUi();
      });
    }
    if ($('hp-btn-redflag-setup')) {
      $('hp-btn-redflag-setup').addEventListener('click', () => {
        showStep('setup');
        const det = $('hp-trusted-details');
        if (det) {
          det.open = true;
          det.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }
    if ($('hp-btn-redflag-help')) {
      $('hp-btn-redflag-help').addEventListener('click', () => {
        if (!window.HR60TrustedContact) return;
        const c = window.HR60TrustedContact.loadContact(window.localStorage, LS_HP_TRUSTED);
        if (!c) return;
        let userName = '';
        try { userName = window.localStorage.getItem('hr60play:paciente') || ''; } catch (_) {}
        const msg = window.HR60TrustedContact.buildHelpMessage({
          contactName: c.name,
          symptoms: selectedSymptoms(),
          userName,
          t,
        });
        const url = window.HR60TrustedContact.buildWhatsAppUrl(c.phone, msg, false);
        if (url) window.open(url, '_blank', 'noopener');
      });
    }
    refreshHpTrustedUi();

    if ($('hp-btn-enable-notif')) {
      $('hp-btn-enable-notif').addEventListener('click', async () => {
        try {
          if (typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function') {
            await Notification.requestPermission();
            updateNotifButtonUi();
          }
        } catch (_) {}
      });
    }
    window.addEventListener('online', async () => {
      const cloud = window.HR60PlayCloud;
      if (!cloud || !cloud.getUser()) return;
      const items = await cloud.listPending();
      for (const p of items) {
        if (currentSessionId && p.sessionId === currentSessionId) {
          runCloudUpload(p);
        } else {
          try { await cloud.uploadTreino(p); } catch (_) {}
        }
      }
    });
  });
})();
