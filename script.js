/**
 * PDF to Audio Converter
 * Powered by Gemini 2.5 Flash Preview TTS
 */

// --- DOM Elements ---
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileNameDisplay = document.getElementById('fileName');
const fileSizeDisplay = document.getElementById('fileSize');
const typeIcon = document.getElementById('typeIcon');
const removeFileBtn = document.getElementById('removeFileBtn');

const step2 = document.getElementById('step2');
const extractedText = document.getElementById('extractedText');
const wordCount = document.getElementById('wordCount');
const extractingOverlay = document.getElementById('extractingOverlay');
const saveTxtBtn = document.getElementById('saveTxtBtn');

const apiKeyInput = document.getElementById('apiKey');
const toggleVisibilityBtn = document.getElementById('toggleVisibility');
const voiceSelect = document.getElementById('voiceSelect');
const promptInput = document.getElementById('promptInput');
const generateBtn = document.getElementById('generateBtn');

const textPanel = document.getElementById('textPanel');
const generatingPanel = document.getElementById('generatingPanel');
const audioPanel = document.getElementById('audioPanel');
const audioPlayer = document.getElementById('audioPlayer');
const downloadAudioBtn = document.getElementById('downloadAudioBtn');
const visualizer = document.getElementById('visualizer');

const toastContainer = document.getElementById('toastContainer');

// --- Global State ---
let currentFile = null;
let currentText = '';
let isPlaying = false;
let audioContext, analyser, source, dataArray;

// --- Initialize PDF.js ---
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// --- Event Listeners ---

// 1. File Upload (Drag & Drop)
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e) { e.preventDefault(); e.stopPropagation(); }

['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
});

dropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles(files);
});

fileInput.addEventListener('change', function () {
    handleFiles(this.files);
});

removeFileBtn.addEventListener('click', resetUpload);

// 2. Settings interactions
toggleVisibilityBtn.addEventListener('click', () => {
    const type = apiKeyInput.type === 'password' ? 'text' : 'password';
    apiKeyInput.type = type;
    toggleVisibilityBtn.innerHTML = type === 'password' ? '<i class="ph ph-eye"></i>' : '<i class="ph ph-eye-slash"></i>';
});

apiKeyInput.addEventListener('input', validateGenerateBtn);
extractedText.addEventListener('input', () => {
    currentText = extractedText.value;
    updateWordCount(currentText);
    validateGenerateBtn();
});

saveTxtBtn.addEventListener('click', () => {
    if (!currentText) return;
    const blob = new Blob([currentText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentFile ? currentFile.name.replace(/\.[^/.]+$/, "") + "_extracted.txt" : "extracted_text.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Text saved successfully', 'success');
});

// 3. Audio Generation
generateBtn.addEventListener('click', handleGenerateAudio);

// --- Functions ---

function handleFiles(files) {
    if (files.length === 0) return;
    const file = files[0];

    // Validate file type
    if (file.type !== 'application/pdf' && file.type !== 'text/plain') {
        showToast('Only .pdf and .txt files are supported', 'error');
        return;
    }

    currentFile = file;

    // Update UI
    dropZone.classList.add('hidden');
    fileInfo.classList.remove('hidden');
    fileNameDisplay.textContent = file.name;
    fileSizeDisplay.textContent = formatBytes(file.size);
    typeIcon.className = file.type === 'application/pdf' ? 'ph-fill ph-file-pdf file-icon' : 'ph-fill ph-file-text file-icon text-accent';

    // Extract text
    extractText(file);
}

function resetUpload() {
    currentFile = null;
    currentText = '';
    fileInput.value = '';

    dropZone.classList.remove('hidden');
    fileInfo.classList.add('hidden');

    extractedText.value = '';
    extractedText.readOnly = true;
    updateWordCount('');
    saveTxtBtn.classList.add('hidden');
    step2.classList.add('disabled');

    validateGenerateBtn();
}

async function extractText(file) {
    extractingOverlay.classList.add('active');

    try {
        if (file.type === 'application/pdf') {
            await processPDF(file);
        } else if (file.type === 'text/plain') {
            currentText = await file.text();
            finishExtraction();
        }
    } catch (error) {
        console.error('Extraction error:', error);
        showToast('Failed to extract text. File might be corrupted.', 'error');
        resetUpload();
    } finally {
        extractingOverlay.classList.remove('active');
    }
}

async function processPDF(file) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;

    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');
        fullText += pageText + '\n\n';
    }

    currentText = fullText.trim();
    if (!currentText) {
        throw new Error('No text found in PDF');
    }
    finishExtraction();
}

function finishExtraction() {
    extractedText.value = currentText;
    extractedText.readOnly = false; // allow editing
    updateWordCount(currentText);
    saveTxtBtn.classList.remove('hidden');
    step2.classList.remove('disabled');
    showToast('Text extracted successfully', 'success');
    validateGenerateBtn();
}

function updateWordCount(text) {
    const count = text.trim() ? text.trim().split(/\s+/).length : 0;
    wordCount.textContent = `${count} word${count !== 1 ? 's' : ''}`;
}

function validateGenerateBtn() {
    const key = apiKeyInput.value.trim();
    const textLength = currentText.trim().length;
    generateBtn.disabled = !(key && textLength > 0);
}

