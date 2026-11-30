<?php
/**
 * RCMI Under Construction — regression checks.
 *
 * Offline/isolated run (no WordPress bootstrap, no database, no network):
 *   php wp-cli.phar eval-file \
 *       wp-content/plugins/rcmi-toolkit/tests/check-under-construction.php \
 *       --skip-wordpress
 *
 * The normal wp-cli form bootstraps the configured site BEFORE this file can
 * run, so this runner deliberately refuses full-bootstrap execution and uses
 * the deterministic offline harness instead. The verified mode uses in-memory
 * post/meta/option persistence and does not touch real pages, options, users,
 * or any database. The bootstrap guard remains as a second line of defense if
 * someone invokes the file without --skip-wordpress.
 *
 * @package rcmi-toolkit
 */

if ( 'cli' !== PHP_SAPI ) {
	http_response_code( 404 );
	exit;
}

$GLOBALS['rcmi_uc_errors'] = array();

function rcmi_uc_check( $cond, $msg ) {
	if ( ! $cond ) {
		$GLOBALS['rcmi_uc_errors'][] = $msg;
	}
}

function rcmi_uc_private( $method, array $args = array() ) {
	$ref = new ReflectionMethod( 'RCMI_Under_Construction', $method );
	return $ref->invokeArgs( null, $args );
}

if ( function_exists( 'wp_get_environment_type' ) ) {
	fwrite( STDERR, "Run this fixture with PHP directly or WP-CLI --skip-wordpress.\n" );
	exit( 1 );
}

// WordPress-equivalent stub functions must only be defined in the offline
// process. The conditional block prevents compile-time redeclaration if this
// file is accidentally included after a real WordPress bootstrap.
if ( true ) {

// ---------------------------------------------------------------------------
// Offline WordPress-compatible harness: hooks, in-memory persistence, escaping.
// ---------------------------------------------------------------------------

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( dirname( dirname( dirname( dirname( __FILE__ ) ) ) ) ) . '/' );
}
define( 'RCMI_TOOLKIT_PATH', ABSPATH . 'wp-content/plugins/rcmi-toolkit/' );
define( 'RCMI_TOOLKIT_URL', 'http://example.test/wp-content/plugins/rcmi-toolkit/' );
define( 'RCMI_TOOLKIT_VERSION', 'test' );

$GLOBALS['rcmi_uc_hooks']    = array();
$GLOBALS['rcmi_uc_options']  = array();
$GLOBALS['rcmi_uc_meta']     = array();
$GLOBALS['rcmi_uc_posts']    = array();
$GLOBALS['rcmi_uc_enqueued'] = array();
$GLOBALS['rcmi_uc_state']    = array();

function rcmi_uc_reset_state() {
	$GLOBALS['rcmi_uc_options']  = array( 'page_for_posts' => 0 );
	$GLOBALS['rcmi_uc_meta']     = array();
	$GLOBALS['rcmi_uc_posts']    = array();
	$GLOBALS['rcmi_uc_enqueued'] = array();
	$GLOBALS['rcmi_uc_state']    = array(
		'logged_in'       => false,
		'is_page'         => false,
		'is_feed'         => false,
		'is_embed'        => false,
		'is_trackback'    => false,
		'is_front_page'   => false,
		'is_admin'        => false,
		'queried_id'      => 0,
		'block_theme'     => true,
		'can_edit'        => true,
		'can_manage'      => true,
		'is_revision'     => false,
		'is_autosave'     => false,
		'headers'         => array(),
	);
}

function rcmi_uc_hook_key( $callback ) {
	if ( is_string( $callback ) ) {
		return $callback;
	}
	if ( is_array( $callback ) ) {
		$target = is_object( $callback[0] ) ? get_class( $callback[0] ) : $callback[0];
		return $target . '::' . $callback[1];
	}
	if ( is_object( $callback ) ) {
		return 'object:' . spl_object_hash( $callback );
	}
	return (string) $callback;
}

function add_action( $hook, $callback, $priority = 10, $accepted_args = 1 ) {
	$GLOBALS['rcmi_uc_hooks'][ $hook ][ $priority ][ rcmi_uc_hook_key( $callback ) ] = array( $callback, $accepted_args );
	ksort( $GLOBALS['rcmi_uc_hooks'][ $hook ] );
	return true;
}
function add_filter( $hook, $callback, $priority = 10, $accepted_args = 1 ) {
	return add_action( $hook, $callback, $priority, $accepted_args );
}
function remove_action( $hook, $callback, $priority = 10 ) {
	$key = rcmi_uc_hook_key( $callback );
	if ( isset( $GLOBALS['rcmi_uc_hooks'][ $hook ][ $priority ][ $key ] ) ) {
		unset( $GLOBALS['rcmi_uc_hooks'][ $hook ][ $priority ][ $key ] );
		return true;
	}
	return false;
}
function remove_filter( $hook, $callback, $priority = 10 ) {
	return remove_action( $hook, $callback, $priority );
}
function do_action( $hook, ...$args ) {
	if ( empty( $GLOBALS['rcmi_uc_hooks'][ $hook ] ) ) {
		return;
	}
	foreach ( $GLOBALS['rcmi_uc_hooks'][ $hook ] as $callbacks ) {
		foreach ( $callbacks as $entry ) {
			call_user_func_array( $entry[0], array_slice( $args, 0, $entry[1] ) );
		}
	}
}
function apply_filters( $hook, $value, ...$args ) {
	if ( empty( $GLOBALS['rcmi_uc_hooks'][ $hook ] ) ) {
		return $value;
	}
	foreach ( $GLOBALS['rcmi_uc_hooks'][ $hook ] as $callbacks ) {
		foreach ( $callbacks as $entry ) {
			$value = call_user_func_array( $entry[0], array_slice( array_merge( array( $value ), $args ), 0, $entry[1] ) );
		}
	}
	return $value;
}
function has_action( $hook, $callback = false ) {
	if ( false === $callback ) {
		return ! empty( $GLOBALS['rcmi_uc_hooks'][ $hook ] );
	}
	$key = rcmi_uc_hook_key( $callback );
	foreach ( $GLOBALS['rcmi_uc_hooks'][ $hook ] ?? array() as $priority => $callbacks ) {
		if ( isset( $callbacks[ $key ] ) ) {
			return $priority;
		}
	}
	return false;
}

