<?php
/**
 * Holding-page template for logged-out visitors.
 *
 * This template intentionally reads only the shared under-construction
 * settings. It does not render the flagged page's stored title, excerpt,
 * content, or template hierarchy.
 *
 * @package rcmi-toolkit
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$rcmi_holding_settings = RCMI_Under_Construction::settings();
$rcmi_holding_url      = RCMI_Under_Construction::button_url();

ob_start();
?>
<main id="main" class="site-main" tabindex="-1">
	<section class="rcmi-holding">
		<div class="rcmi-holding__inner wrap -narrow">
			<h1><?php echo esc_html( $rcmi_holding_settings['heading'] ); ?></h1>
			<?php if ( '' !== trim( (string) $rcmi_holding_settings['message'] ) ) : ?>
				<p class="lede"><?php echo esc_html( $rcmi_holding_settings['message'] ); ?></p>
			<?php endif; ?>
			<?php if ( '' !== trim( (string) $rcmi_holding_settings['button_label'] ) && '' !== $rcmi_holding_url ) : ?>
				<p class="rcmi-holding__action">
					<a class="btn btn-primary" href="<?php echo esc_url( $rcmi_holding_url ); ?>"><?php echo esc_html( $rcmi_holding_settings['button_label'] ); ?></a>
				</p>
			<?php endif; ?>
		</div>
	</section>
</main>
<?php
$rcmi_holding_fragment = ob_get_clean();

if ( ! wp_is_block_theme() ) {
	get_header();
	echo '<a class="skip-link" href="#main">' . esc_html__( 'Skip to content', 'rcmi-toolkit' ) . '</a>';
	echo $rcmi_holding_fragment; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped when composed above.
	get_footer();
	return;
}

// Render template parts before wp_head() so block styles and assets they
// register are available in the document head. The captured markup itself is
// output in normal document order inside the body below.
$rcmi_holding_header = do_blocks( '<!-- wp:template-part {"slug":"header","tagName":"div"} /-->' );
$rcmi_holding_footer = do_blocks( '<!-- wp:template-part {"slug":"footer","tagName":"div"} /-->' );
?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<a class="skip-link" href="#main"><?php esc_html_e( 'Skip to content', 'rcmi-toolkit' ); ?></a>
<div class="wp-site-blocks">
	<?php echo $rcmi_holding_header; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered block markup. ?>
	<?php echo $rcmi_holding_fragment; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped when composed above. ?>
	<?php echo $rcmi_holding_footer; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered block markup. ?>
</div>
<?php wp_footer(); ?>
</body>
</html>
