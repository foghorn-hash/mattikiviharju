/**
 * MAIN-world Media Bridge for Google Meet & Microsoft Teams Web
 * Injects LiveAvatar virtual camera video track and TTS speech audio directly
 * into the meeting's WebRTC getUserMedia() stream — zero extra software required!
 */
(function () {
  if (window.__i4wareMediaBridgeInstalled) return;
  window.__i4wareMediaBridgeInstalled = true;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

  const originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);

  // Bridge state controlled by content.js via window.postMessage
  let avatarCamEnabled = true;
  let avatarMicEnabled = true;
  let isSpeaking = false;
  let remoteMouthOpen = 0;
  let avatarImage = null;

  // Virtual camera canvas & renderer
  const camCanvas = document.createElement('canvas');
  camCanvas.width = 1280;
  camCanvas.height = 720;
  const camCtx = camCanvas.getContext('2d');
  let camRenderRunning = false;
  let realVideoEl = null;

  // Virtual microphone WebAudio mixer
  let micAudioCtx = null;
  let micDestination = null;
  let activeTtsSource = null;
  let ttsAnalyser = null;
  let ttsFreqData = null;

  function ensureMicAudioGraph() {
    if (!micAudioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      micAudioCtx = new AudioCtx();
      micDestination = micAudioCtx.createMediaStreamDestination();
      ttsAnalyser = micAudioCtx.createAnalyser();
      ttsAnalyser.fftSize = 256;
      ttsFreqData = new Uint8Array(ttsAnalyser.frequencyBinCount);
    }
    if (micAudioCtx.state === 'suspended') {
      micAudioCtx.resume().catch(() => {});
    }
    return { ctx: micAudioCtx, dest: micDestination };
  }

  function getLocalAudioMouthOpen() {
    if (ttsAnalyser && ttsFreqData && activeTtsSource) {
      ttsAnalyser.getByteFrequencyData(ttsFreqData);
      let sum = 0;
      const bins = Math.min(24, ttsFreqData.length);
      for (let i = 1; i < bins; i++) sum += ttsFreqData[i];
      return Math.min(1, (sum / (bins * 255)) * 2.9);
    }
    return remoteMouthOpen;
  }

  function drawAvatarFrame() {
    if (!camCtx) return;
    const w = camCanvas.width;
    const h = camCanvas.height;

    if (!avatarCamEnabled && realVideoEl && realVideoEl.readyState >= 2) {
      // Passthrough real webcam
      camCtx.drawImage(realVideoEl, 0, 0, w, h);
      return;
    }

    // Studio background
    const bgGrad = camCtx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, '#1e293b');
    bgGrad.addColorStop(0.65, '#0f172a');
    bgGrad.addColorStop(1, '#060913');
    camCtx.fillStyle = bgGrad;
    camCtx.fillRect(0, 0, w, h);

    const time = Date.now() * 0.002;
    const breath = Math.sin(time * 0.9) * 4;
    const headAngle = Math.sin(time * 0.7) * 0.015;
    const mouth = isSpeaking ? Math.max(getLocalAudioMouthOpen(), Math.abs(Math.sin(time * 14)) * 0.35) : 0;
    const cx = w / 2;
    const cy = h / 2;

    if (avatarImage) {
      const radius = Math.min(w, h) * 0.34;
      const pulse = isSpeaking ? 1 + mouth * 0.05 : 1;

      if (isSpeaking) {
        for (let r = 1; r <= 3; r++) {
          camCtx.beginPath();
          camCtx.arc(cx, cy + breath, radius * (1.05 + r * 0.07 + mouth * 0.07), 0, Math.PI * 2);
          camCtx.strokeStyle = `rgba(16, 185, 129, ${Math.max(0.06, 0.42 - r * 0.11)})`;
          camCtx.lineWidth = 4;
          camCtx.stroke();
        }
      }

      camCtx.save();
      camCtx.translate(cx, cy + breath);
      camCtx.scale(pulse, pulse);
      camCtx.beginPath();
      camCtx.arc(0, 0, radius, 0, Math.PI * 2);
      camCtx.closePath();
      camCtx.clip();

      const imgAspect = avatarImage.width / avatarImage.height;
      let dw = radius * 2;
      let dh = radius * 2;
      if (imgAspect > 1) dw = dh * imgAspect;
      else dh = dw / imgAspect;
      camCtx.drawImage(avatarImage, -dw / 2, -dh / 2, dw, dh);
      camCtx.restore();

      camCtx.beginPath();
      camCtx.arc(cx, cy + breath, radius * pulse, 0, Math.PI * 2);
      camCtx.strokeStyle = isSpeaking ? '#10b981' : '#3b82f6';
      camCtx.lineWidth = 5;
      camCtx.stroke();
    } else {
      const scale = Math.min(w, h) / 360;
      camCtx.save();
      camCtx.translate(cx, cy - 16 + breath);
      camCtx.rotate(headAngle);
      camCtx.scale(scale, scale);

      if (isSpeaking) {
        const glow = camCtx.createRadialGradient(0, 10, 40, 0, 10, 175);
        glow.addColorStop(0, `rgba(16, 185, 129, ${0.18 + mouth * 0.2})`);
        glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
        camCtx.fillStyle = glow;
        camCtx.fillRect(-190, -170, 380, 380);
      }

      // Shoulders
      camCtx.fillStyle = '#0f172a';
      camCtx.beginPath();
      camCtx.ellipse(0, 160, 140, 70, 0, 0, Math.PI * 2);
      camCtx.fill();

      // Shirt collar
      camCtx.fillStyle = '#f8fafc';
      camCtx.beginPath();
      camCtx.moveTo(-35, 100);
      camCtx.lineTo(0, 130);
      camCtx.lineTo(35, 100);
      camCtx.lineTo(25, 115);
      camCtx.lineTo(0, 140);
      camCtx.lineTo(-25, 115);
      camCtx.closePath();
      camCtx.fill();

      // Neck & Face
      camCtx.fillStyle = '#f6d8b8';
      camCtx.fillRect(-22, 50, 44, 60);
      camCtx.fillStyle = '#fed7aa';
      camCtx.beginPath();
      camCtx.ellipse(0, 10, 65, 80, 0, 0, Math.PI * 2);
      camCtx.fill();

      // Hair
      camCtx.fillStyle = '#262626';
      camCtx.beginPath();
      camCtx.arc(0, -20, 68, Math.PI, 0);
      camCtx.fill();

      // Eyebrows
      camCtx.strokeStyle = '#1c1917';
      camCtx.lineWidth = 3;
      camCtx.beginPath();
      camCtx.moveTo(-45, -25);
      camCtx.quadraticCurveTo(-25, -35, -10, -26);
      camCtx.moveTo(10, -26);
      camCtx.quadraticCurveTo(25, -35, 45, -25);
      camCtx.stroke();

      // Eyes & Blinking
      const isBlinking = Math.sin(time * 0.5) > 0.96;
      camCtx.fillStyle = '#ffffff';
      camCtx.strokeStyle = '#334155';
      camCtx.lineWidth = 1;
      camCtx.beginPath();
      camCtx.ellipse(-26, -10, 14, isBlinking ? 2 : 9, 0, 0, Math.PI * 2);
      camCtx.ellipse(26, -10, 14, isBlinking ? 2 : 9, 0, 0, Math.PI * 2);
      camCtx.fill();
      camCtx.stroke();

      if (!isBlinking) {
        camCtx.fillStyle = '#1e3a8a';
        camCtx.beginPath();
        camCtx.arc(-26, -10, 5, 0, Math.PI * 2);
        camCtx.arc(26, -10, 5, 0, Math.PI * 2);
        camCtx.fill();

        camCtx.fillStyle = '#ffffff';
        camCtx.beginPath();
        camCtx.arc(-24, -12, 2, 0, Math.PI * 2);
        camCtx.arc(28, -12, 2, 0, Math.PI * 2);
        camCtx.fill();
      }

      // Nose
      camCtx.strokeStyle = '#d97706';
      camCtx.lineWidth = 2;
      camCtx.beginPath();
      camCtx.moveTo(0, -10);
      camCtx.lineTo(2, 20);
      camCtx.lineTo(-5, 23);
      camCtx.stroke();

      // Mouth
      if (isSpeaking) {
        const mh = 3 + mouth * 16;
        camCtx.fillStyle = '#881337';
        camCtx.beginPath();
        camCtx.ellipse(0, 48, 16, Math.max(3, Math.min(18, mh)), 0, 0, Math.PI * 2);
        camCtx.fill();
      } else {
        camCtx.strokeStyle = '#b91c1c';
        camCtx.lineWidth = 2.5;
        camCtx.beginPath();
        camCtx.arc(0, 42, 14, 0.2, Math.PI - 0.2);
        camCtx.stroke();
      }
      camCtx.restore();
    }

    // Speaking equalizer bars at bottom
    if (isSpeaking) {
      const bars = 28;
      const barW = 12;
      const startX = (w - bars * (barW + 6)) / 2;
      for (let i = 0; i < bars; i++) {
        const bh = 6 + Math.abs(Math.sin(time * 8 + i * 0.5)) * (14 + mouth * 48);
        camCtx.fillStyle = 'rgba(16, 185, 129, 0.8)';
        camCtx.fillRect(startX + i * (barW + 6), h - 34 - bh, barW, bh);
      }
    }
  }

  function startCamRenderLoop() {
    if (camRenderRunning) return;
    camRenderRunning = true;
    // Use setInterval at 25fps so virtual camera keeps streaming even if browser tab is slightly throttled
    setInterval(drawAvatarFrame, 40);
  }

  // Play TTS MP3 base64 directly into the Meet/Teams microphone MediaStream!
  async function playAvatarAudioIntoMeeting(audioBase64) {
    if (!avatarMicEnabled || !audioBase64) return;
    try {
      stopAvatarAudioInMeeting();
      const { ctx, dest } = ensureMicAudioGraph();
      const binaryStr = atob(audioBase64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }

      const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(dest); // Injects straight into Meet/Teams WebRTC microphone track!
      if (ttsAnalyser) {
        src.connect(ttsAnalyser);
      }
      activeTtsSource = src;
      isSpeaking = true;

      src.onended = () => {
        if (activeTtsSource === src) {
          activeTtsSource = null;
          isSpeaking = false;
        }
      };

      src.start(0);
      console.log('[i4ware MediaBridge] Playing AI Avatar speech directly into meeting microphone stream.');
    } catch (err) {
      console.warn('[i4ware MediaBridge] Failed to inject TTS audio into meeting:', err);
    }
  }

  function stopAvatarAudioInMeeting() {
    if (activeTtsSource) {
      try {
        activeTtsSource.stop();
        activeTtsSource.disconnect();
      } catch (e) {}
      activeTtsSource = null;
    }
    isSpeaking = false;
  }

  // Wrap navigator.mediaDevices.getUserMedia
  navigator.mediaDevices.getUserMedia = async function (constraints) {
    const wantsVideo = !!(constraints && constraints.video);
    const wantsAudio = !!(constraints && constraints.audio);

    // Do not touch screen-capture / chromeMediaSource requests
    if (
      (constraints && constraints.audio && constraints.audio.mandatory && constraints.audio.mandatory.chromeMediaSource) ||
      (constraints && constraints.video && constraints.video.mandatory && constraints.video.mandatory.chromeMediaSource)
    ) {
      return originalGetUserMedia(constraints);
    }

    let realStream = null;
    try {
      realStream = await originalGetUserMedia(constraints);
    } catch (err) {
      // If user has no physical camera but Avatar Camera is ON, still provide the AI Avatar video!
      if (wantsVideo && avatarCamEnabled && !wantsAudio) {
        startCamRenderLoop();
        return camCanvas.captureStream(25);
      }
      if (wantsVideo && avatarCamEnabled && wantsAudio) {
        realStream = await originalGetUserMedia({ audio: constraints.audio, video: false });
      } else {
        throw err;
      }
    }

    const outStream = new MediaStream();

    // 1. Video track: wrap via canvas so Avatar Camera can be toggled live at any moment
    if (wantsVideo) {
      const realVideoTracks = realStream ? realStream.getVideoTracks() : [];
      if (realVideoTracks.length > 0) {
        realVideoEl = document.createElement('video');
        realVideoEl.muted = true;
        realVideoEl.playsInline = true;
        realVideoEl.srcObject = new MediaStream([realVideoTracks[0]]);
        realVideoEl.play().catch(() => {});
      }
      startCamRenderLoop();
      drawAvatarFrame();
      const canvasStream = camCanvas.captureStream(25);
      const vTrack = canvasStream.getVideoTracks()[0];
      if (vTrack) {
        // When Meet/Teams stops the track (user turns off camera), also stop real webcam hardware LED
        const origStop = vTrack.stop.bind(vTrack);
        vTrack.stop = function () {
          realVideoTracks.forEach((t) => {
            try { t.stop(); } catch (e) {}
          });
          return origStop();
        };
        outStream.addTrack(vTrack);
      }
    }

    // 2. Audio track: mix real mic + AI Avatar TTS into MediaStreamAudioDestinationNode
    if (wantsAudio) {
      const realAudioTracks = realStream ? realStream.getAudioTracks() : [];
      const { ctx, dest } = ensureMicAudioGraph();
      if (realAudioTracks.length > 0) {
        const micSource = ctx.createMediaStreamSource(new MediaStream([realAudioTracks[0]]));
        micSource.connect(dest);
      }
      const mixedTrack = dest.stream.getAudioTracks()[0];
      if (mixedTrack) {
        const origStop = mixedTrack.stop.bind(mixedTrack);
        mixedTrack.stop = function () {
          realAudioTracks.forEach((t) => {
            try { t.stop(); } catch (e) {}
          });
          return origStop();
        };
        outStream.addTrack(mixedTrack);
      }
    }

    return outStream;
  };

  // Listen for control messages from content.js
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'i4ware-ext') return;
    const msg = event.data;

    if (msg.type === 'SET_AVATAR_CAM') {
      avatarCamEnabled = !!msg.enabled;
    } else if (msg.type === 'SET_AVATAR_MIC') {
      avatarMicEnabled = !!msg.enabled;
    } else if (msg.type === 'AVATAR_SPEAKING_STATE') {
      isSpeaking = !!msg.speaking;
    } else if (msg.type === 'AVATAR_VISEME') {
      remoteMouthOpen = typeof msg.mouthOpen === 'number' ? msg.mouthOpen : 0;
    } else if (msg.type === 'AVATAR_IMAGE') {
      if (!msg.dataUrl) {
        avatarImage = null;
      } else {
        const img = new Image();
        img.onload = () => { avatarImage = img; };
        img.src = msg.dataUrl;
      }
    } else if (msg.type === 'PLAY_AVATAR_AUDIO') {
      playAvatarAudioIntoMeeting(msg.audioBase64);
    } else if (msg.type === 'STOP_AVATAR_AUDIO') {
      stopAvatarAudioInMeeting();
    }
  });

  console.log('[i4ware MediaBridge] Active on', window.location.hostname, '— Virtual Avatar Camera & Speech Mic ready.');
})();
