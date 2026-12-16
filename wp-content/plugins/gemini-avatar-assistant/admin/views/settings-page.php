<?php
/**
 * Settings Page Template (Gemini Text + Fish Audio 3 Voice Actors + Polylang FI/EN/SV + Tailored Job CV Bot)
 *
 * @package Gemini_Avatar_Assistant
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$settings        = Gemini_Avatar_Settings::get_all();
$has_key         = Gemini_Avatar_Settings::has_api_key();
$key_source      = Gemini_Avatar_Settings::get_api_key_source();
$has_fish_key    = Gemini_Avatar_Settings::has_fish_audio_api_key();
$fish_key_source = Gemini_Avatar_Settings::get_fish_audio_api_key_source();
$text_models     = Gemini_Avatar_Settings::get_text_models();
$fish_models     = Gemini_Avatar_Settings::get_fish_audio_models();
$fish_voices     = Gemini_Avatar_Settings::get_fish_voices();
$index_stats     = Gemini_Avatar_Knowledge_Base::get_stats();
$polylang_active = function_exists( 'pll_languages_list' );

$all_post_types = array(
	'cv_experience' => 'Työkokemus (cv_experience)',
	'cv_project'    => 'Projektit (cv_project)',
	'cv_education'  => 'Koulutus (cv_education)',
	'cv_course'     => 'Kurssit ja koulutukset (cv_course)',
	'cv_skill'      => 'Osaaminen (cv_skill)',
	'cv_badge'      => 'Taidot ja sertifikaatit (cv_badge)',
	'cv_reference'  => 'Suosittelijat (cv_reference)',
	'page'          => 'Julkaistut sivut (page)',
	'post'          => 'Blogiartikkelit (post)',
);

$included_types = ! empty( $settings['included_post_types'] ) ? (array) $settings['included_post_types'] : array();
$opt_key        = Gemini_Avatar_Settings::OPTION_KEY;
?>

<div class="wrap gemini-avatar-admin-wrap">
	<div class="gemini-admin-header">
		<div class="gemini-admin-header-title">
			<span class="dashicons dashicons-format-chat"></span>
			<div>
				<h1><?php echo esc_html( Gemini_Avatar_Settings::t( 'Gemini AI & Fish Audio -puhuva avatar' ) ); ?></h1>
				<p class="description">Hallitse Google Gemini -tekoälyavustajaa, Fish Audio -puhesynteesin 3 ääninäyttelijää, Polylang-kieliä (FI/EN/SV) ja salaisten CV-linkkien HR-puherobottia.</p>
			</div>
		</div>
		<div style="display:flex; gap:8px; flex-wrap:wrap;">
			<div class="gemini-admin-status-pill <?php echo $has_key ? 'status-active' : 'status-missing'; ?>">
				<span class="status-dot"></span>
				<span>Gemini: <?php echo esc_html( $key_source ); ?></span>
			</div>
			<div class="gemini-admin-status-pill <?php echo $has_fish_key ? 'status-active' : 'status-missing'; ?>">
				<span class="status-dot"></span>
				<span>Fish Audio: <?php echo esc_html( $fish_key_source ); ?></span>
			</div>
		</div>
	</div>

	<?php settings_errors(); ?>

	<div class="gemini-admin-container">
		<form method="post" action="options.php" id="gemini-avatar-settings-form">
			<?php settings_fields( 'gemini_avatar_settings_group' ); ?>

			<!-- TABS NAVIGATION -->
			<nav class="nav-tab-wrapper gemini-tab-nav" aria-label="Asetussivut">
				<a href="#tab-api" class="nav-tab nav-tab-active" data-tab="tab-api">API & Fish Audio (3 ääntä)</a>
				<a href="#tab-persona" class="nav-tab" data-tab="tab-persona">Identiteetti, Polylang & Ulkoasu</a>
				<a href="#tab-knowledge" class="nav-tab" data-tab="tab-knowledge">Tietopohja & Sisältö</a>
				<a href="#tab-limits" class="nav-tab" data-tab="tab-limits">Käyttörajat & Tietosuoja</a>
				<a href="#tab-features" class="nav-tab" data-tab="tab-features">Toiminnot & HR-botti</a>
			</nav>

			<!-- TAB 1: API & FISH AUDIO -->
			<div id="tab-api" class="gemini-tab-content active">
				<div class="gemini-card">
					<h2>1. Google Gemini API -yhteys (Teksti & Työpaikka-analyysi)</h2>
					<p class="description">API-avain luetaan ensisijaisesti <code>wp-config.php</code> -vakiosta (<code>GOOGLE_AI_API_KEY</code> tai <code>GEMINI_API_KEY</code>) tai ympäristömuuttujasta turvallisuussyistä.</p>

					<table class="form-table" role="presentation">
						<tr>
							<th scope="row"><label for="gemini_api_key">Gemini API -avain</label></th>
							<td>
								<input type="password" id="gemini_api_key" name="<?php echo esc_attr( $opt_key ); ?>[api_key]" value="<?php echo esc_attr( $settings['api_key'] ); ?>" class="regular-text" autocomplete="off" placeholder="<?php echo $has_key ? '••••••••••••••••••••••••••••••••' : 'Syötä Google AI API-avain'; ?>" />
								<p class="description">
									<?php if ( $has_key ) : ?>
										<span class="text-success"><span class="dashicons dashicons-yes"></span> Aktiivinen avain käytössä: <strong><?php echo esc_html( $key_source ); ?></strong>.</span>
									<?php else : ?>
										<span class="text-warning"><span class="dashicons dashicons-warning"></span> Avainta ei ole asetettu. Lisää <code>define('GOOGLE_AI_API_KEY', 'avain');</code> tai syötä se tähän.</span>
									<?php endif; ?>
								</p>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_text_model">Vastausmalli (Teksti)</label></th>
							<td>
								<select id="gemini_text_model" name="<?php echo esc_attr( $opt_key ); ?>[text_model]">
									<?php foreach ( $text_models as $model_id => $model_label ) : ?>
										<option value="<?php echo esc_attr( $model_id ); ?>" <?php selected( $settings['text_model'], $model_id ); ?>>
											<?php echo esc_html( $model_label ); ?>
										</option>
									<?php endforeach; ?>
								</select>
							</td>
						</tr>
					</table>
				</div>

				<div class="gemini-card" style="margin-top:20px;">
					<h2>2. Fish Audio -puhesynteesi (TTS) & 3 valittavaa ääninäyttelijää</h2>
					<p class="description">
						Puhesynteesi käyttää <a href="https://fish.audio/" target="_blank" rel="noopener">Fish Audio API:a</a> (<code>https://api.fish.audio/v1/tts</code>).
						Määritä enintään <strong>3 eri puheääntä ja ääninäyttelijän nimeä</strong>, joista sivuston kävijä tai HR-rekrytoija voi valita mieleisensä suoraan front-end-widgetistä.
					</p>

					<table class="form-table" role="presentation">
						<tr>
							<th scope="row"><label for="fish_audio_api_key">Fish Audio API -avain</label></th>
							<td>
								<input type="password" id="fish_audio_api_key" name="<?php echo esc_attr( $opt_key ); ?>[fish_audio_api_key]" value="<?php echo esc_attr( $settings['fish_audio_api_key'] ); ?>" class="regular-text" autocomplete="off" placeholder="<?php echo $has_fish_key ? '••••••••••••••••••••••••••••••••' : 'Syötä Fish Audio API-avain'; ?>" />
								<p class="description">
									<?php if ( $has_fish_key ) : ?>
										<span class="text-success"><span class="dashicons dashicons-yes"></span> Aktiivinen Fish Audio -avain: <strong><?php echo esc_html( $fish_key_source ); ?></strong>.</span>
									<?php else : ?>
										<span class="text-warning"><span class="dashicons dashicons-warning"></span> Lisää <code>define('FISH_AUDIO_API_KEY', 'avain');</code> tiedostoon <code>wp-config.php</code> tai syötä avain tähän.</span>
									<?php endif; ?>
								</p>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="fish_audio_model">Fish Audio -malli</label></th>
							<td>
								<select id="fish_audio_model" name="<?php echo esc_attr( $opt_key ); ?>[fish_audio_model]">
									<?php foreach ( $fish_models as $m_id => $m_label ) : ?>
										<option value="<?php echo esc_attr( $m_id ); ?>" <?php selected( $settings['fish_audio_model'], $m_id ); ?>>
											<?php echo esc_html( $m_label ); ?>
										</option>
									<?php endforeach; ?>
								</select>
								<p class="description">Lähetetään HTTP <code>model</code> -otsakkeessa Fish Audiolle. <code>s3-pro</code> tukee suomea, englantia ja ruotsia erittäin luonnollisesti.</p>
							</td>
						</tr>
					</table>

					<h3 style="margin-top:16px;">Valittavat ääninäyttelijät (3 paikkaa — näkyvät front-endissä käyttäjälle)</h3>
					<table class="widefat striped" style="margin-top:10px; max-width:960px;">
						<thead>
							<tr>
								<th style="width:90px;">Oletus</th>
								<th style="width:280px;">Ääninäyttelijän nimi (Front-end)</th>
								<th>Fish Audio Reference ID (Voice Model ID)</th>
							</tr>
						</thead>
						<tbody>
							<?php foreach ( $fish_voices as $slot => $v ) : ?>
								<tr>
									<td>
										<label>
											<input type="radio" name="<?php echo esc_attr( $opt_key ); ?>[fish_audio_default_voice]" value="<?php echo esc_attr( $slot ); ?>" <?php checked( $settings['fish_audio_default_voice'], $slot ); ?> />
											<strong>Ääni <?php echo (int) $v['index']; ?></strong>
										</label>
									</td>
									<td>
										<input type="text"
											name="<?php echo esc_attr( $opt_key ); ?>[fish_voice_<?php echo (int) $v['index']; ?>_name]"
											value="<?php echo esc_attr( $settings[ 'fish_voice_' . $v['index'] . '_name' ] ?? '' ); ?>"
											class="regular-text"
											style="width:100%;"
											placeholder="esim. Matti, Laura, Mikko..." />
									</td>
									<td>
										<input type="text"
											name="<?php echo esc_attr( $opt_key ); ?>[fish_voice_<?php echo (int) $v['index']; ?>_id]"
											value="<?php echo esc_attr( $settings[ 'fish_voice_' . $v['index'] . '_id' ] ?? '' ); ?>"
											class="regular-text"
											style="width:100%; font-family:monospace;"
											placeholder="32-merkkinen Fish Audio reference_id (esim. 933563129e564b19a115bedd57b7406a)" />
									</td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
					<p class="description" style="margin-top:8px;">Löydät äänimallin <code>reference_id</code>-tunnisteen Fish Audion äänikirjastosta tai omasta kloonatusta äänestäsi osoitteesta <code>fish.audio</code>. Jos Reference ID jätetään tyhjäksi, käytetään Fish Audion oletusääntä.</p>

					<div class="gemini-card-footer" style="margin-top:16px;">
						<button type="button" class="button button-secondary" id="btn-test-api">
							<span class="dashicons dashicons-controls-volumeon"></span> Testaa Gemini API & Fish Audio TTS -yhteyttä
						</button>
						<span class="spinner" id="test-api-spinner"></span>
						<div id="test-api-result" class="gemini-test-result"></div>
					</div>
				</div>
			</div>

			<!-- TAB 2: PERSONA, POLYLANG & ULKOASU -->
			<div id="tab-persona" class="gemini-tab-content">
				<div class="gemini-card">
					<h2>Avustajan persoona ja Polylang-tuki (FI / EN / SV)</h2>
					<p class="description">
						<?php if ( $polylang_active ) : ?>
							<span class="text-success"><span class="dashicons dashicons-yes-alt"></span> <strong>Polylang aktiivinen!</strong> Lisäosan merkkijonot on rekisteröity Polylangin <em>Languages → Translations</em> -näkymään (ryhmä: <code>Gemini AI Avatar Assistant</code>), ja kieli (FI, EN, SV) tunnistetaan automaattisesti.</span>
						<?php else : ?>
							Polylang ei ole aktiivisena — lisäosa tukee silti FI/EN/SV-kielenvaihtoa suoraan chat-ikkunasta.
						<?php endif; ?>
					</p>

					<table class="form-table" role="presentation">
						<tr>
							<th scope="row"><label for="gemini_assistant_name">Avustajan nimi</label></th>
							<td>
								<input type="text" id="gemini_assistant_name" name="<?php echo esc_attr( $opt_key ); ?>[assistant_name]" value="<?php echo esc_attr( $settings['assistant_name'] ); ?>" class="regular-text" />
								<p class="description">Näytetään keskusteluikkunan otsikossa (oletus: "Matti Kiviharjun AI-avustaja").</p>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_default_language">Oletuskieli</label></th>
							<td>
								<select id="gemini_default_language" name="<?php echo esc_attr( $opt_key ); ?>[default_language]">
									<option value="fi" <?php selected( $settings['default_language'], 'fi' ); ?>>Suomi (FI)</option>
									<option value="en" <?php selected( $settings['default_language'], 'en' ); ?>>Englanti (EN)</option>
									<option value="sv" <?php selected( $settings['default_language'], 'sv' ); ?>>Ruotsi (SV)</option>
								</select>
								<p class="description">Avustaja mukautuu automaattisesti Polylang-kielivalintaan sekä salaisen CV-hakemuksen kieleen.</p>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_greeting_fi">Aloitustervehdys (suomi — FI)</label></th>
							<td>
								<textarea id="gemini_greeting_fi" name="<?php echo esc_attr( $opt_key ); ?>[greeting_fi]" rows="3" class="large-text"><?php echo esc_textarea( $settings['greeting_fi'] ); ?></textarea>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_greeting_en">Aloitustervehdys (englanti — EN)</label></th>
							<td>
								<textarea id="gemini_greeting_en" name="<?php echo esc_attr( $opt_key ); ?>[greeting_en]" rows="3" class="large-text"><?php echo esc_textarea( $settings['greeting_en'] ); ?></textarea>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_greeting_sv">Aloitustervehdys (ruotsi — SV)</label></th>
							<td>
								<textarea id="gemini_greeting_sv" name="<?php echo esc_attr( $opt_key ); ?>[greeting_sv]" rows="3" class="large-text"><?php echo esc_textarea( $settings['greeting_sv'] ?? '' ); ?></textarea>
							</td>
						</tr>
					</table>

					<h2>Avatarin ulkoasu ja profiilikuva</h2>
					<table class="form-table" role="presentation">
						<tr>
							<th scope="row"><label for="gemini_avatar_type">Avatarin visuaalinen tyyli</label></th>
							<td>
								<select id="gemini_avatar_type" name="<?php echo esc_attr( $opt_key ); ?>[avatar_type]">
									<option value="photo" <?php selected( $settings['avatar_type'], 'photo' ); ?>>Valokuva-avatar ääneen reagoivalla holografisella HUD-animaatiolla</option>
									<option value="svg" <?php selected( $settings['avatar_type'], 'svg' ); ?>>2D Tyylitelty vektorihahmo (räpyttelevät silmät ja liikkuva suu)</option>
								</select>
							</td>
						</tr>
						<tr>
							<th scope="row">Avatarin kuva</th>
							<td>
								<div class="gemini-avatar-preview-box">
									<div class="gemini-avatar-img-preview" id="avatar-img-preview">
										<?php if ( ! empty( $settings['avatar_image_url'] ) ) : ?>
											<img src="<?php echo esc_url( $settings['avatar_image_url'] ); ?>" alt="Avatar Preview" />
										<?php else : ?>
											<span class="dashicons dashicons-admin-users"></span>
										<?php endif; ?>
									</div>
									<div class="gemini-avatar-actions">
										<input type="hidden" id="gemini_avatar_image_url" name="<?php echo esc_attr( $opt_key ); ?>[avatar_image_url]" value="<?php echo esc_url( $settings['avatar_image_url'] ); ?>" />
										<input type="hidden" id="gemini_avatar_image_id" name="<?php echo esc_attr( $opt_key ); ?>[avatar_image_id]" value="<?php echo esc_attr( $settings['avatar_image_id'] ); ?>" />
										<button type="button" class="button button-secondary" id="btn-upload-avatar">
											<span class="dashicons dashicons-format-image"></span> Valitse kuva mediakirjastosta
										</button>
										<button type="button" class="button button-link-delete" id="btn-remove-avatar" <?php echo empty( $settings['avatar_image_url'] ) ? 'style="display:none;"' : ''; ?>>
											Poista kuva
										</button>
										<p class="description">Suositus: Neliönmuotoinen kuva (esim. 600x600 px).</p>
									</div>
								</div>
							</td>
						</tr>
					</table>
				</div>
			</div>

			<!-- TAB 3: TIETOPOHJA -->
			<div id="tab-knowledge" class="gemini-tab-content">
				<div class="gemini-card">
					<h2>Tietopohjan sisältövalinnat</h2>
					<p class="description">Julkisen sivuston avustaja vastaa näiden valittujen julkisten sisältöjen perusteella. Salaisen hash-linkin CV-sivuilla avustaja lukee lisäksi kyseisen hakemuksen työpaikkailmoituksen ja räätälöidyn CV-analyysin.</p>

					<table class="form-table" role="presentation">
						<tr>
							<th scope="row">Sisällytettävät sisältötyypit</th>
							<td>
								<fieldset>
									<?php foreach ( $all_post_types as $pt_slug => $pt_label ) : ?>
										<label style="display:block; margin-bottom:8px;">
											<input type="checkbox" name="<?php echo esc_attr( $opt_key ); ?>[included_post_types][]" value="<?php echo esc_attr( $pt_slug ); ?>" <?php checked( in_array( $pt_slug, $included_types, true ) ); ?> />
											<strong><?php echo esc_html( $pt_label ); ?></strong>
										</label>
									<?php endforeach; ?>
								</fieldset>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_approved_extra_knowledge">Ylläpitäjän hyväksymät lisätiedot</label></th>
							<td>
								<textarea id="gemini_approved_extra_knowledge" name="<?php echo esc_attr( $opt_key ); ?>[approved_extra_knowledge]" rows="6" class="large-text"><?php echo esc_textarea( $settings['approved_extra_knowledge'] ); ?></textarea>
							</td>
						</tr>
					</table>

					<div class="gemini-index-stats-box">
						<h3>Tietopohjan tila ja välimuisti</h3>
						<div class="gemini-stats-grid">
							<div class="stat-item">
								<span class="stat-number" id="stat-total-chunks"><?php echo esc_html( $index_stats['total_chunks'] ); ?></span>
								<span class="stat-label">Indeksoitua kohdetta</span>
							</div>
							<div class="stat-item">
								<span class="stat-text" id="stat-last-updated"><?php echo $index_stats['last_updated'] ? esc_html( $index_stats['last_updated'] ) : 'Ei indeksoitu'; ?></span>
								<span class="stat-label">Viimeksi päivitetty</span>
							</div>
						</div>

						<div class="gemini-card-footer" style="padding-left:0; padding-right:0;">
							<button type="button" class="button button-primary" id="btn-rebuild-index">
								<span class="dashicons dashicons-update"></span> Päivitä tietopohja ja tyhjennä välimuisti
							</button>
							<span class="spinner" id="rebuild-index-spinner"></span>
							<div id="rebuild-index-result" class="gemini-test-result"></div>
						</div>
					</div>
				</div>
			</div>

			<!-- TAB 4: KÄYTTÖRAJAT & TIETOSUOJA -->
			<div id="tab-limits" class="gemini-tab-content">
				<div class="gemini-card">
					<h2>Palvelinpuoliset käyttörajat ja turvallisuus</h2>
					<table class="form-table" role="presentation">
						<tr>
							<th scope="row"><label for="gemini_rate_limit_minute">Käyttöraja per minuutti (IP)</label></th>
							<td>
								<input type="number" id="gemini_rate_limit_minute" name="<?php echo esc_attr( $opt_key ); ?>[rate_limit_per_minute]" value="<?php echo esc_attr( $settings['rate_limit_per_minute'] ); ?>" min="1" max="60" class="small-text" /> viestiä / min
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_rate_limit_hour">Käyttöraja per tunti (IP)</label></th>
							<td>
								<input type="number" id="gemini_rate_limit_hour" name="<?php echo esc_attr( $opt_key ); ?>[rate_limit_per_hour]" value="<?php echo esc_attr( $settings['rate_limit_per_hour'] ); ?>" min="5" max="500" class="small-text" /> viestiä / tunti
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_max_input_chars">Kysymyksen enimmäispituus</label></th>
							<td>
								<input type="number" id="gemini_max_input_chars" name="<?php echo esc_attr( $opt_key ); ?>[max_input_chars]" value="<?php echo esc_attr( $settings['max_input_chars'] ); ?>" min="50" max="1200" class="small-text" /> merkkiä
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_max_answer_tokens">Vastauksen enimmäispituus (Tokenit)</label></th>
							<td>
								<input type="number" id="gemini_max_answer_tokens" name="<?php echo esc_attr( $opt_key ); ?>[max_answer_tokens]" value="<?php echo esc_attr( $settings['max_answer_tokens'] ); ?>" min="100" max="1000" class="small-text" /> tokenia
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_temperature">Luovuuskerroin (Temperature)</label></th>
							<td>
								<input type="number" step="0.1" id="gemini_temperature" name="<?php echo esc_attr( $opt_key ); ?>[temperature]" value="<?php echo esc_attr( $settings['temperature'] ); ?>" min="0" max="1" class="small-text" />
							</td>
						</tr>
					</table>

					<h2>Tietosuoja ja ilmoitukset kävijälle</h2>
					<table class="form-table" role="presentation">
						<tr>
							<th scope="row"><label for="gemini_privacy_notice">Tietosuojailmoituksen teksti</label></th>
							<td>
								<textarea id="gemini_privacy_notice" name="<?php echo esc_attr( $opt_key ); ?>[privacy_notice]" rows="3" class="large-text"><?php echo esc_textarea( $settings['privacy_notice'] ); ?></textarea>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="gemini_privacy_policy_url">Tietosuojaselosteen linkki (URL)</label></th>
							<td>
								<input type="url" id="gemini_privacy_policy_url" name="<?php echo esc_attr( $opt_key ); ?>[privacy_policy_url]" value="<?php echo esc_url( $settings['privacy_policy_url'] ); ?>" class="regular-text" />
							</td>
						</tr>
					</table>
				</div>
			</div>

			<!-- TAB 5: TOIMINNOT & HR-PUHEROBOTTI -->
			<div id="tab-features" class="gemini-tab-content">
				<div class="gemini-card">
					<h2>Toimintojen käyttöönotto</h2>
					<table class="form-table" role="presentation">
						<tr>
							<th scope="row">AI Avatar -widget sivustolla</th>
							<td>
								<label>
									<input type="checkbox" name="<?php echo esc_attr( $opt_key ); ?>[enable_widget]" value="1" <?php checked( $settings['enable_widget'], 1 ); ?> />
									<strong>Kytke AI-avatar ja keskusteluikkuna päälle sivuston julkisella puolella</strong>
								</label>
							</td>
						</tr>
						<tr>
							<th scope="row">Fish Audio -puhesynteesi (TTS)</th>
							<td>
								<label>
									<input type="checkbox" name="<?php echo esc_attr( $opt_key ); ?>[enable_speech]" value="1" <?php checked( $settings['enable_speech'], 1 ); ?> />
									<strong>Ota Fish Audio -puhesynteesi käyttöön</strong> (kävijä voi valita 3 ääninäyttelijästä ja kuunnella vastaukset)
								</label>
							</td>
						</tr>
						<tr>
							<th scope="row">Mikrofonisyöte (Ääniohjaus)</th>
							<td>
								<label>
									<input type="checkbox" name="<?php echo esc_attr( $opt_key ); ?>[enable_voice_input]" value="1" <?php checked( $settings['enable_voice_input'], 1 ); ?> />
									<strong>Salli puhesyöte mikrofonilla</strong> (FI / EN / SV)
								</label>
							</td>
						</tr>
						<tr>
							<th scope="row">Räätälöity työpaikkakohtainen HR-puherobotti</th>
							<td>
								<label>
									<input type="checkbox" name="<?php echo esc_attr( $opt_key ); ?>[enable_tailored_cv_bot]" value="1" <?php checked( $settings['enable_tailored_cv_bot'], 1 ); ?> />
									<strong>Aktivoi räätälöity työpaikkakohtainen puherobotti salaisen hash-linkin CV-sivuilla (<code>/ai-cv/{id}/{audience}/{token}</code>)</strong>
								</label>
								<p class="description">
									Analysoi automaattisesti <em>AI CV Tailor</em> -hakemuksen työpaikkailmoitustekstin, puhuttelee hakemuksen käsittelijää (HR / CTO / CEO / Team Lead / Recruiter), generoi valmiit HR-näkökulman kysymykset ja kertoo kaiken oleellisen CV:n omistajasta juuri kyseisen työpaikan näkökulmasta (FI / EN / SV).
								</p>
							</td>
						</tr>
					</table>
				</div>
			</div>

			<p class="submit">
				<?php submit_button( 'Tallenna asetukset', 'primary', 'submit', false ); ?>
			</p>
		</form>
	</div>
</div>
