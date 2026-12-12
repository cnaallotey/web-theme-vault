# themejs WordPress plugin

The plugin in `themejs/` adds the themejs script tag to every front-end page of a WordPress site:

```html
<script async src="https://themejs-cdn.clientra.tech/theme.js" data-site="SITE_ID"></script>
```

The site owner pastes their site ID under Settings → themejs. The tag is queued with `wp_enqueue_script` (async, in the head, no `?ver=`), and a `script_loader_tag` filter adds `data-site`. Nothing is added to the admin area, the login page, feeds, REST or AJAX requests. The plugin makes no remote calls from PHP.

Files:

- `themejs/themejs.php`: the plugin (settings page, front-end script, Settings link on the Plugins screen).
- `themejs/uninstall.php`: deletes the `themejs_site_id` option when the plugin is deleted.
- `themejs/readme.txt`: the WordPress.org readme.

## Overrides (for local development)

In `wp-config.php`:

```php
define( 'THEMEJS_SCRIPT_ORIGIN', 'http://localhost:8787' ); // delivery worker
define( 'THEMEJS_APP_ORIGIN', 'http://localhost:5173' );    // dashboard, for the help link
```

Or use the `themejs_script_origin` / `themejs_app_origin` filters. Only https origins, or http on localhost / 127.0.0.1, with no path are accepted; anything else falls back to the production host. The `themejs_should_load` filter can turn the script off for a page.

## Build the zip

```sh
cd integrations/wordpress && zip -r themejs.zip themejs
```

Upload `themejs.zip` under Plugins → Add New → Upload Plugin.

## Test

From the repo root:

```sh
npx vitest run --project integrations
```

This lints every PHP file with `php -l`, runs the pure functions (site ID check, origin check, the exact tag) through PHP with small WordPress stubs, and checks the plugin header, readme.txt and uninstall.php. The PHP tests are skipped when `php` is not installed.

To try it in a real WordPress, copy `themejs/` into `wp-content/plugins/` of a local install (for example with Laravel Herd, wp-env or LocalWP), set `THEMEJS_SCRIPT_ORIGIN` to your local delivery worker, activate the plugin, save a site ID and view the page source.

## Publishing to WordPress.org

Not done yet. It needs a WordPress.org account (none has been created) to submit the zip, then a manual review by the plugins team. Before submitting: set the real `Contributors` username in `readme.txt`, confirm the terms and privacy URLs in the External services section (they are placeholders), and check `Tested up to` against the current WordPress release.
