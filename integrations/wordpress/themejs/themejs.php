<?php
/**
 * Plugin Name:       themejs
 * Plugin URI:        https://themejs.clientra.tech/help/install
 * Description:       Adds the themejs script to every page of your site, so the holiday themes you publish in themejs show up.
 * Version:           0.1.0
 * Requires at least: 6.3
 * Requires PHP:      7.4
 * Author:            themejs
 * License:           GPLv2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       themejs
 *
 * @package themejs
 */

defined( 'ABSPATH' ) || exit;

define( 'THEMEJS_VERSION', '0.1.0' );
define( 'THEMEJS_OPTION', 'themejs_site_id' );

/*
 * Same rule as SITE_ID_PATTERN in packages/shared/src/site.ts. The D modifier
 * stops "$" from matching before a trailing newline, as it does in JavaScript.
 */
define( 'THEMEJS_SITE_ID_PATTERN', '/^[A-Za-z0-9_-]{8,64}$/D' );

/* Production hosts. Override them with THEMEJS_SCRIPT_ORIGIN / THEMEJS_APP_ORIGIN in wp-config.php. */
define( 'THEMEJS_DEFAULT_SCRIPT_ORIGIN', 'https://themejs-cdn.clientra.tech' );
define( 'THEMEJS_DEFAULT_APP_ORIGIN', 'https://themejs.clientra.tech' );

/* ------------------------------------------------------------------------
 * Pure helpers (no WordPress state). Covered by integrations/test/wordpress.test.ts.
 * --------------------------------------------------------------------- */

/**
 * Cleans a site ID.
 *
 * @param mixed $value Raw value.
 * @return string The trimmed site ID, or '' when it is not a valid site ID.
 */
function themejs_sanitize_site_id( $value ) {
	if ( ! is_string( $value ) ) {
		return '';
	}
	$value = trim( $value );
	return 1 === preg_match( THEMEJS_SITE_ID_PATTERN, $value ) ? $value : '';
}

/**
 * Checks an origin: https with a host and an optional port, or http on
 * localhost / 127.0.0.1 for local development. No path, query or user info.
 *
 * @param mixed $value Raw value.
 * @return string The origin without a trailing slash, or '' when it is not allowed.
 */
function themejs_valid_origin( $value ) {
	if ( ! is_string( $value ) ) {
		return '';
	}
	$value = trim( $value );
	$https = '#^https://[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?(?::[0-9]{1,5})?/?$#D';
	$local = '#^http://(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?/?$#D';
	if ( 1 !== preg_match( $https, $value ) && 1 !== preg_match( $local, $value ) ) {
		return '';
	}
	return rtrim( $value, '/' );
}

/**
 * The exact tag themejs needs on every page.
 *
 * @param string $site_id Site ID.
 * @param string $origin  Delivery origin, such as https://themejs-cdn.clientra.tech.
 * @return string The script tag, or '' when the site ID or origin is not valid.
 */
function themejs_script_tag( $site_id, $origin ) {
	$site_id = themejs_sanitize_site_id( $site_id );
	$origin  = themejs_valid_origin( $origin );
	if ( '' === $site_id || '' === $origin ) {
		return '';
	}
	return sprintf(
		'<script async src="%1$s" data-site="%2$s"></script>',
		esc_url( $origin . '/theme.js' ),
		esc_attr( $site_id )
	);
}

/**
 * Makes sure a tag printed by WordPress has data-site and async, and is a
 * classic script (theme.js reads document.currentScript).
 *
 * @param string $tag     Tag printed by WordPress.
 * @param string $site_id Site ID.
 * @return string The tag with the attributes themejs needs.
 */
function themejs_filter_tag( $tag, $site_id ) {
	$site_id = themejs_sanitize_site_id( $site_id );
	if ( '' === $site_id || ! is_string( $tag ) ) {
		return $tag;
	}
	$tag = preg_replace( '#\stype=(["\'])module\1#i', '', $tag );
	if ( ! preg_match( '#<script[^>]*\sasync[\s=>]#i', $tag ) ) {
		$tag = preg_replace( '#<script\b#i', '<script async', $tag, 1 );
	}
	if ( false === stripos( $tag, 'data-site=' ) ) {
		$tag = preg_replace( '#<script\b#i', '<script data-site="' . esc_attr( $site_id ) . '"', $tag, 1 );
	}
	return $tag;
}

