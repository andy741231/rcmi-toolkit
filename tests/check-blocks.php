<?php
/**
 * RCMI Toolkit blocks — WP-CLI regression checks for rcmi/table and
 * rcmi/directory render callbacks.
 *
 * Run from the project root:
 *   php wp-cli.phar eval-file wp-content/plugins/rcmi-toolkit/tests/check-blocks.php
 *
 * Read-only: exercises render_block() with synthetic attributes.
 *
 * @package rcmi-toolkit
 */

// NOTE: wp eval-file evals this file inside a method scope, so a plain
// `$rcmi_errors` is a function-local — use $GLOBALS so rcmi_check() and
// the summary share the same store.
$GLOBALS['rcmi_errors'] = array();

/**
 * Record a check result.
 *
 * @param bool   $cond Condition that must hold.
 * @param string $msg  Failure description.
 */
function rcmi_check( $cond, $msg ) {
	if ( ! $cond ) {
		$GLOBALS['rcmi_errors'][] = $msg;
	}
}

/**
 * Render a block via the registry's render_callback.
 *
 * @param string $name  Block name.
 * @param array  $attrs Attributes.
 * @return string
 */
function rcmi_render( $name, $attrs ) {
	return render_block( array(
		'blockName'    => $name,
		'attrs'        => $attrs,
		'innerBlocks'  => array(),
		'innerContent' => array(),
	) );
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

rcmi_check( WP_Block_Type_Registry::get_instance()->is_registered( 'rcmi/table' ), 'rcmi/table is not registered' );
rcmi_check( WP_Block_Type_Registry::get_instance()->is_registered( 'rcmi/section' ), 'rcmi/section is not registered' );
rcmi_check( WP_Block_Type_Registry::get_instance()->is_registered( 'rcmi/directory' ), 'rcmi/directory is not registered' );
rcmi_check( WP_Block_Type_Registry::get_instance()->is_registered( 'rcmi/directory-person' ), 'rcmi/directory-person is not registered' );

// ---------------------------------------------------------------------------
// rcmi/section — background modes
// ---------------------------------------------------------------------------

$sec_alt = rcmi_render( 'rcmi/section', array( 'bg' => 'alt' ) );
rcmi_check( false !== strpos( $sec_alt, 'rcmi-section bg-alt' ), 'section: bg-alt class missing' );
rcmi_check( false === strpos( $sec_alt, 'style=' ), 'section: preset bg should not emit inline style' );

$sec_red = rcmi_render( 'rcmi/section', array( 'bg' => 'primary' ) );
rcmi_check( false !== strpos( $sec_red, 'bg-primary' ), 'section: bg-primary class missing' );

$sec_custom = rcmi_render( 'rcmi/section', array( 'bg' => 'custom', 'bgCustom' => '#005950' ) );
rcmi_check( false !== strpos( $sec_custom, 'background-color:#005950' ), 'section: custom bg style missing' );
rcmi_check( false === strpos( $sec_custom, 'bg-alt' ) && false === strpos( $sec_custom, 'bg-primary' ) && false === strpos( $sec_custom, 'bg-custom' ), 'section: custom mode should not emit a preset class' );

$sec_empty = rcmi_render( 'rcmi/section', array( 'bg' => 'custom' ) );
rcmi_check( false === strpos( $sec_empty, 'background-color' ), 'section: empty bgCustom should render as none' );

$sec_bad = rcmi_render( 'rcmi/section', array( 'bg' => 'custom', 'bgCustom' => 'bogus' ) );
rcmi_check( false === strpos( $sec_bad, 'background-color' ), 'section: invalid custom color should be dropped' );

$sec_bogus = rcmi_render( 'rcmi/section', array( 'bg' => 'bogus' ) );
rcmi_check( false === strpos( $sec_bogus, 'bg-bogus' ), 'section: unknown bg value should render as none' );

// ---------------------------------------------------------------------------
// rcmi/table — basic render
// ---------------------------------------------------------------------------

$cell  = function ( $content = '' ) { return array( 'content' => $content ); };
$table = rcmi_render( 'rcmi/table', array(
	'rows' => array(
		array( $cell( 'Name' ), $cell( 'Role' ) ),
		array( $cell( 'Ada' ),  $cell( 'PI' ) ),
	),
) );

rcmi_check( false !== strpos( $table, 'rcmi-table--uh-red' ), 'table: default uh-red theme class missing' );
rcmi_check( false !== strpos( $table, 'rcmi-table--striped' ), 'table: striped class missing (default on)' );
rcmi_check( false !== strpos( $table, '<thead>' ), 'table: thead missing' );
rcmi_check( false !== strpos( $table, 'scope="col"' ), 'table: header scope missing' );
rcmi_check( false !== strpos( $table, 'data-label="Name"' ), 'table: data-label missing' );
rcmi_check( false !== strpos( $table, '>Ada<' ), 'table: cell content missing' );

// ---------------------------------------------------------------------------
// rcmi/table — merged cell render
// ---------------------------------------------------------------------------

$merged = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'theme'     => 'teal',
	'bordered'  => true,
	'rows'      => array(
		array(
			array( 'content' => 'Big', 'colSpan' => 2, 'rowSpan' => 1, 'hidden' => false ),
			array( 'content' => 'gone', 'colSpan' => 1, 'rowSpan' => 1, 'hidden' => true ),
			$cell( 'R1C3' ),
		),
		array( $cell( 'a' ), $cell( 'b' ), $cell( 'c' ) ),
	),
) );

rcmi_check( false !== strpos( $merged, 'colspan="2"' ), 'table: colspan missing on merged cell' );
rcmi_check( false === strpos( $merged, '>gone<' ), 'table: hidden cell content should not render' );
rcmi_check( false !== strpos( $merged, 'rcmi-table--teal' ), 'table: teal theme class missing' );
rcmi_check( false !== strpos( $merged, 'rcmi-table--bordered' ), 'table: bordered class missing' );
rcmi_check( false === strpos( $merged, '<thead>' ), 'table: thead should not render when hasHeader off' );

// ---------------------------------------------------------------------------
// rcmi/table — first-column header + custom color + stack + caption
// ---------------------------------------------------------------------------

$custom = rcmi_render( 'rcmi/table', array(
	'colHeader'  => true,
	'mobileMode' => 'stack',
	'headerBg'   => '#005950',
	'caption'    => 'Pilot <em>data</em>',
	'rows'       => array(
		array( $cell( 'H1' ), $cell( 'H2' ) ),
		array( $cell( 'Row' ), $cell( 'V' ) ),
	),
) );

rcmi_check( false !== strpos( $custom, 'scope="row"' ), 'table: row scope missing for first-column header' );
rcmi_check( false !== strpos( $custom, '--rcmi-tbl-head-bg:#005950' ), 'table: custom header bg var missing' );
rcmi_check( false !== strpos( $custom, 'rcmi-table--stack' ), 'table: stack class missing' );
rcmi_check( false !== strpos( $custom, '<figcaption' ), 'table: figcaption missing' );
rcmi_check( false !== strpos( $custom, '<em>data</em>' ), 'table: caption markup stripped' );

// ---------------------------------------------------------------------------
// rcmi/table — multiple header rows + separate header alignment
// ---------------------------------------------------------------------------

$multi_head = rcmi_render( 'rcmi/table', array(
	'headerRows'  => 2,
	'headerAlign' => 'center',
	'textAlign'   => 'right',
	'mobileMode'  => 'stack',
	'rows'        => array(
		array( $cell( 'Group A' ), $cell( 'Group B' ) ),   // header row 1
		array( $cell( 'Col A1' ),  $cell( 'Col B1' ) ),    // header row 2 — data labels
		array( $cell( 'x' ),       $cell( 'y' ) ),          // body
	),
) );

$thead_start = strpos( $multi_head, '<thead>' );
$thead_html  = substr( $multi_head, $thead_start, strpos( $multi_head, '</thead>' ) - $thead_start );
rcmi_check( 2 === substr_count( $thead_html, '<tr>' ), 'table: expected 2 rows inside thead' );
rcmi_check( 4 === substr_count( $multi_head, 'scope="col"' ), 'table: both header rows should render th scope=col' );
rcmi_check( false !== strpos( $multi_head, 'data-label="Col A1"' ), 'table: data-label should come from the last header row' );
rcmi_check( false !== strpos( $multi_head, '--rcmi-tbl-head-align:center' ), 'table: header align var missing' );
rcmi_check( false !== strpos( $multi_head, '--rcmi-tbl-align:right' ), 'table: body align var missing' );

// headerRows is ignored when hasHeader is off.
$no_head = rcmi_render( 'rcmi/table', array(
	'hasHeader'  => false,
	'headerRows' => 2,
	'rows'       => array( array( $cell( 'a' ) ) ),
) );
rcmi_check( false === strpos( $no_head, '<thead>' ), 'table: thead should not render when hasHeader off' );