function __( $text, $domain = 'default' ) { return $text; }
function _e( $text, $domain = 'default' ) { echo $text; }
function esc_html__( $text, $domain = 'default' ) { return esc_html( $text ); }
function esc_html_e( $text, $domain = 'default' ) { echo esc_html( $text ); }
function esc_attr__( $text, $domain = 'default' ) { return esc_attr( $text ); }
function esc_html( $text ) { return htmlspecialchars( (string) $text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' ); }
function esc_attr( $text ) { return esc_html( $text ); }
function esc_textarea( $text ) { return esc_html( $text ); }
function esc_url( $url ) { return htmlspecialchars( (string) $url, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' ); }
function esc_url_raw( $url, $protocols = null ) {
	$url = trim( (string) $url );
	$url = preg_replace( '|[^a-z0-9-~+_.?#=!&;,/:%@$\|*\'()\[\]\\x80-\\xff]|i', '', $url );
	if ( '' === $url || preg_match( '/[\x00-\x20]/', $url ) || false !== stripos( $url, 'javascript:' ) ) {
		return '';
	}
	return $url;
}
function sanitize_text_field( $text ) {
	$text = trim( preg_replace( '/\s+/', ' ', wp_strip_all_tags( (string) $text ) ) );
	return $text;
}
function sanitize_textarea_field( $text ) {
	return trim( wp_strip_all_tags( (string) $text ) );
}
function sanitize_key( $key ) { return strtolower( preg_replace( '/[^a-zA-Z0-9_\-]/', '', (string) $key ) ); }
function wp_strip_all_tags( $text ) { return strip_tags( (string) $text ); }
function wp_unslash( $value ) { return is_string( $value ) ? stripslashes( $value ) : $value; }
function wp_parse_args( $args, $defaults = array() ) { return array_merge( $defaults, is_array( $args ) ? $args : array() ); }
function wp_parse_url( $url, $component = -1 ) {
	$parts = parse_url( (string) $url );
	if ( -1 === $component ) {
		return $parts;
	}
	$map = array( PHP_URL_SCHEME => 'scheme', PHP_URL_HOST => 'host', PHP_URL_PATH => 'path', PHP_URL_QUERY => 'query', PHP_URL_FRAGMENT => 'fragment' );
	$key = $map[ $component ] ?? null;
	return $key && isset( $parts[ $key ] ) ? $parts[ $key ] : null;
}
function untrailingslashit( $value ) { return rtrim( (string) $value, '/' ); }

function get_option( $option, $default = false ) { return array_key_exists( $option, $GLOBALS['rcmi_uc_options'] ) ? $GLOBALS['rcmi_uc_options'][ $option ] : $default; }
function update_option( $option, $value, $autoload = null ) { $GLOBALS['rcmi_uc_options'][ $option ] = $value; return true; }
function delete_option( $option ) { unset( $GLOBALS['rcmi_uc_options'][ $option ] ); return true; }
function get_post_meta( $post_id, $key, $single = false ) {
	$value = $GLOBALS['rcmi_uc_meta'][ $post_id ][ $key ] ?? '';
	return $single ? $value : ( '' === $value ? array() : array( $value ) );
}
function update_post_meta( $post_id, $key, $value ) { $GLOBALS['rcmi_uc_meta'][ $post_id ][ $key ] = $value; return true; }
function delete_post_meta( $post_id, $key ) { unset( $GLOBALS['rcmi_uc_meta'][ $post_id ][ $key ] ); return true; }
function get_post( $post = null, $output = 'OBJECT', $filter = 'raw' ) {
	if ( is_object( $post ) ) {
		return $post;
	}
	return $GLOBALS['rcmi_uc_posts'][ (int) $post ] ?? null;
}
function rcmi_uc_make_post( $id, $status = 'publish', $type = 'page', $content = 'SECRET_ORIGINAL_PAGE_TEXT' ) {
	$post = (object) array(
		'ID'           => $id,
		'post_type'    => $type,
		'post_status'  => $status,
		'post_content' => $content,
		'post_title'   => 'Fixture page ' . $id,
	);
	$GLOBALS['rcmi_uc_posts'][ $id ] = $post;
	return $post;
}

function is_user_logged_in() { return ! empty( $GLOBALS['rcmi_uc_state']['logged_in'] ); }
function is_page() { return ! empty( $GLOBALS['rcmi_uc_state']['is_page'] ); }
function is_feed() { return ! empty( $GLOBALS['rcmi_uc_state']['is_feed'] ); }
function is_embed() { return ! empty( $GLOBALS['rcmi_uc_state']['is_embed'] ); }
function is_trackback() { return ! empty( $GLOBALS['rcmi_uc_state']['is_trackback'] ); }
function is_front_page() { return ! empty( $GLOBALS['rcmi_uc_state']['is_front_page'] ); }
function is_admin() { return ! empty( $GLOBALS['rcmi_uc_state']['is_admin'] ); }
function get_queried_object_id() { return (int) ( $GLOBALS['rcmi_uc_state']['queried_id'] ?? 0 ); }
function current_user_can( $cap ) {
	if ( 'manage_options' === $cap ) {
		return ! empty( $GLOBALS['rcmi_uc_state']['can_manage'] );
	}
	return ! empty( $GLOBALS['rcmi_uc_state']['can_edit'] );
}
function wp_is_post_revision( $post_id ) { return ! empty( $GLOBALS['rcmi_uc_state']['is_revision'] ); }
function wp_is_post_autosave( $post_id ) { return ! empty( $GLOBALS['rcmi_uc_state']['is_autosave'] ); }
function wp_verify_nonce( $nonce, $action = -1 ) { return 'validnonce' === $nonce; }
function wp_nonce_field( $action, $name ) { echo '<input type="hidden" name="' . esc_attr( $name ) . '" value="validnonce" />'; }
function checked( $checked, $current = true, $echo = true ) {
	$result = $checked == $current ? ' checked="checked"' : '';
	if ( $echo ) { echo $result; }
	return $result;
}
function home_url( $path = '', $scheme = null ) { return 'http://example.test' . ( $path ? '/' . ltrim( $path, '/' ) : '' ); }
function admin_url( $path = '' ) { return 'http://example.test/wp-admin/' . ltrim( (string) $path, '/' ); }
function wp_die( $message = '', $title = '', $args = array() ) {
	throw new Exception( 'wp_die:' . $message, is_array( $args ) && isset( $args['response'] ) ? (int) $args['response'] : 500 );
}
function nocache_headers() { $GLOBALS['rcmi_uc_state']['headers']['nocache'] = true; }

function add_meta_box() { return true; }
function add_submenu_page() { return true; }
function register_setting( $group, $option, $args = array() ) { $GLOBALS['rcmi_uc_state']['registered_setting'] = array( $group, $option, $args ); return true; }
function add_settings_section() { return true; }
function add_settings_field() { return true; }
function settings_errors() { echo ''; }
function settings_fields() { echo ''; }
function do_settings_sections() { echo ''; }
function submit_button() { echo ''; }
function get_admin_page_title() { return 'Under Construction'; }
function wp_enqueue_style( $handle, $src, $deps = array(), $ver = false ) { $GLOBALS['rcmi_uc_enqueued'][ $handle ] = array( $src, $ver ); return true; }

function wp_is_block_theme() { return ! empty( $GLOBALS['rcmi_uc_state']['block_theme'] ); }
function do_blocks( $content ) {
	if ( false !== strpos( $content, '"slug":"header"' ) ) {
		return '<div class="wp-block-template-part">HEADERPART</div>';
	}
	return '<div class="wp-block-template-part">FOOTERPART</div>';
}
function language_attributes() { echo 'lang="en-US"'; }
function bloginfo( $show = '' ) { echo 'UTF-8'; }
function wp_head() { do_action( 'wp_head' ); }
function body_class( $class = '' ) { echo 'class="page rcmi-test-body"'; }
function wp_body_open() { echo '<!-- wp_body_open -->'; }
function wp_footer() { echo '<!-- wp_footer -->'; }
function get_header() { echo '<html><body>CLASSICHEADER'; }
function get_footer() { echo 'CLASSICFOOTER</body></html>'; }
function rcmi_seo_head() { echo '<meta name="x-secret" content="SEO_SECRET" />'; }

class WP_Error {
	public $code;
	public $message;
	public $data;
	public function __construct( $code = '', $message = '', $data = '' ) {
		$this->code = $code;
		$this->message = $message;
		$this->data = $data;
	}
	public function get_error_code() { return $this->code; }
	public function get_error_message() { return $this->message; }
	public function get_error_data() { return $this->data; }
}
function is_wp_error( $thing ) { return $thing instanceof WP_Error; }

class WP_REST_Request {
	private $method;
	private $route;
	private $id;
	public function __construct( $method = 'GET', $route = '', $id_override = null ) {
		$this->method = $method;
		$this->route = $route;
		if ( null !== $id_override ) {
			$this->id = $id_override;
		} elseif ( preg_match( '#/(\d+)$#', $route, $matches ) ) {
			$this->id = (int) $matches[1];
		} else {
			$this->id = null;
		}
	}
	public function get_method() { return $this->method; }
	public function get_route() { return $this->route; }
	public function get_param( $name ) { return 'id' === $name ? $this->id : null; }
}

class WP_Query {
	private $vars;
	private $is_search;
	public function __construct( $vars = array(), $is_search = true ) {
		$this->vars = $vars;
		$this->is_search = $is_search;
	}
	public function is_search() { return $this->is_search; }
	public function get( $key ) { return $this->vars[ $key ] ?? ''; }
	public function set( $key, $value ) { $this->vars[ $key ] = $value; }
}

require_once RCMI_TOOLKIT_PATH . 'includes/class-rcmi-under-construction.php';
rcmi_uc_reset_state();

// ---------------------------------------------------------------------------
// 1. Flag predicate matrix: published regular pages only.
// ---------------------------------------------------------------------------
$page = rcmi_uc_make_post( 201 );
rcmi_uc_check( false === RCMI_Under_Construction::is_enabled( 201 ), 'unflagged published page was enabled' );
update_post_meta( 201, RCMI_Under_Construction::META, '1' );
rcmi_uc_check( true === RCMI_Under_Construction::is_enabled( 201 ), 'flagged published page was not enabled' );
$draft = rcmi_uc_make_post( 202, 'draft' );
update_post_meta( 202, RCMI_Under_Construction::META, '1' );
rcmi_uc_check( false === RCMI_Under_Construction::is_enabled( 202 ), 'draft passthrough failed: draft was gated' );
$post_type = rcmi_uc_make_post( 203, 'publish', 'post' );
update_post_meta( 203, RCMI_Under_Construction::META, '1' );
rcmi_uc_check( false === RCMI_Under_Construction::is_enabled( 203 ), 'non-page post was enabled' );
update_option( 'page_for_posts', 201 );
rcmi_uc_check( false === RCMI_Under_Construction::is_enabled( 201 ), 'Posts page was enabled despite exclusion' );
update_option( 'page_for_posts', 0 );
rcmi_uc_check( true === RCMI_Under_Construction::is_enabled( $page ), 'post object input did not resolve predicate' );

// ---------------------------------------------------------------------------
// 2. Settings defaults, sanitization, escaping-oriented storage shape.
// ---------------------------------------------------------------------------
$defaults = RCMI_Under_Construction::defaults();
rcmi_uc_check( RCMI_Under_Construction::settings() === $defaults, 'default settings did not round-trip without an option' );
$clean = RCMI_Under_Construction::sanitize_settings( array(
	'heading'      => "  <b>Custom</b> heading\n",
	'message'      => "<em>Please</em> check back\nsoon",
	'button_label' => '<b>Go</b> home',
	'button_url'   => 'https://example.org/launch?a=1&b=2',
	'ignored'      => 'drop me',
) );
rcmi_uc_check( 'Custom heading' === $clean['heading'], 'heading not sanitized/trimmed as expected' );
rcmi_uc_check( "Please check back\nsoon" === $clean['message'], 'message did not preserve safe line break while stripping tags' );
rcmi_uc_check( 'Go home' === $clean['button_label'], 'button label tags not stripped' );
rcmi_uc_check( 'https://example.org/launch?a=1&b=2' === $clean['button_url'], 'valid absolute HTTPS URL rejected' );
rcmi_uc_check( ! array_key_exists( 'ignored', $clean ), 'unknown settings key was retained' );
rcmi_uc_check( $defaults['heading'] === RCMI_Under_Construction::sanitize_settings( array( 'heading' => '' ) )['heading'], 'blank heading did not fall back to default' );
rcmi_uc_check( '' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => 'javascript:alert(1)' ) )['button_url'], 'javascript URL was accepted' );
rcmi_uc_check( '' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => 'ftp://example.org/file' ) )['button_url'], 'FTP URL was accepted' );
rcmi_uc_check( '' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => '//evil.example/path' ) )['button_url'], 'protocol-relative URL was accepted' );
rcmi_uc_check( '' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => '\\/\\/evil.example/path' ) )['button_url'], 'malformed root-relative URL sanitized into a protocol-relative URL' );
rcmi_uc_check( '' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => 'example.org/path' ) )['button_url'], 'bare hostname was accepted or auto-prefixed' );
rcmi_uc_check( '' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => '/\\/example.org' ) )['button_url'], 'malformed slash-backslash URL was accepted' );
rcmi_uc_check( '' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => '/launch path' ) )['button_url'], 'URL containing whitespace was accepted' );
rcmi_uc_check( '/launch' === RCMI_Under_Construction::sanitize_settings( array( 'button_url' => '/launch' ) )['button_url'], 'root-relative URL rejected' );