/* ------------------------------------------------------------------------
 * Settings and origins.
 * --------------------------------------------------------------------- */

/**
 * The saved site ID, or '' when none (or an invalid one) is saved.
 *
 * @return string
 */
function themejs_get_site_id() {
	return themejs_sanitize_site_id( get_option( THEMEJS_OPTION, '' ) );
}

/**
 * Resolves an origin: the default, then a valid constant, then a valid filter result.
 *
 * @param string $constant Constant name.
 * @param string $filter   Filter name.
 * @param string $fallback Default origin.
 * @return string
 */
function themejs_resolve_origin( $constant, $filter, $fallback ) {
	$origin = $fallback;
	if ( defined( $constant ) ) {
		$from_constant = themejs_valid_origin( constant( $constant ) );
		if ( '' !== $from_constant ) {
			$origin = $from_constant;
		}
	}
	$filtered = themejs_valid_origin( apply_filters( $filter, $origin ) );
	return '' !== $filtered ? $filtered : $origin;
}

/**
 * Origin that serves theme.js.
 *
 * @return string
 */
function themejs_script_origin() {
	return themejs_resolve_origin( 'THEMEJS_SCRIPT_ORIGIN', 'themejs_script_origin', THEMEJS_DEFAULT_SCRIPT_ORIGIN );
}

/**
 * Origin of the themejs dashboard and help pages.
 *
 * @return string
 */
function themejs_app_origin() {
	return themejs_resolve_origin( 'THEMEJS_APP_ORIGIN', 'themejs_app_origin', THEMEJS_DEFAULT_APP_ORIGIN );
}

/**
 * Link to the install help article.
 *
 * @return string
 */
function themejs_help_url() {
	return themejs_app_origin() . '/help/install';
}

/* ------------------------------------------------------------------------
 * Front end.
 * --------------------------------------------------------------------- */

/**
 * Whether this request is a front-end page that should load theme.js.
 *
 * @return bool
 */
function themejs_should_load() {
	if ( '' === themejs_get_site_id() ) {
		return false;
	}
	if ( is_admin() || wp_doing_ajax() || wp_doing_cron() || wp_is_json_request() ) {
		return false;
	}
	if ( ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || ( defined( 'XMLRPC_REQUEST' ) && XMLRPC_REQUEST ) ) {
		return false;
	}
	if ( is_feed() || is_robots() || is_trackback() || is_embed() ) {
		return false;
	}
	if ( function_exists( 'is_login' ) && is_login() ) {
		return false;
	}
	/**
	 * Filters whether themejs adds its script to this page.
	 *
	 * @param bool $load True to add the script.
	 */
	return (bool) apply_filters( 'themejs_should_load', true );
}

/**
 * Queues theme.js in the head: async, no ?ver= (the CDN handles caching).
 */
function themejs_enqueue_script() {
	if ( ! themejs_should_load() ) {
		return;
	}
	wp_enqueue_script(
		'themejs',
		themejs_script_origin() . '/theme.js',
		array(),
		null, // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the CDN sets caching.
		array(
			'strategy'  => 'async',
			'in_footer' => false,
		)
	);
}
add_action( 'wp_enqueue_scripts', 'themejs_enqueue_script' );

/**
 * Adds data-site (and async, if WordPress left it out) to the themejs tag.
 *
 * @param string $tag    Script tag.
 * @param string $handle Script handle.
 * @return string
 */
function themejs_script_loader_tag( $tag, $handle ) {
	if ( 'themejs' !== $handle ) {
		return $tag;
	}
	return themejs_filter_tag( $tag, themejs_get_site_id() );
}
add_filter( 'script_loader_tag', 'themejs_script_loader_tag', 10, 2 );

/* ------------------------------------------------------------------------
 * Admin: Settings → themejs.
 * --------------------------------------------------------------------- */

/**
 * Sanitize callback for the themejs_site_id option.
 *
 * An empty value clears the setting (and stops the script). Anything else that
 * is not a site ID keeps the saved value and shows an error.
 *
 * @param mixed $value Submitted value.
 * @return string
 */