// headerRowIdx: header rows anywhere — contiguous prefix in thead, rest mid-table.
$mid_head = rcmi_render( 'rcmi/table', array(
	'headerRowIdx' => array( 0, 2 ),
	'rows'         => array(
		array( $cell( 'H' ), $cell( 'H2' ) ),
		array( $cell( 'a' ), $cell( 'b' ) ),
		array( $cell( 'Section' ), $cell( '' ) ),
		array( $cell( 'c' ), $cell( 'd' ) ),
	),
) );
rcmi_check( false !== strpos( $mid_head, '<thead>' ), 'table(mid): thead missing for row 0' );
rcmi_check( false !== strpos( $mid_head, '<tr class="rcmi-head-row">' ), 'table(mid): mid-table head row class missing' );
rcmi_check( false !== strpos( $mid_head, '<th scope="col">Section</th>' ), 'table(mid): mid-table header should render th' );
rcmi_check( strpos( $mid_head, 'rcmi-head-row' ) > strpos( $mid_head, '</thead>' ), 'table(mid): head row should be inside tbody' );
rcmi_check( false !== strpos( $mid_head, '>a</td>' ), 'table(mid): row between headers should stay a body cell' );

// ---------------------------------------------------------------------------
// rcmi/table — structured cell content (lists, indented p, nested table)
// ---------------------------------------------------------------------------

$nested_cell = '<ul><li>alpha</li><li><ol><li>deep</li></ol></li></ul>'
	. '<p style="margin-left:2em">indented</p>'
	. '<table class="rcmi-cell-table"><caption>Inner cap</caption>'
	. '<thead><tr><th scope="col">IH</th></tr></thead>'
	. '<tbody><tr><td colspan="2">cell</td></tr></tbody></table>';

$structured = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'rows'      => array(
		array( $cell( $nested_cell ), $cell( 'plain' ) ),
	),
) );

rcmi_check( false !== strpos( $structured, '<ul><li>alpha</li>' ), 'cell: nested list markup missing' );
rcmi_check( false !== strpos( $structured, '<ol><li>deep</li></ol>' ), 'cell: nested ordered list missing' );
rcmi_check( false !== strpos( $structured, 'margin-left:2em' ), 'cell: indented paragraph style stripped' );
rcmi_check( false !== strpos( $structured, 'rcmi-cell-table-scroll' ), 'cell: nested table scroll wrapper missing' );
rcmi_check( false !== strpos( $structured, 'role="region"' ), 'cell: scroll wrapper region role missing' );
rcmi_check( false !== strpos( $structured, 'tabindex="0"' ), 'cell: scroll wrapper tabindex missing' );
rcmi_check( false !== strpos( $structured, '<caption>Inner cap</caption>' ), 'cell: inner table caption missing' );
rcmi_check( false !== strpos( $structured, '<th scope="col">IH</th>' ), 'cell: inner table header scope missing' );
rcmi_check( false !== strpos( $structured, 'colspan="2"' ), 'cell: inner table colspan missing' );
// The inner table must sit inside its wrapper, inside the outer cell.
$inner_table_pos = strpos( $structured, '<table class="rcmi-cell-table">' );
rcmi_check( false !== $inner_table_pos, 'cell: inner table keeps rcmi-cell-table class' );
rcmi_check( $inner_table_pos > strpos( $structured, 'rcmi-cell-table-scroll' ), 'cell: inner table not inside scroll wrapper' );
rcmi_check( $inner_table_pos < strpos( $structured, '</td>' ), 'cell: inner table escaped the outer cell' );

// Unsafe markup must be stripped before output.
$unsafe = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'rows'      => array(
		array(
			$cell( '<p>ok</p><script>alert(1)</script><img src="x" onerror="pwn()"><a href="javascript:go()">x</a>' ),
		),
	),
) );
rcmi_check( false === strpos( $unsafe, '<script' ), 'cell: script tag survived sanitize' );
rcmi_check( false === strpos( $unsafe, 'onerror' ), 'cell: onerror attribute survived sanitize' );
rcmi_check( false === strpos( $unsafe, 'javascript:' ), 'cell: javascript: url survived sanitize' );

// A table pasted without the class still gets wrapped and classed.
$bare = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'rows'      => array( array( $cell( '<table><tr><td>b</td></tr></table>' ) ) ),
) );
rcmi_check( false !== strpos( $bare, 'rcmi-cell-table-scroll' ), 'cell: bare pasted table not wrapped' );
rcmi_check( false !== strpos( $bare, '<table class="rcmi-cell-table">' ), 'cell: bare pasted table missing class' );

// Outer merge spans and inner table spans coexist and stay valid. A 2x2
// merge covers exactly three hidden slots; the other cells stay visible.
$mix = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'rows'      => array(
		array(
			array( 'content' => $nested_cell, 'colSpan' => 2, 'rowSpan' => 2, 'hidden' => false ),
			array( 'content' => '', 'colSpan' => 1, 'rowSpan' => 1, 'hidden' => true ),
			$cell( 'edge' ),
		),
		array(
			array( 'content' => '', 'colSpan' => 1, 'rowSpan' => 1, 'hidden' => true ),
			array( 'content' => '', 'colSpan' => 1, 'rowSpan' => 1, 'hidden' => true ),
			$cell( 'x' ),
		),
		array( $cell( 'a' ), $cell( 'b' ), $cell( 'c' ) ),
	),
) );
rcmi_check( false !== strpos( $mix, '<td colspan="2" rowspan="2">' ), 'cell: outer merge spans missing' );
rcmi_check( false !== strpos( $mix, 'rcmi-cell-table-scroll' ), 'cell: inner table inside merged cell not wrapped' );
rcmi_check( 1 === substr_count( $mix, 'colspan="2" rowspan="2"' ), 'cell: outer merge rendered wrong' );
rcmi_check( false !== strpos( $mix, '>edge<' ), 'cell: third-column cell should stay visible outside the merge' );
rcmi_check( false !== strpos( $mix, '>x<' ), 'cell: second-row third column should stay visible' );

// Quote-aware table scan: a literal '>' inside an attribute value must
// not truncate the tag token or confuse the depth scan. Tested on the
// wrapper directly — wp_kses_post may drop arbitrary data-* attrs first.
$quoted_in  = '<table data-note="a>b" class="mine"><tbody><tr><td>q</td></tr></tbody></table>';
$quoted_out = rcmi_table_wrap_cell_tables( $quoted_in );
rcmi_check( false !== strpos( $quoted_out, 'data-note="a>b"' ), 'cell: quoted > attribute mangled' );
rcmi_check( false !== strpos( $quoted_out, 'rcmi-cell-table-scroll' ), 'cell: quoted-attr table not wrapped' );
rcmi_check( false !== strpos( $quoted_out, 'class="mine rcmi-cell-table"' ), 'cell: quoted-attr table missing appended class' );
rcmi_check( 1 === substr_count( $quoted_out, '</table>' ), 'cell: quoted-attr close tag mismatched' );

// Uppercase tags and pre-existing classes both normalize.
$upper = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'rows'      => array(
		array( $cell( '<TABLE CLASS="mine"><TBODY><TR><TD>u</TD></TR></TBODY></TABLE>' ) ),
	),
) );
rcmi_check( false !== strpos( $upper, 'rcmi-cell-table-scroll' ), 'cell: uppercase TABLE not wrapped' );
rcmi_check( 1 === preg_match( '/class="mine rcmi-cell-table"/i', $upper ), 'cell: existing class not extended (uppercase)' );

// Sibling tables each get their own wrapper.
$siblings = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'rows'      => array(
		array( $cell( '<table><tbody><tr><td>1</td></tr></tbody></table><p>mid</p><table><tbody><tr><td>2</td></tr></tbody></table>' ) ),
	),
) );
rcmi_check( 2 === substr_count( $siblings, 'rcmi-cell-table-scroll' ), 'cell: sibling tables should each be wrapped' );

// Imported content that already carries the wrapper is not double-wrapped.
$already = rcmi_render( 'rcmi/table', array(
	'hasHeader' => false,
	'rows'      => array(
		array( $cell( '<div class="rcmi-cell-table-scroll"><table class="rcmi-cell-table"><tbody><tr><td>w</td></tr></tbody></table></div>' ) ),
	),
) );
rcmi_check( 1 === substr_count( $already, 'rcmi-cell-table-scroll' ), 'cell: already-wrapped table double-wrapped' );

// ---------------------------------------------------------------------------
// rcmi/directory — card render
// ---------------------------------------------------------------------------

$dir = rcmi_render( 'rcmi/directory', array(
	'columns'    => 4,
	'photoStyle' => 'rounded',
	'people'     => array(
		array(
			'name' => 'Dr. Ada Lovelace', 'degree' => 'PhD', 'title' => 'Director',
			'bio'  => 'First programmer.', 'email' => 'ada@uh.edu', 'phone' => '(713) 555-0100',
			'link' => 'https://example.edu/ada', 'imageUrl' => '', 'imageId' => 0, 'imageAlt' => '',
		),
		array(
			'name' => 'No Photo Person', 'degree' => '', 'title' => 'Analyst',
			'bio'  => '', 'email' => '', 'phone' => '', 'link' => '', 'imageUrl' => '', 'imageId' => 0, 'imageAlt' => '',
		),
		array(
			'name' => 'Photo Position', 'degree' => '', 'title' => '',
			'bio'  => '', 'email' => '', 'phone' => '', 'link' => '',
			'imageUrl' => 'https://example.edu/p.jpg', 'imageId' => 0, 'imageAlt' => 'P',
			'positionX' => 20, 'positionY' => 80,
		),
		array(
			'name' => 'Centered Photo', 'degree' => '', 'title' => '',
			'bio'  => '', 'email' => '', 'phone' => '', 'link' => '',
			'imageUrl' => 'https://example.edu/c.jpg', 'imageId' => 0, 'imageAlt' => '',
			'positionX' => 50, 'positionY' => 50,
		),
	),
) );

