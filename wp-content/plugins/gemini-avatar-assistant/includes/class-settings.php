<?php
/**
 * Settings and Configuration Manager
 *
 * @package Gemini_Avatar_Assistant
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Gemini_Avatar_Settings {

	const OPTION_KEY = 'gemini_avatar_settings';

	/**
	 * Safe Polylang string translation helper
	 *
	 * @param string $string
	 * @return string
	 */
	public static function t( $string ) {
		if ( function_exists( 'pll__' ) && is_string( $string ) && '' !== $string ) {
			return pll__( $string );
		}
		return (string) $string;
	}

	/**
	 * Safe Polylang string translation in a specific language
	 *
	 * @param string $string
	 * @param string $lang
	 * @return string
	 */
	public static function translate_for_lang( $string, $lang ) {
		if ( function_exists( 'pll_translate_string' ) && is_string( $string ) && '' !== $string ) {
			$translated = pll_translate_string( $string, $lang );
			if ( ! empty( $translated ) ) {
				return $translated;
			}
		}
		return (string) $string;
	}

	/**
	 * Register plugin strings with Polylang (FI, EN, SV)
	 */
	public static function register_polylang_strings() {
		if ( ! function_exists( 'pll_register_string' ) ) {
			return;
		}

		$group    = 'Gemini AI Avatar Assistant';
		$settings = self::get_all();

		pll_register_string( 'assistant_name', $settings['assistant_name'], $group );
		pll_register_string( 'greeting_fi', $settings['greeting_fi'], $group, true );
		pll_register_string( 'greeting_en', $settings['greeting_en'], $group, true );
		pll_register_string( 'greeting_sv', $settings['greeting_sv'], $group, true );
		pll_register_string( 'privacy_notice', $settings['privacy_notice'], $group, true );

		// Register voice actor names so Polylang can optionally localize them too
		for ( $i = 1; $i <= 3; $i++ ) {
			$name = trim( (string) ( $settings[ 'fish_voice_' . $i . '_name' ] ?? '' ) );
			if ( ! empty( $name ) ) {
				pll_register_string( 'fish_voice_' . $i . '_name', $name, $group );
			}
		}

		// Core UI labels
		$ui_strings = array(
			'launcher_tooltip' => 'Kysy Matin AI-avustajalta!',
			'voice_label'      => 'Ääninäyttelijä',
			'tailored_badge'   => 'Räätälöity työpaikkakohtainen AI-puherobotti',
			'listen_intro'     => 'Kuuntele esittely',
		);
		foreach ( $ui_strings as $name => $text ) {
			pll_register_string( $name, $text, $group );
		}
	}

	/**
	 * Default settings values
	 *
	 * @return array
	 */
	public static function get_defaults() {
		// Try to find default profile photo from front page or uploads
		$default_avatar    = '';
		$default_avatar_id = 0;
		$front_id          = (int) get_option( 'page_on_front' );
		if ( $front_id > 0 && function_exists( 'get_field' ) ) {
			$photo = get_field( 'cv_about_photo', $front_id );
			if ( is_array( $photo ) && ! empty( $photo['url'] ) ) {
				$default_avatar    = $photo['url'];
				$default_avatar_id = ! empty( $photo['ID'] ) ? (int) $photo['ID'] : 0;
			}
		}

		if ( empty( $default_avatar ) ) {
			$upload_dir     = wp_upload_dir();
			$default_avatar = $upload_dir['baseurl'] . '/2026/02/mattikiviharju5-600-600.jpg';
		}

		// Privacy policy URL
		$privacy_url = '';
		if ( ! empty( $GLOBALS['wp_rewrite'] ) && function_exists( 'get_privacy_policy_url' ) ) {
			$privacy_url = get_privacy_policy_url();
		}
		if ( empty( $privacy_url ) ) {
			$privacy_url = home_url( '/privacy-policy/' );
		}

		return array(
			// Gemini Text API & Model
			'api_key'                  => '',
			'text_model'               => 'gemini-2.5-flash',

			// Fish Audio TTS Configuration (3 selectable voice actors)
			'fish_audio_api_key'       => '',
			'fish_audio_model'         => 's3-pro',
			'fish_audio_default_voice' => 'voice_1',
			'fish_voice_1_name'        => 'Matti (Asiantuntija)',
			'fish_voice_1_id'          => '',
			'fish_voice_2_name'        => 'Laura (Selkeä naisääni)',
			'fish_voice_2_id'          => '',
			'fish_voice_3_name'        => 'Mikko (Rento & lämmin)',
			'fish_voice_3_id'          => '',

			// Legacy fields kept for backwards compatibility
			'tts_model'                => 's3-pro',
			'tts_voice'                => 'voice_1',

			// Assistant Identity & Appearance
			'assistant_name'           => 'Matti Kiviharjun AI-avustaja',
			'greeting_fi'              => 'Hei! Olen Matti Kiviharjun tekoälyavustaja. Vastaan kysymyksiin Matin osaamisesta, työkokemuksesta, projekteista ja tarjoamista palveluista. Kuinka voin auttaa?',
			'greeting_en'              => 'Hello! I am Matti Kiviharju’s AI Assistant. I can answer questions about Matti’s expertise, background, projects, and services. How can I help you?',
			'greeting_sv'              => 'Hej! Jag är Matti Kiviharjus AI-assistent. Jag besvarar frågor om Mattis expertis, arbetserfarenhet, projekt och tjänster. Hur kan jag hjälpa dig?',
			'default_language'         => 'fi',
			'avatar_type'              => 'photo', // 'photo' or 'svg'
			'avatar_image_url'         => $default_avatar,
			'avatar_image_id'          => $default_avatar_id,

			// Knowledge Base
			'included_post_types'      => array(
				'cv_experience',
				'cv_project',
				'cv_education',
				'cv_course',
				'cv_skill',
				'cv_badge',
				'cv_reference',
				'page',
				'post',
			),
			'included_pages'           => array(),
			'approved_extra_knowledge' => "i4ware Software on Matti Kiviharjun yritys (Y-tunnus: 2739594-6, ALV-numero: FI27395946, verkkosivusto: https://www.i4ware.fi/).\n"
				. "Matti tarjoaa ohjelmistoarkkitehtuurin, Full Stack -ohjelmoinnin, Atlassian-ratkaisujen (Jira, Confluence, Forge API) ja ERP-integraatioiden asiantuntijapalveluita.\n"
				. "Sähköposti: info@i4ware.fi tai matti.kiviharju@i4ware.fi, Puhelin: +358 40 820 0691.\n"
				. "Toimeksiannot sovitaan aina suoraan Matin kanssa kirjallisesti. Tekoälyavustaja ei voi tehdä sitovia sopimuksia tai antaa hintalupauksia.",

			// Limits & Guardrails
			'max_answer_tokens'        => 420,
			'temperature'              => 0.4,
			'rate_limit_per_minute'    => 10,
			'rate_limit_per_hour'      => 60,
			'max_input_chars'          => 500,

			// Toggles
			'enable_widget'            => 1,
			'enable_speech'            => 1,
			'enable_voice_input'       => 1,
			'enable_tailored_cv_bot'   => 1,

			// Privacy
			'privacy_notice'           => 'Viestisi käsitellään Google Gemini- ja Fish Audio -tekoälypalveluissa. Emme tallenna keskusteluhistoriaa palvelimelle.',
			'privacy_policy_url'       => $privacy_url,
		);
	}

	/**
	 * Get all settings merged with defaults
	 *
	 * @return array
	 */
	public static function get_all() {
		$saved = get_option( self::OPTION_KEY, array() );
		if ( ! is_array( $saved ) ) {
			$saved = array();
		}
		return wp_parse_args( $saved, self::get_defaults() );
	}

	/**
	 * Get single setting value
	 *
	 * @param string $key
	 * @param mixed  $default
	 * @return mixed
	 */
	public static function get( $key, $default = null ) {
		$all = self::get_all();
		if ( isset( $all[ $key ] ) ) {
			return $all[ $key ];
		}
		return $default;
	}

	/**
	 * Update settings
	 *
	 * @param array $settings
	 * @return bool
	 */
	public static function update_all( $settings ) {
		$current = self::get_all();
		$updated = wp_parse_args( $settings, $current );
		return update_option( self::OPTION_KEY, $updated );
	}

	/**
	 * Retrieve the active Gemini API key from constants, env, or options
	 *
	 * @return string
	 */
	public static function get_api_key() {
		if ( defined( 'GEMINI_API_KEY' ) && ! empty( GEMINI_API_KEY ) ) {
			return trim( (string) GEMINI_API_KEY );
		}
		if ( defined( 'GOOGLE_AI_API_KEY' ) && ! empty( GOOGLE_AI_API_KEY ) ) {
			return trim( (string) GOOGLE_AI_API_KEY );
		}

		$env_key = getenv( 'GEMINI_API_KEY' ) ?: getenv( 'GOOGLE_AI_API_KEY' );
		if ( ! empty( $env_key ) ) {
			return trim( $env_key );
		}

		$key = self::get( 'api_key', '' );
		if ( ! empty( $key ) ) {
			return trim( $key );
		}

		$autopilot_settings = get_option( 'ai_cv_autopilot_settings', array() );
		if ( ! empty( $autopilot_settings['google_ai_api_key'] ) && 'password' !== $autopilot_settings['google_ai_api_key'] ) {
			return trim( $autopilot_settings['google_ai_api_key'] );
		}

		$tailor_settings = get_option( 'ai_cv_tailor_settings', array() );
		if ( ! empty( $tailor_settings['google_ai_api_key'] ) ) {
			return trim( $tailor_settings['google_ai_api_key'] );
		}

		return '';
	}

	public static function has_api_key() {
		return '' !== self::get_api_key();
	}

	public static function get_api_key_source() {
		if ( defined( 'GEMINI_API_KEY' ) && ! empty( GEMINI_API_KEY ) ) {
			return 'wp-config.php (GEMINI_API_KEY)';
		}
		if ( defined( 'GOOGLE_AI_API_KEY' ) && ! empty( GOOGLE_AI_API_KEY ) ) {
			return 'wp-config.php (GOOGLE_AI_API_KEY)';
		}
		if ( getenv( 'GEMINI_API_KEY' ) ) {
			return 'Ympäristömuuttuja (GEMINI_API_KEY)';
		}
		if ( getenv( 'GOOGLE_AI_API_KEY' ) ) {
			return 'Ympäristömuuttuja (GOOGLE_AI_API_KEY)';
		}
		if ( '' !== self::get( 'api_key', '' ) ) {
			return 'Tietokanta-asetus';
		}
		if ( self::has_api_key() ) {
			return 'AI CV Tailor -asetus';
		}
		return 'Ei määritetty';
	}

	/**
	 * Retrieve the active Fish Audio API key from constants, env, or options
	 *
	 * @return string
	 */
	public static function get_fish_audio_api_key() {
		if ( defined( 'FISH_AUDIO_API_KEY' ) && ! empty( FISH_AUDIO_API_KEY ) ) {
			return trim( (string) FISH_AUDIO_API_KEY );
		}
		$env_key = getenv( 'FISH_AUDIO_API_KEY' );
		if ( ! empty( $env_key ) ) {
			return trim( $env_key );
		}
		return trim( (string) self::get( 'fish_audio_api_key', '' ) );
	}

	public static function has_fish_audio_api_key() {
		return '' !== self::get_fish_audio_api_key();
	}

	public static function get_fish_audio_api_key_source() {
		if ( defined( 'FISH_AUDIO_API_KEY' ) && ! empty( FISH_AUDIO_API_KEY ) ) {
			return 'wp-config.php (FISH_AUDIO_API_KEY)';
		}
		if ( getenv( 'FISH_AUDIO_API_KEY' ) ) {
			return 'Ympäristömuuttuja (FISH_AUDIO_API_KEY)';
		}
		if ( '' !== trim( (string) self::get( 'fish_audio_api_key', '' ) ) ) {
			return 'Tietokanta-asetus';
		}
		return 'Ei määritetty';
	}

	/**
	 * Return the 3 configured Fish Audio voices (with actor names & reference IDs)
	 *
	 * @param string $lang Optional language for Polylang string translation
	 * @return array
	 */
	public static function get_fish_voices( $lang = '' ) {
		$settings      = self::get_all();
		$default_slot  = $settings['fish_audio_default_voice'] ?? 'voice_1';
		$default_names = array(
			1 => 'Ääni 1',
			2 => 'Ääni 2',
			3 => 'Ääni 3',
		);

		$voices = array();
		for ( $i = 1; $i <= 3; $i++ ) {
			$slot = 'voice_' . $i;
			$name = trim( (string) ( $settings[ 'fish_voice_' . $i . '_name' ] ?? '' ) );
			if ( '' === $name ) {
				$name = $default_names[ $i ];
			}
			if ( ! empty( $lang ) ) {
				$name = self::translate_for_lang( $name, $lang );
			}
			$ref_id = trim( (string) ( $settings[ 'fish_voice_' . $i . '_id' ] ?? '' ) );

			$voices[ $slot ] = array(
				'slot'         => $slot,
				'index'        => $i,
				'name'         => $name,
				'reference_id' => $ref_id,
				'is_default'   => ( $slot === $default_slot ),
			);
		}

		return $voices;
	}

	/**
	 * Public-safe list of the 3 selectable voice actors for front-end UI (never exposes API key)
	 *
	 * @param string $lang
	 * @return array
	 */
	public static function get_public_voice_choices( $lang = 'fi' ) {
		$voices  = self::get_fish_voices( $lang );
		$choices = array();
		foreach ( $voices as $slot => $v ) {
			$choices[] = array(
				'slot'       => $slot,
				'name'       => $v['name'],
				'configured' => ! empty( $v['reference_id'] ),
				'isDefault'  => $v['is_default'],
			);
		}
		return $choices;
	}

	/**
	 * Available Gemini text models
	 *
	 * @return array
	 */
	public static function get_text_models() {
		return array(
			'gemini-2.5-flash'       => 'Gemini 2.5 Flash (Suositus - nopea & vakaa)',
			'gemini-3.5-flash'       => 'Gemini 3.5 Flash',
			'gemini-3-flash-preview' => 'Gemini 3 Flash Preview',
			'gemini-flash-latest'    => 'Gemini Flash Latest',
		);
	}

	/**
	 * Available Fish Audio TTS models
	 *
	 * @return array
	 */
	public static function get_fish_audio_models() {
		return array(
			's3-pro'      => 'Fish Audio S3 Pro (Suositus — 68 kieltä mm. FI/EN/SV, ~100ms)',
			's3-pro-free' => 'Fish Audio S3 Pro Free (Testaus / prototyyppi)',
			's2-pro'      => 'Fish Audio S2 Pro (Ilmeikäs puhe)',
			's1'          => 'Fish Audio S1 (Legacy / yhteensopivuus)',
		);
	}
}