// ---------------------------------------------------------------------------
// 3. Guest/signed-in holding predicate and template selection.
// ---------------------------------------------------------------------------
rcmi_uc_reset_state();
rcmi_uc_make_post( 301 );
update_post_meta( 301, RCMI_Under_Construction::META, '1' );
$GLOBALS['rcmi_uc_state']['queried_id'] = 301;
$GLOBALS['rcmi_uc_state']['is_page']    = true;
rcmi_uc_check( true === rcmi_uc_private( 'is_holding_request' ), 'guest flagged page was not a holding request' );
rcmi_uc_check( RCMI_TOOLKIT_PATH . 'templates/under-construction.php' === RCMI_Under_Construction::template_include( 'page.php' ), 'guest did not receive intended replacement template path' );
$GLOBALS['rcmi_uc_state']['logged_in'] = true;
rcmi_uc_check( false === rcmi_uc_private( 'is_holding_request' ), 'signed-in visitor was treated as a guest holding request' );
rcmi_uc_check( 'page.php' === RCMI_Under_Construction::template_include( 'page.php' ), 'signed-in visitor did not keep original template' );
$GLOBALS['rcmi_uc_state']['logged_in'] = false;
$GLOBALS['rcmi_uc_state']['is_page']   = false;
rcmi_uc_check( 'page.php' === RCMI_Under_Construction::template_include( 'page.php' ), 'non-page request did not keep original template' );