rcmi_check( false !== strpos( $dir, 'rcmi-directory--cols-4' ), 'directory: cols class missing' );
rcmi_check( false !== strpos( $dir, 'rcmi-directory--photo-rounded' ), 'directory: photo style class missing' );
rcmi_check( false !== strpos( $dir, 'itemtype="https://schema.org/Person"' ), 'directory: schema.org Person missing' );
rcmi_check( false !== strpos( $dir, 'mailto:ada@uh.edu' ), 'directory: mailto link missing' );
rcmi_check( false !== strpos( $dir, 'tel:7135550100' ), 'directory: tel link missing' );
rcmi_check( false !== strpos( $dir, 'href="https://example.edu/ada"' ), 'directory: profile link missing' );
rcmi_check( false !== strpos( $dir, 'rcmi-person-initials' ), 'directory: initials fallback missing' );
rcmi_check( false !== strpos( $dir, '>NP<' ) || false !== strpos( $dir, 'NP</span>' ), 'directory: initials should be NP' );
rcmi_check( false !== strpos( $dir, 'object-position:20% 80%' ), 'directory: object-position style missing for shifted photo' );
rcmi_check( false === strpos( $dir, 'c.jpg" alt="" loading="lazy" itemprop="image" style' ), 'directory: centered photo should not emit object-position' );

// ---------------------------------------------------------------------------
// rcmi/directory — InnerBlocks path (rcmi/directory-person children)
// ---------------------------------------------------------------------------

$nested = do_blocks(
	'<!-- wp:rcmi/directory {"columns":2,"linkNewTab":true} -->'
	. '<!-- wp:rcmi/directory-person {"name":"Kid Example","degree":"BS","link":"https://example.edu/kid","imageUrl":"https://example.edu/p.jpg","imageAlt":"Kid","positionX":20,"positionY":80} /-->'
	. '<!-- wp:rcmi/directory-person {"name":"Plain Person","title":"Staff"} /-->'
	. '<!-- /wp:rcmi/directory -->'
);

rcmi_check( false !== strpos( $nested, 'rcmi-directory--cols-2' ), 'directory(inner): cols class missing' );
rcmi_check( 2 === substr_count( $nested, '<article class="rcmi-person"' ), 'directory(inner): expected 2 person cards' );
rcmi_check( false !== strpos( $nested, 'Kid Example' ), 'directory(inner): child name missing' );
rcmi_check( false !== strpos( $nested, 'object-position:20% 80%' ), 'directory(inner): object-position missing' );
rcmi_check( false !== strpos( $nested, 'target="_blank" rel="noopener noreferrer"' ), 'directory(inner): linkNewTab context did not reach child' );

// Inner blocks win over a stale legacy `people` attribute on the same comment.
$both = do_blocks(
	'<!-- wp:rcmi/directory {"people":[{"name":"Ghost Person"}]} -->'
	. '<!-- wp:rcmi/directory-person {"name":"Real Person"} /-->'
	. '<!-- /wp:rcmi/directory -->'
);
rcmi_check( false !== strpos( $both, 'Real Person' ), 'directory(inner): child block should render' );
rcmi_check( false === strpos( $both, 'Ghost Person' ), 'directory(inner): legacy people attr should be ignored when children exist' );

// ---------------------------------------------------------------------------
// rcmi/directory — showProfileLink toggle + initials placeholder colors
// ---------------------------------------------------------------------------

// showProfileLink=false hides only the "View profile" element — the photo
// and name links stay clickable.
$no_vpl = rcmi_render( 'rcmi/directory', array(
	'showProfileLink' => false,
	'people'          => array(
		array( 'name' => 'Link Person', 'link' => 'https://example.edu/x' ),
	),
) );
rcmi_check( false === strpos( $no_vpl, 'class="rcmi-person-link"' ), 'directory: showProfileLink=false should hide the View profile link' );
rcmi_check( false !== strpos( $no_vpl, 'rcmi-person-photo-link' ), 'directory: photo link should remain when showProfileLink=false' );
rcmi_check( false !== strpos( $no_vpl, 'rcmi-person-name" itemprop="name"><a href="https://example.edu/x"' ), 'directory: name link should remain when showProfileLink=false' );

// The link is opt-in: off by default, rendered when showProfileLink=true.
$default_vpl = rcmi_render( 'rcmi/directory', array(
	'people' => array(
		array( 'name' => 'Link Person', 'link' => 'https://example.edu/x' ),
	),
) );
rcmi_check( false === strpos( $default_vpl, 'class="rcmi-person-link"' ), 'directory: View profile link should be hidden by default' );

$yes_vpl = rcmi_render( 'rcmi/directory', array(
	'showProfileLink' => true,
	'people'          => array(
		array( 'name' => 'Link Person', 'link' => 'https://example.edu/x' ),
	),
) );
rcmi_check( false !== strpos( $yes_vpl, 'class="rcmi-person-link"' ), 'directory: showProfileLink=true should render the View profile link' );

// Placeholder colors emit CSS custom properties on the wrapper.
$ph = rcmi_render( 'rcmi/directory', array(
	'initialsBg'   => '#005950',
	'initialsText' => '#FFF9D9',
	'people'       => array( array( 'name' => 'No Photo' ) ),
) );
rcmi_check( false !== strpos( $ph, '--rcmi-dir-initials-bg:#005950' ), 'directory: initialsBg var missing' );
rcmi_check( false !== strpos( $ph, '--rcmi-dir-initials-text:#FFF9D9' ), 'directory: initialsText var missing' );

// Invalid colors are dropped, and no style attr renders when unset.
$ph_bad = rcmi_render( 'rcmi/directory', array(
	'initialsBg' => 'bogus',
	'people'     => array( array( 'name' => 'No Photo' ) ),
) );
rcmi_check( false === strpos( $ph_bad, 'initials-bg' ), 'directory: invalid initialsBg should be dropped' );

// showProfileLink context reaches inner blocks.
$nested_nolink = do_blocks(
	'<!-- wp:rcmi/directory {"showProfileLink":false} -->'
	. '<!-- wp:rcmi/directory-person {"name":"Ctx Person","link":"https://example.edu/ctx"} /-->'
	. '<!-- /wp:rcmi/directory -->'
);
rcmi_check( false === strpos( $nested_nolink, 'class="rcmi-person-link"' ), 'directory(inner): showProfileLink context did not reach child' );
rcmi_check( false !== strpos( $nested_nolink, 'rcmi-person-photo-link' ), 'directory(inner): photo link should remain' );

$nested_default = do_blocks(
	'<!-- wp:rcmi/directory -->'
	. '<!-- wp:rcmi/directory-person {"name":"Ctx Person","link":"https://example.edu/ctx"} /-->'
	. '<!-- /wp:rcmi/directory -->'
);
rcmi_check( false === strpos( $nested_default, 'class="rcmi-person-link"' ), 'directory(inner): View profile link should be hidden by default' );

$nested_link = do_blocks(
	'<!-- wp:rcmi/directory {"showProfileLink":true} -->'
	. '<!-- wp:rcmi/directory-person {"name":"Ctx Person","link":"https://example.edu/ctx"} /-->'
	. '<!-- /wp:rcmi/directory -->'
);
rcmi_check( false !== strpos( $nested_link, 'class="rcmi-person-link"' ), 'directory(inner): showProfileLink=true should render the View profile link' );

// ---------------------------------------------------------------------------
// rcmi/directory — empty people list renders nothing
// ---------------------------------------------------------------------------

$empty = rcmi_render( 'rcmi/directory', array( 'people' => array() ) );
// Attributes default fills people when key absent; an explicit empty array
// falls back to the declared default too (render_block merges defaults).
rcmi_check( is_string( $empty ), 'directory: render should return a string' );

// ---------------------------------------------------------------------------
// rcmi/feature-cards — registration + render
// ---------------------------------------------------------------------------

rcmi_check( WP_Block_Type_Registry::get_instance()->is_registered( 'rcmi/feature-cards' ), 'rcmi/feature-cards is not registered' );
rcmi_check( WP_Block_Type_Registry::get_instance()->is_registered( 'rcmi/feature-card' ), 'rcmi/feature-card is not registered' );

