/**
 * Gemini AI Avatar Assistant Widget
 * - Fish Audio TTS with 3 user-selectable voice actors
 * - Full Polylang FI / EN / SV support (smooth in-place switching)
 * - Tailored Job Application HR Voice Bot behind secret hash-link CVs
 * - Real-time Web Audio API amplitude visualizer
 *
 * @package Gemini_Avatar_Assistant
 */

/* global geminiAvatarConfig */
(function () {
	'use strict';

	if (typeof geminiAvatarConfig === 'undefined') {
		return;
	}

	const config = geminiAvatarConfig;
	let currentLang = config.currentLang || 'fi';
	let i18n = (config.languages && config.languages[currentLang]) ? config.languages[currentLang] : config.i18n;
	let selectedVoiceSlot = config.defaultVoiceSlot || 'voice_1';

	// Elements
	let widgetEl, launcherEl, drawerEl, messagesEl, inputEl, sendBtnEl;
	let soundBtnEl, resetBtnEl, closeBtnEl, micBtnEl, micStatusEl, micCancelEl;
	let starterChipsEl, charCountEl, headerStatusDot, headerStateText, launcherStatus;
	let portalOuterRing, mouthOverlay, vectorMouth, audioWavesEl, stopSpeechStageBtn;
	let voiceSelectEl, voiceLabelEl, tailoredBannerTextEl;

	// Audio & Web Audio API state
	let audioCtx = null;
	let currentAudioSource = null;
	let fallbackAudioEl = null;
	let analyserNode = null;
	let animFrameId = null;
	let isPlayingAudio = false;

	// Speech recognition state
	let speechRecognizer = null;
	let isRecordingVoice = false;

	// Widget state
	let isOpen = false;
	let isGenerating = false;
	let soundEnabled = config.enableSpeech;
	let conversationHistory = [];

	// Restore session preferences
	try {
		const storedSound = sessionStorage.getItem('gemini_avatar_sound');
		if (storedSound !== null) {
			soundEnabled = storedSound === '1';
		}
		const storedVoice = sessionStorage.getItem('gemini_avatar_voice_slot');
		if (storedVoice && ['voice_1', 'voice_2', 'voice_3'].indexOf(storedVoice) !== -1) {
			selectedVoiceSlot = storedVoice;
		}
	} catch (e) {}

	function init() {
		widgetEl             = document.getElementById('gemini-avatar-widget');
		launcherEl           = document.getElementById('gemini-avatar-launcher');
		drawerEl             = document.getElementById('gemini-avatar-drawer');
		messagesEl           = document.getElementById('gemini-messages-list');
		inputEl              = document.getElementById('gemini-chat-input');
		sendBtnEl            = document.getElementById('gemini-btn-send');
		soundBtnEl           = document.getElementById('gemini-btn-sound');
		resetBtnEl           = document.getElementById('gemini-btn-reset');
		closeBtnEl           = document.getElementById('gemini-btn-close');
		micBtnEl             = document.getElementById('gemini-btn-mic');
		micStatusEl          = document.getElementById('gemini-mic-status');
		micCancelEl          = document.getElementById('gemini-mic-cancel');
		starterChipsEl       = document.getElementById('gemini-starter-chips');
		charCountEl          = document.getElementById('gemini-char-count');
		voiceSelectEl        = document.getElementById('gemini-voice-select');
		voiceLabelEl         = document.getElementById('gemini-voice-label');
		tailoredBannerTextEl = document.getElementById('gemini-tailored-banner-text');

		headerStatusDot    = document.getElementById('gemini-header-status-dot');
		headerStateText    = document.getElementById('gemini-header-state-text');
		launcherStatus     = document.getElementById('gemini-launcher-status');
		portalOuterRing    = document.getElementById('gemini-portal-ring-outer');
		mouthOverlay       = document.getElementById('gemini-mouth-overlay');
		vectorMouth        = document.getElementById('gemini-vector-mouth');
		audioWavesEl       = document.getElementById('gemini-audio-waves');
		stopSpeechStageBtn = document.getElementById('gemini-stage-stop-btn');

		if (!widgetEl || !launcherEl || !drawerEl) {
			return;
		}

		// Sync voice actor selector with saved/default slot
		if (voiceSelectEl) {
			voiceSelectEl.value = selectedVoiceSlot;
			voiceSelectEl.addEventListener('change', function () {
				selectedVoiceSlot = voiceSelectEl.value || 'voice_1';
				try {
					sessionStorage.setItem('gemini_avatar_voice_slot', selectedVoiceSlot);
				} catch (e) {}
			});
		}

		updateSoundUI();
		if (inputEl && i18n.inputPlaceholder) {
			inputEl.placeholder = i18n.inputPlaceholder;
		}

		// Bind UI events
		launcherEl.addEventListener('click', openDrawer);
		closeBtnEl.addEventListener('click', closeDrawer);
		soundBtnEl.addEventListener('click', toggleSound);
		resetBtnEl.addEventListener('click', resetConversation);
		if (stopSpeechStageBtn) {
			stopSpeechStageBtn.addEventListener('click', stopAudio);
		}

		const form = document.getElementById('gemini-chat-form');
		if (form) {
			form.addEventListener('submit', onFormSubmit);
		}

		if (inputEl) {
			inputEl.addEventListener('keydown', function (e) {
				if (e.key === 'Enter' && !e.shiftKey) {
					e.preventDefault();
					onFormSubmit(e);
				}
			});
			inputEl.addEventListener('input', onInputChange);
		}

		if (micBtnEl) {
			micBtnEl.addEventListener('click', toggleVoiceInput);
		}
		if (micCancelEl) {
			micCancelEl.addEventListener('click', stopVoiceInput);
		}

		document.addEventListener('keydown', function (e) {
			if (e.key === 'Escape' && isOpen) {
				closeDrawer();
			}
		});

		// Polylang / in-place FI / EN / SV Language Switcher (smooth — keeps drawer open & loads tailored HR profile!)
		const langPills = document.querySelectorAll('.gemini-lang-pill');
		langPills.forEach(function (pill) {
			pill.addEventListener('click', function (e) {
				e.preventDefault();
				const selected = pill.getAttribute('data-lang');
				if (selected && selected !== currentLang) {
					setLanguage(selected);
				}
			});
		});

		renderInitialState();

		if (config.avatarType === 'svg') {
			initVectorAvatarBlink();
		}
	}

	function openDrawer() {
		isOpen = true;
		widgetEl.classList.add('is-open');
		drawerEl.removeAttribute('hidden');
		launcherEl.setAttribute('aria-expanded', 'true');
		ensureAudioContext();
		if (inputEl) {
			setTimeout(function () { inputEl.focus(); }, 150);
		}
		scrollToBottom();
	}

	function closeDrawer() {
		isOpen = false;
		stopAudio();
		stopVoiceInput();
		widgetEl.classList.remove('is-open');
		drawerEl.setAttribute('hidden', '');
		launcherEl.setAttribute('aria-expanded', 'false');
		launcherEl.focus();
	}

	function toggleSound() {
		soundEnabled = !soundEnabled;
		try {
			sessionStorage.setItem('gemini_avatar_sound', soundEnabled ? '1' : '0');
		} catch (e) {}

		updateSoundUI();
		if (!soundEnabled) {
			stopAudio();
		}
	}

	function updateSoundUI() {
		if (!soundBtnEl) return;
		if (soundEnabled) {
			soundBtnEl.classList.add('sound-on');
			soundBtnEl.classList.remove('sound-off');
			soundBtnEl.title = i18n.soundOn;
			soundBtnEl.setAttribute('aria-label', i18n.soundOn);
		} else {
			soundBtnEl.classList.add('sound-off');
			soundBtnEl.classList.remove('sound-on');
			soundBtnEl.title = i18n.soundOff;
			soundBtnEl.setAttribute('aria-label', i18n.soundOff);
		}
	}

	function resetConversation() {
		stopAudio();
		stopVoiceInput();
		conversationHistory = [];
		messagesEl.innerHTML = '';
		renderInitialState();
		setStatus('ready');
		if (inputEl) {
			inputEl.value = '';
			onInputChange();
			inputEl.focus();
		}
	}

	function setStatus(state) {
		const portal = document.getElementById('gemini-photo-avatar-portal');
		const stage = document.getElementById('gemini-stage-visualizer');
		const speechCtrl = document.getElementById('gemini-stage-speech-ctrl');

		if (launcherStatus) {
			launcherStatus.className = 'gemini-status-indicator status-' + state;
		}
		if (headerStatusDot) {
			headerStatusDot.className = 'gemini-status-dot status-' + state;
		}
		if (portal) {
			portal.classList.toggle('is-speaking', state === 'speaking');
			portal.classList.toggle('is-thinking', state === 'thinking');
		}
		if (stage) {
			stage.classList.toggle('is-speaking', state === 'speaking');
			stage.classList.toggle('is-thinking', state === 'thinking');
		}
		if (speechCtrl) {
			speechCtrl.style.display = (state === 'speaking') ? 'block' : 'none';
		}

		if (headerStateText) {
			switch (state) {
				case 'thinking':
					headerStateText.textContent = i18n.thinking;
					headerStateText.style.color = 'var(--gemini-accent)';
					break;
				case 'speaking':
					headerStateText.textContent = i18n.speaking;
					headerStateText.style.color = 'var(--gemini-pink)';
					break;
				case 'error':
					headerStateText.textContent = i18n.error;
					headerStateText.style.color = 'var(--gemini-red)';
					break;
				default:
					headerStateText.textContent = i18n.ready;
					headerStateText.style.color = 'var(--gemini-accent)';
					break;
			}
		}
	}

	/**
	 * Switch active language smoothly (FI / EN / SV)
	 * If on a secret hash-link CV, also fetches tailored HR greeting & starter questions in that language!
	 */
	function setLanguage(newLang) {
		if (!config.languages || !config.languages[newLang]) return;
		stopAudio();
		currentLang = newLang;
		i18n = config.languages[currentLang];

		// Update language pills
		document.querySelectorAll('.gemini-lang-pill').forEach(function (pill) {
			pill.classList.toggle('active', pill.getAttribute('data-lang') === currentLang);
		});

		// Update drawer title & tooltip
		const titleEl = document.getElementById('gemini-drawer-title');
		if (titleEl && i18n.assistantName) {
			titleEl.textContent = i18n.assistantName;
		}
		const launcherTooltip = document.getElementById('gemini-launcher-tooltip-text');
		if (launcherTooltip && i18n.tooltip) {
			launcherTooltip.textContent = i18n.tooltip;
		}

		// Update voice actor dropdown labels (Polylang support)
		if (voiceLabelEl) {
			const span = voiceLabelEl.querySelector('span');
			if (span && i18n.voiceLabel) span.textContent = i18n.voiceLabel;
		}
		if (voiceSelectEl && config.voicesByLang && config.voicesByLang[currentLang]) {
			const list = config.voicesByLang[currentLang];
			voiceSelectEl.innerHTML = '';
			list.forEach(function (vc) {
				const opt = document.createElement('option');
				opt.value = vc.slot;
				opt.textContent = vc.name;
				if (vc.slot === selectedVoiceSlot) opt.selected = true;
				voiceSelectEl.appendChild(opt);
			});
		}

		// Update privacy notice
		const privacyText = document.getElementById('gemini-privacy-text');
		if (privacyText && i18n.privacyHtml) {
			privacyText.innerHTML = i18n.privacyHtml;
		}

		// Update input placeholder, mic text, stop button
		if (inputEl && i18n.inputPlaceholder) {
			inputEl.placeholder = i18n.inputPlaceholder;
		}
		if (micStatusEl) {
			const micStatusText = micStatusEl.querySelector('.mic-status-text');
			if (micStatusText) micStatusText.textContent = i18n.listening;
		}
		if (stopSpeechStageBtn) {
			const span = stopSpeechStageBtn.querySelector('span');
			if (span) span.textContent = i18n.stopSpeech;
		}

		updateSoundUI();
		setStatus('ready');

		// If on a secret hash-link CV, load tailored HR greeting & questions for the newly chosen language!
		if (config.cvContext && config.tailoredProfileUrl) {
			const cachedProfiles = config.cvContext.profiles || {};
			if (cachedProfiles[currentLang]) {
				applyTailoredProfile(cachedProfiles[currentLang]);
			} else {
				fetchTailoredProfileForLang(currentLang);
			}
			return;
		}

		if (conversationHistory.length === 0) {
			messagesEl.innerHTML = '';
			renderInitialState();
		} else {
			renderStarterChips();
		}
	}

	function fetchTailoredProfileForLang(lang) {
		if (!config.cvContext || !config.tailoredProfileUrl) return;
		setStatus('thinking');

		fetch(config.tailoredProfileUrl, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'X-WP-Nonce': config.nonce,
			},
			body: JSON.stringify({
				post_id: config.cvContext.post_id,
				audience: config.cvContext.audience,
				token: config.cvContext.token,
				lang: lang,
			}),
		})
			.then(function (res) { return res.json(); })
			.then(function (data) {
				setStatus('ready');
				if (data && data.success && data.profile) {
					config.cvContext.profiles = config.cvContext.profiles || {};
					config.cvContext.profiles[lang] = data.profile;
					if (currentLang === lang) {
						applyTailoredProfile(data.profile);
					}
				} else if (conversationHistory.length === 0) {
					messagesEl.innerHTML = '';
					renderInitialState();
				}
			})
			.catch(function () {
				setStatus('ready');
				if (conversationHistory.length === 0) {
					messagesEl.innerHTML = '';
					renderInitialState();
				}
			});
	}

	function applyTailoredProfile(profile) {
		if (profile.greeting) {
			i18n.greeting = profile.greeting;
		}
		if (profile.starters && profile.starters.length) {
			i18n.starters = profile.starters;
		}
		if (tailoredBannerTextEl && profile.badge) {
			tailoredBannerTextEl.textContent = profile.badge;
		}
		if (conversationHistory.length === 0) {
			messagesEl.innerHTML = '';
			renderInitialState();
		} else {
			renderStarterChips();
		}
	}

	function renderInitialState() {
		const initialGreeting = (i18n && i18n.greeting) ? i18n.greeting : config.greeting;
		appendMessage('assistant', initialGreeting, [], null, null, true);
		renderStarterChips();
	}

	function renderStarterChips() {
		if (starterChipsEl && i18n.starters && i18n.starters.length) {
			starterChipsEl.innerHTML = '';
			i18n.starters.forEach(function (promptText) {
				const chip = document.createElement('button');
				chip.type = 'button';
				chip.className = 'gemini-starter-chip';
				chip.innerHTML = '<span>' + escapeHtml(promptText) + '</span>'
					+ '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';

				chip.addEventListener('click', function () {
					if (isGenerating) return;
					sendQuestion(promptText);
				});
				starterChipsEl.appendChild(chip);
			});
			starterChipsEl.style.display = 'flex';
		}
	}

	/**
	 * Append message to chat, with Fish Audio playback & on-demand synthesis button
	 */
	function appendMessage(role, text, sources, audioData, mimeType, isIntro) {
		const msgEl = document.createElement('div');
		msgEl.className = 'gemini-msg msg-' + role;

		const bubbleEl = document.createElement('div');
		bubbleEl.className = 'gemini-bubble';
		bubbleEl.innerHTML = formatMarkdown(text);
		msgEl.appendChild(bubbleEl);

		if (role === 'assistant' && sources && sources.length) {
			const sourcesEl = document.createElement('div');
			sourcesEl.className = 'gemini-msg-sources';
			sourcesEl.innerHTML = '<span class="gemini-sources-label">' + i18n.sources + '</span>';

			sources.forEach(function (s) {
				const tag = document.createElement('a');
				tag.className = 'gemini-source-tag';
				tag.href = s.url;
				tag.target = '_blank';
				tag.rel = 'noopener';
				tag.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>'
					+ ' ' + escapeHtml(s.title);
				sourcesEl.appendChild(tag);
			});
			bubbleEl.appendChild(sourcesEl);
		}

		// Audio play / on-demand Fish Audio TTS button for every assistant message (including HR intro!)
		if (role === 'assistant' && config.enableSpeech && text && text.indexOf('⚠️') !== 0) {
			const actionsEl = document.createElement('div');
			actionsEl.className = 'gemini-msg-audio-actions';

			const playBtn = document.createElement('button');
			playBtn.type = 'button';
			playBtn.className = 'gemini-msg-audio-btn';
			const btnLabel = isIntro ? (i18n.listenIntro || i18n.replay) : i18n.replay;
			playBtn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>'
				+ ' <span>' + escapeHtml(btnLabel) + '</span>';

			// Cache audio per voice slot so switching voice actor regenerates in the new voice!
			const cachedAudioByVoice = {};
			if (audioData) {
				cachedAudioByVoice[selectedVoiceSlot] = { data: audioData, mime: mimeType || 'audio/mpeg' };
			}

			playBtn.addEventListener('click', function () {
				if (isPlayingAudio) {
					stopAudio();
					return;
				}
				const voiceKey = selectedVoiceSlot;
				if (cachedAudioByVoice[voiceKey]) {
					playBase64Audio(cachedAudioByVoice[voiceKey].data, cachedAudioByVoice[voiceKey].mime);
					return;
				}

				// On-demand Fish Audio TTS generation with currently selected voice actor
				const labelSpan = playBtn.querySelector('span');
				playBtn.disabled = true;
				if (labelSpan) labelSpan.textContent = i18n.loadingAudio || '...';
				ensureAudioContext();

				fetch(config.ttsUrl, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'X-WP-Nonce': config.nonce,
					},
					body: JSON.stringify({
						text: text,
						voice_slot: voiceKey,
						lang: currentLang,
					}),
				})
					.then(function (r) { return r.json(); })
					.then(function (res) {
						playBtn.disabled = false;
						if (labelSpan) labelSpan.textContent = btnLabel;
						if (res && res.success && res.audio_base64) {
							cachedAudioByVoice[voiceKey] = {
								data: res.audio_base64,
								mime: res.mime_type || 'audio/mpeg',
							};
							playBase64Audio(res.audio_base64, res.mime_type || 'audio/mpeg');
						} else if (res && res.error) {
							console.warn('[Gemini Avatar] Fish Audio TTS error:', res.error);
						}
					})
					.catch(function (err) {
						playBtn.disabled = false;
						if (labelSpan) labelSpan.textContent = btnLabel;
						console.warn('[Gemini Avatar] TTS fetch error:', err);
					});
			});

			actionsEl.appendChild(playBtn);
			msgEl.appendChild(actionsEl);
		}

		messagesEl.appendChild(msgEl);
		scrollToBottom();
		return msgEl;
	}

	function showThinkingIndicator() {
		const indicator = document.createElement('div');
		indicator.id = 'gemini-thinking-indicator';
		indicator.className = 'gemini-thinking-indicator';
		indicator.innerHTML = '<span class="gemini-thinking-dot"></span>'
			+ '<span class="gemini-thinking-dot"></span>'
			+ '<span class="gemini-thinking-dot"></span>';
		messagesEl.appendChild(indicator);
		scrollToBottom();
	}

	function removeThinkingIndicator() {
		const indicator = document.getElementById('gemini-thinking-indicator');
		if (indicator) indicator.remove();
	}

	function onFormSubmit(e) {
		e.preventDefault();
		if (isGenerating) return;
		const text = inputEl ? inputEl.value.trim() : '';
		if (!text) return;
		sendQuestion(text);
	}

	function sendQuestion(question) {
		if (isGenerating || !question) return;

		isGenerating = true;
		setStatus('thinking');

		if (starterChipsEl) {
			starterChipsEl.style.display = 'none';
		}

		appendMessage('user', question);

		if (inputEl) {
			inputEl.value = '';
			onInputChange();
		}
		if (sendBtnEl) {
			sendBtnEl.disabled = true;
		}

		showThinkingIndicator();

		if (soundEnabled) {
			ensureAudioContext();
		}

		const requestBody = {
			question: question,
			generate_audio: soundEnabled,
			voice_slot: selectedVoiceSlot,
			history: conversationHistory,
			lang: currentLang,
		};

		if (config.cvContext && config.cvContext.post_id && config.cvContext.token) {
			requestBody.cv_context = {
				post_id: config.cvContext.post_id,
				audience: config.cvContext.audience,
				token: config.cvContext.token,
			};
		}

		fetch(config.apiUrl, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'X-WP-Nonce': config.nonce,
			},
			body: JSON.stringify(requestBody),
		})
			.then(function (res) {
				return res.json().then(function (data) {
					return { status: res.status, data: data };
				});
			})
			.then(function (result) {
				removeThinkingIndicator();
				isGenerating = false;
				if (sendBtnEl) sendBtnEl.disabled = false;

				if (result.status === 200 && result.data && result.data.success) {
					const answerText = result.data.text;
					const sources    = result.data.sources || [];
					const audioData  = result.data.audio_base64;
					const mimeType   = result.data.mime_type || 'audio/mpeg';

					conversationHistory.push({ role: 'user', text: question });
					conversationHistory.push({ role: 'model', text: answerText });

					appendMessage('assistant', answerText, sources, audioData, mimeType, false);
					setStatus('ready');

					if (soundEnabled && audioData) {
						playBase64Audio(audioData, mimeType);
					}
				} else {
					setStatus('error');
					const errorMsg = (result.data && result.data.error)
						? result.data.error
						: 'Pahoittelut, vastausta ei voitu noutaa. Yritä hetken kuluttua uudelleen.';
					appendMessage('assistant', '⚠️ ' + errorMsg);
				}
			})
			.catch(function (err) {
				removeThinkingIndicator();
				isGenerating = false;
				if (sendBtnEl) sendBtnEl.disabled = false;
				setStatus('error');
				appendMessage('assistant', '⚠️ Verkkovirhe: ' + err.message);
			});
	}

	/**
	 * ==========================================================================
	 * WEB AUDIO API & FISH AUDIO (MP3/WAV) PLAYBACK
	 * ==========================================================================
	 */
	function ensureAudioContext() {
		try {
			if (!audioCtx) {
				const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
				if (AudioCtxClass) {
					audioCtx = new AudioCtxClass();
				}
			}
			if (audioCtx && audioCtx.state === 'suspended') {
				audioCtx.resume();
			}
		} catch (e) {
			console.warn('[Gemini Avatar] AudioContext error:', e);
		}
	}

	function playBase64Audio(base64Data, mimeType) {
		stopAudio();
		ensureAudioContext();

		const cleanMime = mimeType || 'audio/mpeg';

		if (!audioCtx) {
			playFallbackHtmlAudio(base64Data, cleanMime);
			return;
		}

		try {
			const binaryString = window.atob(base64Data);
			const len = binaryString.length;
			const bytes = new Uint8Array(len);
			for (let i = 0; i < len; i++) {
				bytes[i] = binaryString.charCodeAt(i);
			}

			audioCtx.decodeAudioData(
				bytes.buffer.slice(0),
				function (audioBuffer) {
					startAudioPlayback(audioBuffer);
				},
				function (err) {
					console.warn('[Gemini Avatar] decodeAudioData fallback to HTMLAudio:', err);
					playFallbackHtmlAudio(base64Data, cleanMime);
				}
			);
		} catch (e) {
			console.warn('[Gemini Avatar] Audio processing fallback:', e);
			playFallbackHtmlAudio(base64Data, cleanMime);
		}
	}

	function playFallbackHtmlAudio(base64Data, mimeType) {
		try {
			fallbackAudioEl = new Audio('data:' + mimeType + ';base64,' + base64Data);
			isPlayingAudio = true;
			setStatus('speaking');
			fallbackAudioEl.onended = function () { stopAudio(); };
			fallbackAudioEl.onerror = function () { stopAudio(); };
			fallbackAudioEl.play().catch(function () { stopAudio(); });
		} catch (e) {
			setStatus('ready');
		}
	}

	function startAudioPlayback(buffer) {
		if (!audioCtx) return;

		analyserNode = audioCtx.createAnalyser();
		analyserNode.fftSize = 64;
		analyserNode.smoothingTimeConstant = 0.75;

		currentAudioSource = audioCtx.createBufferSource();
		currentAudioSource.buffer = buffer;
		currentAudioSource.connect(analyserNode);
		analyserNode.connect(audioCtx.destination);

		isPlayingAudio = true;
		setStatus('speaking');

		currentAudioSource.onended = function () {
			stopAudio();
		};

		currentAudioSource.start(0);
		startAmplitudeAnimation();
	}

	function startAmplitudeAnimation() {
		if (!analyserNode) return;

		const freqData = new Uint8Array(analyserNode.frequencyBinCount);
		const waveBars = audioWavesEl ? audioWavesEl.querySelectorAll('.wave-bar') : [];

		function renderFrame() {
			if (!isPlayingAudio || !analyserNode) return;

			analyserNode.getByteFrequencyData(freqData);

			let sum = 0;
			for (let i = 0; i < freqData.length; i++) {
				sum += freqData[i];
			}
			const average = sum / freqData.length;
			const amplitude = Math.min(1.0, average / 128.0);

			if (mouthOverlay) {
				const scaleY = Math.max(0.2, amplitude * 2.8);
				const scaleX = 1 + amplitude * 0.4;
				mouthOverlay.style.transform = 'translateX(-50%) scale(' + scaleX + ', ' + scaleY + ')';
				mouthOverlay.style.opacity = (amplitude > 0.05) ? String(0.3 + amplitude * 0.7) : '0';
			}

			if (vectorMouth) {
				const mouthOpen = 84 + amplitude * 14;
				const curve = 88 + amplitude * 18;
				vectorMouth.setAttribute('d', 'M48 84 Q60 ' + curve + ' 72 84 Q60 ' + mouthOpen + ' 48 84 Z');
			}

			if (portalOuterRing) {
				const ringScale = 1 + amplitude * 0.12;
				portalOuterRing.style.transform = 'scale(' + ringScale + ')';
			}

			if (waveBars && waveBars.length) {
				const step = Math.floor(freqData.length / waveBars.length);
				waveBars.forEach(function (bar, idx) {
					const val = (freqData[idx * step] || 0) / 255;
					const heightPx = Math.max(3, Math.round(val * 16));
					bar.style.height = heightPx + 'px';
				});
			}

			animFrameId = requestAnimationFrame(renderFrame);
		}

		renderFrame();
	}

	function stopAudio() {
		isPlayingAudio = false;

		if (animFrameId) {
			cancelAnimationFrame(animFrameId);
			animFrameId = null;
		}

		if (currentAudioSource) {
			try {
				currentAudioSource.stop();
				currentAudioSource.disconnect();
			} catch (e) {}
			currentAudioSource = null;
		}

		if (fallbackAudioEl) {
			try {
				fallbackAudioEl.pause();
				fallbackAudioEl.currentTime = 0;
			} catch (e) {}
			fallbackAudioEl = null;
		}

		if (mouthOverlay) {
			mouthOverlay.style.transform = 'translateX(-50%) scaleY(0)';
			mouthOverlay.style.opacity = '0';
		}
		if (vectorMouth) {
			vectorMouth.setAttribute('d', 'M48 84 Q60 88 72 84 Q60 90 48 84 Z');
		}
		if (portalOuterRing) {
			portalOuterRing.style.transform = 'scale(1)';
		}
		if (audioWavesEl) {
			const bars = audioWavesEl.querySelectorAll('.wave-bar');
			bars.forEach(function (bar) {
				bar.style.height = '3px';
			});
		}

		if (!isGenerating) {
			setStatus('ready');
		}
	}

	/**
	 * ==========================================================================
	 * VOICE INPUT (SPEECH RECOGNITION — FI / EN / SV)
	 * ==========================================================================
	 */
	function toggleVoiceInput() {
		if (isRecordingVoice) {
			stopVoiceInput();
		} else {
			startVoiceInput();
		}
	}

	function startVoiceInput() {
		const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
		if (!SpeechRecognition) {
			alert(currentLang === 'sv' ? 'Din webbläsare stöder inte taligenkänning.' : (currentLang === 'en' ? 'Your browser does not support speech recognition.' : 'Selaimesi ei tue Web Speech API -puheentunnistusta.'));
			return;
		}

		stopAudio();

		try {
			speechRecognizer = new SpeechRecognition();
			speechRecognizer.lang = (i18n && i18n.speechLang) ? i18n.speechLang : ((currentLang === 'sv') ? 'sv-SE' : ((currentLang === 'en') ? 'en-US' : 'fi-FI'));
			speechRecognizer.interimResults = true;
			speechRecognizer.continuous = false;

			speechRecognizer.onstart = function () {
				isRecordingVoice = true;
				if (micBtnEl) micBtnEl.classList.add('is-listening');
				if (micStatusEl) micStatusEl.style.display = 'flex';
			};

			speechRecognizer.onresult = function (event) {
				let transcript = '';
				for (let i = event.resultIndex; i < event.results.length; i++) {
					transcript += event.results[i][0].transcript;
				}
				if (inputEl) {
					inputEl.value = transcript;
					onInputChange();
				}
			};

			speechRecognizer.onerror = function (event) {
				console.warn('[Gemini Avatar] Speech recognition error:', event.error);
				stopVoiceInput();
				if (event.error === 'not-allowed') {
					alert(i18n.micPermission);
				}
			};

			speechRecognizer.onend = function () {
				stopVoiceInput();
			};

			speechRecognizer.start();
		} catch (e) {
			console.error('[Gemini Avatar] Voice input error:', e);
			stopVoiceInput();
		}
	}

	function stopVoiceInput() {
		isRecordingVoice = false;
		if (speechRecognizer) {
			try { speechRecognizer.stop(); } catch (e) {}
			speechRecognizer = null;
		}
		if (micBtnEl) micBtnEl.classList.remove('is-listening');
		if (micStatusEl) micStatusEl.style.display = 'none';
	}

	function initVectorAvatarBlink() {
		const eyes = drawerEl ? drawerEl.querySelectorAll('.gemini-eye') : [];
		if (!eyes || !eyes.length) return;

		function triggerBlink() {
			eyes.forEach(function (eye) { eye.style.transform = 'scaleY(0.1)'; });
			setTimeout(function () {
				eyes.forEach(function (eye) { eye.style.transform = 'scaleY(1)'; });
			}, 150);
			setTimeout(triggerBlink, 3000 + Math.random() * 3000);
		}
		setTimeout(triggerBlink, 3500);
	}

	function onInputChange() {
		if (!inputEl) return;
		inputEl.style.height = 'auto';
		inputEl.style.height = Math.min(100, Math.max(24, inputEl.scrollHeight)) + 'px';
		if (charCountEl) {
			charCountEl.textContent = inputEl.value.length + '/' + config.maxChars;
		}
	}

	function scrollToBottom() {
		const body = document.getElementById('gemini-drawer-body');
		if (body) {
			body.scrollTop = body.scrollHeight;
		}
	}

	function escapeHtml(str) {
		const div = document.createElement('div');
		div.textContent = str || '';
		return div.innerHTML;
	}

	function formatMarkdown(text) {
		let safe = escapeHtml(text);
		safe = safe.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
		safe = safe.replace(/\*(.*?)\*/g, '<em>$1</em>');
		safe = safe.replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.1);padding:1px 4px;border-radius:4px;">$1</code>');
		const paragraphs = safe.split(/\n\n+/);
		return paragraphs.map(function (p) { return '<p>' + p.replace(/\n/g, '<br/>') + '</p>'; }).join('');
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