// ---------------------------------------------------------------------------
// 4. template_redirect caching/head behavior and feed 404 surface.
// ---------------------------------------------------------------------------
rcmi_uc_reset_state();
rcmi_uc_make_post( 302 );
update_post_meta( 302, RCMI_Under_Construction::META, '1' );
$GLOBALS['rcmi_uc_state']['queried_id'] = 302;
$GLOBALS['rcmi_uc_state']['is_page']    = true;
add_action( 'wp_head', 'rcmi_seo_head', 5 );
RCMI_Under_Construction::template_redirect();
rcmi_uc_check( defined( 'DONOTCACHEPAGE' ) && true === DONOTCACHEPAGE, 'DONOTCACHEPAGE was not defined for flagged page' );
rcmi_uc_check( ! empty( $GLOBALS['rcmi_uc_state']['headers']['nocache'] ), 'nocache_headers did not run for flagged page' );
rcmi_uc_check( false === has_action( 'wp_head', 'rcmi_seo_head' ), 'RCMI SEO head action was not removed for guest holding response' );
rcmi_uc_check( 99 === has_action( 'wp_robots', array( 'RCMI_Under_Construction', 'robots' ) ), 'robots filter was not added at priority 99' );
rcmi_uc_check( 99 === has_action( 'document_title_parts', array( 'RCMI_Under_Construction', 'title_parts' ) ), 'document title filter was not added at priority 99' );
rcmi_uc_check( false !== has_action( 'wp_head', array( 'RCMI_Under_Construction', 'description' ) ), 'description head action missing' );