// Content type, default image-top layout.
$fc = do_blocks(
	'<!-- wp:rcmi/feature-cards {"columns":4} -->'
	. '<!-- wp:rcmi/feature-card {"eyebrow":"News","title":"Card One","text":"Some text","buttonText":"Read more","url":"https://example.edu/one","imageUrl":"https://example.edu/a.jpg","imageAlt":"A"} /-->'
	. '<!-- wp:rcmi/feature-card {"title":"No Link Card","text":"Body"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc, 'rcmi-fc-grid--cols-4' ), 'fc: cols class missing' );
rcmi_check( false !== strpos( $fc, 'rcmi-fc-grid--content' ), 'fc: content class missing' );
rcmi_check( false !== strpos( $fc, 'rcmi-fc-grid--layout-image-top' ), 'fc: layout class missing' );
rcmi_check( false !== strpos( $fc, 'rcmi-fc-grid--ratio-4-3' ), 'fc: default ratio class missing' );
rcmi_check( false === strpos( $fc, 'rcmi-card-layout' ), 'fc: default grid should not opt into the flex card layout' );
rcmi_check( false === strpos( $fc, '--rcmi-card-columns' ), 'fc: default grid should not emit card layout vars' );
rcmi_check( 2 === substr_count( $fc, '<article class="rcmi-fc' ), 'fc: expected 2 articles' );
rcmi_check( false !== strpos( $fc, 'rcmi-fc-media' ), 'fc: media box missing' );
rcmi_check( false !== strpos( $fc, 'rcmi-fc-img' ), 'fc: image missing' );
rcmi_check( false !== strpos( $fc, 'rcmi-fc-eyebrow' ), 'fc: eyebrow missing' );
// URL + label => CTA mode: plain title, exactly one CTA anchor, no
// stretched/bare link, no linked class.
rcmi_check( false !== strpos( $fc, '<h3 class="rcmi-fc-title">Card One</h3>' ), 'fc: CTA card title should be plain (no stretched link)' );
rcmi_check( false !== strpos( $fc, '<a class="rcmi-fc-cta" href="https://example.edu/one"' ), 'fc: CTA anchor missing' );
rcmi_check( false !== strpos( $fc, 'Read more <span aria-hidden="true">&#8594;</span></a>' ), 'fc: CTA arrow missing' );
rcmi_check( 1 === substr_count( $fc, 'href="https://example.edu/one"' ), 'fc: exactly one link expected on a CTA card' );
rcmi_check( false === strpos( $fc, 'rcmi-fc-link' ), 'fc: no stretched/bare link expected in CTA mode' );
rcmi_check( false === strpos( $fc, 'rcmi-fc--linked' ), 'fc: linked class should not render in CTA mode' );
rcmi_check( false !== strpos( $fc, 'rcmi-fc--has-cta' ), 'fc: has-cta class missing' );
rcmi_check( false !== strpos( $fc, '<h3 class="rcmi-fc-title">No Link Card</h3>' ), 'fc: unlinked card title should not be wrapped in an anchor' );

// All four content layouts emit their class.
foreach ( array( 'image-top', 'overlay', 'horizontal', 'text' ) as $fc_layout ) {
	$fl = do_blocks(
		'<!-- wp:rcmi/feature-cards {"layout":"' . $fc_layout . '"} -->'
		. '<!-- wp:rcmi/feature-card {"title":"T","imageUrl":"https://example.edu/a.jpg","imageAlt":"A"} /-->'
		. '<!-- /wp:rcmi/feature-cards -->'
	);
	rcmi_check( false !== strpos( $fl, 'rcmi-fc-grid--layout-' . $fc_layout ), 'fc: layout class missing for ' . $fc_layout );
}
// text layout drops the media box even when the card has an image.
$fc_text = do_blocks(
	'<!-- wp:rcmi/feature-cards {"layout":"text"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageUrl":"https://example.edu/a.jpg"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_text, 'rcmi-fc-media' ), 'fc: text layout should not render media' );

// Hover type: each of the 8 curated Codrops effects renders its class.
// URL only => the whole-card link still applies to hover cards.
foreach ( array( 'lily', 'sadie', 'layla', 'oscar', 'ruby', 'honey', 'zoe', 'apollo' ) as $fc_effect ) {
	$fh = do_blocks(
		'<!-- wp:rcmi/feature-cards {"cardType":"hover","effect":"' . $fc_effect . '"} -->'
		. '<!-- wp:rcmi/feature-card {"title":"T","text":"D","url":"https://example.edu/x","imageUrl":"https://example.edu/a.jpg"} /-->'
		. '<!-- /wp:rcmi/feature-cards -->'
	);
	rcmi_check( false !== strpos( $fh, 'rcmi-fc--effect-' . $fc_effect ), 'fc: effect class missing for ' . $fc_effect );
	rcmi_check( false !== strpos( $fh, '<figure class="rcmi-fc' ), 'fc(hover): figure missing for ' . $fc_effect );
	rcmi_check( false !== strpos( $fh, '<figcaption>' ), 'fc(hover): figcaption missing for ' . $fc_effect );
	rcmi_check( false !== strpos( $fh, 'rcmi-fc--linked' ), 'fc(hover): url-only card should keep the whole-card link for ' . $fc_effect );
}
// Hover CTA: URL + label renders a persistent CTA anchor inside the
// figcaption (outside the animated .rcmi-fc-cap) for every effect, with
// no stretched link or linked class.
foreach ( array( 'lily', 'sadie', 'layla', 'oscar', 'ruby', 'honey', 'zoe', 'apollo' ) as $fc_effect ) {
	$fhc = do_blocks(
		'<!-- wp:rcmi/feature-cards {"cardType":"hover","effect":"' . $fc_effect . '"} -->'
		. '<!-- wp:rcmi/feature-card {"title":"T","text":"D","buttonText":"Details","url":"https://example.edu/x","imageUrl":"https://example.edu/a.jpg"} /-->'
		. '<!-- /wp:rcmi/feature-cards -->'
	);
	rcmi_check( false !== strpos( $fhc, 'rcmi-fc--has-cta' ), 'fc(hover): has-cta class missing for ' . $fc_effect );
	rcmi_check( false !== strpos( $fhc, '<a class="rcmi-fc-cta" href="https://example.edu/x"' ), 'fc(hover): CTA anchor missing for ' . $fc_effect );
	rcmi_check( strpos( $fhc, 'rcmi-fc-cta' ) > strpos( $fhc, 'rcmi-fc-cap' ), 'fc(hover): CTA should sit outside .rcmi-fc-cap for ' . $fc_effect );
	rcmi_check( false === strpos( $fhc, 'rcmi-fc--linked' ), 'fc(hover): CTA card should not be whole-card linked for ' . $fc_effect );
	rcmi_check( false === strpos( $fhc, 'rcmi-fc-link' ), 'fc(hover): no stretched/bare link expected for ' . $fc_effect );
	rcmi_check( false !== strpos( $fhc, '<h3 class="rcmi-fc-title">T</h3>' ), 'fc(hover): CTA card title should be plain for ' . $fc_effect );
}
// Hover card with no image still renders the figure.
$fc_noimg = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"hover"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"NoImg","text":"D"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_noimg, '<figure class="rcmi-fc' ), 'fc(hover): figure should render without an image' );
rcmi_check( false === strpos( $fc_noimg, 'rcmi-fc-img' ), 'fc(hover): no img tag expected without an image' );

// linkNewTab reaches both link modes via context.
$fc_tab = do_blocks(
	'<!-- wp:rcmi/feature-cards {"linkNewTab":true} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","url":"https://example.edu/x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_tab, 'target="_blank" rel="noopener noreferrer"' ), 'fc: linkNewTab did not reach child' );
$fc_tab_cta = do_blocks(
	'<!-- wp:rcmi/feature-cards {"linkNewTab":true} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","buttonText":"Go","url":"https://example.edu/x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_tab_cta, '<a class="rcmi-fc-cta" href="https://example.edu/x" target="_blank" rel="noopener noreferrer">' ), 'fc: linkNewTab did not reach the CTA anchor' );

// Bare link: url + no label + empty title -> labelled covering anchor.
$fc_bare = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"text":"Body","buttonText":"Go there","url":"https://example.edu/b"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
// A titleless card with a label is CTA mode: exactly one real link (the
// CTA anchor), no bare covering link.
rcmi_check( false === strpos( $fc_bare, 'rcmi-fc-link--bare' ), 'fc: no bare link expected when a CTA renders' );
rcmi_check( 1 === substr_count( $fc_bare, 'rcmi-fc-cta' ), 'fc: titleless card should render exactly one CTA' );
rcmi_check( false !== strpos( $fc_bare, 'href="https://example.edu/b">Go there <span aria-hidden="true">' ), 'fc: CTA label missing on titleless card' );
rcmi_check( false === strpos( $fc_bare, 'rcmi-fc-title' ), 'fc: no title element expected' );
$fc_bare2 = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"text":"Body","url":"https://example.edu/b","imageUrl":"https://example.edu/a.jpg","imageAlt":"Alt label"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_bare2, 'aria-label="Alt label"' ), 'fc: bare link should fall back to imageAlt label' );
$fc_bare3 = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"text":"Body","url":"https://example.edu/b"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_bare3, 'aria-label="Learn more"' ), 'fc: bare link should fall back to Learn more' );

// CTA needs a non-empty label AND a sanitized URL.
$fc_cta_nourl = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","buttonText":"Go","url":""} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_cta_nourl, 'rcmi-fc-cta' ), 'fc: CTA should not render without url' );
rcmi_check( false === strpos( $fc_cta_nourl, 'rcmi-fc-link' ), 'fc: no link expected without url' );
$fc_cta_nobtn = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","url":"https://example.edu/x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_cta_nobtn, 'rcmi-fc-cta' ), 'fc: CTA should not render without buttonText' );
rcmi_check( false !== strpos( $fc_cta_nobtn, 'rcmi-fc--linked' ), 'fc: url without a label should keep the whole-card link' );
rcmi_check( false !== strpos( $fc_cta_nobtn, '<a class="rcmi-fc-link" href="https://example.edu/x"' ), 'fc: stretched link missing for url-only card' );

// Whitespace / basic-format-only labels count as absent.
$fc_cta_ws = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","buttonText":"<strong> </strong>","url":"https://example.edu/x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_cta_ws, 'rcmi-fc-cta' ), 'fc: whitespace-only label should not render a CTA' );
rcmi_check( false !== strpos( $fc_cta_ws, 'rcmi-fc--linked' ), 'fc: whitespace-only label should fall back to the whole-card link' );

