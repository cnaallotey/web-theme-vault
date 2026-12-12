=== themejs ===
Contributors: themejs
Tags: holiday, seasonal, banner, christmas, theme
Requires at least: 6.3
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 0.1.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Adds the themejs script to your site, so the holiday themes you publish in themejs show up on every page.

== Description ==

themejs lets you design holiday themes for your site (falling snow, banners, popups, ornaments) and publish them from the themejs dashboard. This plugin adds the one script tag themejs needs to every front-end page of your WordPress site.

* Paste your site ID under Settings → themejs. That is all.
* The script loads async in the page head, so it does not hold up your page.
* Nothing is added to the admin area, the login page, feeds or the REST API.
* You change themes in the themejs dashboard. You do not need to touch WordPress again.

== Installation ==

1. Install and activate the plugin.
2. In themejs, open your site's page and find the Install card. Copy the site ID.
3. In WordPress, go to Settings → themejs, paste the site ID and save.
4. Publish a theme in themejs. It shows up on your site.

Developers can point the plugin at another host by adding `define( 'THEMEJS_SCRIPT_ORIGIN', 'https://cdn.example.com' );` to wp-config.php, or with the `themejs_script_origin` filter. Only https origins (or http://localhost and http://127.0.0.1 for local development) are accepted.

== Frequently Asked Questions ==

= Does it slow my site? =

No. The script loads async, so the page does not wait for it. It is small and served from a CDN. If the CDN cannot be reached, your site works as normal without the theme.

= Does it use cookies? =

No. themejs sets no cookies and collects no personal data about your visitors.

= What about WooCommerce checkout? =

Cart and checkout pages are skipped by default, so nothing gets in the way of a sale.

= Where do I find my site ID? =

On the Install card on your site's page in the themejs dashboard. It is the data-site value in the script tag shown there.

== External services ==

This plugin loads theme.js from the themejs delivery host (https://themejs-cdn.clientra.tech) on every front-end page of your site, once a site ID is saved. It is needed to show the themes you publish in themejs.

* When it loads: on every front-end page view, in the visitor's browser. The plugin itself makes no requests from your server.
* What is sent: the browser requests theme.js and your site's published theme config, identified by your site ID. No cookies and no personal data about visitors are sent.
* The script may send anonymous counts of banner views and clicks, and an occasional ping with only the site ID so the dashboard can show that the script is installed.

The service is provided by themejs. Privacy details: https://themejs.clientra.tech/help/privacy

Terms of service and privacy policy: https://themejs.clientra.tech/terms and https://themejs.clientra.tech/privacy (placeholder URLs, to be confirmed before publishing).

== Changelog ==

= 0.1.0 =
* First release: settings page for the site ID, and the themejs script on every front-end page.