rcmi_uc_reset_state();
rcmi_uc_make_post( 303 );
update_post_meta( 303, RCMI_Under_Construction::META, '1' );
$GLOBALS['rcmi_uc_state']['queried_id'] = 303;
$GLOBALS['rcmi_uc_state']['is_page']    = true; // Page feeds retain the page conditional in WP_Query.
$GLOBALS['rcmi_uc_state']['is_feed']    = true;
try {
	RCMI_Under_Construction::template_redirect();
	$feed_died = false;
} catch ( Exception $e ) {
	$feed_died = 0 === strpos( $e->getMessage(), 'wp_die:' ) && 404 === $e->getCode();
}
rcmi_uc_check( $feed_died, 'guest page feed did not receive translated wp_die 404' );

// ---------------------------------------------------------------------------
// 5. Query exclusion helper and public surfaces.
// ---------------------------------------------------------------------------
$existing = array( array( 'key' => 'existing', 'value' => 'yes' ) );
$excluded = RCMI_Under_Construction::exclude_holding_pages( array( 'meta_query' => $existing ) );
rcmi_uc_check( 'AND' === $excluded['meta_query']['relation'], 'existing meta_query was not wrapped in an AND relation' );
rcmi_uc_check( $existing === $excluded['meta_query'][0], 'existing meta_query was not preserved as first nested clause' );
rcmi_uc_check( RCMI_Under_Construction::META === $excluded['meta_query'][1]['key'] && 'NOT EXISTS' === $excluded['meta_query'][1]['compare'], 'NOT EXISTS meta exclusion missing' );
$empty_excluded = RCMI_Under_Construction::exclude_holding_pages( array() );
rcmi_uc_check( 1 === count( $empty_excluded['meta_query'] ) && 'NOT EXISTS' === $empty_excluded['meta_query'][0]['compare'], 'empty meta_query did not receive direct NOT EXISTS clause' );

rcmi_uc_reset_state();
rcmi_uc_make_post( 304 );
update_post_meta( 304, RCMI_Under_Construction::META, '1' );
$guest_args = RCMI_Under_Construction::rest_query( array(), new WP_REST_Request( 'GET', '/wp/v2/pages' ) );
rcmi_uc_check( isset( $guest_args['meta_query'][0]['compare'] ), 'guest REST page collection did not exclude flagged pages' );
$GLOBALS['rcmi_uc_state']['logged_in'] = true;
$auth_args = RCMI_Under_Construction::rest_query( array(), new WP_REST_Request( 'GET', '/wp/v2/pages' ) );
rcmi_uc_check( ! isset( $auth_args['meta_query'] ), 'authorized REST collection was unexpectedly altered' );
$GLOBALS['rcmi_uc_state']['logged_in'] = false;

$query = new WP_Query( array( 'meta_query' => $existing ), true );
RCMI_Under_Construction::filter_frontend_search( $query );
$got = $query->get( 'meta_query' );
rcmi_uc_check( is_array( $got ) && 'AND' === ( $got['relation'] ?? '' ), 'guest frontend search did not preserve/wrap existing meta_query' );
$non_search = new WP_Query( array(), false );
RCMI_Under_Construction::filter_frontend_search( $non_search );
rcmi_uc_check( '' === $non_search->get( 'meta_query' ), 'non-search frontend query was altered' );

$sitemap = RCMI_Under_Construction::sitemap_query_args( array(), 'page' );
rcmi_uc_check( isset( $sitemap['meta_query'][0]['compare'] ), 'page sitemap did not exclude flagged pages' );
$GLOBALS['rcmi_uc_state']['logged_in'] = true;
$sitemap_auth = RCMI_Under_Construction::sitemap_query_args( array(), 'page' );
rcmi_uc_check( isset( $sitemap_auth['meta_query'][0]['compare'] ), 'page sitemap exclusion changed for signed-in request despite public-document scope' );
$GLOBALS['rcmi_uc_state']['logged_in'] = false;
rcmi_uc_check( array() === RCMI_Under_Construction::sitemap_query_args( array(), 'post' ), 'non-page sitemap query was altered' );

