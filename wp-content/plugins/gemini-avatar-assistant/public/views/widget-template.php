<?php
/**
 * Public Avatar and Chat Drawer Template
 * Includes Fish Audio 3-Voice Actor Picker, Polylang (FI/EN/SV) Switcher,
 * and Tailored Job-Application HR Voice Bot Banner on secret hash-link CVs.
 *
 * @package Gemini_Avatar_Assistant
 */

if (!defined('ABSPATH')) {
	exit;
}

$avatar_url = !empty($settings['avatar_image_url']) ? $settings['avatar_image_url'] : '';
$avatar_type = !empty($settings['avatar_type']) ? $settings['avatar_type'] : 'photo';
$current_lang = isset($current_lang) ? $current_lang : Gemini_Avatar_Public::get_current_language();
$voice_choices = isset($voice_choices) ? $voice_choices : Gemini_Avatar_Settings::get_public_voice_choices($current_lang);
$tailored_badge = isset($tailored_badge) ? $tailored_badge : '';
$job_ctx = isset($job_ctx) ? $job_ctx : null;

$state_text = ('sv' === $current_lang) ? 'Redo' : (('en' === $current_lang) ? 'Ready' : 'Valmiina');
$voice_label = ('sv' === $current_lang) ? 'Röstskådespelare:' : (('en' === $current_lang) ? 'Voice actor:' : 'Ääninäyttelijä:');

if ($job_ctx && !empty($job_ctx['job_title'])) {
	$tooltip_text = ('sv' === $current_lang)
		? 'Fråga om Matti: ' . $job_ctx['job_title']
		: (('en' === $current_lang) ? 'Ask about Matti: ' . $job_ctx['job_title'] : 'Kysy Matista: ' . $job_ctx['job_title']);
} else {
	$tooltip_text = ('sv' === $current_lang)
		? 'Fråga Mattis AI-assistent!'
		: (('en' === $current_lang) ? 'Ask Matti’s AI Assistant!' : 'Kysy Matin AI-avustajalta!');
}
?>

