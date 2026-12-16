<?php
/**
 * Fish Audio TTS API Client (v1/tts)
 *
 * Synthesizes natural multilingual speech (FI, EN, SV) using Fish Audio API
 * with 3 configurable voice actor slots and custom Reference IDs.
 *
 * @package Gemini_Avatar_Assistant
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Gemini_Avatar_Fish_Audio_Client {

	const TTS_ENDPOINT = 'https://api.fish.audio/v1/tts';

	/**
	 * Generate speech audio (MP3 base64) via Fish Audio API
	 *
	 * @param string $text       Text to speak
	 * @param string $voice_slot Selected voice slot ('voice_1', 'voice_2', 'voice_3')
	 * @param string $lang       Language code ('fi', 'en', 'sv')
	 * @return array
	 */
	public static function generate_tts( $text, $voice_slot = '', $lang = 'fi' ) {
		$api_key = Gemini_Avatar_Settings::get_fish_audio_api_key();
		if ( empty( $api_key ) ) {
			return array(
				'success' => false,
				'error'   => 'Fish Audio API -avain puuttuu. Lisää avain asetuksiin tai wp-config.php -tiedostoon (FISH_AUDIO_API_KEY).',
			);
		}

		$voices = Gemini_Avatar_Settings::get_fish_voices( $lang );
		$default_slot = Gemini_Avatar_Settings::get( 'fish_audio_default_voice', 'voice_1' );
		if ( empty( $voice_slot ) || ! isset( $voices[ $voice_slot ] ) ) {
			$voice_slot = isset( $voices[ $default_slot ] ) ? $default_slot : 'voice_1';
		}

		$selected_voice = $voices[ $voice_slot ];
		$reference_id   = trim( (string) ( $selected_voice['reference_id'] ?? '' ) );
		$actor_name     = $selected_voice['name'] ?? $voice_slot;
		$model          = sanitize_text_field( Gemini_Avatar_Settings::get( 'fish_audio_model', 's3-pro' ) );
		if ( empty( $model ) ) {
			$model = 's3-pro';
		}

		$speech_text = self::clean_text_for_speech( $text, $lang );
		if ( '' === $speech_text ) {
			return array(
				'success' => false,
				'error'   => 'Puhesynteesin teksti on tyhjä.',
			);
		}

		$payload = array(
			'text'        => $speech_text,
			'format'      => 'mp3',
			'mp3_bitrate' => 128,
			'normalize'   => true,
			'latency'     => 'balanced',
		);

		if ( '' !== $reference_id ) {
			$payload['reference_id'] = $reference_id;
		}

		$response = wp_remote_post( self::TTS_ENDPOINT, array(
			'headers' => array(
				'Authorization' => 'Bearer ' . $api_key,
				'Content-Type'  => 'application/json',
				'model'         => $model,
			),
			'body'    => wp_json_encode( $payload ),
			'timeout' => 35,
		) );

		if ( is_wp_error( $response ) ) {
			return array(
				'success' => false,
				'error'   => 'Fish Audio -yhteysvirhe: ' . $response->get_error_message(),
			);
		}

		$status = (int) wp_remote_retrieve_response_code( $response );
		$body   = wp_remote_retrieve_body( $response );

		if ( 200 !== $status ) {
			$decoded = json_decode( $body, true );
			$msg     = '';
			if ( is_array( $decoded ) ) {
				if ( ! empty( $decoded['message'] ) ) {
					$msg = $decoded['message'];
				} elseif ( ! empty( $decoded['detail'] ) ) {
					$msg = is_string( $decoded['detail'] ) ? $decoded['detail'] : wp_json_encode( $decoded['detail'] );
				} elseif ( ! empty( $decoded['error'] ) ) {
					$msg = is_string( $decoded['error'] ) ? $decoded['error'] : wp_json_encode( $decoded['error'] );
				}
			}
			if ( '' === $msg ) {
				$msg = 'Fish Audio TTS -virhe (HTTP ' . $status . ')';
			}
			return array(
				'success' => false,
				'error'   => $msg,
			);
		}

		if ( empty( $body ) || strlen( $body ) < 100 ) {
			return array(
				'success' => false,
				'error'   => 'Fish Audio palautti tyhjän äänitiedoston.',
			);
		}

		return array(
			'success'      => true,
			'audio_base64' => base64_encode( $body ),
			'mime_type'    => 'audio/mpeg',
			'voice_slot'   => $voice_slot,
			'actor_name'   => $actor_name,
			'model'        => $model,
		);
	}

	/**
	 * Clean markdown, URLs, and symbols so Fish Audio speaks naturally
	 *
	 * @param string $text
	 * @param string $lang
	 * @return string
	 */
	private static function clean_text_for_speech( $text, $lang = 'fi' ) {
		$site_word = ( 'sv' === $lang ) ? 'på webbplatsen' : ( ( 'en' === $lang ) ? 'on the website' : 'sivustolla' );

		// Strip markdown links [label](url) -> label
		$clean = preg_replace( '/\[([^\]]+)\]\([^)]+\)/', '$1', (string) $text );
		// Replace bare URLs
		$clean = preg_replace( '/https?:\/\/\S+/i', $site_word, $clean );
		// Strip markdown formatting characters
		$clean = str_replace( array( '**', '*', '##', '#', '`', '~', '_', '•', '—' ), ' ', $clean );
		// Strip common UI emojis that shouldn't be spoken
		$clean = preg_replace( '/[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]/u', '', $clean );
		// Collapse whitespace
		$clean = trim( preg_replace( '/\s+/', ' ', $clean ) );

		// Keep spoken answers responsive (max ~850 characters)
		if ( mb_strlen( $clean, 'UTF-8' ) > 850 ) {
			$cut = mb_substr( $clean, 0, 840, 'UTF-8' );
			$last_period = max(
				(int) mb_strrpos( $cut, '.', 0, 'UTF-8' ),
				(int) mb_strrpos( $cut, '!', 0, 'UTF-8' ),
				(int) mb_strrpos( $cut, '?', 0, 'UTF-8' )
			);
			$clean = ( $last_period > 400 ) ? mb_substr( $cut, 0, $last_period + 1, 'UTF-8' ) : ( $cut . '...' );
		}

		return $clean;
	}
}
