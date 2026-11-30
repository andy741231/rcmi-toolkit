<?php
/**
 * RCMI Under Construction — per-page holding page for logged-out visitors.
 *
 * A published Page may be flagged in its editor sidebar. Signed-in users
 * continue to see the real page; guests receive the shared holding message
 * at the same canonical URL. The flag is deliberately not exposed as public
 * REST meta and the original page content is not rendered into the holding
 * response.
 *
 * @package rcmi-toolkit
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( 'RCMI_Under_Construction' ) ) {

	class RCMI_Under_Construction {

		const META   = '_rcmi_under_construction';
		const OPTION = 'rcmi_under_construction_settings';

		/**
		 * Register hooks.
		 */
		public static function init() {
			add_action( 'add_meta_boxes_page', array( __CLASS__, 'add_meta_box' ) );
			add_action( 'save_post_page', array( __CLASS__, 'save_meta_box' ), 10, 3 );
			add_action( 'admin_menu', array( __CLASS__, 'admin_menu' ) );
			add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
			add_action( 'update_option_page_for_posts', array( __CLASS__, 'unflag_posts_page' ), 10, 2 );

			add_action( 'template_redirect', array( __CLASS__, 'template_redirect' ), 8 );
			add_filter( 'template_include', array( __CLASS__, 'template_include' ), 999 );
			add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_assets' ) );

			add_filter( 'rest_page_query', array( __CLASS__, 'rest_query' ), 10, 2 );
			add_filter( 'rest_post_search_query', array( __CLASS__, 'rest_query' ), 10, 2 );
			add_filter( 'wp_sitemaps_posts_query_args', array( __CLASS__, 'sitemap_query_args' ), 10, 2 );
			add_action( 'pre_get_posts', array( __CLASS__, 'filter_frontend_search' ) );
			add_filter( 'rest_request_before_callbacks', array( __CLASS__, 'rest_single_page_response' ), 10, 3 );
			add_filter( 'oembed_response_data', array( __CLASS__, 'oembed_response_data' ), 10, 2 );
		}

		/**
		 * Whether the holding page is enabled for a published regular Page.
		 *
		 * Drafts may carry the flag so editors can preconfigure them, but only
		 * published pages are gated. The Posts page is excluded because it does
		 * not use normal page rendering.
		 *
		 * @param int|WP_Post|null $post Post ID or object.
		 * @return bool
		 */
		public static function is_enabled( $post ) {
			$post = get_post( $post );
			return $post && 'page' === $post->post_type && 'publish' === $post->post_status
				&& (int) $post->ID !== (int) get_option( 'page_for_posts' )
				&& '1' === get_post_meta( $post->ID, self::META, true );
		}

		/**
		 * Whether this is a guest request for a flagged regular page.
		 *
		 * @return bool
		 */
		private static function is_holding_request() {
			return ! is_user_logged_in() && is_page() && self::is_enabled( get_queried_object_id() );
		}

		/**
		 * Shared settings, merged over defaults.
		 *
		 * @return array
		 */
		public static function settings() {
			$defaults = self::defaults();
			$stored   = get_option( self::OPTION, array() );
			if ( ! is_array( $stored ) ) {
				$stored = array();
			}
			$settings = wp_parse_args( $stored, $defaults );
			if ( '' === trim( (string) $settings['heading'] ) ) {
				$settings['heading'] = $defaults['heading'];
			}
			return $settings;
		}

		/**
		 * Default copy for the shared holding page.
		 *
		 * @return array
		 */
		public static function defaults() {
			return array(
				'heading'      => __( 'This page is currently under construction.', 'rcmi-toolkit' ),
				'message'      => __( 'We are working on this page. Please check back soon.', 'rcmi-toolkit' ),
				'button_label' => __( 'Back to home', 'rcmi-toolkit' ),
				'button_url'   => '',
			);
		}

		/**
		 * Sanitize the settings array. Unknown keys are dropped.
		 *
		 * Blank heading text falls back to the default. Blank message or label
		 * hides that element. Blank URL means the site homepage; valid values
		 * are absolute HTTP(S) URLs or root-relative paths.
		 *
		 * @param mixed $input Raw option input.
		 * @return array
		 */
		public static function sanitize_settings( $input ) {
			$defaults = self::defaults();
			$input    = is_array( $input ) ? $input : array();
			$clean    = array();

			$clean['heading'] = isset( $input['heading'] ) && is_string( $input['heading'] )
				? sanitize_text_field( $input['heading'] )
				: '';
			if ( '' === trim( $clean['heading'] ) ) {
				$clean['heading'] = $defaults['heading'];
			}

			$clean['message'] = isset( $input['message'] ) && is_string( $input['message'] )
				? sanitize_textarea_field( $input['message'] )
				: '';
			$clean['button_label'] = isset( $input['button_label'] ) && is_string( $input['button_label'] )
				? sanitize_text_field( $input['button_label'] )
				: '';
			$clean['button_url'] = isset( $input['button_url'] ) && is_string( $input['button_url'] )
				? self::sanitize_button_url( $input['button_url'] )
				: '';

			return $clean;
		}

		/**
		 * Accept only absolute HTTP(S) URLs and root-relative paths.
		 *
		 * @param string $url Raw URL.
		 * @return string Sanitized URL, or blank when invalid/unsafe.
		 */
		private static function sanitize_button_url( $url ) {
			$url = trim( $url );
			if ( ! preg_match( '#^(?:https?://|/(?!/))#i', $url ) ) {
				return '';
			}
			if ( preg_match( '/[\x00-\x20]/', $url ) ) {
				return '';
			}
			$url = esc_url_raw( $url, array( 'http', 'https' ) );
			if ( '' === $url ) {
				return '';
			}
			if ( preg_match( '#^/(?!/)#', $url ) ) {
				return $url;
			}
			$scheme = wp_parse_url( $url, PHP_URL_SCHEME );
			$host   = wp_parse_url( $url, PHP_URL_HOST );
			if ( in_array( strtolower( (string) $scheme ), array( 'http', 'https' ), true ) && ! empty( $host ) ) {
				return $url;
			}
			return '';
		}

		/**
		 * Resolve the CTA destination, hiding it when it would point a static
		 * front page back at the same site's home URL.
		 *
		 * @return string URL or empty string when the CTA should be suppressed.
		 */
		public static function button_url() {
			$settings = self::settings();
			$url      = trim( (string) $settings['button_url'] );
			if ( '' === $url ) {
				$url = home_url( '/' );
			}

			if ( is_front_page() && self::is_home_destination( $url ) ) {
				return '';
			}
			return $url;
		}

		/**
		 * Compare root-relative and absolute forms of the site home URL.
		 *
		 * @param string $url Candidate URL.
		 * @return bool
		 */
		private static function is_home_destination( $url ) {
			if ( preg_match( '#^/(?!/)#', $url ) ) {
				$home_path = wp_parse_url( home_url( '/' ), PHP_URL_PATH ) ?: '/';
				return untrailingslashit( $home_path ) === untrailingslashit( $url );
			}
			return untrailingslashit( (string) $url ) === untrailingslashit( home_url( '/' ) );
		}

		/**
		 * Add the page sidebar metabox.
		 */
		public static function add_meta_box( $post ) {
			if ( is_object( $post ) && isset( $post->ID ) && (int) $post->ID === (int) get_option( 'page_for_posts' ) ) {
				return;
			}
			add_meta_box(
				'rcmi-under-construction',
				__( 'Under construction', 'rcmi-toolkit' ),
				array( __CLASS__, 'render_meta_box' ),
				'page',
				'side',
				'default'
			);
		}

		/**
		 * Render the page sidebar controls. The Posts page is intentionally
		 * left without controls because it does not use page rendering.
		 *
		 * @param WP_Post $post Page object.
		 */
		public static function render_meta_box( $post ) {
			if ( (int) $post->ID === (int) get_option( 'page_for_posts' ) ) {
				return;
			}

			wp_nonce_field( 'rcmi_under_construction_page', 'rcmi_under_construction_nonce' );
			$enabled = '1' === get_post_meta( $post->ID, self::META, true );
			?>
			<p>
				<label for="rcmi_under_construction_enabled">
					<input type="checkbox" id="rcmi_under_construction_enabled" name="rcmi_under_construction_enabled" value="1" <?php checked( $enabled ); ?> />
					<?php esc_html_e( 'Show a holding page to logged-out visitors', 'rcmi-toolkit' ); ?>
				</label>
			</p>
			<p class="description">
				<?php esc_html_e( 'Signed-in users still see the real page. This takes effect once the page is published.', 'rcmi-toolkit' ); ?>
			</p>
			<?php if ( current_user_can( 'manage_options' ) ) : ?>
				<p>
					<a href="<?php echo esc_url( admin_url( 'admin.php?page=rcmi-under-construction' ) ); ?>">
						<?php esc_html_e( 'Edit the shared holding page message', 'rcmi-toolkit' ); ?>
					</a>
				</p>
			<?php endif; ?>
			<?php
		}

		/**
		 * Persist the per-page flag only for a verified, authorized save.
		 *
		 * A missing nonce means the save came from another page-editing flow
		 * and must leave the existing value untouched. Once verified, an
		 * unchecked box deletes the flag.
		 *
		 * @param int     $post_id Post ID.
		 * @param WP_Post $post    Post object.
		 * @param bool    $update  Whether this is an update.
		 */
		public static function save_meta_box( $post_id, $post, $update ) {
			$nonce = isset( $_POST['rcmi_under_construction_nonce'] ) && is_string( $_POST['rcmi_under_construction_nonce'] )
				? sanitize_text_field( wp_unslash( $_POST['rcmi_under_construction_nonce'] ) )
				: '';
			if ( '' === $nonce || ! wp_verify_nonce( $nonce, 'rcmi_under_construction_page' ) ) {
				return;
			}
			if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
				return;
			}
			if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
				return;
			}
			if ( ! current_user_can( 'edit_post', $post_id ) ) {
				return;
			}
			if ( (int) $post_id === (int) get_option( 'page_for_posts' ) ) {
				return;
			}

			if ( isset( $_POST['rcmi_under_construction_enabled'] ) && is_string( $_POST['rcmi_under_construction_enabled'] ) && '1' === sanitize_text_field( wp_unslash( $_POST['rcmi_under_construction_enabled'] ) ) ) {
				update_post_meta( $post_id, self::META, '1' );
			} else {
				delete_post_meta( $post_id, self::META );
			}
		}

		/**
		 * Register the shared settings screen under RCMI.
		 */
		public static function admin_menu() {
			add_submenu_page(
				'rcmi-toolkit',
				__( 'Under Construction', 'rcmi-toolkit' ),
				__( 'Under Construction', 'rcmi-toolkit' ),
				'manage_options',
				'rcmi-under-construction',
				array( __CLASS__, 'render_settings_page' )
			);
		}

		/**
		 * Register the settings API objects.
		 */
		public static function register_settings() {
			register_setting(
				'rcmi_under_construction',
				self::OPTION,
				array(
					'type'              => 'array',
					'sanitize_callback' => array( __CLASS__, 'sanitize_settings' ),
				)
			);

			add_settings_section(
				'rcmi_under_construction_message',
				__( 'Holding page message', 'rcmi-toolkit' ),
				array( __CLASS__, 'settings_section_intro' ),
				'rcmi-under-construction'
			);
			add_settings_field(
				'rcmi-under-construction-heading',
				__( 'Heading', 'rcmi-toolkit' ),
				array( __CLASS__, 'render_heading_field' ),
				'rcmi-under-construction',
				'rcmi_under_construction_message',
				array( 'label_for' => 'rcmi-under-construction-heading' )
			);
			add_settings_field(
				'rcmi-under-construction-message',
				__( 'Message', 'rcmi-toolkit' ),
				array( __CLASS__, 'render_message_field' ),
				'rcmi-under-construction',
				'rcmi_under_construction_message',
				array( 'label_for' => 'rcmi-under-construction-message' )
			);
			add_settings_field(
				'rcmi-under-construction-button-label',
				__( 'Button label', 'rcmi-toolkit' ),
				array( __CLASS__, 'render_button_label_field' ),
				'rcmi-under-construction',
				'rcmi_under_construction_message',
				array( 'label_for' => 'rcmi-under-construction-button-label' )
			);
			add_settings_field(
				'rcmi-under-construction-button-url',
				__( 'Button URL', 'rcmi-toolkit' ),
				array( __CLASS__, 'render_button_url_field' ),
				'rcmi-under-construction',
				'rcmi_under_construction_message',
				array( 'label_for' => 'rcmi-under-construction-button-url' )
			);
		}

		/**
		 * Settings section guidance.
		 */
		public static function settings_section_intro() {
			echo '<p>' . esc_html__( 'These words are shared by every page whose Under construction switch is enabled. Guests see this message at the page URL; signed-in users continue to see the real page.', 'rcmi-toolkit' ) . '</p>';
		}

		/**
		 * Render the heading input.
		 */
		public static function render_heading_field() {
			$settings = self::settings();
			printf(
				'<input type="text" class="regular-text" id="rcmi-under-construction-heading" aria-describedby="rcmi-under-construction-heading-description" name="%1$s[heading]" value="%2$s" />',
				esc_attr( self::OPTION ),
				esc_attr( $settings['heading'] )
			);
			echo '<p class="description" id="rcmi-under-construction-heading-description">' . esc_html__( 'Required. If left blank, the default heading is used.', 'rcmi-toolkit' ) . '</p>';
		}

		/**
		 * Render the message textarea.
		 */
		public static function render_message_field() {
			$settings = self::settings();
			printf(
				'<textarea class="large-text" rows="4" id="rcmi-under-construction-message" aria-describedby="rcmi-under-construction-message-description" name="%1$s[message]">%2$s</textarea>',
				esc_attr( self::OPTION ),
				esc_textarea( $settings['message'] )
			);
			echo '<p class="description" id="rcmi-under-construction-message-description">' . esc_html__( 'Optional explanatory text. Leave blank to hide the message. Formatting HTML is not supported.', 'rcmi-toolkit' ) . '</p>';
		}

		/**
		 * Render the button label input.
		 */
		public static function render_button_label_field() {
			$settings = self::settings();
			printf(
				'<input type="text" class="regular-text" id="rcmi-under-construction-button-label" aria-describedby="rcmi-under-construction-button-label-description" name="%1$s[button_label]" value="%2$s" />',
				esc_attr( self::OPTION ),
				esc_attr( $settings['button_label'] )
			);
			echo '<p class="description" id="rcmi-under-construction-button-label-description">' . esc_html__( 'Leave blank to hide the button.', 'rcmi-toolkit' ) . '</p>';
		}

		/**
		 * Render the button URL input.
		 */
		public static function render_button_url_field() {
			$settings = self::settings();
			printf(
				'<input type="text" class="regular-text" id="rcmi-under-construction-button-url" aria-describedby="rcmi-under-construction-button-url-description" name="%1$s[button_url]" value="%2$s" />',
				esc_attr( self::OPTION ),
				esc_attr( $settings['button_url'] )
			);
			echo '<p class="description" id="rcmi-under-construction-button-url-description">' . esc_html__( 'Leave blank to link to the site homepage. Only absolute HTTP(S) URLs and root-relative paths are saved; anything else becomes blank.', 'rcmi-toolkit' ) . '</p>';
		}

		/**
		 * Render the shared settings screen.
		 */
		public static function render_settings_page() {
			if ( ! current_user_can( 'manage_options' ) ) {
				wp_die( esc_html__( 'Insufficient permissions.', 'rcmi-toolkit' ) );
			}
			?>
			<div class="wrap">
				<h1><?php echo esc_html( get_admin_page_title() ); ?></h1>
				<?php settings_errors(); ?>
				<form method="post" action="options.php">
					<?php
					settings_fields( 'rcmi_under_construction' );
					do_settings_sections( 'rcmi-under-construction' );
					submit_button();
					?>
				</form>
			</div>
			<?php
		}

		/**
		 * Replace guest rendering for flagged pages and disable caching for all
		 * visitors while a page is flagged. Feed, embed, and trackback surfaces
		 * do not receive the holding HTML; guests receive a 404 instead.
		 */
		public static function template_redirect() {
			if ( ! is_page() || ! self::is_enabled( get_queried_object_id() ) ) {
				return;
			}

			if ( ! defined( 'DONOTCACHEPAGE' ) ) {
				define( 'DONOTCACHEPAGE', true );
			}
			nocache_headers();

			if ( ! is_user_logged_in() && ( is_feed() || is_embed() || is_trackback() ) ) {
				wp_die(
					esc_html__( 'Not found.', 'rcmi-toolkit' ),
					esc_html__( 'Not found.', 'rcmi-toolkit' ),
					array( 'response' => 404 )
				);
				return;
			}

			if ( ! self::is_holding_request() ) {
				return;
			}

			add_filter( 'wp_robots', array( __CLASS__, 'robots' ), 99 );
			add_filter( 'document_title_parts', array( __CLASS__, 'title_parts' ), 99 );
			remove_action( 'wp_head', 'rcmi_seo_head', 5 );
			remove_action( 'wp_head', 'wp_oembed_add_discovery_links', 4 );
			remove_action( 'wp_head', 'wp_oembed_add_discovery_links', 10 );
			add_action( 'wp_head', array( __CLASS__, 'description' ) );
		}

		/**
		 * Select the standalone holding template for guests only.
		 *
		 * @param string $template Template chosen by WordPress.
		 * @return string
		 */
		public static function template_include( $template ) {
			if ( self::is_holding_request() ) {
				return RCMI_TOOLKIT_PATH . 'templates/under-construction.php';
			}
			return $template;
		}

		/**
		 * Load the narrowly scoped holding-page stylesheet only for guests on a
		 * flagged page.
		 */
		public static function enqueue_assets() {
			if ( ! self::is_holding_request() ) {
				return;
			}
			$path = RCMI_TOOLKIT_PATH . 'assets/css/under-construction.css';
			wp_enqueue_style(
				'rcmi-under-construction',
				RCMI_TOOLKIT_URL . 'assets/css/under-construction.css',
				array(),
				file_exists( $path ) ? filemtime( $path ) : RCMI_TOOLKIT_VERSION
			);
		}

		/**
		 * Remove indexing permission while preserving all other robot directives.
		 *
		 * @param array $robots Robots directives.
		 * @return array
		 */
		public static function robots( $robots ) {
			unset( $robots['index'] );
			$robots['noindex'] = true;
			return $robots;
		}

		/**
		 * Override only the document title text, preserving site/title suffixes.
		 *
		 * @param array $parts Document title parts.
		 * @return array
		 */
		public static function title_parts( $parts ) {
			$parts['title'] = self::settings()['heading'];
			return $parts;
		}

		/**
		 * Emit the shared holding message as the meta description.
		 */
		public static function description() {
			$message = trim( (string) self::settings()['message'] );
			if ( '' === $message ) {
				return;
			}
			echo '<meta name="description" content="' . esc_attr( $message ) . '" />' . "\n";
		}

		/**
		 * Exclude flagged pages while preserving an existing meta query.
		 *
		 * @param array $args WP_Query-style arguments.
		 * @return array
		 */
		public static function exclude_holding_pages( $args ) {
			$excluded = array( 'key' => self::META, 'compare' => 'NOT EXISTS' );
			$args['meta_query'] = empty( $args['meta_query'] ) ? array( $excluded ) : array( 'relation' => 'AND', $args['meta_query'], $excluded );
			return $args;
		}

		/**
		 * Exclude flagged pages from REST page collections/search for guests.
		 *
		 * @param array           $args    REST query arguments.
		 * @param WP_REST_Request $request Request object.
		 * @return array
		 */
		public static function rest_query( $args, $request ) {
			if ( is_user_logged_in() ) {
				return $args;
			}
			return self::exclude_holding_pages( $args );
		}

		/**
		 * Exclude flagged pages from public XML sitemaps regardless of the
		 * requester's current authentication state; sitemaps are public documents.
		 *
		 * @param array  $args      Sitemap query arguments.
		 * @param string $post_type Post type.
		 * @return array
		 */
		public static function sitemap_query_args( $args, $post_type ) {
			if ( 'page' !== $post_type ) {
				return $args;
			}
			return self::exclude_holding_pages( $args );
		}

		/**
		 * Exclude flagged pages from guest-facing front-end searches, including
		 * secondary WP_Query instances created by search blocks.
		 *
		 * @param WP_Query $query Query object.
		 */
		public static function filter_frontend_search( $query ) {
			if ( is_admin() || is_user_logged_in() || ! $query->is_search() ) {
				return;
			}
			$args = array( 'meta_query' => $query->get( 'meta_query' ) );
			$args = self::exclude_holding_pages( $args );
			$query->set( 'meta_query', $args['meta_query'] );
		}

		/**
		 * Hide a flagged single page from unauthenticated REST reads while
		 * preserving a response or error already produced upstream.
		 *
		 * @param WP_REST_Response|WP_Error|null $response Current response.
		 * @param array                          $handler  Route handler.
		 * @param WP_REST_Request                $request  Request object.
		 * @return WP_REST_Response|WP_Error|null
		 */
		public static function rest_single_page_response( $response, $handler, $request ) {
			if ( null !== $response || is_user_logged_in() ) {
				return $response;
			}
			$method = strtoupper( (string) $request->get_method() );
			if ( ! in_array( $method, array( 'GET', 'HEAD' ), true ) ) {
				return $response;
			}
			if ( ! preg_match( '#^/wp/v2/pages/\d+$#i', $request->get_route() ) ) {
				return $response;
			}
			$page_id = (int) $request->get_param( 'id' );
			if ( $page_id > 0 && self::is_enabled( $page_id ) ) {
				return new WP_Error(
					'rest_post_invalid_id',
					__( 'Invalid post ID.', 'rcmi-toolkit' ),
					array( 'status' => 404 )
				);
			}
			return $response;
		}

		/**
		 * Suppress oEmbed response data for guests on enabled pages.
		 *
		 * @param array   $data Response data.
		 * @param WP_Post $post Post object.
		 * @return array|false
		 */
		public static function oembed_response_data( $data, $post ) {
			if ( ! is_user_logged_in() && self::is_enabled( $post ) ) {
				return false;
			}
			return $data;
		}

		/**
		 * If a flagged page is later assigned as the Posts page, clear the flag.
		 * The Posts page uses the posts archive renderer, so retaining hidden
		 * metadata there would be inconsistent and confusing.
		 *
		 * @param mixed $old_value Previous page_for_posts value.
		 * @param mixed $value     New page_for_posts value.
		 */
		public static function unflag_posts_page( $old_value, $value ) {
			$post_id = (int) $value;
			if ( $post_id <= 0 ) {
				return;
			}
			$post = get_post( $post_id );
			if ( $post && 'page' === $post->post_type && '1' === get_post_meta( $post_id, self::META, true ) ) {
				delete_post_meta( $post_id, self::META );
			}
		}
	}
}

RCMI_Under_Construction::init();
