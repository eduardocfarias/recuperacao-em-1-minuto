![HR60 — One Minute. One Heart. One Metric.](assets/hr60-banner-clean.png)

# Recuperación en 1 minuto

App de escritorio (Electron) para el **DEV Presage SmartSpectra SDK Challenge — Round Two**.

La webcam lee tu pulso durante un entrenamiento moderado a fuerte (por ejemplo, 2 minutos de remo, cinta o bicicleta indoor) y sigue midiendo durante 60 segundos después de parar. Al final, la app muestra la caída de la frecuencia cardíaca en el 1.º minuto, junto a la referencia educativa del episodio Memento Mori sobre la recuperación cardíaca.

> **Solo información/educación.** Esto no es un diagnóstico ni consejo médico. Interpreta el resultado con tu cardiólogo y nunca cambies ni suspendas la medicación por tu cuenta.

## Cómo se construyó

Esta app fue construida por **dos IAs y una persona**: Eduardo Farias, con la ayuda de los asistentes de IA Bossa (Muse) y un segundo agente de IA.

El conocimiento detrás de ella no vino de las IAs — vino de la experiencia vivida de Eduardo, que sufrió un infarto, tiene 3 stents y hoy corre maratones. Fue ese conocimiento, adquirido mucho antes de las IAs, el que dio origen a la herramienta: una forma de monitorarnos con lo que tenemos más cerca — la cámara de la computadora o del celular que ya llevamos con nosotros.

Las IAs fueron las herramientas. La idea, la historia y la prueba real son humanas.

## Qué hace

1. **Consentimiento** — explica el uso de la cámara, el procesamiento local, la ausencia de grabación/almacenamiento y la ausencia de diagnóstico. La cámara solo se enciende después de aceptar. Aquí también se elige el **perfil** (sedentario / cardiópata / atleta), guardado solo en esta computadora: solo cambia el texto y la sugerencia de ritmo del ejercicio — nunca los umbrales ni consejos médicos personalizados.
2. **Ejercicio** — pulso en vivo (número grande), HRV (RMSSD), gráfico de la curva y temporizador, durante el entrenamiento moderado a fuerte.
3. **Recuperación** — cuenta atrás de 60 segundos, con el pulso que sigue midiéndose.
4. **Resultado (HR60 Recovery Performance Card)** — pulso máximo, pulso a los 60 s y caída en el 1.º minuto **en bpm y en % del pulso máximo** (caída ÷ pico × 100, solo la descripción aritmética de lo medido, no una puntuación de salud), barras comparativas, jornada de consistencia (sin clasificación clínica ni competición), gráfico de evolución local (`localStorage`, solo pruebas reales, con botón **Limpiar historial**), referencia del estudio (caída ≤ 12 bpm asociada al doble de riesgo de muerte) y aviso de seguridad.
5. **Subir vídeo grabado** — alternativa al modo en vivo, para quien entrena sin computadora cerca (ver la sección siguiente).

## Subir vídeo grabado

Graba el entrenamiento en el celular (remo, cinta o bicicleta indoor) y analízalo después en la PC:

1. **Graba:** filma tu rostro durante el esfuerzo moderado a fuerte y sigue filmando por 1 minuto parado, frente a la cámara, después de parar. El vídeo necesita al menos 60 segundos de recuperación.
2. **Acepta el consentimiento** en la pantalla inicial y elige **"Acepto — subir vídeo grabado"**.
3. **Elige el vídeo** (mp4, mov, webm, mkv — o usa el vídeo de ejemplo incluido en `videosTeste/exemplo-recuperacao-63s.mp4`, marcando `00:00 → 01:02`).
4. **Marca la ventana de recuperación:** define **Inicio de la recuperación** (cuando paraste el esfuerzo) y **Fin de la recuperación** (al menos 60 s después).
5. **Analiza:** toca **"Analizar recuperación seleccionada"**. La app extrae el fragmento seleccionado y mide el pulso con el SmartSpectra SDK, mostrando el resultado (pico, pulso a los 60 s, caída en bpm y en %).

**Cómo funciona por dentro:** cuando `ffmpeg` y `ffprobe` están disponibles en el sistema, el proceso principal (`scripts/analyze-file.js`) detecta automáticamente la rotación del celular (`90°`/`270°`), encuadra el vídeo en `640×640` con margen (evitando errores de encuadre en primeros planos del rostro y en el remo indoor) y envía fotogramas RGBA a un ritmo exacto de **30,00 fps** vía `process.hrtime.bigint()` con marcas de tiempo Unix epoch en microsegundos directamente al SmartSpectra SDK (`useCustomInput()` + `sendFrame()`, `cardioMetrics`), con soporte para `.mp4`, `.mov` (H.264/HEVC), `.webm` y `.mkv`. Luego, `src/recovery-rppg.js` combina el `arterialPressureTrace` y los anclajes confiables de `pulseRate` de SmartSpectra con extracción cromática POS/CHROM (inmune al parpadeo de la iluminación y al pulso de keyframe H.264 de 1 Hz) y seguimiento espectral simétrico consciente de subarmónicos (`f/2`), eliminando automáticamente los segundos iniciales de desaceleración y los segundos finales al tocar el celular para terminar la grabación. Si `ffmpeg` no está instalado, la app usa automáticamente el fallback `<canvas>.captureStream(30)` en el renderer.