// ctaStyle: 'button' renders the button variant (no arrow); unknown
// values fall back to the text style.
$fc_cta_btn = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","buttonText":"Go","ctaStyle":"button","url":"https://example.edu/x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_cta_btn, '<a class="rcmi-fc-cta rcmi-fc-cta--button" href="https://example.edu/x"' ), 'fc: button CTA class missing' );
rcmi_check( false === strpos( $fc_cta_btn, '&#8594;' ), 'fc: button CTA should not render the text arrow' );
$fc_cta_bad = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","buttonText":"Go","ctaStyle":"weird","url":"https://example.edu/x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_cta_bad, '<a class="rcmi-fc-cta" href="https://example.edu/x"' ), 'fc: unknown ctaStyle should fall back to text CTA' );
rcmi_check( false === strpos( $fc_cta_bad, 'rcmi-fc-cta--button' ), 'fc: unknown ctaStyle should not render the button class' );

// javascript: URLs are stripped — no anchor at all.
$fc_js = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","buttonText":"Go","url":"javascript:alert(1)"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_js, 'javascript:' ), 'fc: javascript: URL should be stripped' );
rcmi_check( false === strpos( $fc_js, 'rcmi-fc-link' ), 'fc: no anchor expected for a stripped URL' );
rcmi_check( false === strpos( $fc_js, 'rcmi-fc-cta' ), 'fc: no CTA expected for a stripped URL' );
rcmi_check( false === strpos( $fc_js, '<a ' ), 'fc: no anchor at all expected for a stripped URL' );

// <script> stripped from title while <strong> survives.
$fc_kses = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"Hi <script>alert(1)</scr' . 'ipt><strong>bold</strong>","url":"https://example.edu/x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_kses, '<script>' ), 'fc: script tag should be stripped from title' );
rcmi_check( false !== strpos( $fc_kses, '<strong>bold</strong>' ), 'fc: strong tag should survive in title' );

// Colors: valid hex emits vars, invalid is dropped.
$fc_col = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardBg":"#005950","cardText":"#FFF9D9","accentColor":"#F6BE00","overlayColor":"#101112"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_col, '--rcmi-fc-bg:#005950' ), 'fc: cardBg var missing' );
rcmi_check( false !== strpos( $fc_col, '--rcmi-fc-text:#FFF9D9' ), 'fc: cardText var missing' );
rcmi_check( false !== strpos( $fc_col, '--rcmi-fc-accent:#F6BE00' ), 'fc: accentColor var missing' );
rcmi_check( false !== strpos( $fc_col, '--rcmi-fc-overlay:#101112' ), 'fc: overlayColor var missing' );
rcmi_check( false !== strpos( $fc_col, '--rcmi-fc-overlay-opacity:0.5' ), 'fc: default overlay opacity var missing' );
$fc_colbad = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardBg":"bogus"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_colbad, '--rcmi-fc-bg' ), 'fc: invalid cardBg should be dropped' );

// Icon cards: Dashicon markup, image suppressed, image layout neutralized,
// icon enums/colors whitelisted, invalid icon names dropped.
$fc_icon = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon","layout":"overlay","iconStyle":"square","iconSize":"lg","iconAlign":"center","iconColor":"#005950","iconBg":"bogus"} -->'
	. '<!-- wp:rcmi/feature-card {"icon":"dashicons-lightbulb","title":"Ideas","imageUrl":"https://example.edu/a.jpg"} /-->'
	. '<!-- wp:rcmi/feature-card {"icon":"bad\\"x","title":"NoIcon"} /-->'
	. '<!-- wp:rcmi/feature-card {"icon":"groups"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_icon, 'rcmi-fc-grid--icon ' ), 'fc: icon cardType should reach the grid class' );
rcmi_check( false !== strpos( $fc_icon, 'rcmi-fc-grid--layout-text' ) && false === strpos( $fc_icon, 'layout-overlay' ), 'fc: icon grid should neutralize image layouts' );
rcmi_check( false !== strpos( $fc_icon, 'rcmi-fc-grid--icon-square rcmi-fc-grid--icon-size-lg rcmi-fc-grid--icon-align-center rcmi-fc-grid--text-align-center' ), 'fc: icon style/size/align classes missing' );
rcmi_check( false !== strpos( $fc_icon, '<div class="rcmi-fc-icon" aria-hidden="true"><span class="dashicons dashicons-lightbulb"></span></div>' ), 'fc: dashicons- prefixed icon should normalize' );
rcmi_check( false !== strpos( $fc_icon, 'dashicons-groups' ), 'fc: icon-only card should still render' );
rcmi_check( 2 === substr_count( $fc_icon, 'class="rcmi-fc-icon"' ), 'fc: invalid icon name should be dropped' );
rcmi_check( false === strpos( $fc_icon, '<img' ), 'fc: icon cards should never render images' );
rcmi_check( false !== strpos( $fc_icon, '--rcmi-fc-icon-color:#005950' ) && false === strpos( $fc_icon, '--rcmi-fc-icon-bg' ), 'fc: icon colors should be hex-whitelisted' );
rcmi_check( wp_style_is( 'dashicons', 'enqueued' ), 'fc: icon grid should enqueue dashicons' );
$fc_iconbad = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon","iconStyle":"x","iconSize":"xl","iconAlign":"middle","textAlign":"justify"} -->'
	. '<!-- wp:rcmi/feature-card {"icon":"star-filled"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_iconbad, 'rcmi-fc-grid--icon-circle rcmi-fc-grid--icon-size-md rcmi-fc-grid--icon-align-center rcmi-fc-grid--text-align-center' ), 'fc: invalid icon enums should fall back (icon + text centered by default)' );
// Icon hover effects: whitelisted, none by default.
foreach ( array( 'zoom', 'tilt', 'spin', 'fill', 'lift' ) as $fc_hv ) {
	$fc_h2 = do_blocks( '<!-- wp:rcmi/feature-cards {"cardType":"icon","iconHover":"' . $fc_hv . '"} --><!-- wp:rcmi/feature-card {"icon":"star-filled"} /--><!-- /wp:rcmi/feature-cards -->' );
	rcmi_check( false !== strpos( $fc_h2, 'rcmi-fc-grid--icon-hover-' . $fc_hv ), 'fc: icon hover ' . $fc_hv . ' class missing' );
}
foreach ( array( '', '"iconHover":"bogus",' ) as $fc_hv ) {
	$fc_h2 = do_blocks( '<!-- wp:rcmi/feature-cards {' . $fc_hv . '"cardType":"icon"} --><!-- wp:rcmi/feature-card {"icon":"star-filled"} /--><!-- /wp:rcmi/feature-cards -->' );
	rcmi_check( false === strpos( $fc_h2, 'icon-hover-' ), 'fc: default/invalid icon hover should add no class' );
}
$fc_h2 = do_blocks( '<!-- wp:rcmi/feature-cards {"iconHover":"zoom"} --><!-- wp:rcmi/feature-card {"title":"T"} /--><!-- /wp:rcmi/feature-cards -->' );
rcmi_check( false === strpos( $fc_h2, 'icon-hover-' ), 'fc: icon hover applies only to icon grids' );

// Corner radius: all card types, clamped 0–40, absent at 0.
foreach ( array( 'content', 'hover', 'icon' ) as $fc_rt ) {
	$fc_r = do_blocks(
		'<!-- wp:rcmi/feature-cards {"cardType":"' . $fc_rt . '","cardRadius":12} -->'
		. '<!-- wp:rcmi/feature-card {"title":"T","icon":"star-filled","imageUrl":"https://example.edu/a.jpg"} /-->'
		. '<!-- /wp:rcmi/feature-cards -->'
	);
	rcmi_check( false !== strpos( $fc_r, 'rcmi-fc-grid--rounded' ) && false !== strpos( $fc_r, '--rcmi-fc-radius:12px' ), 'fc: cardRadius should apply to ' . $fc_rt . ' cards' );
}
$fc_r = do_blocks( '<!-- wp:rcmi/feature-cards {"cardRadius":999} --><!-- wp:rcmi/feature-card {"title":"T"} /--><!-- /wp:rcmi/feature-cards -->' );
rcmi_check( false !== strpos( $fc_r, '--rcmi-fc-radius:40px' ), 'fc: cardRadius should clamp to 40' );
$fc_r = do_blocks( '<!-- wp:rcmi/feature-cards --><!-- wp:rcmi/feature-card {"title":"T"} /--><!-- /wp:rcmi/feature-cards -->' );
rcmi_check( false === strpos( $fc_r, 'rcmi-fc-grid--rounded' ) && false === strpos( $fc_r, '--rcmi-fc-radius' ), 'fc: default radius should add no class/var' );
$fc_iconright = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon","iconAlign":"right","textAlign":"center"} -->'
	. '<!-- wp:rcmi/feature-card {"icon":"star-filled","cardBg":"#005950","cardText":"#FFFFFF","accentColor":"#F6BE00","iconColor":"#F6BE00","iconBg":"nope"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_iconright, 'rcmi-fc-grid--icon-align-right rcmi-fc-grid--text-align-center' ), 'fc: right icon / center text alignment classes missing' );
rcmi_check( false !== strpos( $fc_iconright, '<article class="rcmi-fc rcmi-fc--icon" style="--rcmi-fc-bg:#005950;--rcmi-fc-text:#FFFFFF;--rcmi-fc-accent:#F6BE00;--rcmi-fc-icon-color:#F6BE00;"' ), 'fc: per-card colors should render as card vars (invalid dropped)' );
$fc_hovercol = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"hover"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageUrl":"https://example.edu/a.jpg","iconColor":"#F6BE00"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_hovercol, '--rcmi-fc-icon-color' ), 'fc: icon colors should apply only to icon cards' );
rcmi_check( in_array( 'lightbulb', rcmi_toolkit_dashicon_names(), true ), 'fc: dashicon list should be read from core CSS' );
rcmi_check( ! in_array( 'before', rcmi_toolkit_dashicon_names(), true ), 'fc: dashicon list should exclude the before helper' );

