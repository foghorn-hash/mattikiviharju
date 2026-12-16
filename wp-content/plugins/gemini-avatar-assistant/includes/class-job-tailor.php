<?php
/**
 * Tailored Job Application Voice Bot (Secret Hash-Link CV Integration)
 *
 * Detects when a recruiter / HR / CTO / CEO / Team Lead opens a secret hash-link CV
 * served by AI CV Tailor (/ai-cv/{post_id}/{audience}/{token}), analyzes the job posting
 * text, addresses the reviewer personally, and pre-tailors HR/reviewer starter questions
 * and system prompts in FI, EN, and SV.
 *
 * @package Gemini_Avatar_Assistant
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Gemini_Avatar_Job_Tailor {

	/**
	 * Detect active secret hash-link CV context during page rendering
	 *
	 * @return array|null
	 */
	public static function get_active_page_context() {
		if ( ! Gemini_Avatar_Settings::get( 'enable_tailored_cv_bot', 1 ) ) {
			return null;
		}

		global $ai_cv_tailor_data;
		if ( empty( $ai_cv_tailor_data ) || ! is_array( $ai_cv_tailor_data ) || empty( $ai_cv_tailor_data['post'] ) ) {
			return null;
		}

		$post     = $ai_cv_tailor_data['post'];
		$audience = sanitize_key( (string) ( $ai_cv_tailor_data['audience'] ?? 'hr' ) );
		$token    = sanitize_text_field( (string) get_query_var( 'ai_cv_token' ) );

		if ( empty( $token ) ) {
			$meta_key = 'ai_cv_' . str_replace( '-', '_', $audience ) . '_token';
			$token    = (string) get_post_meta( $post->ID, $meta_key, true );
		}

		if ( empty( $token ) ) {
			return null;
		}

		return self::validate_and_load_context( (int) $post->ID, $audience, $token );
	}

	/**
	 * Strictly validate secret hash-link credentials (for REST API & page rendering)
	 *
	 * @param int    $post_id
	 * @param string $audience
	 * @param string $token
	 * @return array|null
	 */
	public static function validate_and_load_context( $post_id, $audience, $token ) {
		if ( ! Gemini_Avatar_Settings::get( 'enable_tailored_cv_bot', 1 ) ) {
			return null;
		}

		$post_id  = absint( $post_id );
		$audience = sanitize_text_field( strtolower( trim( (string) $audience ) ) );
		$token    = sanitize_text_field( trim( (string) $token ) );

		if ( ! $post_id || '' === $audience || '' === $token ) {
			return null;
		}

		$post = get_post( $post_id );
		if ( ! $post || 'publish' !== $post->post_status || 'ai_cv_application' !== $post->post_type ) {
			return null;
		}

		$json_audience  = str_replace( '-', '_', $audience );
		$expected_token = (string) get_post_meta( $post_id, 'ai_cv_' . $json_audience . '_token', true );

		// Fallback to legacy _tokens array if present
		if ( '' === $expected_token ) {
			$tokens_map = get_post_meta( $post_id, '_tokens', true );
			if ( is_array( $tokens_map ) && ! empty( $tokens_map[ $json_audience ] ) ) {
				$expected_token = (string) $tokens_map[ $json_audience ];
			}
		}

		if ( '' === $expected_token || ! hash_equals( $expected_token, $token ) ) {
			return null;
		}

		// Verify link expiration
		$tailor_settings = get_option( 'ai_cv_tailor_settings', array() );
		$expiration_days = intval( $tailor_settings['link_expiration'] ?? 30 );
		if ( $expiration_days > 0 ) {
			$post_date   = strtotime( $post->post_date );
			$expiry_date = $post_date + ( $expiration_days * DAY_IN_SECONDS );
			if ( current_time( 'timestamp' ) > $expiry_date ) {
				return null;
			}
		}

		$company_name    = (string) ( get_post_meta( $post_id, '_company_name', true ) ?: get_post_meta( $post_id, 'ai_cv_company_name', true ) );
		$job_title       = (string) ( get_post_meta( $post_id, '_job_title', true ) ?: get_post_meta( $post_id, 'ai_cv_role_title', true ) ?: $post->post_title );
		$job_description = (string) ( get_post_meta( $post_id, '_job_description', true ) ?: get_post_meta( $post_id, 'ai_cv_job_description', true ) ?: $post->post_content );
		$app_language    = strtolower( (string) get_post_meta( $post_id, '_language', true ) );
		$match_score     = (string) get_post_meta( $post_id, 'ai_cv_match_score', true );

		// Normalize application language to fi/en/sv
		if ( 0 === strpos( $app_language, 'en' ) || false !== stripos( $app_language, 'engl' ) ) {
			$app_lang_code = 'en';
		} elseif ( 0 === strpos( $app_language, 'sv' ) || false !== stripos( $app_language, 'swed' ) || false !== stripos( $app_language, 'ruots' ) ) {
			$app_lang_code = 'sv';
		} else {
			$app_lang_code = 'fi';
		}

		$prefix       = 'ai_cv_' . $json_audience;
		$cover_letter = (string) ( get_post_meta( $post_id, $prefix . '_cover_letter', true ) ?: get_post_meta( $post_id, 'ai_cv_cover_letter', true ) );
		$motivation   = (string) ( get_post_meta( $post_id, $prefix . '_motivation_letter', true ) ?: get_post_meta( $post_id, 'ai_cv_motivation_letter', true ) );

		$raw_analysis     = get_post_meta( $post_id, '_openai_analysis', true );
		$analysis         = is_string( $raw_analysis ) ? json_decode( $raw_analysis, true ) : array();
		$audience_content = ( is_array( $analysis ) && ! empty( $analysis['audiences'][ $json_audience ] ) )
			? $analysis['audiences'][ $json_audience ]
			: array();

		$owner_name = trim( (string) ( $tailor_settings['my_name'] ?? 'Matti Kiviharju' ) );
		if ( '' === $owner_name ) {
			$owner_name = 'Matti Kiviharju';
		}

		return array(
			'post_id'          => $post_id,
			'audience'         => $audience,
			'json_audience'    => $json_audience,
			'token'            => $token,
			'owner_name'       => $owner_name,
			'company_name'     => trim( $company_name ),
			'job_title'        => trim( $job_title ),
			'job_description'  => trim( wp_strip_all_tags( $job_description ) ),
			'app_language'     => $app_lang_code,
			'match_score'      => trim( $match_score ),
			'cover_letter'     => trim( wp_strip_all_tags( $cover_letter ) ),
			'motivation'       => trim( wp_strip_all_tags( $motivation ) ),
			'audience_content' => $audience_content,
			'owner_email'      => (string) ( $tailor_settings['my_email'] ?? 'info@i4ware.fi' ),
			'owner_phone'      => (string) ( $tailor_settings['my_phone'] ?? '+358 40 820 0691' ),
		);
	}

	/**
	 * Localized audience label (HR, CTO, CEO, Team Lead, Recruiter)
	 *
	 * @param string $json_audience
	 * @param string $lang
	 * @return string
	 */
	public static function get_audience_label( $json_audience, $lang = 'fi' ) {
		$map = array(
			'fi' => array(
				'hr'        => 'HR ja rekrytointi',
				'cto'       => 'Teknologiajohto (CTO)',
				'ceo'       => 'Liiketoimintajohto (CEO)',
				'team_lead' => 'Tiiminvetäjä / esihenkilö',
				'recruiter' => 'Rekrytointikonsultti',
			),
			'en' => array(
				'hr'        => 'HR & Recruitment',
				'cto'       => 'CTO / Technical Lead',
				'ceo'       => 'CEO / Executive',
				'team_lead' => 'Team Lead / Hiring Manager',
				'recruiter' => 'Recruiter / Talent Partner',
			),
			'sv' => array(
				'hr'        => 'HR och rekrytering',
				'cto'       => 'Teknikchef (CTO)',
				'ceo'       => 'VD / Affärsledning (CEO)',
				'team_lead' => 'Teamledare / Rekryterande chef',
				'recruiter' => 'Rekryteringskonsult',
			),
		);

		$lang = in_array( $lang, array( 'fi', 'en', 'sv' ), true ) ? $lang : 'fi';
		return $map[ $lang ][ $json_audience ] ?? $map[ $lang ]['hr'];
	}

	/**
	 * Get or generate the tailored greeting & HR/reviewer starter questions for a job application
	 * Cached per (post_id, audience, language, job_description_hash) for instant loading.
	 *
	 * @param array  $ctx  Validated context from validate_and_load_context()
	 * @param string $lang Target language ('fi', 'en', 'sv')
	 * @return array{greeting:string, starters:array, badge:string, requirements_summary:string}
	 */
	public static function get_tailored_profile( $ctx, $lang = 'fi' ) {
		$lang = in_array( $lang, array( 'fi', 'en', 'sv' ), true ) ? $lang : 'fi';

		$post_id       = (int) $ctx['post_id'];
		$json_audience = $ctx['json_audience'];
		$content_hash  = md5( $ctx['company_name'] . '|' . $ctx['job_title'] . '|' . $ctx['job_description'] . '|' . $json_audience . '|' . $lang );
		$cache_key     = '_gemini_avatar_tailored_' . $json_audience . '_' . $lang;

		$cached = get_post_meta( $post_id, $cache_key, true );
		if ( is_array( $cached ) && ( $cached['hash'] ?? '' ) === $content_hash && ! empty( $cached['greeting'] ) && ! empty( $cached['starters'] ) ) {
			return $cached;
		}

		// Try AI-powered analysis of the job posting text via Gemini
		$generated = self::generate_tailored_profile_via_gemini( $ctx, $lang );

		if ( empty( $generated ) ) {
			$generated = self::build_fallback_profile( $ctx, $lang );
		}

		$profile = array(
			'hash'                 => $content_hash,
			'badge'                => self::build_badge_text( $ctx, $lang ),
			'greeting'             => $generated['greeting'],
			'starters'             => $generated['starters'],
			'requirements_summary' => $generated['requirements_summary'] ?? '',
			'generated_at'         => time(),
		);

		update_post_meta( $post_id, $cache_key, $profile );
		return $profile;
	}

	/**
	 * Analyze the job posting text with Gemini to produce a reviewer-addressed greeting
	 * and 5 job-specific HR / hiring manager starter questions.
	 *
	 * @param array  $ctx
	 * @param string $lang
	 * @return array|null
	 */
	private static function generate_tailored_profile_via_gemini( $ctx, $lang ) {
		$api_key = Gemini_Avatar_Settings::get_api_key();
		if ( empty( $api_key ) || empty( $ctx['job_description'] ) ) {
			return null;
		}

		$text_model     = sanitize_text_field( Gemini_Avatar_Settings::get( 'text_model', 'gemini-2.5-flash' ) );
		$audience_label = self::get_audience_label( $ctx['json_audience'], $lang );
		$lang_name      = ( 'sv' === $lang ) ? 'Swedish (svenska)' : ( ( 'en' === $lang ) ? 'English' : 'Finnish (suomi)' );

		$skills_str = '';
		if ( ! empty( $ctx['audience_content']['selected_skills'] ) && is_array( $ctx['audience_content']['selected_skills'] ) ) {
			$skills_str = implode( ', ', array_slice( $ctx['audience_content']['selected_skills'], 0, 15 ) );
		}

		$prompt = "You are creating a tailored Job Application AI Voice Bot welcome screen for a confidential CV link.\n"
			. "OUTPUT LANGUAGE: {$lang_name} (ALL fields MUST be strictly in {$lang_name}).\n"
			. "CV OWNER: {$ctx['owner_name']}\n"
			. "TARGET COMPANY: {$ctx['company_name']}\n"
			. "TARGET JOB TITLE: {$ctx['job_title']}\n"
			. "READER / AUDIENCE PERSPECTIVE: {$audience_label} (the person reading this job application, e.g., HR, recruiter, hiring manager, or technical decision maker).\n"
			. ( $skills_str ? "VERIFIED CANDIDATE KEY SKILLS: {$skills_str}\n" : '' )
			. "JOB POSTING TEXT:\n" . mb_substr( $ctx['job_description'], 0, 3500, 'UTF-8' ) . "\n\n"
			. "INSTRUCTIONS:\n"
			. "1. Analyze the job posting text carefully (key technologies, responsibilities, business goals, team/culture requirements).\n"
			. "2. Write a warm, concise, spoken-friendly 'greeting' (2–3 sentences) directly addressing the application reviewer ({$audience_label}) at {$ctx['company_name']} regarding the {$ctx['job_title']} role. State clearly that you are {$ctx['owner_name']}'s tailored AI voice assistant for this specific position and invite them to click a tailored question or ask freely.\n"
			. "3. Write exactly 5 short, sharp, clickable 'starters' (questions phrased from the HR / application reviewer's perspective, max ~85 chars each) that specifically reference the requirements found in the job posting text and ask how {$ctx['owner_name']} delivers on them (including technical fit, concrete project proof, teamwork/communication, availability/billing, and value for {$ctx['company_name']}).\n"
			. "4. Write a short 'requirements_summary' (3–5 bullet points extracted from the job posting).\n"
			. "Return ONLY valid JSON with exact keys: greeting (string), starters (array of 5 strings), requirements_summary (string).";

		$payload = array(
			'contents'         => array(
				array(
					'role'  => 'user',
					'parts' => array( array( 'text' => $prompt ) ),
				),
			),
			'generationConfig' => array(
				'temperature'      => 0.3,
				'maxOutputTokens'  => 900,
				'responseMimeType' => 'application/json',
			),
		);

		$endpoint = Gemini_Avatar_Gemini_Client::API_BASE . '/models/' . rawurlencode( $text_model ) . ':generateContent?key=' . urlencode( $api_key );
		$response = wp_remote_post( $endpoint, array(
			'headers' => array( 'Content-Type' => 'application/json' ),
			'body'    => wp_json_encode( $payload ),
			'timeout' => 18,
		) );

		if ( is_wp_error( $response ) || 200 !== (int) wp_remote_retrieve_response_code( $response ) ) {
			return null;
		}

		$body = json_decode( wp_remote_retrieve_body( $response ), true );
		$raw  = $body['candidates'][0]['content']['parts'][0]['text'] ?? '';
		if ( '' === $raw ) {
			return null;
		}

		$parsed = json_decode( trim( $raw ), true );
		if ( ! is_array( $parsed ) || empty( $parsed['greeting'] ) || empty( $parsed['starters'] ) || ! is_array( $parsed['starters'] ) ) {
			return null;
		}

		$clean_starters = array();
		foreach ( array_slice( $parsed['starters'], 0, 5 ) as $q ) {
			$q = trim( sanitize_text_field( (string) $q ) );
			if ( '' !== $q ) {
				$clean_starters[] = $q;
			}
		}

		if ( count( $clean_starters ) < 3 ) {
			return null;
		}

		return array(
			'greeting'             => trim( sanitize_textarea_field( (string) $parsed['greeting'] ) ),
			'starters'             => $clean_starters,
			'requirements_summary' => trim( sanitize_textarea_field( (string) ( $parsed['requirements_summary'] ?? '' ) ) ),
		);
	}

	/**
	 * Deterministic localized fallback greeting & HR starter questions
	 *
	 * @param array  $ctx
	 * @param string $lang
	 * @return array
	 */
	private static function build_fallback_profile( $ctx, $lang ) {
		$company  = $ctx['company_name'] ?: ( ( 'en' === $lang ) ? 'your company' : ( ( 'sv' === $lang ) ? 'ert företag' : 'yrityksenne' ) );
		$role     = $ctx['job_title'] ?: ( ( 'en' === $lang ) ? 'this role' : ( ( 'sv' === $lang ) ? 'denna roll' : 'tähän tehtävään' ) );
		$owner    = $ctx['owner_name'];
		$aud      = self::get_audience_label( $ctx['json_audience'], $lang );

		if ( 'en' === $lang ) {
			return array(
				'greeting' => "Hello {$company} {$aud} team! I am {$owner}’s tailored AI voice assistant for the {$role} position. I have analyzed your job posting and can answer everything relevant about {$owner}’s fit, verified projects, and availability—choose a question below or ask me freely.",
				'starters' => array(
					"Why is {$owner} a strong match for the {$role} role at {$company}?",
					"Which verified projects best prove {$owner}’s fit for our job requirements?",
					"How does {$owner}’s technical stack align with this position?",
					"What is {$owner}’s collaboration style, availability, and engagement model?",
					"Are there any requirement gaps and how does {$owner} bridge them?",
				),
				'requirements_summary' => '',
			);
		}

		if ( 'sv' === $lang ) {
			return array(
				'greeting' => "Hej {$company} ({$aud})! Jag är {$owner}s skräddarsydda AI-röstassistent för rollen {$role}. Jag har analyserat er platsannons och berättar gärna allt väsentligt om {$owner}s lämplighet, projekt och tillgänglighet – välj en fråga nedan eller fråga fritt.",
				'starters' => array(
					"Varför passar {$owner} bra för rollen {$role} hos {$company}?",
					"Vilka verifierade projekt styrker bäst {$owner}s kompetens för våra krav?",
					"Hur matchar {$owner}s tekniska profil denna platsannons?",
					"Hur ser {$owner}s arbetssätt, tillgänglighet och samarbetsmodell ut?",
					"Vilket konkret affärsvärde kan {$owner} tillföra vårt team direkt?",
				),
				'requirements_summary' => '',
			);
		}

		return array(
			'greeting' => "Hei {$company}-tiimin hakemuksen käsittelijä ({$aud})! Olen {$owner}n räätälöity AI-puheavustaja hakemukseenne tehtävään {$role}. Olen analysoinut työpaikkailmoituksenne ja kerron mielelläni kaiken oleellisen {$owner}n sopivuudesta, projekteista ja saatavuudesta – valitse valmis kysymys alta tai kysy vapaasti!",
			'starters' => array(
				"Miksi {$owner} sopii erinomaisesti tehtävään {$role} yrityksessänne ({$company})?",
				"Mitkä konkreettiset projektit todistavat osaamisen ilmoituksenne vaatimuksiin?",
				"Miten {$owner}n teknologiaosaaminen vastaa hakemaanne roolia?",
				"Millainen on {$owner}n työskentelytapa, saatavuus ja yhteistyö-/laskutusmalli?",
				"Mitä välitöntä arvoa {$owner} tuo tiimillenne ensimmäisten kuukausien aikana?",
			),
			'requirements_summary' => '',
		);
	}

	/**
	 * Build short header badge label for tailored CV mode
	 */
	public static function build_badge_text( $ctx, $lang = 'fi' ) {
		$aud = self::get_audience_label( $ctx['json_audience'], $lang );
		$parts = array_filter( array( $ctx['company_name'], $ctx['job_title'] ) );
		$label = implode( ' — ', $parts );
		if ( 'en' === $lang ) {
			return 'Tailored for ' . $label . ' (' . $aud . ')';
		}
		if ( 'sv' === $lang ) {
			return 'Skräddarsydd för ' . $label . ' (' . $aud . ')';
		}
		return 'Räätälöity: ' . $label . ' (' . $aud . ')';
	}

	/**
	 * Build full verified context block injected into Gemini prompt when answering HR/reviewer questions
	 *
	 * @param array  $ctx
	 * @param string $lang
	 * @return string
	 */
	public static function build_job_context_block( $ctx, $lang = 'fi' ) {
		$aud_label = self::get_audience_label( $ctx['json_audience'], $lang );
		$content   = $ctx['audience_content'] ?? array();

		$lines   = array();
		$lines[] = '=== CONFIDENTIAL TAILORED JOB APPLICATION CONTEXT ===';
		$lines[] = 'CV Owner / Candidate: ' . $ctx['owner_name'];
		$lines[] = 'Target Company: ' . $ctx['company_name'];
		$lines[] = 'Target Job Role: ' . $ctx['job_title'];
		$lines[] = 'Application Reader / Audience Perspective: ' . $aud_label;
		if ( '' !== $ctx['match_score'] ) {
			$lines[] = 'Application Match Score: ' . $ctx['match_score'] . '%';
		}

		if ( ! empty( $ctx['job_description'] ) ) {
			$lines[] = "\n--- TARGET JOB POSTING TEXT ---\n" . mb_substr( $ctx['job_description'], 0, 3500, 'UTF-8' );
		}

		if ( ! empty( $content['profile_summary'] ) ) {
			$lines[] = "\n--- TAILORED PROFILE SUMMARY FOR THIS ROLE ---\n" . wp_strip_all_tags( $content['profile_summary'] );
		}
		if ( ! empty( $content['selected_skills'] ) && is_array( $content['selected_skills'] ) ) {
			$lines[] = "\n--- SELECTED VERIFIED SKILLS FOR THIS ROLE ---\n" . implode( ', ', $content['selected_skills'] );
		}
		if ( ! empty( $content['selected_experience'] ) && is_array( $content['selected_experience'] ) ) {
			$lines[] = "\n--- SELECTED VERIFIED WORK EXPERIENCE ---";
			foreach ( $content['selected_experience'] as $exp ) {
				$lines[] = '- ' . ( $exp['title'] ?? '' ) . ' @ ' . ( $exp['company'] ?? '' ) . ' (' . ( $exp['period'] ?? '' ) . '): ' . wp_strip_all_tags( $exp['description'] ?? '' );
			}
		}
		if ( ! empty( $content['selected_projects'] ) && is_array( $content['selected_projects'] ) ) {
			$lines[] = "\n--- SELECTED VERIFIED PROJECTS ---";
			foreach ( $content['selected_projects'] as $proj ) {
				$lines[] = '- ' . ( $proj['name'] ?? '' ) . ': ' . wp_strip_all_tags( $proj['description'] ?? '' );
			}
		}
		if ( ! empty( $ctx['cover_letter'] ) ) {
			$lines[] = "\n--- APPLICATION COVER LETTER ---\n" . mb_substr( $ctx['cover_letter'], 0, 1800, 'UTF-8' );
		}
		if ( ! empty( $ctx['motivation'] ) ) {
			$lines[] = "\n--- APPLICATION MOTIVATION LETTER ---\n" . mb_substr( $ctx['motivation'], 0, 1400, 'UTF-8' );
		}
		if ( ! empty( $content['availability'] ) || ! empty( $content['billing'] ) ) {
			$lines[] = "\n--- AVAILABILITY & BILLING ---";
			if ( ! empty( $content['availability'] ) ) {
				$lines[] = 'Availability: ' . wp_strip_all_tags( $content['availability'] );
			}
			if ( ! empty( $content['billing'] ) ) {
				$lines[] = 'Billing / Contract Model: ' . wp_strip_all_tags( $content['billing'] );
			}
		}
		$lines[] = 'Contact: ' . $ctx['owner_email'] . ' | ' . $ctx['owner_phone'];

		return implode( "\n", $lines );
	}

	/**
	 * Clear cached tailored bot profiles for an application post
	 *
	 * @param int $post_id
	 */
	public static function clear_application_cache( $post_id ) {
		$audiences = array( 'hr', 'cto', 'ceo', 'team_lead', 'recruiter' );
		$langs     = array( 'fi', 'en', 'sv' );
		foreach ( $audiences as $aud ) {
			foreach ( $langs as $lang ) {
				delete_post_meta( $post_id, '_gemini_avatar_tailored_' . $aud . '_' . $lang );
			}
		}
	}
}
