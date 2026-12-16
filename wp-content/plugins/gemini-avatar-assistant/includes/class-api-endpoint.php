<?php
/**
 * REST API Endpoints for Chat, Fish Audio TTS, and Tailored Hash-CV Profile
 *
 * @package Gemini_Avatar_Assistant
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Gemini_Avatar_API_Endpoint {

	const NAMESPACE = 'gemini-avatar/v1';

	/**
	 * Register REST routes
	 */
	public static function register_routes() {
		// Chat endpoint
		register_rest_route( self::NAMESPACE, '/chat', array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => array( __CLASS__, 'handle_chat' ),
			'permission_callback' => array( __CLASS__, 'check_permissions' ),
			'args'                => array(
				'question'       => array(
					'required'          => true,
					'type'              => 'string',
					'sanitize_callback' => 'sanitize_textarea_field',
				),
				'generate_audio' => array(
					'required' => false,
					'type'     => 'boolean',
					'default'  => false,
				),
				'voice_slot'     => array(
					'required'          => false,
					'type'              => 'string',
					'default'           => '',
					'sanitize_callback' => 'sanitize_key',
				),
				'history'        => array(
					'required' => false,
					'type'     => 'array',
					'default'  => array(),
				),
				'lang'           => array(
					'required'          => false,
					'type'              => 'string',
					'default'           => 'fi',
					'sanitize_callback' => 'sanitize_key',
				),
				'cv_context'     => array(
					'required' => false,
					'type'     => 'object',
					'default'  => null,
				),
			),
		) );

		// Fish Audio TTS generation / replay endpoint
		register_rest_route( self::NAMESPACE, '/tts', array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => array( __CLASS__, 'handle_tts' ),
			'permission_callback' => array( __CLASS__, 'check_permissions' ),
			'args'                => array(
				'text'       => array(
					'required'          => true,
					'type'              => 'string',
					'sanitize_callback' => 'sanitize_textarea_field',
				),
				'voice_slot' => array(
					'required'          => false,
					'type'              => 'string',
					'default'           => '',
					'sanitize_callback' => 'sanitize_key',
				),
				'lang'       => array(
					'required'          => false,
					'type'              => 'string',
					'default'           => 'fi',
					'sanitize_callback' => 'sanitize_key',
				),
			),
		) );

		// Dynamic tailored HR bot profile endpoint (used when switching FI/EN/SV on secret hash-link CV)
		register_rest_route( self::NAMESPACE, '/tailored-profile', array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => array( __CLASS__, 'handle_tailored_profile' ),
			'permission_callback' => array( __CLASS__, 'check_permissions' ),
			'args'                => array(
				'post_id'  => array(
					'required' => true,
					'type'     => 'integer',
				),
				'audience' => array(
					'required'          => true,
					'type'              => 'string',
					'sanitize_callback' => 'sanitize_text_field',
				),
				'token'    => array(
					'required'          => true,
					'type'              => 'string',
					'sanitize_callback' => 'sanitize_text_field',
				),
				'lang'     => array(
					'required'          => false,
					'type'              => 'string',
					'default'           => 'fi',
					'sanitize_callback' => 'sanitize_key',
				),
			),
		) );
	}

	/**
	 * Permission and rate limiting callback
	 *
	 * @param WP_REST_Request $request
	 * @return bool|WP_Error
	 */
	public static function check_permissions( $request ) {
		$nonce = $request->get_header( 'X-WP-Nonce' );
		if ( empty( $nonce ) || ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			return new WP_Error(
				'rest_forbidden_nonce',
				'Virheellinen tai vanhentunut suojaustunniste (nonce). Lataa sivu uudelleen.',
				array( 'status' => 403 )
			);
		}

		// Server-side rate limiting per anonymized IP hash
		$ip      = ! empty( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '127.0.0.1';
		$salt    = wp_salt( 'auth' );
		$ip_hash = hash( 'sha256', $ip . $salt );

		$limit_min  = absint( Gemini_Avatar_Settings::get( 'rate_limit_per_minute', 10 ) );
		$limit_hour = absint( Gemini_Avatar_Settings::get( 'rate_limit_per_hour', 60 ) );

		$min_transient_key = 'gemini_av_rpm_' . substr( $ip_hash, 0, 24 );
		$count_min         = (int) get_transient( $min_transient_key );
		if ( $count_min >= $limit_min ) {
			return new WP_Error(
				'rate_limit_minute',
				'Olet lähettänyt liian monta viestiä minuutin sisällä. Odota hetki ennen seuraavaa kysymystä.',
				array( 'status' => 429 )
			);
		}

		$hour_transient_key = 'gemini_av_rph_' . substr( $ip_hash, 0, 24 );
		$count_hour         = (int) get_transient( $hour_transient_key );
		if ( $count_hour >= $limit_hour ) {
			return new WP_Error(
				'rate_limit_hour',
				'Käyttörajasi tälle tunnille on täyttynyt. Yritä myöhemmin uudelleen.',
				array( 'status' => 429 )
			);
		}

		set_transient( $min_transient_key, $count_min + 1, 60 );
		set_transient( $hour_transient_key, $count_hour + 1, 3600 );

		return true;
	}

	/**
	 * Handle incoming chat request (supports standard portfolio & tailored hash-link CV)
	 */
	public static function handle_chat( $request ) {
		$question       = trim( (string) $request->get_param( 'question' ) );
		$generate_audio = (bool) $request->get_param( 'generate_audio' );
		$voice_slot     = sanitize_key( (string) $request->get_param( 'voice_slot' ) );
		$history        = (array) $request->get_param( 'history' );
		$lang           = sanitize_key( (string) $request->get_param( 'lang' ) );
		$cv_context_raw = $request->get_param( 'cv_context' );

		if ( ! in_array( $lang, array( 'fi', 'en', 'sv' ), true ) ) {
			$lang = 'fi';
		}

		$max_chars = absint( Gemini_Avatar_Settings::get( 'max_input_chars', 500 ) );
		if ( empty( $question ) ) {
			$err = ( 'sv' === $lang ) ? 'Frågan kan inte vara tom.' : ( ( 'en' === $lang ) ? 'Question cannot be empty.' : 'Kysymys ei voi olla tyhjä.' );
			return new WP_REST_Response( array( 'success' => false, 'error' => $err ), 400 );
		}

		if ( mb_strlen( $question, 'UTF-8' ) > $max_chars ) {
			$err = ( 'sv' === $lang )
				? sprintf( 'Maximal frågelängd är %d tecken.', $max_chars )
				: ( ( 'en' === $lang ) ? sprintf( 'Maximum question length is %d characters.', $max_chars ) : sprintf( 'Kysymyksen enimmäispituus on %d merkkiä.', $max_chars ) );
			return new WP_REST_Response( array( 'success' => false, 'error' => $err ), 400 );
		}

		if ( ! Gemini_Avatar_Settings::get( 'enable_widget', 1 ) ) {
			$err = ( 'sv' === $lang ) ? 'AI-assistenten är tillfälligt avstängd.' : ( ( 'en' === $lang ) ? 'AI assistant is temporarily disabled.' : 'AI-avustaja on tilapäisesti pois käytöstä.' );
			return new WP_REST_Response( array( 'success' => false, 'error' => $err ), 503 );
		}

		// Validate secret hash-link CV context if provided
		$job_ctx = null;
		if ( is_array( $cv_context_raw ) && ! empty( $cv_context_raw['post_id'] ) && ! empty( $cv_context_raw['token'] ) ) {
			$job_ctx = Gemini_Avatar_Job_Tailor::validate_and_load_context(
				absint( $cv_context_raw['post_id'] ),
				(string) ( $cv_context_raw['audience'] ?? 'hr' ),
				(string) $cv_context_raw['token']
			);
		}

		// 1. Retrieve relevant knowledge base excerpts in the requested language
		$kb_query = $question;
		if ( $job_ctx && ! empty( $job_ctx['job_title'] ) ) {
			$kb_query .= ' ' . $job_ctx['job_title'];
		}
		$context      = Gemini_Avatar_Knowledge_Base::get_prompt_context( $kb_query, 6, $lang );
		$context_text = $context['context_text'];

		// Prepend confidential tailored job application context when validated
		if ( $job_ctx ) {
			$job_block    = Gemini_Avatar_Job_Tailor::build_job_context_block( $job_ctx, $lang );
			$context_text = $job_block . "\n\n=== ADDITIONAL VERIFIED PUBLIC PORTFOLIO KNOWLEDGE ===\n" . $context_text;
		}

		// 2. Generate text answer via Gemini
		$answer_result = Gemini_Avatar_Gemini_Client::generate_answer(
			$question,
			$history,
			$context_text,
			$lang,
			$job_ctx
		);

		if ( empty( $answer_result['success'] ) ) {
			return new WP_REST_Response( array(
				'success' => false,
				'error'   => $answer_result['error'] ?? 'Vastauksen luonti epäonnistui.',
			), 500 );
		}

		$answer_text = $answer_result['text'];
		$audio_data  = null;
		$audio_mime  = null;
		$audio_error = null;
		$actor_name  = null;

		// 3. Generate speech via Fish Audio if requested and enabled
		$speech_enabled = (bool) Gemini_Avatar_Settings::get( 'enable_speech', 1 );
		if ( $generate_audio && $speech_enabled ) {
			$tts_result = Gemini_Avatar_Fish_Audio_Client::generate_tts( $answer_text, $voice_slot, $lang );
			if ( ! empty( $tts_result['success'] ) ) {
				$audio_data = $tts_result['audio_base64'];
				$audio_mime = $tts_result['mime_type'];
				$actor_name = $tts_result['actor_name'] ?? '';
			} else {
				$audio_error = $tts_result['error'] ?? 'Fish Audio -puhesynteesi epäonnistui.';
			}
		}

		return new WP_REST_Response( array(
			'success'      => true,
			'text'         => $answer_text,
			'sources'      => $job_ctx ? array() : $context['sources'],
			'audio_base64' => $audio_data,
			'mime_type'    => $audio_mime,
			'actor_name'   => $actor_name,
			'voice_slot'   => $voice_slot,
			'audio_error'  => $audio_error,
			'tailored'     => (bool) $job_ctx,
		), 200 );
	}

	/**
	 * Handle direct Fish Audio TTS generation / replay (including Intro speech!)
	 */
	public static function handle_tts( $request ) {
		$text       = trim( (string) $request->get_param( 'text' ) );
		$voice_slot = sanitize_key( (string) $request->get_param( 'voice_slot' ) );
		$lang       = sanitize_key( (string) $request->get_param( 'lang' ) );

		if ( ! in_array( $lang, array( 'fi', 'en', 'sv' ), true ) ) {
			$lang = 'fi';
		}

		if ( empty( $text ) ) {
			return new WP_REST_Response( array(
				'success' => false,
				'error'   => 'Teksti puuttuu.',
			), 400 );
		}

		$tts_result = Gemini_Avatar_Fish_Audio_Client::generate_tts( $text, $voice_slot, $lang );
		if ( ! empty( $tts_result['success'] ) ) {
			return new WP_REST_Response( array(
				'success'      => true,
				'audio_base64' => $tts_result['audio_base64'],
				'mime_type'    => $tts_result['mime_type'],
				'actor_name'   => $tts_result['actor_name'] ?? '',
				'voice_slot'   => $tts_result['voice_slot'] ?? $voice_slot,
			), 200 );
		}

		return new WP_REST_Response( array(
			'success' => false,
			'error'   => $tts_result['error'] ?? 'Fish Audio -puhesynteesi epäonnistui.',
		), 500 );
	}

	/**
	 * Fetch tailored HR greeting & starter questions in FI/EN/SV for a validated secret hash-link CV
	 */
	public static function handle_tailored_profile( $request ) {
		$post_id  = absint( $request->get_param( 'post_id' ) );
		$audience = sanitize_text_field( (string) $request->get_param( 'audience' ) );
		$token    = sanitize_text_field( (string) $request->get_param( 'token' ) );
		$lang     = sanitize_key( (string) $request->get_param( 'lang' ) );

		if ( ! in_array( $lang, array( 'fi', 'en', 'sv' ), true ) ) {
			$lang = 'fi';
		}

		$ctx = Gemini_Avatar_Job_Tailor::validate_and_load_context( $post_id, $audience, $token );
		if ( ! $ctx ) {
			return new WP_REST_Response( array(
				'success' => false,
				'error'   => 'Virheellinen tai vanhentunut CV-linkki.',
			), 403 );
		}

		$profile = Gemini_Avatar_Job_Tailor::get_tailored_profile( $ctx, $lang );

		return new WP_REST_Response( array(
			'success' => true,
			'lang'    => $lang,
			'profile' => array(
				'badge'    => $profile['badge'] ?? '',
				'greeting' => $profile['greeting'] ?? '',
				'starters' => $profile['starters'] ?? array(),
			),
		), 200 );
	}
}
