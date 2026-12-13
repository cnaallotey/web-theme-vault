import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

// Checks the WordPress plugin in integrations/wordpress/themejs. File checks
// always run; the checks that run PHP are skipped when php is not installed.

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "..", "..");
const pluginDir = join(root, "integrations", "wordpress", "themejs");
const mainFile = join(pluginDir, "themejs.php");

const hasPhp = (() => {
  try {
    return spawnSync("php", ["-v"], { encoding: "utf8" }).status === 0;
  } catch {
    return false;
  }
})();

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function phpFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return phpFiles(path);
    return name.endsWith(".php") ? [path] : [];
  });
}

function headerField(source: string, field: string): string | undefined {
  const match = new RegExp(`^\\s*\\*\\s*${field}:\\s*(.+?)\\s*$`, "m").exec(source);
  return match?.[1];
}

function readmeField(source: string, field: string): string | undefined {
  const match = new RegExp(`^${field}:\\s*(.+?)\\s*$`, "m").exec(source);
  return match?.[1];
}

// --- PHP harness ---------------------------------------------------------

const tmp = mkdtempSync(join(tmpdir(), "themejs-wp-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

// Minimal stand-ins for the WordPress functions themejs.php calls when it is
// loaded and from its pure helpers. Options live in $GLOBALS so tests can set them.
const harness = `<?php
define( 'ABSPATH', __DIR__ . '/' );
$input = json_decode( file_get_contents( 'php://stdin' ), true );
foreach ( $input['constants'] as $name => $value ) { define( $name, $value ); }
$GLOBALS['themejs_test_filters'] = $input['filters'];
$GLOBALS['themejs_test_options'] = $input['options'];
$GLOBALS['themejs_test_hooks'] = array();
function add_action( $hook, $cb, $priority = 10, $args = 1 ) { $GLOBALS['themejs_test_hooks'][] = $hook; return true; }
function add_filter( $hook, $cb, $priority = 10, $args = 1 ) { $GLOBALS['themejs_test_hooks'][] = $hook; return true; }
function apply_filters( $hook, $value ) {
  return array_key_exists( $hook, $GLOBALS['themejs_test_filters'] ) ? $GLOBALS['themejs_test_filters'][ $hook ] : $value;
}
function plugin_basename( $file ) { return 'themejs/' . basename( $file ); }
function get_option( $name, $default = false ) {
  return array_key_exists( $name, $GLOBALS['themejs_test_options'] ) ? $GLOBALS['themejs_test_options'][ $name ] : $default;
}
function __( $text, $domain = 'default' ) { return $text; }
function esc_html__( $text, $domain = 'default' ) { return htmlspecialchars( $text, ENT_QUOTES ); }
function esc_attr( $text ) { return htmlspecialchars( (string) $text, ENT_QUOTES ); }
function esc_html( $text ) { return htmlspecialchars( (string) $text, ENT_QUOTES ); }
function esc_url( $url ) { return htmlspecialchars( (string) $url, ENT_QUOTES ); }
$GLOBALS['themejs_test_errors'] = array();
function add_settings_error( $setting, $code, $message, $type = 'error' ) {
  $GLOBALS['themejs_test_errors'][] = array( $setting, $code, $message );
}
require ${JSON.stringify(mainFile)};
$out = array( 'hooks' => $GLOBALS['themejs_test_hooks'] );
foreach ( $input['calls'] as $call ) {
  $out['results'][] = call_user_func_array( $call[0], $call[1] );
}
$out['errors'] = $GLOBALS['themejs_test_errors'];
echo json_encode( $out );
`;
const harnessFile = join(tmp, "harness.php");
writeFileSync(harnessFile, harness);

type Call = [string, unknown[]];
interface RunInput {
  calls: Call[];
  constants?: Record<string, string>;
  filters?: Record<string, unknown>;
  options?: Record<string, unknown>;
}
interface RunOutput {
  hooks: string[];
  results: unknown[];
  errors: [string, string, string][];
}

function runPhp({ calls, constants = {}, filters = {}, options = {} }: RunInput): RunOutput {
  const input = JSON.stringify({ calls, constants, filters, options });
  const result = spawnSync("php", [harnessFile], { input, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`php failed (${result.status}): ${result.stderr}${result.stdout}`);
  }
  return JSON.parse(result.stdout) as RunOutput;
}

function call(fn: string, ...args: unknown[]): unknown {
  return runPhp({ calls: [[fn, args]] }).results[0];
}

const DEFAULT_ORIGIN = "https://themejs-cdn.clientra.tech";

// --- PHP tests -----------------------------------------------------------

describe("WordPress plugin: PHP", () => {
  it.skipIf(!hasPhp).each(phpFiles(pluginDir).map((f) => [relative(pluginDir, f), f]))(
    "php -l %s",
    (_name, file) => {
      const result = spawnSync("php", ["-l", file], { encoding: "utf8" });
      expect(result.status, result.stdout + result.stderr).toBe(0);
    },
  );

  it.skipIf(!hasPhp)("prints nothing when loaded outside WordPress", () => {
    for (const file of phpFiles(pluginDir)) {
      const result = spawnSync("php", [file], { encoding: "utf8" });
      expect(result.status).toBe(0);
      expect(result.stdout).toBe("");
    }
  });

  it.skipIf(!hasPhp)("loads with stubs and registers its hooks", () => {
    const { hooks } = runPhp({ calls: [] });
    expect(hooks).toEqual(
      expect.arrayContaining([
        "wp_enqueue_scripts",
        "script_loader_tag",
        "admin_init",
        "admin_menu",
        "plugin_action_links_themejs/themejs.php",
      ]),
    );
  });

  it.skipIf(!hasPhp)("accepts valid site IDs and trims them", () => {
    const valid = ["abcDEF12_-", "  abcDEF12_-  ", "12345678", "a".repeat(64), "\tsite-id_99\n"];
    const { results } = runPhp({ calls: valid.map((v) => ["themejs_sanitize_site_id", [v]]) });
    expect(results).toEqual(valid.map((v) => v.trim()));
  });

  it.skipIf(!hasPhp)("rejects invalid site IDs", () => {
    const invalid = [
      "short",
      "has space here",
      "<script>",
      '"><img src=x>',
      "a".repeat(65),
      "",
      "abcdefgh\nabc",
      "abcdéfgh",
    ];
    const { results } = runPhp({
      calls: [
        ...invalid.map((v): Call => ["themejs_sanitize_site_id", [v]]),
        ["themejs_sanitize_site_id", [null]],
        ["themejs_sanitize_site_id", [["abcDEF12"]]],
        ["themejs_sanitize_site_id", [12345678]],
      ],
    });
    expect(results).toEqual(Array(invalid.length + 3).fill(""));
  });

  it.skipIf(!hasPhp)("builds the exact script tag", () => {
    expect(call("themejs_script_tag", "abcDEF12_-", DEFAULT_ORIGIN)).toBe(
      '<script async src="https://themejs-cdn.clientra.tech/theme.js" data-site="abcDEF12_-"></script>',
    );
    expect(call("themejs_script_tag", "abcDEF12_-", "http://localhost:8787/")).toBe(
      '<script async src="http://localhost:8787/theme.js" data-site="abcDEF12_-"></script>',
    );
    expect(call("themejs_script_tag", '"><img src=x>', DEFAULT_ORIGIN)).toBe("");
    expect(call("themejs_script_tag", "abcDEF12_-", "javascript:alert(1)")).toBe("");
  });

  it.skipIf(!hasPhp)("validates origins", () => {
    const accepted = ["https://cdn.example.com", "http://localhost:8787", "http://127.0.0.1:8787", DEFAULT_ORIGIN];
    const rejected = [
      "http://evil.example",
      "javascript:alert(1)",
      "https://x.example/path",
      "",
      "https://user@x.example",
      "https://x.example?q=1",
      "//cdn.example.com",
      "http://localhost.evil.example",
    ];
    const { results } = runPhp({
      calls: [...accepted, ...rejected].map((v): Call => ["themejs_valid_origin", [v]]),
    });
    expect(results.slice(0, accepted.length)).toEqual(accepted);
    expect(results.slice(accepted.length)).toEqual(Array(rejected.length).fill(""));
  });

  it.skipIf(!hasPhp)("uses the default origin unless a valid override is set", () => {
    const origin = (input: Omit<RunInput, "calls">) =>
      runPhp({ ...input, calls: [["themejs_script_origin", []], ["themejs_help_url", []]] }).results;
    expect(origin({})).toEqual([DEFAULT_ORIGIN, "https://themejs.clientra.tech/help/install"]);
    expect(
      origin({ constants: { THEMEJS_SCRIPT_ORIGIN: "http://localhost:8787", THEMEJS_APP_ORIGIN: "http://localhost:5173" } }),
    ).toEqual(["http://localhost:8787", "http://localhost:5173/help/install"]);
    expect(
      origin({ constants: { THEMEJS_SCRIPT_ORIGIN: "http://evil.example", THEMEJS_APP_ORIGIN: "https://x.example/path" } }),
    ).toEqual([DEFAULT_ORIGIN, "https://themejs.clientra.tech/help/install"]);
    expect(origin({ filters: { themejs_script_origin: "https://cdn.example.com" } })[0]).toBe("https://cdn.example.com");
    expect(origin({ filters: { themejs_script_origin: "javascript:alert(1)" } })[0]).toBe(DEFAULT_ORIGIN);
  });

  it.skipIf(!hasPhp)("adds data-site and async to the tag WordPress prints", () => {
    const wp64 = `<script src="${DEFAULT_ORIGIN}/theme.js" id="themejs-js" async data-wp-strategy="async"></script>\n`;
    const noAsync = `<script type="module" src="${DEFAULT_ORIGIN}/theme.js" id="themejs-js"></script>\n`;
    const already = `<script async data-site="abcDEF12_-" src="${DEFAULT_ORIGIN}/theme.js"></script>`;
    const { results } = runPhp({
      calls: [
        ["themejs_filter_tag", [wp64, "abcDEF12_-"]],
        ["themejs_filter_tag", [noAsync, "abcDEF12_-"]],
        ["themejs_filter_tag", [already, "abcDEF12_-"]],
      ],
    });
    const [a, b, c] = results as string[];
    for (const tag of [a, b, c]) {
      expect(tag).toMatch(/<script[^>]*\sasync[\s>]/);
      expect(tag).toContain(`src="${DEFAULT_ORIGIN}/theme.js"`);
      expect(tag.match(/data-site="abcDEF12_-"/g)).toHaveLength(1);
      expect(tag).not.toMatch(/type=["']?module/);
    }
    expect(c).toBe(already);
  });

  it.skipIf(!hasPhp)("keeps the old site ID and reports an error for an invalid one", () => {
    const options = { themejs_site_id: "oldSite123" };
    const bad = runPhp({ options, calls: [["themejs_sanitize_setting", ['"><img src=x>']]] });
    expect(bad.results).toEqual(["oldSite123"]);
    expect(bad.errors).toHaveLength(1);
    expect(bad.errors[0][2]).toBe(
      "That is not a themejs site ID. Copy it from the Install card on your site's page in themejs.",
    );
    const good = runPhp({ options, calls: [["themejs_sanitize_setting", [" newSite456 "]]] });
    expect(good.results).toEqual(["newSite456"]);
    expect(good.errors).toEqual([]);
    const cleared = runPhp({ options, calls: [["themejs_sanitize_setting", ["  "]]] });
    expect(cleared.results).toEqual([""]);
    expect(cleared.errors).toEqual([]);
  });
});

// --- File checks ---------------------------------------------------------

describe("WordPress plugin: files", () => {
  const main = read(mainFile);
  const readme = read(join(pluginDir, "readme.txt"));
  const uninstall = read(join(pluginDir, "uninstall.php"));

  it("has the plugin header fields", () => {
    expect(headerField(main, "Plugin Name")).toBe("themejs");
    expect(headerField(main, "Description")).toBeTruthy();
    expect(headerField(main, "Version")).toBe("0.1.0");
    expect(headerField(main, "Requires at least")).toBe("6.3");
    expect(headerField(main, "Requires PHP")).toBe("7.4");
    expect(headerField(main, "License")).toBe("GPLv2 or later");
    expect(headerField(main, "Text Domain")).toBe("themejs");
  });

  it("has a WordPress.org readme that matches the header", () => {
    expect(readme.startsWith("=== themejs ===")).toBe(true);
    expect(readmeField(readme, "Stable tag")).toBe(headerField(main, "Version"));
    expect(readmeField(readme, "Requires at least")).toBe(headerField(main, "Requires at least"));
    expect(readmeField(readme, "Requires PHP")).toBe(headerField(main, "Requires PHP"));
    expect(readmeField(readme, "Tested up to")).toBe("6.7");
    expect(readmeField(readme, "Contributors")).toBeTruthy();
    expect(readmeField(readme, "Tags")).toBeTruthy();
    expect(readmeField(readme, "License")).toBe("GPLv2 or later");
    for (const section of [
      "Description",
      "Installation",
      "Frequently Asked Questions",
      "External services",
      "Changelog",
    ]) {
      expect(readme).toContain(`== ${section} ==`);
    }
    const external = readme.split("== External services ==")[1].split("\n== ")[0];
    expect(external).toContain("https://themejs-cdn.clientra.tech");
    expect(external).toContain("https://themejs.clientra.tech/help/privacy");
    expect(external).toMatch(/cookies/i);
    // The privacy policy and terms pages exist since Dec 13.
    expect(external).toContain("https://themejs.clientra.tech/privacy");
    expect(external).toContain("https://themejs.clientra.tech/terms");
    expect(readme).toContain(`= ${headerField(main, "Version")} =`);
  });

  it("uninstall.php has the WP_UNINSTALL_PLUGIN guard and deletes the option", () => {
    expect(uninstall).toMatch(/defined\(\s*'WP_UNINSTALL_PLUGIN'\s*\)\s*\|\|\s*exit;/);
    expect(uninstall).toContain("delete_option( 'themejs_site_id' )");
  });

  it("every PHP file starts with the ABSPATH or WP_UNINSTALL_PLUGIN guard", () => {
    for (const file of phpFiles(pluginDir)) {
      const code = read(file)
        .replace(/^<\?php/, "")
        .replace(/^(?:\s+|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*/, "");
      expect(code, relative(pluginDir, file)).toMatch(
        /^defined\(\s*'(ABSPATH|WP_UNINSTALL_PLUGIN)'\s*\)\s*\|\|\s*exit;/,
      );
    }
  });

  it("uses the same site ID pattern as packages/shared", () => {
    const shared = read(join(root, "packages", "shared", "src", "site.ts"));
    const sharedPattern = /const SITE_ID_PATTERN = \/(.+)\/;/.exec(shared)?.[1];
    const phpPattern = /define\(\s*'THEMEJS_SITE_ID_PATTERN',\s*'\/(.+)\/D?'\s*\);/.exec(main)?.[1];
    expect(sharedPattern).toBeTruthy();
    expect(phpPattern).toBe(sharedPattern);
  });

  it("never loads the script as a module and makes no remote calls from PHP", () => {
    for (const file of phpFiles(pluginDir)) {
      const source = read(file);
      expect(source).not.toMatch(/type=["']module/);
      expect(source).not.toMatch(/wp_remote_|file_get_contents|curl_/);
    }
    expect(main).toMatch(/'strategy'\s*=>\s*'async'/);
    expect(main).toMatch(/'in_footer'\s*=>\s*false/);
  });

  it("uses the themejs text domain for every translated string", () => {
    const calls = main.match(/\b(?:__|_e|esc_html__|esc_html_e|esc_attr__|esc_attr_e)\(\s*(?:"[^"]*"|'[^']*')\s*,\s*'([^']+)'/g) ?? [];
    expect(calls.length).toBeGreaterThan(5);
    for (const c of calls) expect(c).toMatch(/'themejs'$/);
  });
});