// ---------------------------------------------------------------------------
// 6. REST direct reads and oEmbed.
// ---------------------------------------------------------------------------
$rest_error = RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'GET', '/wp/v2/pages/304' ) );
rcmi_uc_check( $rest_error instanceof WP_Error && 'rest_post_invalid_id' === $rest_error->get_error_code(), 'guest REST single flagged page did not return rest_post_invalid_id' );
rcmi_uc_check( is_array( $rest_error->get_error_data() ) && 404 === $rest_error->get_error_data()['status'], 'guest REST single flagged page status was not 404' );
$rest_head = RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'HEAD', '/wp/v2/pages/304' ) );
rcmi_uc_check( $rest_head instanceof WP_Error, 'guest REST HEAD flagged page was not hidden' );
rcmi_uc_check( null === RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'POST', '/wp/v2/pages/304' ) ), 'non-GET/HEAD REST request was intercepted' );
rcmi_uc_make_post( 305 );
rcmi_uc_check( $rest_error instanceof WP_Error && 'rest_post_invalid_id' === RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'GET', '/WP/V2/PAGES/304' ) )->get_error_code(), 'case-insensitive REST page route was not hidden' );
rcmi_uc_check( null === RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'GET', '/wp/v2/pages' ) ), 'REST collection route matched single-page guard' );
rcmi_uc_check( $rest_error instanceof WP_Error && 'rest_post_invalid_id' === RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'GET', '/wp/v2/pages/305', 304 ) )->get_error_code(), 'query id precedence did not hide flagged effective ID on ordinary URL ID' );
rcmi_uc_check( null === RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'GET', '/wp/v2/pages/304', 305 ) ), 'ordinary effective query ID was hidden because URL ID was flagged' );
$earlier = new WP_Error( 'earlier', 'Earlier error', array( 'status' => 403 ) );
rcmi_uc_check( $earlier === RCMI_Under_Construction::rest_single_page_response( $earlier, array(), new WP_REST_Request( 'GET', '/wp/v2/pages/304' ) ), 'earlier REST error/result was not preserved' );
$GLOBALS['rcmi_uc_state']['logged_in'] = true;
rcmi_uc_check( null === RCMI_Under_Construction::rest_single_page_response( null, array(), new WP_REST_Request( 'GET', '/wp/v2/pages/304' ) ), 'signed-in REST direct read was hidden' );
rcmi_uc_check( array( 'x' => 1 ) === RCMI_Under_Construction::oembed_response_data( array( 'x' => 1 ), get_post( 304 ) ), 'signed-in oEmbed data was suppressed' );
$GLOBALS['rcmi_uc_state']['logged_in'] = false;
rcmi_uc_check( false === RCMI_Under_Construction::oembed_response_data( array( 'x' => 1 ), get_post( 304 ) ), 'guest oEmbed data was not suppressed' );

// ---------------------------------------------------------------------------
// 7. Metabox save verification: nonce, capability, checked/unchecked behavior.
// ---------------------------------------------------------------------------
rcmi_uc_reset_state();
rcmi_uc_make_post( 401 );
$_POST = array(
	'rcmi_under_construction_nonce'   => 'validnonce',
	'rcmi_under_construction_enabled' => '1',
);
RCMI_Under_Construction::save_meta_box( 401, get_post( 401 ), true );
rcmi_uc_check( '1' === get_post_meta( 401, RCMI_Under_Construction::META, true ), 'verified checked save did not set flag' );
unset( $_POST['rcmi_under_construction_enabled'] );
RCMI_Under_Construction::save_meta_box( 401, get_post( 401 ), true );
rcmi_uc_check( '' === get_post_meta( 401, RCMI_Under_Construction::META, true ), 'verified unchecked save did not delete flag' );
$_POST = array( 'rcmi_under_construction_enabled' => '1' );
RCMI_Under_Construction::save_meta_box( 401, get_post( 401 ), true );
rcmi_uc_check( '' === get_post_meta( 401, RCMI_Under_Construction::META, true ), 'missing nonce changed flag' );
$_POST = array(
	'rcmi_under_construction_nonce'   => 'validnonce',
	'rcmi_under_construction_enabled' => '1',
);
$GLOBALS['rcmi_uc_state']['can_edit'] = false;
RCMI_Under_Construction::save_meta_box( 401, get_post( 401 ), true );
rcmi_uc_check( '' === get_post_meta( 401, RCMI_Under_Construction::META, true ), 'save without edit_post capability changed flag' );
$GLOBALS['rcmi_uc_state']['can_edit'] = true;
$GLOBALS['rcmi_uc_state']['is_revision'] = true;
RCMI_Under_Construction::save_meta_box( 401, get_post( 401 ), true );
rcmi_uc_check( '' === get_post_meta( 401, RCMI_Under_Construction::META, true ), 'revision save changed flag' );
$GLOBALS['rcmi_uc_state']['is_revision'] = false;
update_option( 'page_for_posts', 401 );
RCMI_Under_Construction::save_meta_box( 401, get_post( 401 ), true );
rcmi_uc_check( '' === get_post_meta( 401, RCMI_Under_Construction::META, true ), 'Posts page save path changed flag' );
$_POST = array();