function themejs_sanitize_setting( $value ) {
	$raw   = is_string( $value ) ? trim( $value ) : '';
	$clean = themejs_sanitize_site_id( $raw );
	if ( '' !== $clean || '' === $raw ) {
		return $clean;
	}
	// WordPress can call this twice on the first save; show the error once.
	static $reported = false;
	if ( ! $reported ) {
		$reported = true;
		add_settings_error(
			THEMEJS_OPTION,
			'themejs_invalid_site_id',
			__( "That is not a themejs site ID. Copy it from the Install card on your site's page in themejs.", 'themejs' ),
			'error'
		);
	}
	return themejs_sanitize_site_id( get_option( THEMEJS_OPTION, '' ) );
}

/**
 * Registers the setting, section and field.
 */
function themejs_register_settings() {
	register_setting(
		'themejs',
		THEMEJS_OPTION,
		array(
			'type'              => 'string',
			'sanitize_callback' => 'themejs_sanitize_setting',
			'default'           => '',
			'show_in_rest'      => false,
		)
	);

	add_settings_section( 'themejs_main', __( 'Your site', 'themejs' ), 'themejs_render_section', 'themejs' );

	add_settings_field(
		THEMEJS_OPTION,
		__( 'Site ID', 'themejs' ),
		'themejs_render_site_id_field',
		'themejs',
		'themejs_main',
		array( 'label_for' => THEMEJS_OPTION )
	);
}
add_action( 'admin_init', 'themejs_register_settings' );

/**
 * Adds Settings → themejs.
 */
function themejs_add_settings_page() {
	add_options_page(
		__( 'themejs', 'themejs' ),
		__( 'themejs', 'themejs' ),
		'manage_options',
		'themejs',
		'themejs_render_settings_page'
	);
}
add_action( 'admin_menu', 'themejs_add_settings_page' );

/**
 * Text above the field.
 */
function themejs_render_section() {
	echo '<p>' . esc_html__( "Find your site ID on the Install card on your site's page in the themejs dashboard. It is the data-site value in the script tag shown there.", 'themejs' ) . '</p>';
}

/**
 * The site ID input.
 */
function themejs_render_site_id_field() {
	printf(
		'<input type="text" id="%1$s" name="%1$s" value="%2$s" class="regular-text code" maxlength="64" spellcheck="false" autocomplete="off" aria-describedby="themejs-site-id-description" />',
		esc_attr( THEMEJS_OPTION ),
		esc_attr( (string) get_option( THEMEJS_OPTION, '' ) )
	);
	echo '<p class="description" id="themejs-site-id-description">' . esc_html__( '8 to 64 letters, numbers, dashes or underscores. Leave it empty to stop adding the script.', 'themejs' ) . '</p>';
}

/**
 * The settings page.
 */
function themejs_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$site_id = themejs_get_site_id();
	$tag     = themejs_script_tag( $site_id, themejs_script_origin() );
	?>
	<div class="wrap">
		<h1><?php echo esc_html( get_admin_page_title() ); ?></h1>

		<form action="options.php" method="post">
			<?php
			settings_fields( 'themejs' );
			do_settings_sections( 'themejs' );
			submit_button( __( 'Save site ID', 'themejs' ) );
			?>
		</form>

		<h2><?php esc_html_e( 'Status', 'themejs' ); ?></h2>
		<?php if ( '' !== $tag ) : ?>
			<p><?php esc_html_e( 'The themejs script is being added to every page of your site.', 'themejs' ); ?></p>
			<p><code><?php echo esc_html( $tag ); ?></code></p>
			<p><?php esc_html_e( 'Publish a theme in themejs to see it on your site. Cart and checkout pages are skipped.', 'themejs' ); ?></p>
		<?php else : ?>
			<p><?php esc_html_e( 'The themejs script is not being added. Save your site ID to start.', 'themejs' ); ?></p>
		<?php endif; ?>

		<p>
			<a href="<?php echo esc_url( themejs_help_url() ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Help: install themejs', 'themejs' ); ?></a>
		</p>
	</div>
	<?php
}

/**
 * Adds a Settings link to the plugin's row on the Plugins screen.
 *
 * @param string[] $links Action links.
 * @return string[]
 */
function themejs_action_links( $links ) {
	$url      = admin_url( 'options-general.php?page=themejs' );
	$settings = '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Settings', 'themejs' ) . '</a>';
	array_unshift( $links, $settings );
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'themejs_action_links' );