// Enum fallbacks + opacity clamp.
$fc_bad = do_blocks(
	'<!-- wp:rcmi/feature-cards {"columns":7,"cardType":"weird","layout":"sideways","effect":"bogus","imageRatio":"9-9","headingLevel":"h5","overlayOpacity":200} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_bad, 'rcmi-fc-grid--cols-3' ), 'fc: invalid columns should fall back to 3' );
rcmi_check( false !== strpos( $fc_bad, 'rcmi-fc-grid--content' ), 'fc: invalid cardType should fall back to content' );
rcmi_check( false !== strpos( $fc_bad, 'rcmi-fc-grid--layout-image-top' ), 'fc: invalid layout should fall back to image-top' );
rcmi_check( false !== strpos( $fc_bad, 'rcmi-fc-grid--ratio-4-3' ), 'fc: invalid ratio should fall back to 4-3' );
rcmi_check( false !== strpos( $fc_bad, '--rcmi-fc-overlay-opacity:0.9' ), 'fc: overlayOpacity 200 should clamp to 0.9' );
$fc_badh = do_blocks(
	'<!-- wp:rcmi/feature-cards {"headingLevel":"h5"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_badh, '<h3 class="rcmi-fc-title"' ), 'fc: invalid headingLevel should fall back to h3' );
$fc_h = do_blocks(
	'<!-- wp:rcmi/feature-cards {"headingLevel":"h2"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_h, '<h2 class="rcmi-fc-title"' ), 'fc: headingLevel h2 should reach the title' );

// object-position only when the focal point is not centered.
$fc_pos = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageUrl":"https://example.edu/a.jpg","positionX":20,"positionY":80} /-->'
	. '<!-- wp:rcmi/feature-card {"title":"T2","imageUrl":"https://example.edu/b.jpg","positionX":50,"positionY":50} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_pos, 'object-position:20% 80%' ), 'fc: object-position missing for shifted image' );
rcmi_check( false === strpos( $fc_pos, 'object-position:50% 50%' ), 'fc: centered image should not emit object-position' );

// Empty grid renders nothing.
$fc_empty = do_blocks( '<!-- wp:rcmi/feature-cards /-->' );
rcmi_check( '' === $fc_empty, 'fc: empty grid should render empty string' );
$fc_empty2 = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( '' === $fc_empty2, 'fc: grid of empty cards should render empty string' );

// ---------------------------------------------------------------------------
// rcmi/feature-cards — half-page type
// ---------------------------------------------------------------------------

// Half page: one 50/50 split row, image left, filled button CTA. Stale
// columns / cardMaxWidth / cardAlignment / layout are overridden, and the
// stored attribute values themselves are preserved for a type switch back.
$fc_half = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half","columns":3,"cardMaxWidth":400,"cardAlignment":"center","layout":"overlay","overlayColor":"#101112"} -->'
	. '<!-- wp:rcmi/feature-card {"eyebrow":"Eyebrow","title":"Half heading","text":"Body copy","buttonText":"Learn more","url":"https://example.edu/half","imageUrl":"https://example.edu/h.jpg","imageAlt":"H"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half, 'rcmi-fc-grid--half' ), 'fc(half): type class missing' );
rcmi_check( false !== strpos( $fc_half, 'rcmi-fc-grid--cols-1' ), 'fc(half): columns should be forced to 1' );
rcmi_check( false !== strpos( $fc_half, 'rcmi-fc-grid--layout-half' ), 'fc(half): layout should be forced to half' );
rcmi_check( false === strpos( $fc_half, 'layout-overlay' ), 'fc(half): stale overlay layout should be dropped' );
rcmi_check( false === strpos( $fc_half, 'rcmi-card-layout' ), 'fc(half): card width cap should not opt into the flex card layout' );
rcmi_check( false === strpos( $fc_half, '--rcmi-card-' ), 'fc(half): card layout vars should not render' );
rcmi_check( false !== strpos( $fc_half, 'rcmi-fc-media' ), 'fc(half): media column missing' );
rcmi_check( false !== strpos( $fc_half, '<a class="rcmi-fc-cta rcmi-fc-cta--button" href="https://example.edu/half"' ), 'fc(half): filled button CTA missing' );
rcmi_check( false === strpos( $fc_half, '&#8594;' ), 'fc(half): button CTA should not render the text arrow' );
rcmi_check( 1 === substr_count( $fc_half, 'href="https://example.edu/half"' ), 'fc(half): expected exactly one link' );
rcmi_check( false === strpos( $fc_half, 'rcmi-fc-link' ), 'fc(half): no stretched/bare link expected' );
rcmi_check( false === strpos( $fc_half, 'rcmi-fc--linked' ), 'fc(half): linked class should not render' );

// imageSide: 'right' swaps the columns; anything else keeps the image left.
$fc_half_r = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageSide":"right","imageUrl":"https://example.edu/h.jpg"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half_r, 'rcmi-fc--image-right' ), 'fc(half): image-right class missing' );
$fc_half_l = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageSide":"left","imageUrl":"https://example.edu/h.jpg"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_half_l, 'rcmi-fc--image-right' ), 'fc(half): explicit left should add no class' );
$fc_half_bad = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageSide":"upside","imageUrl":"https://example.edu/h.jpg"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_half_bad, 'rcmi-fc--image-right' ), 'fc(half): invalid imageSide should keep image left' );

// URL without a label renders no link at all — half cards never fall back
// to the whole-card stretched link.
$fc_half_nolabel = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","url":"https://example.edu/half"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_half_nolabel, '<a ' ), 'fc(half): url without a label should render no anchor' );
rcmi_check( false === strpos( $fc_half_nolabel, 'rcmi-fc--linked' ), 'fc(half): linked class should not render without a label' );

// A stale text layout must not hide the image; focal point and per-card
// colors are preserved.
$fc_half_text = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half","layout":"text"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageUrl":"https://example.edu/h.jpg","positionX":20,"positionY":80,"cardBg":"#005950","cardText":"#FFFFFF","accentColor":"#F6BE00"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half_text, 'rcmi-fc-media' ), 'fc(half): text layout should not hide the image' );
rcmi_check( false !== strpos( $fc_half_text, 'rcmi-fc-grid--layout-half' ), 'fc(half): text layout should be forced to half' );
rcmi_check( false !== strpos( $fc_half_text, 'object-position:20% 80%' ), 'fc(half): focal point style missing' );
rcmi_check( false !== strpos( $fc_half_text, '--rcmi-fc-bg:#005950;--rcmi-fc-text:#FFFFFF;--rcmi-fc-accent:#F6BE00;' ), 'fc(half): per-card colors missing' );

// halfHeight: emitted as a px var on half grids only, clamped 0–2000.
$fc_half_h = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half","halfHeight":480} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageUrl":"https://example.edu/h.jpg"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half_h, '--rcmi-fc-half-height:480px' ), 'fc(half): halfHeight var missing' );
$fc_half_hclamp = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half","halfHeight":2500} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half_hclamp, '--rcmi-fc-half-height:2000px' ), 'fc(half): halfHeight should clamp to 2000' );
rcmi_check( false === strpos( $fc_half, 'rcmi-fc-half-height' ), 'fc(half): default height should emit no var' );
$fc_half_hneg = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half","halfHeight":-30} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_half_hneg, 'rcmi-fc-half-height' ), 'fc(half): negative height should emit no var' );
$fc_content_h = do_blocks(
	'<!-- wp:rcmi/feature-cards {"halfHeight":480} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_content_h, 'rcmi-fc-half-height' ), 'fc(half): content grids should ignore halfHeight' );

// Every saved card renders on the page — the editor's one-card preview
// never limits the frontend output.
$fc_half_multi = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"First"} /-->'
	. '<!-- wp:rcmi/feature-card {"title":"Second","imageSide":"right"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( 2 === substr_count( $fc_half_multi, '<article class="rcmi-fc' ), 'fc(half): multi-card grid should render all cards' );
rcmi_check( false !== strpos( $fc_half_multi, 'First' ) && false !== strpos( $fc_half_multi, 'Second' ), 'fc(half): all card content should render' );
rcmi_check( 1 === substr_count( $fc_half_multi, 'rcmi-fc--image-right' ), 'fc(half): per-card imageSide should apply independently' );

// imageWidth: per-card percent var, clamped 20–70, omitted at the 50
// default; siblings keep independent widths; non-half types ignore it.
$fc_half_w = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"W40","imageWidth":40,"imageUrl":"https://example.edu/h.jpg"} /-->'
	. '<!-- wp:rcmi/feature-card {"title":"W65","imageWidth":65,"imageSide":"right","imageUrl":"https://example.edu/h.jpg"} /-->'
	. '<!-- wp:rcmi/feature-card {"title":"WDef","imageUrl":"https://example.edu/h.jpg"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half_w, '--rcmi-fc-image-width:40%' ), 'fc(half): imageWidth 40 var missing' );