<div id="gemini-avatar-widget" class="gemini-avatar-widget<?php echo $job_ctx ? ' is-tailored-cv' : ''; ?>"
	role="complementary" aria-label="<?php echo esc_attr($settings['assistant_name']); ?>">

	<!-- FLOATING LAUNCHER BUTTON -->
	<button id="gemini-avatar-launcher" class="gemini-launcher-btn" type="button" aria-expanded="false"
		aria-controls="gemini-avatar-drawer" aria-label="<?php echo esc_attr($settings['assistant_name']); ?>">
		<div class="gemini-launcher-avatar">
			<div class="gemini-avatar-halo"></div>
			<div class="gemini-avatar-img-wrap">
				<?php if (!empty($avatar_url)): ?>
					<img src="<?php echo esc_url($avatar_url); ?>"
						alt="<?php echo esc_attr($settings['assistant_name']); ?>" class="gemini-avatar-thumb" />
				<?php else: ?>
					<span class="gemini-avatar-fallback-icon">🤖</span>
				<?php endif; ?>
			</div>
			<span class="gemini-status-indicator status-ready" id="gemini-launcher-status" aria-hidden="true"></span>
		</div>
		<div class="gemini-launcher-tooltip" id="gemini-launcher-tooltip">
			<span class="gemini-tooltip-badge"><?php echo $job_ctx ? 'HR AI' : 'AI'; ?></span>
			<span class="gemini-tooltip-text"
				id="gemini-launcher-tooltip-text"><?php echo esc_html($tooltip_text); ?></span>
		</div>
	</button>

	<!-- CHAT DRAWER / WINDOW -->
	<div id="gemini-avatar-drawer" class="gemini-drawer" role="dialog" aria-modal="false"
		aria-labelledby="gemini-drawer-title" hidden>

		<!-- DRAWER HEADER -->
		<header class="gemini-drawer-header">
			<div class="gemini-header-top-row">
				<div class="gemini-header-profile">
					<div class="gemini-header-avatar-wrap">
						<?php if (!empty($avatar_url)): ?>
							<img src="<?php echo esc_url($avatar_url); ?>" alt="Avatar" class="gemini-header-avatar" />
						<?php else: ?>
							<span class="gemini-avatar-fallback-icon">🤖</span>
						<?php endif; ?>
						<span class="gemini-status-dot status-ready" id="gemini-header-status-dot"></span>
					</div>
					<div class="gemini-header-info">
						<h2 id="gemini-drawer-title" class="gemini-header-name">
							<?php echo esc_html(Gemini_Avatar_Settings::translate_for_lang($settings['assistant_name'], $current_lang)); ?>
						</h2>
						<div class="gemini-header-state" id="gemini-header-state-text">
							<?php echo esc_html($state_text); ?></div>
					</div>
				</div>

				<!-- Close / Minimize Button in Top-Right -->
				<button type="button" id="gemini-btn-close" class="gemini-header-btn" title="Sulje ja pienennä"
					aria-label="Sulje avustaja">
					<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"
						stroke-linecap="round" stroke-linejoin="round">
						<line x1="18" y1="6" x2="6" y2="18"></line>
						<line x1="6" y1="6" x2="18" y2="18"></line>
					</svg>
				</button>
			</div>

			<!-- Actions & Polylang FI/EN/SV Language Switcher -->
			<div class="gemini-header-actions">
				<div class="gemini-lang-selector" id="gemini-lang-selector" role="group"
					aria-label="Valitse kieli / Select language">
					<button type="button"
						class="gemini-lang-pill <?php echo ('fi' === $current_lang) ? 'active' : ''; ?>"
						data-lang="fi" title="Suomi" aria-label="Suomi">FI</button>
					<button type="button"
						class="gemini-lang-pill <?php echo ('en' === $current_lang) ? 'active' : ''; ?>"
						data-lang="en" title="English" aria-label="English">EN</button>
					<button type="button"
						class="gemini-lang-pill <?php echo ('sv' === $current_lang) ? 'active' : ''; ?>"
						data-lang="sv" title="Svenska" aria-label="Svenska">SV</button>
				</div>

				<!-- Sound Toggle Button -->
				<button type="button" id="gemini-btn-sound" class="gemini-header-btn sound-on"
					title="Fish Audio -puhe päällä" aria-label="Kytke puhesynteesi">
					<svg class="icon-sound-on" viewBox="0 0 24 24" width="18" height="18" fill="none"
						stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
						<path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
					</svg>
					<svg class="icon-sound-off" viewBox="0 0 24 24" width="18" height="18" fill="none"
						stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
						<line x1="23" y1="9" x2="17" y2="15"></line>
						<line x1="17" y1="9" x2="23" y2="15"></line>
					</svg>
				</button>

				<!-- Reset Chat Button -->
				<button type="button" id="gemini-btn-reset" class="gemini-header-btn" title="Aloita uusi keskustelu"
					aria-label="Aloita alusta">
					<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"
						stroke-linecap="round" stroke-linejoin="round">
						<path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.19"></path>
					</svg>
				</button>
			</div>

			<!-- FISH AUDIO VOICE ACTOR SELECTOR (3 Voices Configured in Admin) -->
			<?php if (!empty($settings['enable_speech']) && !empty($voice_choices)): ?>
				<div class="gemini-voice-bar" id="gemini-voice-bar">
					<label for="gemini-voice-select" class="gemini-voice-label" id="gemini-voice-label">
						<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"
							stroke-linecap="round" stroke-linejoin="round">
							<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
							<path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
						</svg>
						<span><?php echo esc_html($voice_label); ?></span>
					</label>
					<select id="gemini-voice-select" class="gemini-voice-select"
						aria-label="<?php echo esc_attr($voice_label); ?>">
						<?php foreach ($voice_choices as $vc): ?>
							<option value="<?php echo esc_attr($vc['slot']); ?>" <?php selected(!empty($vc['isDefault'])); ?>>
								<?php echo esc_html($vc['name']); ?>
							</option>
						<?php endforeach; ?>
					</select>
				</div>
			<?php endif; ?>
		</header>

		<!-- TAILORED JOB APPLICATION BANNER (Visible on secret hash-link CV pages) -->
		<?php if (!empty($tailored_badge)): ?>
			<div class="gemini-tailored-banner" id="gemini-tailored-banner">
				<span class="gemini-tailored-dot"></span>
				<span id="gemini-tailored-banner-text"><?php echo esc_html($tailored_badge); ?></span>
			</div>
		<?php endif; ?>

		<!-- INTERACTIVE AVATAR STAGE (Audio-reactive visualizer) -->
		<section class="gemini-avatar-stage" aria-label="Avatar-animaatio">
			<div class="gemini-stage-visualizer" id="gemini-stage-visualizer">

				<?php if ('svg' === $avatar_type): ?>
					<div class="gemini-vector-avatar" id="gemini-vector-avatar">
						<svg viewBox="0 0 120 120" class="gemini-vector-svg">
							<circle cx="60" cy="62" r="44" fill="#1e293b" stroke="#38bdf8" stroke-width="3" />
							<path d="M20 54 Q60 14 100 54 Q60 36 20 54 Z" fill="#0f172a" />
							<path d="M12 55 Q60 40 108 55 Q60 48 12 55 Z" fill="#0284c7" />
							<g class="gemini-eye eye-left">
								<ellipse cx="44" cy="60" rx="6" ry="7" fill="#ffffff" />
								<circle cx="45" cy="60" r="3.5" fill="#0284c7" />
								<circle cx="43" cy="58" r="1.2" fill="#ffffff" />
							</g>
							<g class="gemini-eye eye-right">
								<ellipse cx="76" cy="60" rx="6" ry="7" fill="#ffffff" />
								<circle cx="75" cy="60" r="3.5" fill="#0284c7" />
								<circle cx="73" cy="58" r="1.2" fill="#ffffff" />
							</g>
							<rect x="34" y="52" width="20" height="15" rx="3" fill="none" stroke="#38bdf8"
								stroke-width="2" />
							<rect x="66" y="52" width="20" height="15" rx="3" fill="none" stroke="#38bdf8"
								stroke-width="2" />
							<line x1="54" y1="58" x2="66" y2="58" stroke="#38bdf8" stroke-width="2" />
							<path id="gemini-vector-mouth" class="gemini-vector-mouth"
								d="M48 84 Q60 88 72 84 Q60 90 48 84 Z" fill="#f43f5e" stroke="#e11d48" stroke-width="1.5" />
						</svg>
					</div>
				<?php else: ?>
					<div class="gemini-photo-avatar-portal" id="gemini-photo-avatar-portal">
						<div class="gemini-portal-ring ring-outer" id="gemini-portal-ring-outer"></div>
						<div class="gemini-portal-ring ring-inner" id="gemini-portal-ring-inner"></div>
						<div class="gemini-portal-photo-wrap">
							<img src="<?php echo esc_url($avatar_url); ?>" alt="Matti Kiviharju" class="gemini-portal-img"
								id="gemini-portal-img" />
							<div class="gemini-mouth-overlay" id="gemini-mouth-overlay"></div>
						</div>
					</div>
				<?php endif; ?>

				<!-- Frequency Visualizer Equalizer Waves -->
				<div class="gemini-audio-waves" id="gemini-audio-waves" aria-hidden="true">
					<span class="wave-bar bar-1"></span>
					<span class="wave-bar bar-2"></span>
					<span class="wave-bar bar-3"></span>
					<span class="wave-bar bar-4"></span>
					<span class="wave-bar bar-5"></span>
					<span class="wave-bar bar-6"></span>
					<span class="wave-bar bar-7"></span>
					<span class="wave-bar bar-8"></span>
				</div>

				<!-- Live Speech Playback Controls -->
				<div class="gemini-stage-speech-ctrl" id="gemini-stage-speech-ctrl" style="display:none;">
					<button type="button" class="gemini-stop-speech-btn" id="gemini-stage-stop-btn">
						<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
							<rect x="6" y="6" width="12" height="12" rx="2"></rect>
						</svg>
						<span><?php echo ('sv' === $current_lang) ? 'Stoppa tal' : (('en' === $current_lang) ? 'Stop speech' : 'Pysäytä puhe'); ?></span>
					</button>
				</div>
			</div>
		</section>

		<!-- PRIVACY NOTICE BANNER -->
		<div class="gemini-privacy-banner" id="gemini-privacy-banner">
			<span class="dashicons dashicons-shield"></span>
			<span id="gemini-privacy-text"><?php
			if ('sv' === $current_lang) {
				echo 'Jag är Matti Kiviharjus AI-assistent. Meddelanden behandlas via Google Gemini och Fish Audio. <a href="' . esc_url($settings['privacy_policy_url']) . '" target="_blank" rel="noopener">Integritetspolicy</a>';
			} elseif ('en' === $current_lang) {
				echo 'I am Matti Kiviharju’s AI assistant. Messages are processed via Google Gemini & Fish Audio. <a href="' . esc_url($settings['privacy_policy_url']) . '" target="_blank" rel="noopener">Privacy Policy</a>';
			} else {
				echo 'Olen Matti Kiviharjun AI-avustaja. Viestit käsitellään Google Gemini- ja Fish Audio -palveluissa. <a href="' . esc_url($settings['privacy_policy_url']) . '" target="_blank" rel="noopener">Tietosuojaseloste</a>';
			}
			?></span>
		</div>

		<!-- MESSAGES CONTAINER -->
		<div class="gemini-drawer-body" id="gemini-drawer-body">
			<div class="gemini-messages-list" id="gemini-messages-list" role="log" aria-live="polite"></div>

			<!-- STARTER SUGGESTION CHIPS (Tailored HR Questions on Secret Hash-Link CV!) -->
			<div class="gemini-starter-chips" id="gemini-starter-chips" aria-label="Esimerkkikysymykset"></div>
		</div>

		<!-- DRAWER FOOTER / INPUT -->
		<footer class="gemini-drawer-footer">
			<form id="gemini-chat-form" class="gemini-chat-form">
				<div class="gemini-mic-status" id="gemini-mic-status" style="display:none;">
					<span class="mic-pulse-dot"></span>
					<span class="mic-status-text">Kuunnellaan... Puhu mikrofoniin</span>
					<button type="button" class="mic-cancel-btn" id="gemini-mic-cancel">&times;</button>
				</div>

				<div class="gemini-input-row">
					<?php if (!empty($settings['enable_voice_input'])): ?>
						<button type="button" id="gemini-btn-mic" class="gemini-input-btn mic-btn"
							title="Käytä puheentunnistusta" aria-label="Käynnistä puheentunnistus">
							<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
								stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
								<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
								<path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
								<line x1="12" y1="19" x2="12" y2="23"></line>
								<line x1="8" y1="23" x2="16" y2="23"></line>
							</svg>
						</button>
					<?php endif; ?>

					<div class="gemini-textarea-wrap">
						<textarea id="gemini-chat-input" class="gemini-chat-input" rows="1"
							maxlength="<?php echo absint($settings['max_input_chars']); ?>"
							placeholder="Kysy jotain Matista tai osaamisesta..."
							aria-label="Kirjoita kysymys Matin AI-avustajalle"></textarea>
						<span class="gemini-char-count"
							id="gemini-char-count">0/<?php echo absint($settings['max_input_chars']); ?></span>
					</div>

					<button type="submit" id="gemini-btn-send" class="gemini-input-btn send-btn" title="Lähetä kysymys"
						aria-label="Lähetä">
						<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
							stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
							<line x1="22" y1="2" x2="11" y2="13"></line>
							<polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
						</svg>
					</button>
				</div>
			</form>
		</footer>

	</div>
</div>