/**
 * Offscreen Document Audio Processor (Manifest V3)
 * Captures tab audio stream from Google Meet / Teams using chromeMediaSourceId,
 * keeps tab audio playing to user's speakers, and uses real VAD + MediaRecorder
 * to send speech audio chunks to the Desktop App for OpenAI Whisper transcription.
 */

let audioContext = null;
let tabMediaStream = null;
let analyser = null;
let vadInterval = null;
let recorder = null;
let recordedChunks = [];
let isRecordingUtterance = false;
let utteranceStartTime = 0;
let lastSpeechTime = 0;
let avatarSpeaking = false;

const VAD_THRESHOLD = 0.014;
const VAD_SILENCE_MS = 1350;
const VAD_MAX_UTTERANCE_MS = 14000;
const VAD_MIN_UTTERANCE_MS = 650;

chrome.runtime.onMessage.addListener(async (message) => {
  if (message.target !== 'offscreen') return;

  if (message.type === 'AVATAR_SPEAKING_STATE') {
    avatarSpeaking = !!message.speaking;
    if (avatarSpeaking && isRecordingUtterance) {
      cancelUtterance();
    }
    return;
  }

  if (message.type === 'START_TAB_AUDIO_STREAM' && message.streamId) {
    stopCapture();
    try {
      tabMediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          mandatory: {
            chromeMediaSource: 'tab',
            chromeMediaSourceId: message.streamId,
          },
        },
        video: false,
      });

      // Keep playing tab audio to user's speakers so meeting doesn't go silent
      audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(tabMediaStream);
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      source.connect(audioContext.destination);

      console.log('[i4ware Offscreen] Tab audio captured & VAD started.');
      startVadLoop();
    } catch (err) {
      console.error('[i4ware Offscreen] Error capturing tab audio:', err);
    }
  }

  if (message.type === 'STOP_TAB_AUDIO_STREAM') {
    stopCapture();
  }
});

function startVadLoop() {
  if (vadInterval) clearInterval(vadInterval);
  const timeDomain = new Float32Array(analyser.fftSize);

  vadInterval = setInterval(() => {
    if (!analyser || !tabMediaStream) return;
    if (avatarSpeaking) {
      if (isRecordingUtterance) cancelUtterance();
      return;
    }

    analyser.getFloatTimeDomainData(timeDomain);
    let sumSq = 0;
    for (let i = 0; i < timeDomain.length; i++) {
      sumSq += timeDomain[i] * timeDomain[i];
    }
    const rms = Math.sqrt(sumSq / timeDomain.length);
    const now = Date.now();

    if (rms >= VAD_THRESHOLD) {
      lastSpeechTime = now;
      if (!isRecordingUtterance) {
        beginUtterance();
      }
    }

    if (isRecordingUtterance) {
      if (now - lastSpeechTime >= VAD_SILENCE_MS || now - utteranceStartTime >= VAD_MAX_UTTERANCE_MS) {
        finishUtterance();
      }
    }
  }, 80);
}

function beginUtterance() {
  if (!tabMediaStream || isRecordingUtterance) return;
  try {
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    recordedChunks = [];
    recorder = new MediaRecorder(tabMediaStream, { mimeType });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const duration = Date.now() - utteranceStartTime;
      const chunks = recordedChunks.slice();
      recordedChunks = [];
      if (duration < VAD_MIN_UTTERANCE_MS || chunks.length === 0) return;

      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size < 1800) return;

      const reader = new FileReader();
      reader.onloadend = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const idx = res.indexOf('base64,');
        const base64 = idx >= 0 ? res.slice(idx + 7) : res;
        if (base64) {
          chrome.runtime.sendMessage({
            action: 'SEND_AUDIO_CHUNK',
            audioBase64: base64,
            mimeType: mimeType,
          }).catch(() => {});
        }
      };
      reader.readAsDataURL(blob);
    };

    isRecordingUtterance = true;
    utteranceStartTime = Date.now();
    lastSpeechTime = utteranceStartTime;
    recorder.start(250);
  } catch (err) {
    console.warn('[i4ware Offscreen] MediaRecorder error:', err);
    isRecordingUtterance = false;
  }
}

function finishUtterance() {
  if (!isRecordingUtterance) return;
  isRecordingUtterance = false;
  if (recorder && recorder.state !== 'inactive') {
    try { recorder.stop(); } catch (e) {}
  }
  recorder = null;
}

function cancelUtterance() {
  isRecordingUtterance = false;
  recordedChunks = [];
  if (recorder) {
    recorder.onstop = null;
    if (recorder.state !== 'inactive') {
      try { recorder.stop(); } catch (e) {}
    }
    recorder = null;
  }
}

function stopCapture() {
  cancelUtterance();
  if (vadInterval) {
    clearInterval(vadInterval);
    vadInterval = null;
  }
  if (tabMediaStream) {
    tabMediaStream.getTracks().forEach((track) => track.stop());
    tabMediaStream = null;
  }
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
    analyser = null;
  }
}