// Posts-page reassignment clears only a valid flagged page.
update_option( 'page_for_posts', 0 );
update_post_meta( 401, RCMI_Under_Construction::META, '1' );
RCMI_Under_Construction::unflag_posts_page( 0, 401 );
rcmi_uc_check( '' === get_post_meta( 401, RCMI_Under_Construction::META, true ), 'newly assigned Posts page flag was not cleared' );
rcmi_uc_make_post( 402, 'publish', 'post' );
update_post_meta( 402, RCMI_Under_Construction::META, '1' );
RCMI_Under_Construction::unflag_posts_page( 0, 402 );
rcmi_uc_check( '1' === get_post_meta( 402, RCMI_Under_Construction::META, true ), 'invalid non-page Posts assignment was mutated' );

// Metabox UI text/settings registration stay in the specified WordPress shape.
rcmi_uc_reset_state();
rcmi_uc_make_post( 403 );
ob_start();
RCMI_Under_Construction::render_meta_box( get_post( 403 ) );
$metabox_html = ob_get_clean();
rcmi_uc_check( false !== strpos( $metabox_html, 'name="rcmi_under_construction_nonce"' ), 'metabox nonce field missing' );
rcmi_uc_check( false !== strpos( $metabox_html, 'name="rcmi_under_construction_enabled" value="1"' ), 'metabox checkbox name/value missing' );
rcmi_uc_check( false !== strpos( $metabox_html, 'Show a holding page to logged-out visitors' ), 'principal checkbox text missing' );
rcmi_uc_check( false !== strpos( $metabox_html, 'Signed-in users still see the real page. This takes effect once the page is published.' ), 'metabox help text missing' );
rcmi_uc_check( false !== strpos( $metabox_html, 'admin.php?page=rcmi-under-construction' ), 'admin settings link missing for manage_options user' );
$GLOBALS['rcmi_uc_state']['can_manage'] = false;
ob_start();
RCMI_Under_Construction::render_meta_box( get_post( 403 ) );
$metabox_nonadmin = ob_get_clean();
rcmi_uc_check( false === strpos( $metabox_nonadmin, 'admin.php?page=rcmi-under-construction' ), 'settings link exposed to non-admin editor' );
$GLOBALS['rcmi_uc_state']['can_manage'] = true;
update_option( 'page_for_posts', 403 );
ob_start();
RCMI_Under_Construction::render_meta_box( get_post( 403 ) );
$metabox_posts_page = ob_get_clean();
rcmi_uc_check( '' === $metabox_posts_page, 'Posts page metabox UI was not skipped' );
update_option( 'page_for_posts', 0 );

RCMI_Under_Construction::register_settings();
$registered = $GLOBALS['rcmi_uc_state']['registered_setting'] ?? array();
rcmi_uc_check( 'rcmi_under_construction' === ( $registered[0] ?? '' ) && RCMI_Under_Construction::OPTION === ( $registered[1] ?? '' ), 'Settings API group/option registration wrong' );
rcmi_uc_check( is_array( $registered[2] ?? null ) && 'array' === $registered[2]['type'] && array( 'RCMI_Under_Construction', 'sanitize_settings' ) === $registered[2]['sanitize_callback'], 'Settings API type/sanitize callback wrong' );

// ---------------------------------------------------------------------------
// 8. Head filters, CTA suppression, stylesheet, and rendered template.
// ---------------------------------------------------------------------------
rcmi_uc_reset_state();
rcmi_uc_make_post( 501 );
update_post_meta( 501, RCMI_Under_Construction::META, '1' );
$GLOBALS['rcmi_uc_state']['queried_id'] = 501;
$GLOBALS['rcmi_uc_state']['is_page']    = true;
update_option( RCMI_Under_Construction::OPTION, array(
	'heading'      => 'Launch <script>alert(1)</script> soon',
	'message'      => "A <b>private</b> note\nReturn shortly",
	'button_label' => 'Go <em>somewhere</em> else',
	'button_url'   => 'https://example.org/launch?a=1&b=2',
) );
RCMI_Under_Construction::template_redirect();
RCMI_Under_Construction::enqueue_assets();
rcmi_uc_check( isset( $GLOBALS['rcmi_uc_enqueued']['rcmi-under-construction'] ), 'holding stylesheet was not enqueued for guest' );
rcmi_uc_check( false !== strpos( $GLOBALS['rcmi_uc_enqueued']['rcmi-under-construction'][0], 'assets/css/under-construction.css' ), 'holding stylesheet URL wrong' );

$robots = RCMI_Under_Construction::robots( array( 'index' => true, 'follow' => true, 'max-image-preview' => 'large' ) );
rcmi_uc_check( ! isset( $robots['index'] ) && ! empty( $robots['noindex'] ), 'robots did not replace index with noindex' );
rcmi_uc_check( ! empty( $robots['follow'] ) && 'large' === $robots['max-image-preview'], 'robots did not preserve unrelated directives' );
$parts = RCMI_Under_Construction::title_parts( array( 'title' => 'Original SEO title', 'site' => 'RCMI' ) );
rcmi_uc_check( false !== strpos( $parts['title'], '<script>' ) && 'RCMI' === $parts['site'], 'title_parts did not override only the title part' );

