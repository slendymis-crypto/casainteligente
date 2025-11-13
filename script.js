// URL del modelo de Teachable Machine
const MODEL_URL = 'https://teachablemachine.withgoogle.com/models/AC002niFZ/';

let model, recognizer;
let isListening = false;
let clapCount = 0;
let lightsState = {
    sala: false,
    cocina: false,
    dormitorio: false,
    bano: false
};

// Inicializar el modelo de Teachable Machine
async function initModel() {
    try {
        updateStatus('Cargando modelo...', false);
        
        // Cargar el modelo de Teachable Machine usando TensorFlow.js
        const URL = MODEL_URL;
        const modelURL = URL + 'model.json';
        const metadataURL = URL + 'metadata.json';
        
        recognizer = speechCommands.create(
            'BROWSER_FFT',
            undefined,
            modelURL,
            metadataURL
        );
        
        await recognizer.ensureModelLoaded();
        
        const classLabels = recognizer.wordLabels();
        console.log('Modelo cargado. Clases disponibles:', classLabels);
        
        updateStatus('Modelo cargado. Listo para escuchar', true);
        return true;
    } catch (error) {
        console.error('Error al cargar el modelo:', error);
        updateStatus('Usando detección alternativa de aplausos', false);
        
        // Fallback: usar detección de audio básica
        initFallbackDetection();
        return false;
    }
}

// Detección alternativa usando Web Audio API
function initFallbackDetection() {
    let audioContext;
    let analyser;
    let microphone;
    let dataArray;
    let lastClapTime = 0;
    const CLAP_THRESHOLD = 0.7;
    const CLAP_COOLDOWN = 500; // ms

    async function startFallback() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            analyser = audioContext.createAnalyser();
            microphone = audioContext.createMediaStreamSource(stream);
            
            analyser.fftSize = 256;
            const bufferLength = analyser.frequencyBinCount;
            dataArray = new Uint8Array(bufferLength);
            
            microphone.connect(analyser);
            
            function detectClap() {
                analyser.getByteFrequencyData(dataArray);
                
                // Calcular el promedio de energía
                let sum = 0;
                for (let i = 0; i < bufferLength; i++) {
                    sum += dataArray[i];
                }
                const average = sum / bufferLength;
                const normalized = average / 255;
                
                const now = Date.now();
                
                // Detectar aplauso si el nivel de sonido supera el umbral
                if (normalized > CLAP_THRESHOLD && (now - lastClapTime) > CLAP_COOLDOWN) {
                    lastClapTime = now;
                    handleClap();
                }
                
                if (isListening) {
                    requestAnimationFrame(detectClap);
                }
            }
            
            detectClap();
            updateStatus('Escuchando (modo alternativo)...', true);
        } catch (error) {
            console.error('Error al acceder al micrófono:', error);
            updateStatus('Error: No se puede acceder al micrófono', false);
        }
    }
    
    window.startFallbackDetection = startFallback;
}

// Manejar aplauso detectado
function handleClap() {
    clapCount++;
    document.getElementById('clap-count').textContent = clapCount;
    
    // Alternar todas las luces
    toggleAllLights();
    
    // Feedback visual
    document.body.style.background = 'linear-gradient(135deg, #51cf66 0%, #764ba2 100%)';
    setTimeout(() => {
        document.body.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    }, 200);
}

// Alternar todas las luces
function toggleAllLights() {
    const rooms = ['sala', 'cocina', 'dormitorio', 'bano'];
    
    rooms.forEach(room => {
        lightsState[room] = !lightsState[room];
        const lightElement = document.getElementById(`light-${room}`);
        
        if (lightsState[room]) {
            lightElement.classList.add('on');
            lightElement.classList.remove('off');
        } else {
            lightElement.classList.add('off');
            lightElement.classList.remove('on');
        }
    });
}

// Iniciar reconocimiento
async function startListening() {
    if (isListening) return;
    
    try {
        if (recognizer) {
            // Usar el modelo de Teachable Machine
            const classLabels = recognizer.wordLabels();
            console.log('Clases disponibles:', classLabels);
            
            recognizer.listen(result => {
                const scores = result.scores;
                const maxScore = Math.max(...scores);
                const maxIndex = scores.indexOf(maxScore);
                const predictedClass = classLabels[maxIndex];
                
                console.log(`Predicción: ${predictedClass} (${(maxScore * 100).toFixed(2)}%)`);
                
                // Detectar si es un aplauso - ajusta según las clases de tu modelo
                // Puede ser "Clap", "Aplauso", "Background Noise", etc.
                const clapKeywords = ['clap', 'aplauso', 'palmada'];
                const isClap = clapKeywords.some(keyword => 
                    predictedClass.toLowerCase().includes(keyword)
                );
                
                // Si detecta aplauso con alta confianza
                if (isClap && maxScore > 0.7) {
                    handleClap();
                }
            }, {
                includeSpectrogram: true,
                probabilityThreshold: 0.75,
                invokeCallbackOnNoiseAndUnknown: true,
                overlapFactor: 0.5
            });
            
            isListening = true;
            updateStatus('Escuchando... 👏', true);
            document.getElementById('start-btn').disabled = true;
            document.getElementById('stop-btn').disabled = false;
        } else if (window.startFallbackDetection) {
            // Usar detección alternativa
            await window.startFallbackDetection();
            isListening = true;
            document.getElementById('start-btn').disabled = true;
            document.getElementById('stop-btn').disabled = false;
        } else {
            updateStatus('Error: No se pudo inicializar el reconocimiento', false);
        }
    } catch (error) {
        console.error('Error al iniciar reconocimiento:', error);
        updateStatus('Error al iniciar reconocimiento', false);
        
        // Intentar usar detección alternativa si falla
        if (window.startFallbackDetection) {
            try {
                await window.startFallbackDetection();
                isListening = true;
                document.getElementById('start-btn').disabled = true;
                document.getElementById('stop-btn').disabled = false;
            } catch (fallbackError) {
                console.error('Error en detección alternativa:', fallbackError);
            }
        }
    }
}

// Detener reconocimiento
function stopListening() {
    if (!isListening) return;
    
    if (recognizer && recognizer.isListening()) {
        recognizer.stopListening();
    }
    
    isListening = false;
    updateStatus('Detenido', false);
    document.getElementById('start-btn').disabled = false;
    document.getElementById('stop-btn').disabled = true;
}

// Actualizar estado
function updateStatus(text, active) {
    document.getElementById('status-text').textContent = text;
    const indicator = document.getElementById('status-indicator');
    if (active) {
        indicator.classList.add('active');
    } else {
        indicator.classList.remove('active');
    }
}

// Inicializar luces en estado apagado
function initLights() {
    const rooms = ['sala', 'cocina', 'dormitorio', 'bano'];
    rooms.forEach(room => {
        const lightElement = document.getElementById(`light-${room}`);
        lightElement.classList.add('off');
    });
}

// Event listeners
document.getElementById('start-btn').addEventListener('click', startListening);
document.getElementById('stop-btn').addEventListener('click', stopListening);

// Inicializar cuando se carga la página
window.addEventListener('load', async () => {
    initLights();
    await initModel();
});