rcmi_check( false !== strpos( $fc_half_w, '--rcmi-fc-image-width:65%' ), 'fc(half): imageWidth 65 var missing' );
rcmi_check( 2 === substr_count( $fc_half_w, 'rcmi-fc-image-width' ), 'fc(half): default 50 should emit no var' );
$fc_half_wlo = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageWidth":0} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half_wlo, '--rcmi-fc-image-width:20%' ), 'fc(half): imageWidth 0 should clamp to 20' );
$fc_half_whi = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"half"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageWidth":99} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_half_whi, '--rcmi-fc-image-width:70%' ), 'fc(half): imageWidth 99 should clamp to 70' );
$fc_content_w = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","imageWidth":40} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_content_w, 'rcmi-fc-image-width' ), 'fc(half): non-half types should ignore imageWidth' );

// textList: 'ul'/'ol' turns the <br>-separated body text into a real list —
// balanced inline formatting per item, no empty items, CTA stays outside.
$fc_list_ul = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"First<br>Second <strong>bold</strong> line","textList":"ul","url":"https://example.edu/x","buttonText":"Go"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_list_ul, '<ul class="rcmi-fc-text">' ), 'fc(list): ul wrapper missing' );
rcmi_check( false !== strpos( $fc_list_ul, '<li>First</li>' ), 'fc(list): first item missing' );
rcmi_check( false !== strpos( $fc_list_ul, '<li>Second <strong>bold</strong> line</li>' ), 'fc(list): formatted item missing' );
rcmi_check( false === strpos( $fc_list_ul, '<p class="rcmi-fc-text">' ), 'fc(list): should not render the paragraph too' );
rcmi_check( false !== strpos( $fc_list_ul, '</ul><a class="rcmi-fc-cta' ), 'fc(list): CTA should follow the list' );

$fc_list_ol = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"a<br><br>b","textList":"ol"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_list_ol, '<ol class="rcmi-fc-text"><li>a</li><li>b</li></ol>' ), 'fc(list): ol should skip the empty line' );

// A formatted run spanning breaks is closed and reopened per item — and
// does not leak into plain items after the run closes.
$fc_list_bal = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"<strong>one<br>two<br>three</strong><br>plain","textList":"ul"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_list_bal, '<li><strong>one</strong></li><li><strong>two</strong></li><li><strong>three</strong></li><li>plain</li>' ), 'fc(list): spanning run should be balanced per item without leaking' );

// Markup outside the inline allowlist is stripped before splitting.
$fc_list_xss = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"a<script>alert(1)</script><br><img src=x onerror=1>b","textList":"ul"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_list_xss, '<script>' ) && false === strpos( $fc_list_xss, '<img' ), 'fc(list): disallowed tags should be stripped' );
rcmi_check( false !== strpos( $fc_list_xss, '<li>aalert(1)</li><li>b</li>' ), 'fc(list): stripped item text should remain' );

$fc_list_bad = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"a<br>b","textList":"menu"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_list_bad, '<p class="rcmi-fc-text">a<br>b</p>' ), 'fc(list): invalid type should render the paragraph' );
rcmi_check( false === strpos( $fc_list_bad, '<menu' ), 'fc(list): invalid type must not produce a list tag' );

// textListLines: mixed paragraph/list copy groups into semantic runs
// inside the copy wrapper; consecutive plain lines stay one <p>.
$fc_list_mix = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"Intro<br>one<br>two<br>mid a<br>mid b<br>num<br>outro","textListLines":["","ul","ul","","","ol",""],"url":"https://example.edu/x","buttonText":"Go"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_list_mix, '<div class="rcmi-fc-text rcmi-fc-copy"><p>Intro</p><ul><li>one</li><li>two</li></ul><p>mid a<br />mid b</p><ol><li>num</li></ol><p>outro</p></div>' ), 'fc(list): mixed parts should group into semantic runs' );
rcmi_check( false !== strpos( $fc_list_mix, '</div><a class="rcmi-fc-cta' ), 'fc(list): CTA should follow the copy wrapper' );

// Formatting survives across a paragraph/list boundary (the reopen carry
// applies to the whole line sequence, whatever type each line is).
$fc_list_mixfmt = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"<strong>a<br>b</strong>","textListLines":["","ul"]} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_list_mixfmt, '<p><strong>a</strong></p><ul><li><strong>b</strong></li></ul>' ), 'fc(list): spanning run should balance across mixed groups' );

// Invalid/missing line types fall back to paragraphs; empty list lines
// produce no empty <li>.
$fc_list_mixbad = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"a<br>b<br>c<br><br>d","textListLines":["","menu","ul","ul","ul"]} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_list_mixbad, '<p>a<br />b</p><ul><li>c</li><li>d</li></ul>' ), 'fc(list): invalid types become paragraphs, empty li skipped' );
rcmi_check( false === strpos( $fc_list_mixbad, '<li></li>' ), 'fc(list): no empty items' );
rcmi_check( false === strpos( $fc_list_mixbad, '<menu' ), 'fc(list): invalid line type must not produce a tag' );

// textAlignLines: per-line alignment splits plain runs into styled <p>s.
$fc_align_mid = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"a<br>b<br>c","textAlignLines":["","center",""]} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_align_mid, '<div class="rcmi-fc-text rcmi-fc-copy"><p>a</p><p style="text-align:center">b</p><p>c</p></div>' ), 'fc(align): middle aligned line should get its own styled p' );

// Consecutive same-alignment plain lines group into one <p>.
$fc_align_grp = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"a<br>b<br>c<br>d","textAlignLines":["","center","center",""]} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_align_grp, '<p>a</p><p style="text-align:center">b<br />c</p><p>d</p>' ), 'fc(align): same alignment lines should share one p' );

// Values outside the allowlist sanitize away — legacy paragraph, no style.
$fc_align_bad = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"a<br>b","textAlignLines":["bogus","javascript:x"]} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_align_bad, '<p class="rcmi-fc-text">a<br>b</p>' ), 'fc(align): invalid values should render the legacy paragraph' );
rcmi_check( false === strpos( $fc_align_bad, 'text-align' ), 'fc(align): invalid values must not emit styles' );

// Differently aligned items still share one <ol> (numbering continues);
// center/right li pull the marker inside so it follows the text.
$fc_align_ol = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"one<br>two<br>three","textList":"ol","textAlignLines":["left","right",""]} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( 1 === substr_count( $fc_align_ol, '<ol>' ), 'fc(align): aligned items should stay in a single ol' );
rcmi_check( false !== strpos( $fc_align_ol, '<li style="text-align:left">one</li>' ), 'fc(align): left li missing' );
rcmi_check( false !== strpos( $fc_align_ol, '<li style="text-align:right;list-style-position:inside">two</li>' ), 'fc(align): right li should place marker inside' );
rcmi_check( false !== strpos( $fc_align_ol, '<li>three</li>' ), 'fc(align): unaligned li missing' );

// Formatting and the CTA survive alignment.
$fc_align_fmt = do_blocks(
	'<!-- wp:rcmi/feature-cards -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"<strong>bold</strong> line<br>right","textAlignLines":["center","right"],"url":"https://example.edu/x","buttonText":"Go"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_align_fmt, '<p style="text-align:center"><strong>bold</strong> line</p>' ), 'fc(align): formatting lost inside aligned p' );
rcmi_check( false !== strpos( $fc_align_fmt, '</div><a class="rcmi-fc-cta' ), 'fc(align): CTA should follow the copy wrapper' );

// ---------------------------------------------------------------------------
// iconDesign — opt-in icon-card design system (classes + CSS vars)
// ---------------------------------------------------------------------------

// Absent design → byte-identical legacy output.
$fc_design_none = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"x","icon":"lightbulb"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_design_none, 'rcmi-fc-grid--designed' ) && false === strpos( $fc_design_none, '--rcmi-fc-title-size' ) && false === strpos( $fc_design_none, '--rcmi-fc-design-padding' ), 'fc(design): absent design must emit no design output' );

// Non-icon grids ignore iconDesign entirely.
$fc_design_other = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"content","iconDesign":{"edge":"top","titleSize":24,"divider":true}} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( ! preg_match( '/rcmi-fc-grid--(edge-|designed)|--rcmi-fc-(title-size|divider)/', $fc_design_other ), 'fc(design): non-icon grids must ignore iconDesign' );

// Academic-style design emits the expected classes + vars; a per-card
// background still wins inside its own card.
$fc_design_acad = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon","iconDesign":{"edge":"top","border":3,"borderColor":"#C8102E","shadow":"subtle","padding":28,"titleSize":24,"titleWeight":700,"titleCase":"none","titleColor":"#24252A","bodySize":16,"leading":1.5,"bullet":"disc","marker":"#C8102E","itemGap":8,"divider":true,"dividerColor":"#E1E4E7","dividerWidth":1,"bottom":true,"iconRadius":12,"roomy":true}} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"x","icon":"lightbulb","cardBg":"#123456"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
foreach ( array( 'edge-top', 'shadow-subtle', 'bullet-disc', 'divider', 'bottom', 'roomy', 'title-size', 'title-weight', 'title-case', 'title-color', 'designed' ) as $cls ) {
	rcmi_check( false !== strpos( $fc_design_acad, 'rcmi-fc-grid--' . $cls ), 'fc(design): class missing rcmi-fc-grid--' . $cls );
}
foreach ( array( '--rcmi-fc-border:3px', '--rcmi-fc-border-color:#C8102E', '--rcmi-fc-design-padding:28px', '--rcmi-fc-title-size:24px', '--rcmi-fc-title-weight:700', '--rcmi-fc-title-case:none', '--rcmi-fc-title-color:#24252A', '--rcmi-fc-body-size:16px', '--rcmi-fc-leading:1.5', '--rcmi-fc-marker:#C8102E', '--rcmi-fc-item-gap:8px', '--rcmi-fc-divider-color:#E1E4E7', '--rcmi-fc-divider-width:1px', '--rcmi-fc-icon-radius:12px' ) as $expect_var ) {
	rcmi_check( false !== strpos( $fc_design_acad, $expect_var ), 'fc(design): var missing ' . $expect_var );
}
rcmi_check( false !== strpos( $fc_design_acad, '--rcmi-fc-bg:#123456' ), 'fc(design): per-card background lost' );

