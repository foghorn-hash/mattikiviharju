"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Application State
let appConfig = null;
let activePrep = null;
let currentMode = 'job_seeker';
let speechMode = 'quick';
let listenSource = 'system_audio';
let isExtensionConnected = false;
let isListening = false;
let isSpeaking = false;
let isAnalyzing = false;
let speechEndedAt = 0; // Cooldown timestamp for echo shield
let liveMouthOpen = 0;
let conversationHistory = [];
let customAvatarImage = null;
// Auto-speak timer
let autoSpeakTimer = null;
// Audio playback state (TTS + fallback speechSynthesis)
let activeMeetingAudioEl = null;
let activeMonitorAudioEl = null;
let activeAnalyserAudioEl = null;
let ttsAudioCtx = null;
let ttsAnalyser = null;
let ttsFreqData = null;
// Background Listening + VAD State
let captureStream = null;
let listenAudioCtx = null;
let listenAnalyser = null;
let vadTimer = null;
let activeRecorder = null;
let recorderChunks = [];
let isRecordingUtterance = false;
let utteranceStartTime = 0;
let lastSpeechTime = 0;
let isTranscribing = false;
const VAD_THRESHOLD = 0.015; // RMS amplitude threshold for speech
const VAD_SILENCE_MS = 1350; // Silence duration to finalize a question
const VAD_MAX_UTTERANCE_MS = 14000; // Max single chunk length
const VAD_MIN_UTTERANCE_MS = 650; // Ignore tiny clicks/pops
// DOM Elements
const toastContainer = document.getElementById('toast-container');
const badgeWp = document.getElementById('badge-wp');
const badgeWpText = document.getElementById('badge-wp-text');
const badgeExtension = document.getElementById('badge-extension');
const badgeExtensionText = document.getElementById('badge-extension-text');
const barCompanyRole = document.getElementById('bar-company-role');
const barLanguage = document.getElementById('bar-language');
const barProjectsCount = document.getElementById('bar-projects-count');
const btnModeJobSeeker = document.getElementById('btn-mode-jobseeker');
const btnModeHrAdvisor = document.getElementById('btn-mode-hradvisor');
const jobSeekerView = document.getElementById('jobseeker-view');
const hrAdvisorView = document.getElementById('hradvisor-view');
const selectListenSource = document.getElementById('select-listen-source');
const interviewerQuestionDisplay = document.getElementById('interviewer-question-display');
const listeningIndicatorBadge = document.getElementById('listening-indicator-badge');
const listeningText = document.getElementById('listening-text');
const btnToggleListen = document.getElementById('btn-toggle-listen');
const btnFlushTranscript = document.getElementById('btn-flush-transcript');
const vuFill = document.getElementById('vu-fill');
const vuVadPill = document.getElementById('vu-vad-pill');
const vuStatusLabel = document.getElementById('vu-status-label');
const manualQuestionInput = document.getElementById('manual-question-input');
const btnSubmitManualQ = document.getElementById('btn-submit-manual-q');
const aiLoadingBar = document.getElementById('ai-loading-bar');
const aiLoadingText = document.getElementById('ai-loading-text');
// Advice outputs
const adviceIntent = document.getElementById('advice-intent');
const adviceMainPoint = document.getElementById('advice-main-point');
const adviceSupportingPoints = document.getElementById('advice-supporting-points');
const adviceRealExample = document.getElementById('advice-real-example');
const adviceClarifyCard = document.getElementById('advice-clarify-card');
const adviceClarifyingQuestion = document.getElementById('advice-clarifying-question');
// HR outputs
const hrScoreVal = document.getElementById('hr-score-val');
const hrEvaluationContent = document.getElementById('hr-evaluation-content');
const hrNextQuestion = document.getElementById('hr-next-question');
// Speech Draft & Modes
const speechDraftInput = document.getElementById('speech-draft-input');
const speechCharCount = document.getElementById('speech-char-count');
const approvalStatusBadge = document.getElementById('approval-status-badge');
const btnApproveSpeak = document.getElementById('btn-approve-speak');
const btnEmergencyStop = document.getElementById('btn-emergency-stop');
const autospeakBar = document.getElementById('autospeak-countdown-bar');
const autospeakText = document.getElementById('autospeak-countdown-text');
const btnCancelAutospeak = document.getElementById('btn-cancel-autospeak');
// Avatar & Routing UI
const avatarStatusBadge = document.getElementById('avatar-status-badge');
const avatarStatusText = document.getElementById('avatar-status-text');
const avatarCanvas = document.getElementById('avatar-canvas');
const waveformCanvas = document.getElementById('waveform-canvas');
const btnPickAvatarImg = document.getElementById('btn-pick-avatar-img');
const btnClearAvatarImg = document.getElementById('btn-clear-avatar-img');
const routeExtVal = document.getElementById('route-ext-val');
const routeAudioVal = document.getElementById('route-audio-val');
// Header & Modal
const btnTogglePin = document.getElementById('btn-toggle-pin');
const pairingModal = document.getElementById('pairing-modal');
const btnOpenPairing = document.getElementById('btn-open-pairing');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnDoPair = document.getElementById('btn-do-pair');
const btnSaveAudioSettings = document.getElementById('btn-save-audio-settings');
const selectMeetingOutput = document.getElementById('select-meeting-output');
const selectTtsVoice = document.getElementById('select-tts-voice');
const selectAutospeakDelay = document.getElementById('select-autospeak-delay');
const chkMonitorLocal = document.getElementById('chk-monitor-local');
const inputWpUrl = document.getElementById('input-wp-url');
const inputPairCode = document.getElementById('input-pair-code');
const pairErrorMsg = document.getElementById('pair-error-msg');
const btnOpenPopout = document.getElementById('btn-open-popout');
const btnRefreshPrep = document.getElementById('btn-refresh-prep');
// Non-blocking toast notification helper
function showToast(message, kind = 'info', durationMs = 3500) {
    const el = document.createElement('div');
    el.className = `toast ${kind === 'error' ? 'toast-error' : kind === 'success' ? 'toast-success' : ''}`;
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s ease';
        setTimeout(() => el.remove(), 260);
    }, durationMs);
}
// Load saved avatar portrait image
function applyAvatarImage(dataUrl) {
    if (!dataUrl) {
        customAvatarImage = null;
        btnClearAvatarImg.style.display = 'none';
        return;
    }
    const img = new Image();
    img.onload = () => {
        customAvatarImage = img;
        btnClearAvatarImg.style.display = 'inline-flex';
    };
    img.src = dataUrl;
}
// Enumerate Windows audio output devices (detects VB-Audio Virtual Cable automatically!)
async function populateAudioOutputDevices() {
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        selectMeetingOutput.innerHTML = '<option value="">Oletuskaiutin (Default)</option>';
        let vbCableDevice = null;
        outputs.forEach((dev) => {
            if (!dev.deviceId || dev.deviceId === 'default' || dev.deviceId === 'communications')
                return;
            const opt = document.createElement('option');
            opt.value = dev.deviceId;
            opt.textContent = dev.label || `Äänilaite (${dev.deviceId.slice(0, 8)})`;
            selectMeetingOutput.appendChild(opt);
            if (/cable input|vb-audio/i.test(dev.label)) {
                vbCableDevice = dev;
            }
        });
        if (appConfig?.meetingOutputDeviceId) {
            selectMeetingOutput.value = appConfig.meetingOutputDeviceId;
        }
        else if (vbCableDevice) {
            // Suggest VB-Cable automatically if installed!
            const vb = vbCableDevice;
            selectMeetingOutput.value = vb.deviceId;
            appConfig = await window.api.saveConfig({ meetingOutputDeviceId: vb.deviceId });
            showToast('VB-Audio Virtual Cable havaittu ja valittu kokousäänen ulostuloksi!', 'success', 4500);
        }
        updateRoutingBadges();
    }
    catch (err) {
        console.warn('Could not enumerate audio devices:', err);
    }
}
function updateRoutingBadges() {
    if (isExtensionConnected) {
        routeExtVal.textContent = 'Aktiivinen (Kamera & Puhe)';
        routeExtVal.style.color = '#10b981';
    }
    else {
        routeExtVal.textContent = 'Odottaa selainlaajennusta';
        routeExtVal.style.color = '#94a3b8';
    }
    const selectedOpt = selectMeetingOutput.options[selectMeetingOutput.selectedIndex];
    const label = selectedOpt ? selectedOpt.textContent || 'Oletus' : 'Oletus';
    routeAudioVal.textContent = label.length > 26 ? label.slice(0, 25) + '…' : label;
}
// Initialize App
async function initApp() {
    appConfig = await window.api.getConfig();
    inputWpUrl.value = appConfig.serverUrl || 'http://localhost/mattikiviharju';
    speechMode = appConfig.speechMode || 'quick';
    listenSource = appConfig.listenSource || 'system_audio';
    selectListenSource.value = listenSource;
    selectTtsVoice.value = appConfig.ttsVoice || 'onyx';
    selectAutospeakDelay.value = String(appConfig.autoSpeakDelayMs ?? 2000);
    chkMonitorLocal.checked = appConfig.monitorLocalAudio !== false;
    if (appConfig.alwaysOnTop) {
        btnTogglePin.classList.add('btn-active-pin');
    }
    if (appConfig.avatarImageDataUrl) {
        applyAvatarImage(appConfig.avatarImageDataUrl);
    }
    updateSpeechModeUI();
    initAvatarCanvas();
    setupEventListeners();
    await populateAudioOutputDevices();
    if (appConfig.deviceToken) {
        updateWpStatus(true, appConfig.pairedUser?.name || 'Matti Kiviharju');
        loadPreparation();
    }
    else {
        updateWpStatus(false, 'Ei paritettu');
        openPairingModal();
    }
    // Extension connection listener
    window.api.onExtensionConnectionChanged((connected) => {
        isExtensionConnected = connected;
        if (connected) {
            badgeExtension.className = 'badge badge-online';
            badgeExtensionText.textContent = 'Laajennus: Yhdistetty';
            showToast('Google Meet / MS Teams -selainlaajennus yhdistetty!', 'success');
        }
        else {
            badgeExtension.className = 'badge';
            badgeExtensionText.textContent = 'Laajennus: Odottaa';
        }
        updateRoutingBadges();
    });
    // Extension incoming messages
    window.api.onExtensionMessage((msg) => {
        handleExtensionMessage(msg);
    });
    // Global Hotkeys (work even when MS Teams or Google Meet is focused!)
    window.api.onGlobalHotkey((action) => {
        if (action === 'speak') {
            approveAndSpeak();
        }
        else if (action === 'stop') {
            emergencyStopSpeech();
        }
        else if (action === 'toggle-listen') {
            if (isListening) {
                stopBackgroundListening();
            }
            else {
                startBackgroundListening();
            }
        }
    });
}
function updateWpStatus(paired, userName) {
    if (paired) {
        badgeWp.className = 'badge badge-online';
        badgeWpText.textContent = `WP: ${userName}`;
    }
    else {
        badgeWp.className = 'badge';
        badgeWpText.textContent = 'WP: Ei paritettu';
    }
}
// Load Interview Preparation
async function loadPreparation() {
    try {
        barCompanyRole.textContent = 'Ladataan taustapakettia...';
        const res = await window.api.fetchPreparation();
        if (res.success && res.preparation) {
            activePrep = res.preparation;
            currentMode = activePrep?.mode || 'job_seeker';
            updateModeUI();
            const company = activePrep?.company_name || 'Kohdeyritys';
            const role = activePrep?.role_title || activePrep?.job_title || 'Toimeksianto';
            barCompanyRole.textContent = `${company} — ${role}`;
            const langMap = {
                fi: 'Suomi (FI)',
                en: 'English (EN)',
                sv: 'Svenska (SV)',
                de: 'Deutsch (DE)',
            };
            barLanguage.textContent = langMap[activePrep?.language || 'fi'] || 'Suomi (FI)';
            const count = activePrep?.verified_projects?.length || 0;
            barProjectsCount.textContent = `${count} kpl`;
        }
        else {
            barCompanyRole.textContent = 'Valitse hakemus WordPress-hallinnasta';
        }
    }
    catch (err) {
        console.error('Failed to load preparation:', err);
        barCompanyRole.textContent = 'Virhe ladattaessa taustoja';
    }
}
function updateModeUI() {
    if (currentMode === 'hr_advisor') {
        btnModeJobSeeker.classList.remove('active');
        btnModeHrAdvisor.classList.add('active');
        jobSeekerView.style.display = 'none';
        hrAdvisorView.style.display = 'flex';
    }
    else {
        btnModeHrAdvisor.classList.remove('active');
        btnModeJobSeeker.classList.add('active');
        hrAdvisorView.style.display = 'none';
        jobSeekerView.style.display = 'flex';
    }
}
function updateSpeechModeUI() {
    document.querySelectorAll('.speech-mode-btn').forEach((btn) => {
        const m = btn.dataset.speechMode;
        btn.classList.toggle('active', m === speechMode);
    });
    if (speechMode === 'auto') {
        btnApproveSpeak.innerHTML = '<span>🔊</span> Puhu nyt';
        setApprovalState('approved', 'Automaattipuhe päällä — puhuu automaattisesti');
    }
    else if (speechMode === 'quick') {
        btnApproveSpeak.innerHTML = '<span>🔊</span> Puhu kokoukseen';
        setApprovalState('approved', 'Pikatila — 1 klikkaus tai Ctrl+Shift+Space');
    }
    else {
        btnApproveSpeak.innerHTML = '<span>✓</span> Hyväksy ja puhu';
        setApprovalState('pending', 'Manuaalinen tila — vaatii hyväksynnän');
    }
}
// Handle Incoming Extension Messages
async function handleExtensionMessage(msg) {
    if (msg.type === 'MEETING_DETECTED') {
        isExtensionConnected = true;
        badgeExtension.className = 'badge badge-online';
        badgeExtensionText.textContent = `${msg.platform === 'teams_web' ? 'Teams' : 'Meet'}: ${msg.meetingTitle || 'Kokous'}`;
        updateRoutingBadges();
    }
    else if (msg.type === 'AVATAR_BRIDGE_STATUS') {
        const camLabel = msg.avatarCamEnabled ? 'Kamera ON' : 'Kamera OFF';
        const micLabel = msg.avatarMicEnabled ? 'Puhe ON' : 'Puhe OFF';
        routeExtVal.textContent = `${camLabel} • ${micLabel}`;
        routeExtVal.style.color = msg.avatarCamEnabled || msg.avatarMicEnabled ? '#10b981' : '#f59e0b';
    }
    else if (msg.type === 'TRANSCRIPT' && msg.text) {
        if (isSpeaking || Date.now() - speechEndedAt < 800)
            return;
        interviewerQuestionDisplay.textContent = msg.text;
        if (msg.isFinal) {
            triggerAnalysis(msg.text);
        }
    }
    else if (msg.type === 'AUDIO_CHUNK' && msg.audioBase64) {
        if (isSpeaking || Date.now() - speechEndedAt < 800)
            return;
        await transcribeAndAnalyze(msg.audioBase64, msg.mimeType || 'audio/webm');
    }
    else if (msg.type === 'REQUEST_SPEAK') {
        // 1-click Speak triggered from the Google Meet / MS Teams floating widget!
        approveAndSpeak();
    }
    else if (msg.type === 'REQUEST_STOP_SPEAK') {
        emergencyStopSpeech();
    }
    else if (msg.type === 'REQUEST_TOGGLE_LISTEN') {
        if (isListening) {
            stopBackgroundListening();
        }
        else {
            startBackgroundListening();
        }
    }
}
// ============================================================================
// REAL BACKGROUND AUDIO LISTENING + VAD + OPENAI WHISPER TRANSCRIPTION
// ============================================================================
async function startBackgroundListening() {
    if (isListening)
        return;
    listenSource = selectListenSource.value || 'system_audio';
    // If extension mode is chosen, instruct browser extension to capture tab audio & captions
    if (listenSource === 'extension') {
        if (!isExtensionConnected) {
            showToast('Selainlaajennus ei ole yhdistetty. Avaa Google Meet tai MS Teams selaimessa tai vaihda lähteeksi "Järjestelmä-ääni".', 'error', 5000);
            return;
        }
        isListening = true;
        updateListeningUI(true, 'Kuunnellaan selainlaajennuksen kautta (Meet/Teams)...');
        window.api.sendToExtension({ type: 'LISTENING_CONTROL', action: 'START' });
        return;
    }
    try {
        let stream;
        if (listenSource === 'system_audio') {
            // Electron main.ts setDisplayMediaRequestHandler returns Windows WASAPI loopback audio silently!
            const displayStream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: true,
            });
            // Immediately stop the dummy screen video track — we ONLY need system audio!
            displayStream.getVideoTracks().forEach((t) => t.stop());
            const audioTracks = displayStream.getAudioTracks();
            if (!audioTracks.length) {
                throw new Error('Järjestelmä-ääniraitaa ei saatu. Tarkista Windowsin äänilaitteet.');
            }
            stream = new MediaStream(audioTracks);
            vuStatusLabel.textContent = '🖥 Taustakuuntelu päällä (Windows WASAPI -järjestelmä-ääni):';
        }
        else {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
                video: false,
            });
            vuStatusLabel.textContent = '🎤 Mikrofonikuuntelu päällä (Whisper):';
        }
        captureStream = stream;
        listenAudioCtx = new AudioContext();
        const sourceNode = listenAudioCtx.createMediaStreamSource(stream);
        listenAnalyser = listenAudioCtx.createAnalyser();
        listenAnalyser.fftSize = 1024;
        sourceNode.connect(listenAnalyser);
        isListening = true;
        isRecordingUtterance = false;
        updateListeningUI(true, listenSource === 'system_audio'
            ? 'Kuunnellaan MS Teams / Google Meet -kokousääntä taustalla...'
            : 'Kuunnellaan mikrofonia taustalla...');
        btnFlushTranscript.style.display = 'inline-flex';
        // Run Voice Activity Detection loop every 80ms (works in background thanks to backgroundThrottling: false!)
        const timeDomainData = new Float32Array(listenAnalyser.fftSize);
        vadTimer = setInterval(() => {
            if (!listenAnalyser || !isListening)
                return;
            listenAnalyser.getFloatTimeDomainData(timeDomainData);
            let sumSq = 0;
            for (let i = 0; i < timeDomainData.length; i++) {
                sumSq += timeDomainData[i] * timeDomainData[i];
            }
            const rms = Math.sqrt(sumSq / timeDomainData.length);
            const levelPct = Math.min(100, Math.round(rms * 420));
            vuFill.style.width = `${levelPct}%`;
            // Echo shield: pause VAD while avatar is speaking + 800ms cooldown
            const inEchoCooldown = isSpeaking || Date.now() - speechEndedAt < 800;
            if (inEchoCooldown) {
                if (isRecordingUtterance) {
                    cancelCurrentUtterance();
                }
                vuVadPill.className = 'vu-vad-pill';
                vuVadPill.textContent = 'Kaikusuoja';
                return;
            }
            const now = Date.now();
            if (rms >= VAD_THRESHOLD) {
                lastSpeechTime = now;
                if (!isRecordingUtterance) {
                    startUtteranceRecording();
                }
            }
            if (isRecordingUtterance) {
                const elapsed = now - utteranceStartTime;
                const silenceDuration = now - lastSpeechTime;
                if (silenceDuration >= VAD_SILENCE_MS || elapsed >= VAD_MAX_UTTERANCE_MS) {
                    finalizeUtteranceRecording();
                }
            }
        }, 80);
        // Handle track ending externally
        stream.getAudioTracks()[0].onended = () => {
            if (isListening) {
                stopBackgroundListening();
            }
        };
        showToast('Taustakuuntelu käynnistetty! Voit nyt siirtyä MS Teamsiin tai Google Meetiin.', 'success');
    }
    catch (err) {
        console.error('Failed to start background listening:', err);
        showToast('Kuuntelun käynnistys epäonnistui: ' + (err.message || String(err)), 'error', 5000);
        stopBackgroundListening();
    }
}
function startUtteranceRecording() {
    if (!captureStream || isRecordingUtterance)
        return;
    try {
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : 'audio/webm';
        recorderChunks = [];
        activeRecorder = new MediaRecorder(captureStream, { mimeType });
        activeRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
                recorderChunks.push(ev.data);
            }
        };
        activeRecorder.onstop = async () => {
            const duration = Date.now() - utteranceStartTime;
            const chunks = recorderChunks.slice();
            recorderChunks = [];
            if (duration < VAD_MIN_UTTERANCE_MS || chunks.length === 0) {
                return;
            }
            const blob = new Blob(chunks, { type: mimeType });
            if (blob.size < 1800)
                return;
            const base64 = await blobToBase64(blob);
            await transcribeAndAnalyze(base64, mimeType);
        };
        isRecordingUtterance = true;
        utteranceStartTime = Date.now();
        lastSpeechTime = utteranceStartTime;
        activeRecorder.start(250);
        vuVadPill.className = 'vu-vad-pill recording';
        vuVadPill.textContent = '🔴 Puhetta...';
    }
    catch (err) {
        console.error('MediaRecorder start error:', err);
        isRecordingUtterance = false;
    }
}
function finalizeUtteranceRecording() {
    if (!isRecordingUtterance)
        return;
    isRecordingUtterance = false;
    if (activeRecorder && activeRecorder.state !== 'inactive') {
        try {
            activeRecorder.stop();
        }
        catch {
            // ignore
        }
    }
    activeRecorder = null;
    vuVadPill.className = 'vu-vad-pill transcribing';
    vuVadPill.textContent = 'Litteroidaan...';
}
function cancelCurrentUtterance() {
    isRecordingUtterance = false;
    recorderChunks = [];
    if (activeRecorder) {
        activeRecorder.onstop = null;
        if (activeRecorder.state !== 'inactive') {
            try {
                activeRecorder.stop();
            }
            catch {
                // ignore
            }
        }
        activeRecorder = null;
    }
}
function stopBackgroundListening() {
    isListening = false;
    cancelCurrentUtterance();
    if (vadTimer) {
        clearInterval(vadTimer);
        vadTimer = null;
    }
    if (captureStream) {
        captureStream.getTracks().forEach((t) => t.stop());
        captureStream = null;
    }
    if (listenAudioCtx) {
        listenAudioCtx.close().catch(() => { });
        listenAudioCtx = null;
        listenAnalyser = null;
    }
    if (listenSource === 'extension' && isExtensionConnected) {
        window.api.sendToExtension({ type: 'LISTENING_CONTROL', action: 'STOP' });
    }
    vuFill.style.width = '0%';
    vuVadPill.className = 'vu-vad-pill';
    vuVadPill.textContent = 'Hiljaista';
    vuStatusLabel.textContent = 'Äänitaso (Taustakuuntelu pysäytetty — Ctrl+Shift+L):';
    btnFlushTranscript.style.display = 'none';
    updateListeningUI(false);
}
function updateListeningUI(listening, statusHint) {
    if (listening) {
        listeningIndicatorBadge.className = 'badge badge-listening';
        listeningText.textContent = 'Kuuntelee taustalla';
        btnToggleListen.className = 'btn btn-sm btn-danger';
        btnToggleListen.textContent = '⏹ Pysäytä kuuntelu';
        if (statusHint)
            interviewerQuestionDisplay.textContent = statusHint;
        if (!isSpeaking)
            setAvatarStatus('KUUNTELEE', '#f59e0b');
    }
    else {
        listeningIndicatorBadge.className = 'badge';
        listeningText.textContent = 'Kuuntelu pois';
        btnToggleListen.className = 'btn btn-sm btn-primary';
        btnToggleListen.textContent = '▶ Aloita kuuntelu';
        if (!isSpeaking)
            setAvatarStatus('VALMIUSTILASSA', '#10b981');
    }
}
function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const res = typeof reader.result === 'string' ? reader.result : '';
            const idx = res.indexOf('base64,');
            resolve(idx >= 0 ? res.slice(idx + 7) : res);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}
