<?php
/**
 * Public Front-End Controller for Gemini AI Avatar Assistant
 * Supports Fish Audio (3 voice actors), Polylang (FI/EN/SV), and
 * Tailored Job Application Voice Bot behind secret hash-link CVs.
 *
 * @package Gemini_Avatar_Assistant
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Gemini_Avatar_Public {

	private static $instance = null;

	public static function get_instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	private function __construct() {
		if ( Gemini_Avatar_Settings::get( 'enable_widget', 1 ) ) {
			add_action( 'wp_enqueue_scripts', array( $this, 'enqueue_assets' ) );
			add_action( 'wp_footer', array( $this, 'render_widget' ) );
		}
	}

	/**
	 * Detect the current language using secret CV meta, Polylang (FI/EN/SV), WP locale, or URL.
	 *
	 * @return string 'fi'|'en'|'sv'
	 */
	public static function get_current_language() {
		$settings = Gemini_Avatar_Settings::get_all();
		$fallback = ! empty( $settings['default_language'] ) ? $settings['default_language'] : 'fi';

		// 0. Explicit query string override (?lang=fi|en|sv)
		if ( ! empty( $_GET['lang'] ) ) {
			$query_lang = strtolower( sanitize_key( wp_unslash( $_GET['lang'] ) ) );
			if ( in_array( $query_lang, array( 'fi', 'en', 'sv' ), true ) ) {
				return $query_lang;
			}
		}

		// 1. Secret hash-link tailored CV language
		$job_ctx = Gemini_Avatar_Job_Tailor::get_active_page_context();
		if ( $job_ctx && ! empty( $job_ctx['app_language'] ) && in_array( $job_ctx['app_language'], array( 'fi', 'en', 'sv' ), true ) ) {
			return $job_ctx['app_language'];
		}

		// 2. Polylang – queried post language
		$queried_id = get_queried_object_id();
		if ( $queried_id && function_exists( 'pll_get_post_language' ) ) {
			$post_lang = pll_get_post_language( $queried_id );
			if ( in_array( $post_lang, array( 'fi', 'en', 'sv' ), true ) ) {
				return $post_lang;
			}
		}

		// 3. Polylang – global current language
		if ( function_exists( 'pll_current_language' ) ) {
			$pll_lang = pll_current_language();
			if ( in_array( $pll_lang, array( 'fi', 'en', 'sv' ), true ) ) {
				return $pll_lang;
			}
		}

		// 4. Polylang – default language
		if ( function_exists( 'pll_default_language' ) ) {
			$default = pll_default_language();
			if ( in_array( $default, array( 'fi', 'en', 'sv' ), true ) ) {
				return $default;
			}
		}

		// 5. WP locale
		$locale = get_locale();
		if ( false !== strpos( $locale, 'sv' ) ) {
			return 'sv';
		}
		if ( false !== strpos( $locale, 'en' ) ) {
			return 'en';
		}

		// 6. URL segment
		if ( ! empty( $_SERVER['REQUEST_URI'] ) ) {
			$uri = sanitize_text_field( wp_unslash( $_SERVER['REQUEST_URI'] ) );
			if ( preg_match( '#/(sv|en)(/|$)#i', $uri, $matches ) ) {
				$matched = strtolower( $matches[1] );
				if ( in_array( $matched, array( 'fi', 'en', 'sv' ), true ) ) {
					return $matched;
				}
			}
		}

		return $fallback;
	}

	public function enqueue_assets() {
		wp_enqueue_style(
			'gemini-avatar-widget-css',
			GEMINI_AVATAR_PLUGIN_URL . 'public/css/avatar-widget.css',
			array(),
			GEMINI_AVATAR_VERSION
		);

		wp_enqueue_script(
			'gemini-avatar-widget-js',
			GEMINI_AVATAR_PLUGIN_URL . 'public/js/avatar-widget.js',
			array(),
			GEMINI_AVATAR_VERSION,
			true
		);

		$settings     = Gemini_Avatar_Settings::get_all();
		$current_lang = self::get_current_language();
		$job_ctx      = Gemini_Avatar_Job_Tailor::get_active_page_context();

		// Build per-language Polylang-aware i18n bundles
		$name_fi = Gemini_Avatar_Settings::translate_for_lang( $settings['assistant_name'], 'fi' );
		$name_en = Gemini_Avatar_Settings::translate_for_lang( $settings['assistant_name'], 'en' );
		$name_sv = Gemini_Avatar_Settings::translate_for_lang( $settings['assistant_name'], 'sv' );

		$greeting_fi = Gemini_Avatar_Settings::translate_for_lang( $settings['greeting_fi'], 'fi' );
		$greeting_en = Gemini_Avatar_Settings::translate_for_lang( $settings['greeting_en'], 'en' );
		$greeting_sv = ! empty( $settings['greeting_sv'] )
			? Gemini_Avatar_Settings::translate_for_lang( $settings['greeting_sv'], 'sv' )
			: 'Hej! Jag är Matti Kiviharjus AI-assistent. Hur kan jag hjälpa dig idag?';

		$i18n_languages = array(
			'fi' => array(
				'assistantName'    => $name_fi,
				'greeting'         => $greeting_fi,
				'tooltip'          => 'Kysy Matin AI-avustajalta!',
				'ready'            => 'Valmiina',
				'thinking'         => 'Muodostaa vastausta...',
				'speaking'         => 'Puhuu...',
				'error'            => 'Virhe',
				'soundOn'          => 'Fish Audio -puhe päällä',
				'soundOff'         => 'Puhe pois',
				'stopSpeech'       => 'Pysäytä puhe',
				'replay'           => 'Kuuntele vastaus',
				'listenIntro'      => 'Kuuntele esittely',
				'loadingAudio'     => 'Luodaan puhetta...',
				'voiceLabel'       => 'Ääninäyttelijä:',
				'newChat'          => 'Aloita alusta',
				'minimize'         => 'Pienennä',
				'close'            => 'Sulje',
				'inputPlaceholder' => 'Kysy jotain Matista tai osaamisesta...',
				'send'             => 'Lähetä',
				'listening'        => 'Kuunnellaan... Puhu mikrofoniin',
				'micPermission'    => 'Mikrofonin käyttö estetty selaimessa.',
				'sources'          => 'Lähteet:',
				'speechLang'       => 'fi-FI',
				'privacyHtml'      => 'Olen Matti Kiviharjun AI-avustaja. Viestit käsitellään Google Gemini- ja Fish Audio -palveluissa. <a href="' . esc_url( $settings['privacy_policy_url'] ) . '" target="_blank" rel="noopener">Tietosuojaseloste</a>',
				'starters'         => array(
					'Kerro Matin ohjelmointiosaamisesta',
					'Mitä ERP & Atlassian -kokemusta Matilla on?',
					'Minkälaisiin projekteihin Matti on käytettävissä?',
					'Miten Mattiin saa yhteyden?',
				),
			),
			'en' => array(
				'assistantName'    => $name_en,
				'greeting'         => $greeting_en,
				'tooltip'          => 'Ask Matti’s AI Assistant!',
				'ready'            => 'Ready',
				'thinking'         => 'Formulating answer...',
				'speaking'         => 'Speaking...',
				'error'            => 'Error',
				'soundOn'          => 'Fish Audio speech ON',
				'soundOff'         => 'Speech OFF',
				'stopSpeech'       => 'Stop speech',
				'replay'           => 'Listen to answer',
				'listenIntro'      => 'Listen to intro',
				'loadingAudio'     => 'Generating voice...',
				'voiceLabel'       => 'Voice actor:',
				'newChat'          => 'New conversation',
				'minimize'         => 'Minimize',
				'close'            => 'Close',
				'inputPlaceholder' => 'Ask something about Matti...',
				'send'             => 'Send',
				'listening'        => 'Listening... Speak into microphone',
				'micPermission'    => 'Microphone permission denied in browser.',
				'sources'          => 'Sources:',
				'speechLang'       => 'en-US',
				'privacyHtml'      => 'I am Matti Kiviharju’s AI assistant. Messages are processed via Google Gemini & Fish Audio. <a href="' . esc_url( $settings['privacy_policy_url'] ) . '" target="_blank" rel="noopener">Privacy Policy</a>',
				'starters'         => array(
					'Tell me about Matti’s programming skills',
					'What ERP & Atlassian experience does Matti have?',
					'What kind of projects is Matti available for?',
					'How can I get in touch with Matti?',
				),
			),
			'sv' => array(
				'assistantName'    => $name_sv,
				'greeting'         => $greeting_sv,
				'tooltip'          => 'Fråga Mattis AI-assistent!',
				'ready'            => 'Redo',
				'thinking'         => 'Formulerar svar...',
				'speaking'         => 'Talar...',
				'error'            => 'Fel',
				'soundOn'          => 'Fish Audio-tal PÅ',
				'soundOff'         => 'Tal AV',
				'stopSpeech'       => 'Stoppa tal',
				'replay'           => 'Lyssna på svar',
				'listenIntro'      => 'Lyssna på presentation',
				'loadingAudio'     => 'Skapar röst...',
				'voiceLabel'       => 'Röstskådespelare:',
				'newChat'          => 'Börja om',
				'minimize'         => 'Minimera',
				'close'            => 'Stäng',
				'inputPlaceholder' => 'Fråga något om Matti eller hans kompetens...',
				'send'             => 'Skicka',
				'listening'        => 'Lyssnar... Tala i mikrofonen',
				'micPermission'    => 'Mikrofonåtkomst nekad i webbläsaren.',
				'sources'          => 'Källor:',
				'speechLang'       => 'sv-SE',
				'privacyHtml'      => 'Jag är Matti Kiviharjus AI-assistent. Meddelanden behandlas via Google Gemini och Fish Audio. <a href="' . esc_url( $settings['privacy_policy_url'] ) . '" target="_blank" rel="noopener">Integritetspolicy</a>',
				'starters'         => array(
					'Berätta om Mattis programmeringskunskaper',
					'Vad har Matti för erfarenhet av ERP och Atlassian?',
					'Vilka typer av projekt är Matti tillgänglig för?',
					'Hur kommer jag i kontakt med Matti?',
				),
			),
		);

		// If viewing a secret hash-link tailored CV, attach tailored HR/reviewer profile
		$cv_client_context = null;
		if ( $job_ctx ) {
			$tailored_profile = Gemini_Avatar_Job_Tailor::get_tailored_profile( $job_ctx, $current_lang );

			// Override active language greeting, starters, and tooltip for this specific job opening
			$i18n_languages[ $current_lang ]['greeting'] = $tailored_profile['greeting'];
			$i18n_languages[ $current_lang ]['starters'] = $tailored_profile['starters'];
			if ( ! empty( $job_ctx['job_title'] ) ) {
				$i18n_languages['fi']['tooltip'] = 'Kysy Matista: ' . $job_ctx['job_title'];
				$i18n_languages['en']['tooltip'] = 'Ask about Matti: ' . $job_ctx['job_title'];
				$i18n_languages['sv']['tooltip'] = 'Fråga om Matti: ' . $job_ctx['job_title'];
				$i18n_languages['fi']['inputPlaceholder'] = 'Kysy Matin sopivuudesta tehtävään ' . $job_ctx['job_title'] . '...';
				$i18n_languages['en']['inputPlaceholder'] = 'Ask about Matti’s fit for ' . $job_ctx['job_title'] . '...';
				$i18n_languages['sv']['inputPlaceholder'] = 'Fråga om Mattis lämplighet för ' . $job_ctx['job_title'] . '...';
			}

			$cv_client_context = array(
				'post_id'       => (int) $job_ctx['post_id'],
				'audience'      => $job_ctx['audience'],
				'token'         => $job_ctx['token'],
				'companyName'   => $job_ctx['company_name'],
				'jobTitle'      => $job_ctx['job_title'],
				'audienceLabel' => Gemini_Avatar_Job_Tailor::get_audience_label( $job_ctx['json_audience'], $current_lang ),
				'badge'         => $tailored_profile['badge'],
				'profiles'      => array(
					$current_lang => array(
						'badge'    => $tailored_profile['badge'],
						'greeting' => $tailored_profile['greeting'],
						'starters' => $tailored_profile['starters'],
					),
				),
			);
		}

		// Per-language voice actor lists (with Polylang support)
		$voices_by_lang = array(
			'fi' => Gemini_Avatar_Settings::get_public_voice_choices( 'fi' ),
			'en' => Gemini_Avatar_Settings::get_public_voice_choices( 'en' ),
			'sv' => Gemini_Avatar_Settings::get_public_voice_choices( 'sv' ),
		);

		$active_i18n = $i18n_languages[ $current_lang ] ?? $i18n_languages['fi'];

		wp_localize_script( 'gemini-avatar-widget-js', 'geminiAvatarConfig', array(
			'apiUrl'             => esc_url_raw( rest_url( 'gemini-avatar/v1/chat' ) ),
			'ttsUrl'             => esc_url_raw( rest_url( 'gemini-avatar/v1/tts' ) ),
			'tailoredProfileUrl' => esc_url_raw( rest_url( 'gemini-avatar/v1/tailored-profile' ) ),
			'nonce'              => wp_create_nonce( 'wp_rest' ),
			'assistantName'      => $active_i18n['assistantName'],
			'greeting'           => $active_i18n['greeting'],
			'currentLang'        => $current_lang,
			'languages'          => $i18n_languages,
			'voices'             => $voices_by_lang[ $current_lang ],
			'voicesByLang'       => $voices_by_lang,
			'defaultVoiceSlot'   => $settings['fish_audio_default_voice'] ?? 'voice_1',
			'cvContext'          => $cv_client_context,
			'avatarType'         => esc_attr( $settings['avatar_type'] ),
			'avatarImageUrl'     => esc_url( $settings['avatar_image_url'] ),
			'enableSpeech'       => (bool) $settings['enable_speech'],
			'enableVoiceIn'      => (bool) $settings['enable_voice_input'],
			'maxChars'           => absint( $settings['max_input_chars'] ),
			'privacyNotice'      => esc_html( $settings['privacy_notice'] ),
			'privacyUrl'         => esc_url( $settings['privacy_policy_url'] ),
			'homeUrl'            => esc_url( home_url( '/' ) ),
			'i18n'               => $active_i18n,
		) );
	}

	public function render_widget() {
		if ( ! Gemini_Avatar_Settings::get( 'enable_widget', 1 ) ) {
			return;
		}
		$settings      = Gemini_Avatar_Settings::get_all();
		$current_lang  = self::get_current_language();
		$voice_choices = Gemini_Avatar_Settings::get_public_voice_choices( $current_lang );
		$job_ctx       = Gemini_Avatar_Job_Tailor::get_active_page_context();
		$tailored_badge = $job_ctx ? Gemini_Avatar_Job_Tailor::build_badge_text( $job_ctx, $current_lang ) : '';

		include GEMINI_AVATAR_PLUGIN_DIR . 'public/views/widget-template.php';
	}
}
