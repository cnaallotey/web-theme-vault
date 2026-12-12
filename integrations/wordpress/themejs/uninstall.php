<?php
/**
 * Runs when the plugin is deleted from the Plugins screen: removes the saved site ID.
 *
 * @package themejs
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'themejs_site_id' );
