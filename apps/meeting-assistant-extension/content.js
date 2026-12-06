/**
 * Content Script for i4ware Meeting Assistant Extension
 * Injected on Google Meet and Microsoft Teams Web meetings.
 * - Controls MAIN-world page-bridge.js (AI Avatar Virtual Camera + Direct Meeting Speech Injection)
 * - Captures Live Captions with debounce + Tab Audio via offscreen VAD
 * - Displays unobtrusive draggable control panel with 1-click Speak directly inside Meet/Teams
 */

(function () {
  if (window.__i4wareAssistantInjected) return;
  window.__i4wareAssistantInjected = true;

  const isMeet = window.location.hostname.includes('meet.google.com');
  const isTeams =
    window.location.hostname.includes('teams.microsoft.com') ||
    window.location.hostname.includes('teams.live.com');
  const platform = isMeet ? 'meet_web' : 'teams_web';

  let isConnectedToDesktop = false;
  let isListening = false;
  let avatarCamEnabled = true;
  let avatarMicEnabled = true;
  let captionObserver = null;
  let captionDebounceTimer = null;
  let pendingCaptionText = '';
  let lastSentCaption = '';

  function postToPageBridge(payload) {
    window.postMessage({ source: 'i4ware-ext', ...payload }, '*');
  }

  function syncBridgeStatus() {
    postToPageBridge({ type: 'SET_AVATAR_CAM', enabled: avatarCamEnabled });
    postToPageBridge({ type: 'SET_AVATAR_MIC', enabled: avatarMicEnabled });
    chrome.runtime.sendMessage({
      action: 'AVATAR_BRIDGE_STATUS',
      avatarCamEnabled,
      avatarMicEnabled,
    }).catch(() => {});
  }

  // Notify background of meeting detection
  chrome.runtime.sendMessage({
    action: 'MEETING_DETECTED',
    platform: platform,
    title: document.title,
  }).catch(() => {});

  function injectWidget() {
    if (document.getElementById('i4ware-meeting-widget')) return;

    const widget = document.createElement('div');
    widget.id = 'i4ware-meeting-widget';
    widget.innerHTML = `
      <div class="widget-header" id="i4ware-drag-handle" title="Vedä siirtääksesi">
        <div class="widget-brand">
          <div class="widget-icon">AI</div>
          <span>i4ware Avatar & Avustaja</span>
        </div>
        <div class="widget-controls">
          <button type="button" class="widget-btn-icon" id="i4ware-btn-minimize" title="Pienennä">−</button>
        </div>
      </div>
      <div class="widget-body">
        <div class="widget-status-row">
          <span style="color:#94a3b8; font-size:11px;"><strong>${isMeet ? 'Google Meet' : 'MS Teams'}</strong></span>
          <div class="widget-badge" id="i4ware-widget-status">
            <span class="widget-dot" id="i4ware-widget-dot"></span>
            <span id="i4ware-widget-status-text">Yhdistetään...</span>
          </div>
        </div>

        <!-- Direct Meet/Teams Virtual Avatar Camera & Speech Mic Toggles -->
        <div class="widget-toggle-grid">
          <button type="button" class="widget-toggle-btn on" id="i4ware-btn-cam" title="Näytä AI Avatar kamerakuvassasi tässä kokouksessa">
            👤 Avatar-kamera: ON
          </button>
          <button type="button" class="widget-toggle-btn on" id="i4ware-btn-mic" title="Toista AI Avatarin puhe suoraan kokouksen mikrofoniin">
            🔊 Puhe kokoukseen: ON
          </button>
        </div>

        <!-- Background Listening Toggle -->
        <button type="button" class="widget-btn" id="i4ware-btn-toggle-listen">
          <span>▶</span> Aloita kokousäänen kuuntelu
        </button>

        <!-- AI Answer Preview + 1-Click Speak right inside Meet/Teams -->
        <div class="widget-ai-card" id="i4ware-ai-card" style="display:none;">
          <div class="widget-ai-label">💡 AI-vastausehdotus</div>
          <div class="widget-ai-text" id="i4ware-ai-text"></div>
          <div class="widget-speak-row">
            <button type="button" class="widget-btn widget-btn-speak" id="i4ware-btn-speak-now">
              🔊 Puhu nyt
            </button>
            <button type="button" class="widget-btn widget-btn-stop" id="i4ware-btn-stop-now">
              ⏹ Stop
            </button>
          </div>
        </div>

        <div class="widget-preview-box" id="i4ware-preview-box">
          Avatar-kamera ja puhe-injektio valmiina. Aloita kuuntelu napista tai Windows-sovelluksesta (Ctrl+Shift+L).
        </div>
      </div>
    `;

    document.body.appendChild(widget);

    // Dragging support
    makeDraggable(widget, document.getElementById('i4ware-drag-handle'));

    // Minimize toggle
    const btnMinimize = document.getElementById('i4ware-btn-minimize');
    btnMinimize.addEventListener('click', (e) => {
      e.stopPropagation();
      widget.classList.toggle('minimized');
      btnMinimize.textContent = widget.classList.contains('minimized') ? '+' : '−';
    });

    // Virtual Camera Toggle
    const btnCam = document.getElementById('i4ware-btn-cam');
    btnCam.addEventListener('click', () => {
      avatarCamEnabled = !avatarCamEnabled;
      btnCam.className = `widget-toggle-btn ${avatarCamEnabled ? 'on' : 'off'}`;
      btnCam.textContent = avatarCamEnabled ? '👤 Avatar-kamera: ON' : '📷 Oma kamera: ON';
      syncBridgeStatus();
    });

    // Virtual Speech Mic Toggle
    const btnMic = document.getElementById('i4ware-btn-mic');
    btnMic.addEventListener('click', () => {
      avatarMicEnabled = !avatarMicEnabled;
      btnMic.className = `widget-toggle-btn ${avatarMicEnabled ? 'on' : 'off'}`;
      btnMic.textContent = avatarMicEnabled ? '🔊 Puhe kokoukseen: ON' : '🔇 Puhe kokoukseen: OFF';
      syncBridgeStatus();
    });

    // Listen button toggle
    const btnToggle = document.getElementById('i4ware-btn-toggle-listen');
    btnToggle.addEventListener('click', () => {
      if (isListening) stopListening();
      else startListening();
    });

    // 1-Click Speak & Stop buttons directly in Meet/Teams
    document.getElementById('i4ware-btn-speak-now').addEventListener('click', () => {
      chrome.runtime.sendMessage({ action: 'REQUEST_SPEAK' }).catch(() => {});
    });
    document.getElementById('i4ware-btn-stop-now').addEventListener('click', () => {
      postToPageBridge({ type: 'STOP_AVATAR_AUDIO' });
      chrome.runtime.sendMessage({ action: 'REQUEST_STOP_SPEAK' }).catch(() => {});
    });

    // Initial status sync
    chrome.runtime.sendMessage({ action: 'CHECK_STATUS' }, (res) => {
      if (chrome.runtime.lastError || !res) return;
      updateConnectionStatus(res.connected);
      if (res.avatarImage) {
        postToPageBridge({ type: 'AVATAR_IMAGE', dataUrl: res.avatarImage });
      }
      if (res.isListening) {
        setListeningUI(true);
      }
      syncBridgeStatus();
    });
  }

  function makeDraggable(el, handle) {
    if (!handle) return;
    let startX = 0, startY = 0, origRight = 24, origBottom = 24, dragging = false;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = el.getBoundingClientRect();
      origRight = window.innerWidth - rect.right;
      origBottom = window.innerHeight - rect.bottom;
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      el.style.right = Math.max(8, origRight - dx) + 'px';
      el.style.bottom = Math.max(8, origBottom - dy) + 'px';
    });

    window.addEventListener('mouseup', () => { dragging = false; });
  }

  function updateConnectionStatus(connected) {
    isConnectedToDesktop = connected;
    const dot = document.getElementById('i4ware-widget-dot');
    const text = document.getElementById('i4ware-widget-status-text');
    if (!dot || !text) return;

    if (connected) {
      dot.className = isListening ? 'widget-dot listening' : 'widget-dot connected';
      text.textContent = 'Yhdistetty appiin';
      syncBridgeStatus();
    } else {
      dot.className = 'widget-dot';
      text.textContent = 'Avaa Desktop-app';
    }
  }

  function setListeningUI(listening) {
    isListening = listening;
    const btn = document.getElementById('i4ware-btn-toggle-listen');
    const dot = document.getElementById('i4ware-widget-dot');
    const preview = document.getElementById('i4ware-preview-box');
    if (!btn) return;

    if (listening) {
      btn.className = 'widget-btn active';
      btn.innerHTML = '<span>⏹</span> Pysäytä kuuntelu';
      if (dot) dot.className = 'widget-dot listening';
      if (preview) preview.textContent = 'Kuunnellaan kokousääntä (Tab Audio + Tekstitys)...';
    } else {
      btn.className = 'widget-btn';
      btn.innerHTML = '<span>▶</span> Aloita kokousäänen kuuntelu';
      if (dot) dot.className = isConnectedToDesktop ? 'widget-dot connected' : 'widget-dot';
      if (preview) preview.textContent = 'Kuuntelu pysäytetty.';
    }
  }

  function startListening() {
    setListeningUI(true);
    setupCaptionsObserver();

    chrome.runtime.sendMessage(
      {
        action: 'START_LISTENING',
        platform: platform,
        captureTabAudio: true,
      },
      () => {
        if (chrome.runtime.lastError) {
          console.warn('[i4ware] startListening warning:', chrome.runtime.lastError.message);
        }
      }
    );
  }

  function stopListening() {
    setListeningUI(false);
    if (captionObserver) {
      captionObserver.disconnect();
      captionObserver = null;
    }
    if (captionDebounceTimer) {
      clearTimeout(captionDebounceTimer);
      captionDebounceTimer = null;
    }
    chrome.runtime.sendMessage({ action: 'STOP_LISTENING' }).catch(() => {});
  }

  // Observe Live Captions in Google Meet & MS Teams with 1.2s debounce so sentences complete before AI analysis
  function setupCaptionsObserver() {
    if (captionObserver) return;

    captionObserver = new MutationObserver(() => {
      let extractedText = '';

      if (isMeet) {
        const captionNodes = document.querySelectorAll(
          'div[jsname="tgaKEf"], div[jsname="YSvy7"], .iTTPOb, .VbkSUe, .nMxTrf, .a4cQT span'
        );
        if (captionNodes.length > 0) {
          extractedText = captionNodes[captionNodes.length - 1].textContent || '';
        }
      } else if (isTeams) {
        const teamsCaptions = document.querySelectorAll(
          '[data-tid="closed-caption-text"], [data-tid="closed-captions-renderer"] span, .fui-ChatMessage__body'
        );
        if (teamsCaptions.length > 0) {
          extractedText = teamsCaptions[teamsCaptions.length - 1].textContent || '';
        }
      }

      extractedText = extractedText.trim();
      if (extractedText && extractedText.length > 6 && extractedText !== lastSentCaption) {
        pendingCaptionText = extractedText;
        const preview = document.getElementById('i4ware-preview-box');
        if (preview) preview.textContent = '🎙 ' + extractedText;

        if (captionDebounceTimer) clearTimeout(captionDebounceTimer);
        captionDebounceTimer = setTimeout(() => {
          if (pendingCaptionText && pendingCaptionText !== lastSentCaption) {
            lastSentCaption = pendingCaptionText;
            chrome.runtime.sendMessage({
              action: 'SEND_TRANSCRIPT',
              text: pendingCaptionText,
              speaker: 'interviewer',
              isFinal: true,
            }).catch(() => {});
          }
        }, 1200);
      }
    });

    captionObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  // Receive messages from background.js (from Windows Desktop App)
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'DESKTOP_CONNECTION_STATUS') {
      updateConnectionStatus(msg.connected);
    } else if (msg.type === 'AVATAR_SPEAKING_STATE') {
      postToPageBridge({ type: 'AVATAR_SPEAKING_STATE', speaking: !!msg.speaking });
    } else if (msg.type === 'AVATAR_VISEME') {
      postToPageBridge({ type: 'AVATAR_VISEME', mouthOpen: msg.mouthOpen || 0 });
    } else if (msg.type === 'AVATAR_IMAGE') {
      postToPageBridge({ type: 'AVATAR_IMAGE', dataUrl: msg.dataUrl || '' });
    } else if (msg.type === 'AVATAR_AUDIO_PLAY') {
      postToPageBridge({ type: 'PLAY_AVATAR_AUDIO', audioBase64: msg.audioBase64 });
    } else if (msg.type === 'AVATAR_AUDIO_STOP') {
      postToPageBridge({ type: 'STOP_AVATAR_AUDIO' });
    } else if (msg.type === 'LISTENING_CONTROL') {
      if (msg.action === 'START' && !isListening) startListening();
      if (msg.action === 'STOP' && isListening) stopListening();
    } else if (msg.type === 'AI_SUGGESTION') {
      const card = document.getElementById('i4ware-ai-card');
      const txt = document.getElementById('i4ware-ai-text');
      if (card && txt) {
        txt.textContent = msg.speechDraft || msg.mainPoint || '';
        card.style.display = txt.textContent ? 'block' : 'none';
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectWidget);
  } else {
    injectWidget();
  }
})();