async function transcribeAndAnalyze(audioBase64, mimeType) {
    if (isTranscribing)
        return;
    isTranscribing = true;
    vuVadPill.className = 'vu-vad-pill transcribing';
    vuVadPill.textContent = 'Whisper...';
    try {
        const lang = activePrep?.language || 'fi';
        const res = await window.api.transcribeAudio(audioBase64, mimeType, lang);
        isTranscribing = false;
        if (res && res.success && res.text && res.text.trim().length > 2) {
            const text = res.text.trim();
            interviewerQuestionDisplay.textContent = text;
            vuVadPill.className = 'vu-vad-pill';
            vuVadPill.textContent = 'Kuultu ✔';
            triggerAnalysis(text);
        }
        else {
            if (res && !res.success && res.message) {
                showToast('Litterointivirhe: ' + res.message, 'error');
            }
            vuVadPill.className = 'vu-vad-pill';
            vuVadPill.textContent = 'Hiljaista';
        }
    }
    catch (err) {
        isTranscribing = false;
        console.error('Transcription error:', err);
        vuVadPill.className = 'vu-vad-pill';
        vuVadPill.textContent = 'Virhe';
    }
}
// ============================================================================
// AI ANSWER SUGGESTION & AUTO-SPEAK WORKFLOW
// ============================================================================
async function triggerAnalysis(questionText) {
    if (!questionText.trim() || isAnalyzing)
        return;
    cancelAutoSpeakCountdown();
    isAnalyzing = true;
    aiLoadingBar.style.display = 'flex';
    aiLoadingText.textContent = 'Analysoidaan kysymyksen tarkoitusta ja muodostetaan vastausta...';
    setAvatarStatus('ANALYSOI', '#3b82f6');
    conversationHistory.push({ role: 'interviewer', text: questionText });
    try {
        const res = await window.api.suggestAnswer(questionText, currentMode, conversationHistory);
        aiLoadingBar.style.display = 'none';
        isAnalyzing = false;
        if (res.success && res.data) {
            renderAiSuggestion(res.data);
        }
        else {
            showToast('Virhe vastauksen ehdotuksessa: ' + (res.message || 'Tuntematon virhe'), 'error');
            setAvatarStatus(isListening ? 'KUUNTELEE' : 'VALMIUSTILASSA', isListening ? '#f59e0b' : '#10b981');
        }
    }
    catch (err) {
        aiLoadingBar.style.display = 'none';
        isAnalyzing = false;
        console.error('AI Suggestion error:', err);
        setAvatarStatus(isListening ? 'KUUNTELEE' : 'VALMIUSTILASSA', isListening ? '#f59e0b' : '#10b981');
    }
}
function renderAiSuggestion(s) {
    adviceIntent.textContent = s.intent || 'Ei tunnistettu';
    adviceMainPoint.textContent = s.main_point || 'Ei pääpointtia';
    adviceSupportingPoints.innerHTML = '';
    if (s.supporting_points && s.supporting_points.length) {
        s.supporting_points.forEach((pt) => {
            const li = document.createElement('li');
            li.textContent = pt;
            adviceSupportingPoints.appendChild(li);
        });
    }
    adviceRealExample.textContent = s.real_example || 'Ei erillistä projektia';
    if (s.clarifying_question) {
        adviceClarifyingQuestion.textContent = s.clarifying_question;
        adviceClarifyCard.style.display = 'block';
    }
    else {
        adviceClarifyCard.style.display = 'none';
    }
    if (s.hr_score) {
        hrScoreVal.textContent = `${s.hr_score} / 5`;
    }
    hrEvaluationContent.textContent = s.main_point;
    hrNextQuestion.textContent = s.clarifying_question || s.real_example || 'Kysy konkreettisesta teknisestä arkkitehtuurista.';
    // Speech Draft
    speechDraftInput.value = s.speech_draft || '';
    updateSpeechCharCount();
    // Relay AI suggestion to Meet/Teams floating widget so user sees answer + 1-click Speak directly inside meeting!
    if (isExtensionConnected) {
        window.api.sendToExtension({
            type: 'AI_SUGGESTION',
            mainPoint: s.main_point || '',
            speechDraft: s.speech_draft || '',
            intent: s.intent || '',
        });
    }
    setAvatarStatus(isListening ? 'KUUNTELEE' : 'VALMIUSTILASSA', isListening ? '#f59e0b' : '#10b981');
    if (speechMode === 'auto' && s.speech_draft) {
        scheduleAutoSpeak();
    }
    else if (speechMode === 'quick') {
        setApprovalState('approved', 'Valmis — paina Puhu tai Ctrl+Shift+Space');
    }
    else {
        setApprovalState('pending', 'Odottaa manuaalista hyväksyntää');
    }
}
function scheduleAutoSpeak() {
    cancelAutoSpeakCountdown();
    const delayMs = appConfig?.autoSpeakDelayMs ?? 2000;
    if (delayMs <= 0) {
        approveAndSpeak();
        return;
    }
    let remainingMs = delayMs;
    autospeakBar.style.display = 'flex';
    autospeakText.textContent = `🤖 Puhuu automaattisesti ${(remainingMs / 1000).toFixed(1)}s...`;
    autoSpeakTimer = setInterval(() => {
        remainingMs -= 200;
        if (remainingMs <= 0) {
            cancelAutoSpeakCountdown();
            approveAndSpeak();
        }
        else {
            autospeakText.textContent = `🤖 Puhuu automaattisesti ${(remainingMs / 1000).toFixed(1)}s...`;
        }
    }, 200);
}
function cancelAutoSpeakCountdown() {
    if (autoSpeakTimer) {
        clearInterval(autoSpeakTimer);
        autoSpeakTimer = null;
    }
    autospeakBar.style.display = 'none';
}
function setApprovalState(state, label) {
    approvalStatusBadge.className = `approval-state approval-${state}`;
    approvalStatusBadge.textContent = label;
}
function updateSpeechCharCount() {
    const len = speechDraftInput.value.length;
    speechCharCount.textContent = `${len} merkkiä`;
}
speechDraftInput.addEventListener('input', () => {
    updateSpeechCharCount();
    cancelAutoSpeakCountdown();
    if (speechMode === 'manual') {
        if (isSpeaking)
            emergencyStopSpeech();
        setApprovalState('voided', 'Tekstiä muokattu — paina Hyväksy ja puhu');
    }
    else {
        setApprovalState('approved', 'Valmis puhumaan (Ctrl+Shift+Space)');
    }
});
// ============================================================================
// REAL TTS SPEECH OUTPUT TO MS TEAMS, GOOGLE MEET & VB-AUDIO VIRTUAL CABLE
// ============================================================================
async function approveAndSpeak() {
    cancelAutoSpeakCountdown();
    const text = speechDraftInput.value.trim();
    if (!text) {
        showToast('Puheenvuoroluonnos on tyhjä.', 'error');
        return;
    }
    // Stop any current playback cleanly
    stopAudioPlaybackOnly();
    setApprovalState('approved', 'Generoidaan puhetta...');
    isSpeaking = true;
    window.api.setAvatarSpeaking(true);
    setAvatarStatus('PUHUU', '#10b981');
    conversationHistory.push({ role: 'candidate', text });
    const lang = activePrep?.language || 'fi';
    const voice = appConfig?.ttsVoice || 'onyx';
    const speed = appConfig?.ttsSpeed || 1.0;
    try {
        // 1. Try OpenAI TTS via WordPress (real MP3 bytes -> routes to Meet/Teams Web mic AND VB-Cable!)
        const ttsRes = await window.api.synthesizeSpeech(text, voice, speed, lang);
        if (!isSpeaking)
            return; // User hit Stop while generating
        if (ttsRes && ttsRes.success && ttsRes.audio_base64) {
            setApprovalState('approved', isExtensionConnected ? 'Puhuu kokoukseen (Meet/Teams + Ääni)...' : 'Puhuu...');
            // A) Stream audio directly into Google Meet / MS Teams Web microphone via browser extension!
            if (isExtensionConnected) {
                window.api.sendToExtension({
                    type: 'AVATAR_AUDIO_PLAY',
                    audioBase64: ttsRes.audio_base64,
                    mimeType: ttsRes.mime_type || 'audio/mpeg',
                    text,
                });
            }
            // B) Play locally / to VB-Audio Virtual Cable (for MS Teams Desktop + local monitor + real lip-sync!)
            await playTtsAudioWithRouting(ttsRes.audio_base64, ttsRes.mime_type || 'audio/mpeg');
            return;
        }
        console.warn('OpenAI TTS unavailable, falling back to browser SpeechSynthesis:', ttsRes?.message);
    }
    catch (err) {
        console.warn('OpenAI TTS request failed, falling back to SpeechSynthesis:', err);
    }
    // Fallback: Web Speech Synthesis (local speakers)
    if (!isSpeaking)
        return;
    fallbackWebSpeechSynthesis(text, lang);
}
async function playTtsAudioWithRouting(audioBase64, mimeType) {
    const dataUrl = `data:${mimeType};base64,${audioBase64}`;
    const meetingDeviceId = appConfig?.meetingOutputDeviceId || '';
    const monitorLocal = appConfig?.monitorLocalAudio !== false;
    // Primary Audio Element (routed to Meeting Device e.g. VB-Cable, OR default speaker)
    const primaryAudio = new Audio(dataUrl);
    activeMeetingAudioEl = primaryAudio;
    // Set output sink if user selected VB-Cable / specific device
    if (meetingDeviceId && typeof primaryAudio.setSinkId === 'function') {
        try {
            await primaryAudio.setSinkId(meetingDeviceId);
        }
        catch (e) {
            console.warn('setSinkId failed for meeting output device:', e);
        }
    }
    // Attach Web Audio Analyser for real audio-driven lip-sync visemes!
    try {
        if (!ttsAudioCtx) {
            ttsAudioCtx = new AudioContext();
        }
        if (ttsAudioCtx.state === 'suspended') {
            await ttsAudioCtx.resume();
        }
        // Separate lightweight audio element for analyser (so setSinkId on primaryAudio is never interfered with)
        const analyserAudio = new Audio(dataUrl);
        activeAnalyserAudioEl = analyserAudio;
        analyserAudio.volume = 0.001; // Silent — purely for real-time lip-sync analysis
        const src = ttsAudioCtx.createMediaElementSource(analyserAudio);
        ttsAnalyser = ttsAudioCtx.createAnalyser();
        ttsAnalyser.fftSize = 256;
        ttsFreqData = new Uint8Array(ttsAnalyser.frequencyBinCount);
        src.connect(ttsAnalyser);
        analyserAudio.play().catch(() => { });
        // Optional Dual-Sink Local Monitor: if primaryAudio goes to VB-Cable, also play on user's headphones!
        if (meetingDeviceId && monitorLocal) {
            const monitorAudio = new Audio(dataUrl);
            activeMonitorAudioEl = monitorAudio;
            monitorAudio.play().catch(() => { });
        }
        primaryAudio.onended = () => {
            analyserAudio.pause();
            onSpeechComplete();
        };
        primaryAudio.onerror = () => {
            analyserAudio.pause();
            onSpeechComplete();
        };
    }
    catch (err) {
        console.warn('Analyser setup warning:', err);
        primaryAudio.onended = () => onSpeechComplete();
        primaryAudio.onerror = () => onSpeechComplete();
    }
    // If extension is handling Meet/Teams Web AND no VB-Cable is selected AND monitor is muted, still play silently so timing matches
    if (isExtensionConnected && !meetingDeviceId && !monitorLocal) {
        primaryAudio.volume = 0;
    }
    await primaryAudio.play();
}
function fallbackWebSpeechSynthesis(text, lang) {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === 'en' ? 'en-US' : lang === 'sv' ? 'sv-SE' : lang === 'de' ? 'de-DE' : 'fi-FI';
        u.onend = () => onSpeechComplete();
        u.onerror = () => onSpeechComplete();
        setApprovalState('approved', 'Puhuu (Web Speech -varajärjestelmä)...');
        window.speechSynthesis.speak(u);
    }
    else {
        showToast('Puhesynteesi ei ole saatavilla.', 'error');
        onSpeechComplete();
    }
}
function stopAudioPlaybackOnly() {
    if (activeMeetingAudioEl) {
        activeMeetingAudioEl.onended = null;
        activeMeetingAudioEl.onerror = null;
        activeMeetingAudioEl.pause();
        activeMeetingAudioEl = null;
    }
    if (activeMonitorAudioEl) {
        activeMonitorAudioEl.pause();
        activeMonitorAudioEl = null;
    }
    if (activeAnalyserAudioEl) {
        activeAnalyserAudioEl.pause();
        activeAnalyserAudioEl = null;
    }
    ttsAnalyser = null;
    ttsFreqData = null;
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
    }
}
function onSpeechComplete() {
    stopAudioPlaybackOnly();
    isSpeaking = false;
    speechEndedAt = Date.now();
    liveMouthOpen = 0;
    window.api.setAvatarSpeaking(false);
    setAvatarStatus(isListening ? 'KUUNTELEE' : 'VALMIUSTILASSA', isListening ? '#f59e0b' : '#10b981');
    if (speechMode === 'manual') {
        setApprovalState('voided', 'Puhe päättynyt — vaatii uuden hyväksynnän');
    }
    else if (speechMode === 'auto') {
        setApprovalState('approved', 'Automaattipuhe valmiina seuraavaan kysymykseen');
    }
    else {
        setApprovalState('approved', 'Puhe päättynyt — valmis (Ctrl+Shift+Space)');
    }
}
function emergencyStopSpeech() {
    cancelAutoSpeakCountdown();
    stopAudioPlaybackOnly();
    isSpeaking = false;
    speechEndedAt = Date.now();
    liveMouthOpen = 0;
    window.api.setAvatarSpeaking(false);
    if (isExtensionConnected) {
        window.api.sendToExtension({ type: 'AVATAR_AUDIO_STOP' });
    }
    setAvatarStatus(isListening ? 'KUUNTELEE' : 'VALMIUSTILASSA', isListening ? '#f59e0b' : '#10b981');
    setApprovalState('voided', 'Puhe keskeytetty välittömästi!');
}
function setAvatarStatus(label, color) {
    avatarStatusText.textContent = label;
    const dot = avatarStatusBadge.querySelector('.badge-dot');
    if (dot)
        dot.style.background = color;
    avatarStatusBadge.classList.toggle('avatar-badge-speaking', label === 'PUHUU');
}
// ============================================================================
// EVENT LISTENERS
// ============================================================================
function setupEventListeners() {
    btnModeJobSeeker.addEventListener('click', () => {
        currentMode = 'job_seeker';
        updateModeUI();
    });
    btnModeHrAdvisor.addEventListener('click', () => {
        currentMode = 'hr_advisor';
        updateModeUI();
    });
    // Speech mode switcher
    document.querySelectorAll('.speech-mode-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const m = btn.dataset.speechMode;
            if (!m)
                return;
            speechMode = m;
            cancelAutoSpeakCountdown();
            updateSpeechModeUI();
            appConfig = await window.api.saveConfig({ speechMode });
        });
    });
    btnCancelAutospeak.addEventListener('click', () => {
        cancelAutoSpeakCountdown();
        setApprovalState('pending', 'Automaattipuhe peruutettu');
    });
    selectListenSource.addEventListener('change', async () => {
        const newSource = selectListenSource.value;
        const wasListening = isListening;
        if (wasListening)
            stopBackgroundListening();
        listenSource = newSource;
        appConfig = await window.api.saveConfig({ listenSource });
        if (wasListening)
            startBackgroundListening();
    });
    btnToggleListen.addEventListener('click', () => {
        if (isListening) {
            stopBackgroundListening();
        }
        else {
            startBackgroundListening();
        }
    });
    btnFlushTranscript.addEventListener('click', () => {
        if (isRecordingUtterance) {
            finalizeUtteranceRecording();
        }
    });
    btnSubmitManualQ.addEventListener('click', () => {
        const q = manualQuestionInput.value.trim();
        if (q) {
            interviewerQuestionDisplay.textContent = q;
            manualQuestionInput.value = '';
            triggerAnalysis(q);
        }
    });
    manualQuestionInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter')
            btnSubmitManualQ.click();
    });
    document.querySelectorAll('.btn-preset').forEach((b) => {
        b.addEventListener('click', () => {
            const q = b.dataset.q || '';
            interviewerQuestionDisplay.textContent = q;
            triggerAnalysis(q);
        });
    });
    btnApproveSpeak.addEventListener('click', approveAndSpeak);
    btnEmergencyStop.addEventListener('click', emergencyStopSpeech);
    btnOpenPopout.addEventListener('click', () => {
        window.api.toggleAvatarPopout();
    });
    btnTogglePin.addEventListener('click', async () => {
        const next = !appConfig?.alwaysOnTop;
        const result = await window.api.setAlwaysOnTop(next);
        if (appConfig)
            appConfig.alwaysOnTop = result;
        btnTogglePin.classList.toggle('btn-active-pin', result);
        showToast(result ? 'Ikkuna kiinnitetty päällimmäiseksi.' : 'Ikkunan kiinnitys poistettu.');
    });
    btnPickAvatarImg.addEventListener('click', async () => {
        const res = await window.api.selectAvatarImage();
        if (res.success && res.dataUrl) {
            applyAvatarImage(res.dataUrl);
            showToast('LiveAvatar-profiilikuva päivitetty ja synkronoitu kokoukseen!', 'success');
        }
    });
    btnClearAvatarImg.addEventListener('click', async () => {
        applyAvatarImage(undefined);
        appConfig = await window.api.saveConfig({ avatarImageDataUrl: '' });
        window.api.sendAvatarImageUpdate('');
        showToast('Palautettu digitaalinen hahmo.');
    });
    btnRefreshPrep.addEventListener('click', loadPreparation);
    // Settings / Pairing Modal
    btnOpenPairing.addEventListener('click', async () => {
        await populateAudioOutputDevices();
        openPairingModal();
    });
    btnCloseModal.addEventListener('click', closePairingModal);
    btnDoPair.addEventListener('click', performPairing);
    btnSaveAudioSettings.addEventListener('click', async () => {
        appConfig = await window.api.saveConfig({
            meetingOutputDeviceId: selectMeetingOutput.value,
            ttsVoice: selectTtsVoice.value,
            autoSpeakDelayMs: parseInt(selectAutospeakDelay.value, 10) || 0,
            monitorLocalAudio: chkMonitorLocal.checked,
        });
        updateRoutingBadges();
        showToast('Ääni- ja puheasetukset tallennettu!', 'success');
        closePairingModal();
    });
}
function openPairingModal() {
    pairingModal.style.display = 'flex';
    pairErrorMsg.style.display = 'none';
}
function closePairingModal() {
    pairingModal.style.display = 'none';
}
async function performPairing() {
    const url = inputWpUrl.value.trim();
    const code = inputPairCode.value.trim().toUpperCase();
    if (!url || !code) {
        pairErrorMsg.textContent = 'Syötä sekä WordPress URL että 6-merkkinen parituskoodi.';
        pairErrorMsg.style.display = 'block';
        return;
    }
    btnDoPair.disabled = true;
    btnDoPair.textContent = 'Yhdistetään...';
    pairErrorMsg.style.display = 'none';
    try {
        const res = await window.api.pairWithWordPress(url, code);
        btnDoPair.disabled = false;
        btnDoPair.textContent = 'Yhdistä ja parita';
        if (res.success) {
            closePairingModal();
            appConfig = await window.api.getConfig();
            updateWpStatus(true, res.user?.display_name || 'Matti Kiviharju');
            loadPreparation();
            showToast('Laiteparitus onnistui! Yhteys WordPressiin on aktiivinen.', 'success');
        }
        else {
            pairErrorMsg.textContent = res.message || 'Laiteparitus epäonnistui.';
            pairErrorMsg.style.display = 'block';
        }
    }
    catch (err) {
        btnDoPair.disabled = false;
        btnDoPair.textContent = 'Yhdistä ja parita';
        pairErrorMsg.textContent = err.message || String(err);
        pairErrorMsg.style.display = 'block';
    }
}
// ============================================================================
// LIVEAVATAR CANVAS RENDERER (Real Audio-Driven Lip-Sync + Custom Photo)
// ============================================================================
function computeLiveMouthOpen() {
    if (!isSpeaking)
        return 0;
    if (ttsAnalyser && ttsFreqData) {
        ttsAnalyser.getByteFrequencyData(ttsFreqData);
        let sum = 0;
        const bins = Math.min(24, ttsFreqData.length);
        for (let i = 1; i < bins; i++) {
            sum += ttsFreqData[i];
        }
        const avg = sum / (bins * 255);
        return Math.min(1, avg * 2.8);
    }
    return Math.abs(Math.sin(Date.now() * 0.025));
}
function initAvatarCanvas() {
    const ctx = avatarCanvas.getContext('2d');
    if (!ctx)
        return;
    function resizeCanvas() {
        const rect = avatarCanvas.parentElement?.getBoundingClientRect();
        if (rect) {
            avatarCanvas.width = rect.width;
            avatarCanvas.height = rect.height;
        }
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    function renderFrame() {
        if (!ctx)
            return;
        const w = avatarCanvas.width;
        const h = avatarCanvas.height;
        ctx.clearRect(0, 0, w, h);
        // Vignette background
        const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, Math.max(w, h) / 1.3);
        bgGrad.addColorStop(0, '#1e293b');
        bgGrad.addColorStop(1, '#090d16');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);
        const cx = w / 2;
        const cy = h / 2 - 8;
        const time = Date.now() * 0.002;
        const breath = Math.sin(time * 0.8) * 2;
        liveMouthOpen = computeLiveMouthOpen();
        if (customAvatarImage) {
            const radius = Math.min(w, h) * 0.36;
            const pulse = isSpeaking ? 1 + liveMouthOpen * 0.06 : 1;
            if (isSpeaking) {
                for (let r = 1; r <= 3; r++) {
                    ctx.beginPath();
                    ctx.arc(cx, cy + breath, radius * (1.05 + r * 0.07 + liveMouthOpen * 0.08), 0, Math.PI * 2);
                    ctx.strokeStyle = `rgba(16, 185, 129, ${Math.max(0.05, 0.42 - r * 0.12)})`;
                    ctx.lineWidth = 2.5;
                    ctx.stroke();
                }
            }
            ctx.save();
            ctx.translate(cx, cy + breath);
            ctx.scale(pulse, pulse);
            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            const imgAspect = customAvatarImage.width / customAvatarImage.height;
            let dw = radius * 2;
            let dh = radius * 2;
            if (imgAspect > 1)
                dw = dh * imgAspect;
            else
                dh = dw / imgAspect;
            ctx.drawImage(customAvatarImage, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
            ctx.beginPath();
            ctx.arc(cx, cy + breath, radius * pulse, 0, Math.PI * 2);
            ctx.strokeStyle = isSpeaking ? '#10b981' : '#3b82f6';
            ctx.lineWidth = 3;
            ctx.stroke();
        }
        else {
            const scale = Math.min(w, h) / 320;
            const headAngle = Math.sin(time) * 0.02;
            ctx.save();
            ctx.translate(cx, cy + breath);
            ctx.rotate(headAngle);
            ctx.scale(scale, scale);
            // Suit shoulders
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.ellipse(0, 150, 130, 65, 0, 0, Math.PI * 2);
            ctx.fill();
            // Shirt collar
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(-30, 90);
            ctx.lineTo(0, 120);
            ctx.lineTo(30, 90);
            ctx.lineTo(20, 105);
            ctx.lineTo(0, 130);
            ctx.lineTo(-20, 105);
            ctx.closePath();
            ctx.fill();
            // Neck & Head
            ctx.fillStyle = '#f6d8b8';
            ctx.fillRect(-20, 45, 40, 55);
            ctx.fillStyle = '#fed7aa';
            ctx.beginPath();
            ctx.ellipse(0, 10, 60, 75, 0, 0, Math.PI * 2);
            ctx.fill();
            // Hair
            ctx.fillStyle = '#262626';
            ctx.beginPath();
            ctx.arc(0, -18, 62, Math.PI, 0);
            ctx.fill();
            // Eyebrows
            ctx.strokeStyle = '#1c1917';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-40, -22);
            ctx.quadraticCurveTo(-22, -32, -8, -24);
            ctx.moveTo(8, -24);
            ctx.quadraticCurveTo(22, -32, 40, -22);
            ctx.stroke();
            // Eyes
            const blink = Math.sin(time * 0.5) > 0.96;
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(-24, -8, 12, blink ? 2 : 8, 0, 0, Math.PI * 2);
            ctx.ellipse(24, -8, 12, blink ? 2 : 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (!blink) {
                ctx.fillStyle = '#1e3a8a';
                ctx.beginPath();
                ctx.arc(-24, -8, 4.5, 0, Math.PI * 2);
                ctx.arc(24, -8, 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(-22, -10, 1.8, 0, Math.PI * 2);
                ctx.arc(26, -10, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
            // Nose
            ctx.strokeStyle = '#d97706';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -8);
            ctx.lineTo(2, 18);
            ctx.lineTo(-4, 21);
            ctx.stroke();
            // Mouth with Real Lip-Sync
            if (isSpeaking) {
                const mouthHeight = 3 + liveMouthOpen * 14;
                ctx.fillStyle = '#881337';
                ctx.beginPath();
                ctx.ellipse(0, 44, 15, Math.max(2.5, Math.min(16, mouthHeight)), 0, 0, Math.PI * 2);
                ctx.fill();
            }
            else {
                ctx.strokeStyle = '#b91c1c';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(0, 40, 13, 0.2, Math.PI - 0.2);
                ctx.stroke();
            }
            ctx.restore();
        }
        // Forward viseme to popout window AND connected Meet/Teams extension
        window.api.sendAvatarVisemeUpdate({ mouthOpen: liveMouthOpen });
        drawWaveform();
        requestAnimationFrame(renderFrame);
    }
    function drawWaveform() {
        const wCtx = waveformCanvas.getContext('2d');
        if (!wCtx)
            return;
        const ww = (waveformCanvas.width = waveformCanvas.clientWidth || 300);
        const wh = (waveformCanvas.height = 40);
        wCtx.clearRect(0, 0, ww, wh);
        wCtx.fillStyle = isSpeaking ? 'rgba(16, 185, 129, 0.45)' : 'rgba(59, 130, 246, 0.25)';
        const bars = 30;
        const barWidth = ww / bars;
        const time = Date.now() * 0.005;
        for (let i = 0; i < bars; i++) {
            let bh = 3;
            if (isSpeaking) {
                bh = 5 + Math.abs(Math.sin(time + i * 0.4)) * (8 + liveMouthOpen * 24);
            }
            else if (isListening) {
                bh = 4 + Math.abs(Math.sin(time * 0.6 + i * 0.3)) * 12;
            }
            wCtx.fillRect(i * barWidth + 2, wh - bh, barWidth - 4, bh);
        }
    }
    requestAnimationFrame(renderFrame);
}
// Run
if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initApp);
}
else {
    initApp();
}