**Límite honesto y control de calidad:** el SmartSpectra SDK necesita confirmar un rostro válido en el vídeo y la señal necesita alcanzar una relación señal-ruido mínima y consistencia fisiológica. Si el vídeo tiene reflejo especular intenso de sudor/luz directa, parpadeo fuerte de lámpara o movimiento excesivo, la app **se niega a mostrar un resultado** en vez de presentar números erróneos. El vídeo queda solo en esta computadora y no se envía a ningún lado.

**Solo con autorización médica:** todo ejercicio aquí necesita validación de un profesional médico — ver el aviso en la pantalla de ejercicio y en el FAQ.

## Requisitos

- Node.js 20 LTS (o superior)
- `ffmpeg` y `ffprobe` en el `PATH` (recomendado para subir vídeo en cualquier formato/rotación; ej.: `winget install Gyan.FFmpeg` en Windows, `brew install ffmpeg` en macOS, `apt install ffmpeg` en Linux)
- Una clave de API de SmartSpectra (ver abajo) — **no es necesaria para probar en modo SIMULACIÓN**
- Webcam (solo para el modo en vivo)

## Instalación

```bash
npm install
```

Esto descarga el SDK `@smartspectra/node-sdk` y los runtimes nativos (algunos cientos de MB, es normal).

## Obtener la clave de la API

1. Crea una cuenta en <https://physiology.presagetech.com>
2. Código del desafío (2 meses gratis de SmartSpectra Premium, canjear hasta el **2027-01-04**): `PRESAGEDEV26`
3. Copia el archivo de ejemplo y completa la clave:

```bash
cp .env.example .env
# editar .env: SMARTSPECTRA_API_KEY=...
```

La clave vive en `.env`, la lee el proceso principal y **nunca** se incrusta en el código ni se envía al repositorio (`.gitignore` cubre el `.env`).

## Ejecutar

```bash
npm start        # igual a npm run dev
```

- **Con clave en `.env`:** modo real, con la cámara.
- **Sin clave, o con `DEMO_MODE=1` en `.env`:** modo **SIMULACIÓN** — una curva de pulso plausible (sube en el ejercicio, baja en la recuperación) para probar el flujo completo y grabar el vídeo de demostración. La interfaz siempre muestra el sello `SIMULAÇÃO`.

No hay botón para cambiar en la interfaz: el modo lo decide `.env`, para que la demostración sea inequívoca. Para grabar el vídeo de demostración, deja `DEMO_MODE=1`.

## Prueba de humo (sin ventana, sin clave, sin cámara)

```bash
npm run smoke
```

Verifica la curva simulada, la sintaxis de los archivos, los scripts y la generación del bundle del renderer.

## Consentimiento y tratamiento de datos (para la publicación en DEV)

- **Qué se recoge:** imágenes de la webcam (modo en vivo) o del vídeo grabado que el usuario elige subir (modo subida), procesadas localmente por el SmartSpectra SDK para extraer pulso, trazo arterial y HRV. Ningún vídeo o imagen se graba, envía o guarda. El vídeo subido queda solo en esta computadora como URL local temporal y se descarta al salir de la pantalla.
- **Almacenamiento solo local:** el perfil elegido (`recuperacao:perfil`) y el resumen numérico de las pruebas reales completadas (`recuperacao:historico`: pico, pulso a los 60 s, caída y fecha, para el gráfico de evolución) quedan guardados exclusivamente en el `localStorage` de esta computadora — nunca se envían a servidores externos y se pueden borrar en cualquier momento con el botón **Limpiar historial**.
- **Consentimiento:** la cámara o el análisis de vídeo solo comienzan después de que el usuario acepte explícitamente en la pantalla de consentimiento. Puedes parar en cualquier momento.
- **Finalidad:** solo mostrar la recuperación de la frecuencia cardíaca como información educativa.
- **Lo que NO hace:** no diagnostica, no trata, no decide sobre salud, no monitoriza a nadie sin consentimiento.
- **Seguridad:** el resultado debe interpretarse con un cardiólogo; nunca cambiar ni suspender la medicación por cuenta propia.

## Próximos pasos (después del desafío)

1. **Importar el entrenamiento del reloj** (Garmin, Coros, Amazfit/Zepp) y comparar el pulso del reloj con el de la cámara.
2. **Conectar el reloj en vivo**, con autorización del usuario, una conexión por marca.
3. **Comparar cámara y reloj** lado a lado.
4. **Historial y evolución** de las mediciones.
5. **Resumen para el cardiólogo** (Medicina 3.0).
6. **Versión web** — la app corriendo en el navegador, sin instalar nada, alojada gratis (GitHub Pages, Netlify o Vercel), adaptada al SDK de navegador de Presage, con la clave de la API protegida por un servidor, nunca expuesta en el navegador. Esto es después del desafío — la versión de escritorio sigue siendo la principal para la presentación.

## Plazo del desafío

Presentaciones hasta el **27 de diciembre de 2026, 23h59 PST** (28 de diciembre, 04h59 BRT). Ganadores anunciados el 14 de enero de 2027.

## Estructura

```
main.js                 proceso principal (ventana, IPC, clave del .env)
preload.js              puente del SDK + puente propio (contextBridge)
index.html / styles.css interfaz en pt-BR
src/renderer.js         lógica del flujo, UI e integración en vivo del SDK
src/recovery-rppg.js    fusión espectral SmartSpectra + POS/CHROM (JS puro)
src/demo-pulse.js       simulador de pulso (modo SIMULACIÓN)
scripts/analyze-file.js pipeline nativo ffmpeg + SmartSpectra useCustomInput()
scripts/smoke-test.js   prueba de humo headless
```

## Licencia

MIT