// Invalid values drop (no classes/vars); numerics clamp to their ranges;
// flags require literal true.
$fc_design_bad = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon","iconDesign":{"edge":"diagonal","shadow":"deep","bullet":"star","divider":"yes","bottom":1,"roomy":"true","border":99,"padding":999,"titleSize":4,"titleWeight":900,"titleCase":"smallcaps","titleColor":"red","bodySize":"x","leading":9,"itemGap":-5,"dividerWidth":40,"marker":"#zzz","iconRadius":100,"borderColor":"not-a-color"}} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( ! preg_match( '/rcmi-fc-grid--(edge|shadow|bullet|divider|bottom|roomy)/', $fc_design_bad ), 'fc(design): invalid enums/flags leaked into classes' );
rcmi_check( false === strpos( $fc_design_bad, '--rcmi-fc-title-weight' ) && false === strpos( $fc_design_bad, '--rcmi-fc-title-case' ) && false === strpos( $fc_design_bad, '--rcmi-fc-title-color' ) && false === strpos( $fc_design_bad, '--rcmi-fc-body-size' ) && false === strpos( $fc_design_bad, '--rcmi-fc-marker' ) && false === strpos( $fc_design_bad, '--rcmi-fc-border-color' ), 'fc(design): invalid vars leaked' );
rcmi_check( false !== strpos( $fc_design_bad, '--rcmi-fc-border:12px' ) && false !== strpos( $fc_design_bad, '--rcmi-fc-design-padding:72px' ) && false !== strpos( $fc_design_bad, '--rcmi-fc-title-size:14px' ) && false !== strpos( $fc_design_bad, '--rcmi-fc-leading:2.2' ) && false !== strpos( $fc_design_bad, '--rcmi-fc-item-gap:0px' ) && false !== strpos( $fc_design_bad, '--rcmi-fc-divider-width:8px' ) && false !== strpos( $fc_design_bad, '--rcmi-fc-icon-radius:48px' ), 'fc(design): clamps wrong' );
rcmi_check( false !== strpos( $fc_design_bad, 'rcmi-fc-grid--title-size' ), 'fc(design): valid titleSize must emit title-size presence class' );

// Malformed types (arrays, objects, '20px' strings, string weights) are
// dropped entirely — the sanitizers only accept real scalars.
$fc_design_malformed = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon","iconDesign":{"marker":["#fff"],"titleColor":{"x":1},"border":[3],"titleSize":"20px","titleWeight":"700","itemGap":true}} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( ! preg_match( '/--rcmi-fc-(marker|title-color|border|title-size|title-weight|item-gap)/', $fc_design_malformed ), 'fc(design): malformed types leaked into vars' );
rcmi_check( ! preg_match( '/rcmi-fc-grid--title-/', $fc_design_malformed ), 'fc(design): malformed types leaked into classes' );

// A design that sets no heading keys emits no heading classes or vars —
// the title keeps its theme styling untouched.
$fc_design_notitle = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardType":"icon","iconDesign":{"border":3,"padding":24}} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T","text":"x"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_design_notitle, '--rcmi-fc-border:3px' ) && false !== strpos( $fc_design_notitle, '--rcmi-fc-design-padding:24px' ), 'fc(design): border/padding vars missing' );
rcmi_check( false === strpos( $fc_design_notitle, 'rcmi-fc-grid--title-' ) && false === strpos( $fc_design_notitle, '--rcmi-fc-title-' ), 'fc(design): heading classes/vars emitted without heading keys' );

// ---------------------------------------------------------------------------
// Shared card layout — cardMaxWidth + cardAlignment on both parents
// ---------------------------------------------------------------------------

// feature-cards: cap + center emits the flex class and all three vars.
$fc_lay = do_blocks(
	'<!-- wp:rcmi/feature-cards {"columns":3,"cardMaxWidth":360,"cardAlignment":"center"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_lay, 'rcmi-card-layout rcmi-card-layout--center' ), 'fc(layout): card layout classes missing' );
rcmi_check( false !== strpos( $fc_lay, '--rcmi-card-max-width:360px' ), 'fc(layout): max width var missing' );
rcmi_check( false !== strpos( $fc_lay, '--rcmi-card-justify:center' ), 'fc(layout): justify var missing' );
rcmi_check( false !== strpos( $fc_lay, '--rcmi-card-columns:3' ), 'fc(layout): columns var missing' );

// Right alignment only (no cap) still opts in.
$fc_lay_r = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardAlignment":"right"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_lay_r, 'rcmi-card-layout--right' ), 'fc(layout): right alignment class missing' );
rcmi_check( false !== strpos( $fc_lay_r, '--rcmi-card-justify:flex-end' ), 'fc(layout): right should map to flex-end' );
rcmi_check( false !== strpos( $fc_lay_r, '--rcmi-card-max-width:100%' ), 'fc(layout): no cap should emit 100%' );

// Invalid values clamp/fallback: cap clamps to 800, unknown alignment to left.
$fc_lay_bad = do_blocks(
	'<!-- wp:rcmi/feature-cards {"columns":9,"cardMaxWidth":9999,"cardAlignment":"diagonal"} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false !== strpos( $fc_lay_bad, '--rcmi-card-max-width:800px' ), 'fc(layout): cap above 800 should clamp to 800' );
rcmi_check( false !== strpos( $fc_lay_bad, '--rcmi-card-justify:flex-start' ), 'fc(layout): unknown alignment should map to flex-start' );
rcmi_check( false !== strpos( $fc_lay_bad, '--rcmi-card-columns:3' ), 'fc(layout): invalid columns should fall back to 3 in the var' );
$fc_lay_zero = do_blocks(
	'<!-- wp:rcmi/feature-cards {"cardMaxWidth":-50} -->'
	. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
	. '<!-- /wp:rcmi/feature-cards -->'
);
rcmi_check( false === strpos( $fc_lay_zero, 'rcmi-card-layout' ), 'fc(layout): negative cap should be treated as unset' );

// Positive caps below the 200px floor clamp up, on both parents.
foreach ( array( 1, 199 ) as $low_w ) {
	$fc_lay_low = do_blocks(
		'<!-- wp:rcmi/feature-cards {"cardMaxWidth":' . $low_w . '} -->'
		. '<!-- wp:rcmi/feature-card {"title":"T"} /-->'
		. '<!-- /wp:rcmi/feature-cards -->'
	);
	rcmi_check( false !== strpos( $fc_lay_low, '--rcmi-card-max-width:200px' ), 'fc(layout): cap ' . $low_w . ' should clamp up to 200' );
	$dir_lay_low = rcmi_render( 'rcmi/directory', array(
		'cardMaxWidth' => $low_w,
		'people'       => array( array( 'name' => 'P' ) ),
	) );
	rcmi_check( false !== strpos( $dir_lay_low, '--rcmi-card-max-width:200px' ), 'dir(layout): cap ' . $low_w . ' should clamp up to 200' );
}

// directory: same controls, applied over the legacy `people` render path.
$dir_lay = rcmi_render( 'rcmi/directory', array(
	'columns'       => 4,
	'cardMaxWidth'  => 400,
	'cardAlignment' => 'right',
	'people'        => array( array( 'name' => 'Capped Person' ) ),
) );
rcmi_check( false !== strpos( $dir_lay, 'rcmi-card-layout--right' ), 'dir(layout): right alignment class missing' );
rcmi_check( false !== strpos( $dir_lay, '--rcmi-card-max-width:400px' ), 'dir(layout): max width var missing' );
rcmi_check( false !== strpos( $dir_lay, '--rcmi-card-justify:flex-end' ), 'dir(layout): justify var missing' );
rcmi_check( false !== strpos( $dir_lay, '--rcmi-card-columns:4' ), 'dir(layout): columns var missing' );
$dir_lay_def = rcmi_render( 'rcmi/directory', array(
	'people' => array( array( 'name' => 'Default Person' ) ),
) );
rcmi_check( false === strpos( $dir_lay_def, 'rcmi-card-layout' ), 'dir(layout): default should not opt into the flex card layout' );
$dir_lay_bad = rcmi_render( 'rcmi/directory', array(
	'cardMaxWidth'  => 'abc',
	'cardAlignment' => 'upside',
	'people'        => array( array( 'name' => 'Bad Person' ) ),
) );
rcmi_check( false === strpos( $dir_lay_bad, 'rcmi-card-layout' ), 'dir(layout): non-numeric cap + bad alignment should be treated as unset' );

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

if ( $GLOBALS['rcmi_errors'] ) {
	WP_CLI::error( "rcmi-toolkit block checks failed:\n - " . implode( "\n - ", $GLOBALS['rcmi_errors'] ) );
} else {
	WP_CLI::success( 'All rcmi block checks passed.' );
}