// --- API Integration ---

async function handleGenerateAudio() {
    const apiKey = apiKeyInput.value.trim();
    const text = extractedText.value.trim();
    const notes = promptInput.value.trim();
    const voice = voiceSelect.value;

    if (!apiKey || !text) return;

    // UI Transitions
    textPanel.classList.add('hidden');
    generatingPanel.classList.remove('hidden');
    audioPanel.classList.add('hidden');

    if (audioPlayer.src) {
        URL.revokeObjectURL(audioPlayer.src); // cleanup previous
    }

    try {
        // Construct the payload for Gemini 2.5 TTS

        let promptText = "";
        if (notes) {
            promptText = `[Director's Notes: ${notes}]\n\nRead the following:\n${text}`;
        } else {
            promptText = text;
        }

        const payload = {
            "contents": [{
                "parts": [{ "text": promptText }]
            }],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {
                        "prebuiltVoiceConfig": {
                            "voiceName": voice
                        }
                    }
                }
            },
            "model": "gemini-2.5-flash-preview-tts"
        };

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error?.message || 'API request failed');
        }

        const data = await response.json();

        // Extract base64 PCM data
        const base64Pcm = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Pcm) {
            throw new Error('No audio data received from API');
        }

        // Convert base64 PCM to WAV Blob
        const pcmArrayBuffer = base64ToArrayBuffer(base64Pcm);
        const wavBlob = createWavBlob(pcmArrayBuffer);
        const wavUrl = URL.createObjectURL(wavBlob);

        // Setup Audio Player
        audioPlayer.src = wavUrl;
        downloadAudioBtn.href = wavUrl;
        downloadAudioBtn.download = `stellar_${voice}_audio.wav`;

        setupVisualizer();

        // Go to Audio Panel
        generatingPanel.classList.add('hidden');
        audioPanel.classList.remove('hidden');
        showToast('Audio generated successfully!', 'success');

    } catch (error) {
        console.error('TTS Error:', error);
        showToast(error.message || 'Failed to generate audio', 'error');
        // Revert UI
        generatingPanel.classList.add('hidden');
        textPanel.classList.remove('hidden');
    }
}

// --- Audio Utilities ---

function base64ToArrayBuffer(base64) {
    const binaryString = window.atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
}

// Wraps raw PCM data (16-bit, 24000Hz, Mono) with a standard WAV header
function createWavBlob(pcmDataBuffer) {
    const numChannels = 1;
    const sampleRate = 24000; // Gemini default
    const bytesPerSample = 2; // 16-bit
    const blockAlign = numChannels * bytesPerSample;
    const byteRate = sampleRate * blockAlign;
    const dataSize = pcmDataBuffer.byteLength;

    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    // RIFF chunk
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, 'WAVE');

    // fmt sub-chunk
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bytesPerSample * 8, true); // Bits per sample

    // data sub-chunk
    writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    // write PCM data
    const pcmView = new Uint8Array(pcmDataBuffer);
    const wavView = new Uint8Array(buffer, 44);
    wavView.set(pcmView);

    return new Blob([buffer], { type: 'audio/wav' });

    function writeString(view, offset, string) {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    }
}

// --- Visualizer ---
function setupVisualizer() {
    visualizer.innerHTML = '';
    const barsCount = 40;
    for (let i = 0; i < barsCount; i++) {
        const bar = document.createElement('div');
        bar.className = 'vis-bar';
        visualizer.appendChild(bar);
    }

    // We'll fake it for simplicity since AudioContext requires user interaction and can be complex with blobs, 
    // but let's try real Web Audio API analysis
    if (!audioContext) {
        try {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;
            dataArray = new Uint8Array(analyser.frequencyBinCount);

            // Note: createMediaElementSource sometimes throws CORS issues with blobs in some browsers,
            // but usually works fine for local Object URLs
            source = audioContext.createMediaElementSource(audioPlayer);
            source.connect(analyser);
            analyser.connect(audioContext.destination);
        } catch (e) {
            console.log("AudioContext initialization skipped", e);
        }
    }

    audioPlayer.onplay = () => {
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume();
        }
        isPlaying = true;
        drawVisualizer();
    };

    audioPlayer.onpause = () => isPlaying = false;
    audioPlayer.onended = () => isPlaying = false;
}

function drawVisualizer() {
    if (!isPlaying || !analyser) return;
    requestAnimationFrame(drawVisualizer);

    analyser.getByteFrequencyData(dataArray);
    const bars = document.querySelectorAll('.vis-bar');

    const step = Math.floor(dataArray.length / bars.length);

    bars.forEach((bar, i) => {
        const value = dataArray[i * step];
        const height = Math.max(4, (value / 255) * 80);
        bar.style.height = `${height}px`;
        bar.style.backgroundColor = `rgba(129, 140, 248, ${0.4 + (value / 255) * 0.6})`;
    });
}

// --- Utils ---
function formatBytes(bytes, decimals = 2) {
    if (!+bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = type === 'success' ? 'ph-check-circle' : 'ph-warning-circle';
    toast.innerHTML = `<i class="ph-fill ${icon}"></i> <span>${message}</span>`;

    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}