ob_start();
include RCMI_TOOLKIT_PATH . 'templates/under-construction.php';
$html = ob_get_clean();
rcmi_uc_check( false === strpos( $html, 'SECRET_ORIGINAL_PAGE_TEXT' ), 'holding template leaked original page content' );
rcmi_uc_check( false === strpos( $html, 'SEO_SECRET' ), 'holding template included original RCMI SEO output' );
rcmi_uc_check( false === strpos( $html, '<script>alert(1)</script>' ), 'configured heading script rendered as markup' );
rcmi_uc_check( false !== strpos( $html, 'Launch &lt;script&gt;alert(1)&lt;/script&gt; soon' ), 'configured heading was not escaped' );
rcmi_uc_check( false !== strpos( $html, 'A &lt;b&gt;private&lt;/b&gt; note' ), 'configured message was not escaped' );
rcmi_uc_check( false !== strpos( $html, 'Go &lt;em&gt;somewhere&lt;/em&gt; else' ), 'button label was not escaped' );
rcmi_uc_check( false !== strpos( $html, 'https://example.org/launch?a=1&amp;b=2' ), 'button URL was not escaped with esc_url' );
rcmi_uc_check( false !== strpos( $html, '<main id="main" class="site-main" tabindex="-1">' ), 'required main fragment missing' );
rcmi_uc_check( false !== strpos( $html, 'class="btn btn-primary"' ), 'required CTA classes missing' );
rcmi_uc_check( false !== strpos( $html, 'class="skip-link" href="#main"' ), 'focusable skip link missing' );
rcmi_uc_check( false !== strpos( $html, 'HEADERPART' ) && false !== strpos( $html, 'FOOTERPART' ), 'block template parts missing' );
rcmi_uc_check( false !== strpos( $html, '<meta name="description" content="A &lt;b&gt;private&lt;/b&gt; note' ), 'escaped meta description missing' );

// Blank message/label hide those elements; blank URL resolves to home.
update_option( RCMI_Under_Construction::OPTION, array(
	'heading'      => '',
	'message'      => '',
	'button_label' => '',
	'button_url'   => '',
) );
ob_start();
include RCMI_TOOLKIT_PATH . 'templates/under-construction.php';
$html_blank = ob_get_clean();
rcmi_uc_check( false !== strpos( $html_blank, RCMI_Under_Construction::defaults()['heading'] ), 'blank stored heading did not render default heading' );
rcmi_uc_check( false === strpos( $html_blank, 'class="lede"' ), 'blank message did not hide lede' );
rcmi_uc_check( false === strpos( $html_blank, 'btn-primary' ), 'blank button label did not hide CTA' );

// Home resolution and static-front self-link suppression.
update_option( RCMI_Under_Construction::OPTION, array(
	'heading'      => 'Hold',
	'message'      => 'Wait',
	'button_label' => 'Home',
	'button_url'   => '',
) );
$GLOBALS['rcmi_uc_state']['is_front_page'] = false;
rcmi_uc_check( home_url( '/' ) === RCMI_Under_Construction::button_url(), 'blank button URL did not resolve to home_url(/)' );
$GLOBALS['rcmi_uc_state']['is_front_page'] = true;
rcmi_uc_check( '' === RCMI_Under_Construction::button_url(), 'static front home self-link CTA was not suppressed' );
update_option( RCMI_Under_Construction::OPTION, array(
	'heading'      => 'Hold',
	'message'      => 'Wait',
	'button_label' => 'Alternate',
	'button_url'   => '/alternate',
) );
rcmi_uc_check( '/alternate' === RCMI_Under_Construction::button_url(), 'explicit alternate root-relative URL was not preserved on static front' );

// Classic-theme branch shares the exact same main fragment.
$GLOBALS['rcmi_uc_state']['block_theme'] = false;
ob_start();
include RCMI_TOOLKIT_PATH . 'templates/under-construction.php';
$classic_html = ob_get_clean();
rcmi_uc_check( false !== strpos( $classic_html, '<main id="main" class="site-main" tabindex="-1">' ), 'classic fallback missing shared main fragment' );
rcmi_uc_check( false !== strpos( $classic_html, 'CLASSICHEADER' ) && false !== strpos( $classic_html, 'CLASSICFOOTER' ), 'classic fallback did not use get_header/get_footer' );
rcmi_uc_check( false !== strpos( $classic_html, 'class="skip-link" href="#main"' ), 'classic fallback missing focusable skip link' );

// Authenticated visitors never receive the stylesheet.
rcmi_uc_reset_state();
rcmi_uc_make_post( 502 );
update_post_meta( 502, RCMI_Under_Construction::META, '1' );
$GLOBALS['rcmi_uc_state']['queried_id'] = 502;
$GLOBALS['rcmi_uc_state']['is_page']    = true;
$GLOBALS['rcmi_uc_state']['logged_in']  = true;
RCMI_Under_Construction::enqueue_assets();
rcmi_uc_check( empty( $GLOBALS['rcmi_uc_enqueued'] ), 'holding stylesheet was enqueued for signed-in visitor' );

// ---------------------------------------------------------------------------
// Result.
// ---------------------------------------------------------------------------
$_POST = array();
if ( ! empty( $GLOBALS['rcmi_uc_errors'] ) ) {
	echo "FAIL (offline in-memory regression mode):\n - " . implode( "\n - ", $GLOBALS['rcmi_uc_errors'] ) . "\n";
	echo count( $GLOBALS['rcmi_uc_errors'] ) . " failure(s)\n";
	exit( 1 );
}
echo "PASS: under-construction offline in-memory regression checks (no database, no network, no real pages/options)\n";
}
