( function ( wp ) {
	'use strict';

	var el = wp.element.createElement;
	var Fragment = wp.element.Fragment;
	var useState = wp.element.useState;
	var useRef = wp.element.useRef;
	var useEffect = wp.element.useEffect;
	var useSelect = wp.data.useSelect;
	var registerBlockType = wp.blocks.registerBlockType;
	var RangeControl = wp.components.RangeControl;
	var FocalPointPicker = wp.components.FocalPointPicker;
	var SelectControl = wp.components.SelectControl;
	var ToggleControl = wp.components.ToggleControl;
	var useBlockProps = wp.blockEditor.useBlockProps;
	var InspectorControls = wp.blockEditor.InspectorControls;
	var PanelBody = wp.components.PanelBody;
	var TabPanel = wp.components.TabPanel;
	var TextControl = wp.components.TextControl;
	var TextareaControl = wp.components.TextareaControl;
	var MediaUpload = wp.blockEditor.MediaUpload;
	var MediaUploadCheck = wp.blockEditor.MediaUploadCheck;
	var RichText = wp.blockEditor.RichText;
	var InnerBlocks = wp.blockEditor.InnerBlocks;
	var BlockControls = wp.blockEditor.BlockControls;
	var AlignmentControl = wp.blockEditor.AlignmentControl;
	var ToolbarGroup = wp.components.ToolbarGroup;
	var ToolbarButton = wp.components.ToolbarButton;
	var ToolbarDropdownMenu = wp.components.ToolbarDropdownMenu;
	var ColorPalette = wp.components.ColorPalette;
	var BaseControl = wp.components.BaseControl;
	var Button = wp.components.Button;
	var __ = wp.i18n.__;
	var addFilter = wp.hooks.addFilter;
	var RcmiTableCellEditor = window.RcmiTableCellEditor;

	addFilter( 'blocks.registerBlockType', 'rcmi-toolkit/blog-hero-height-attributes', function ( settings, name ) {
		if ( name !== 'core/group' ) {
			return settings;
		}
		settings.attributes = Object.assign( {}, settings.attributes, {
			rcmiBlogHeroCustomHeight: { type: 'boolean', default: false },
			rcmiBlogHeroDesktopHeight: { type: 'number', default: 70 },
			rcmiBlogHeroMobileHeight: { type: 'number', default: 65 }
		} );
		return settings;
	} );

	addFilter( 'editor.BlockEdit', 'rcmi-toolkit/blog-hero-height-control', function ( BlockEdit ) {
		return function ( props ) {
			var className = props.attributes.className || '';
			if ( props.name !== 'core/group' || className.split( /\s+/ ).indexOf( 'rcmi-blog-hero' ) === -1 ) {
				return el( BlockEdit, props );
			}
			return el( Fragment, null,
				el( BlockEdit, props ),
				el( InspectorControls, null,
					el( PanelBody, { title: __( 'Blog Hero Height', 'rcmi-toolkit' ), initialOpen: true },
						el( ToggleControl, {
							label: __( 'Use custom heights', 'rcmi-toolkit' ),
							checked: props.attributes.rcmiBlogHeroCustomHeight,
							onChange: function ( value ) { props.setAttributes( { rcmiBlogHeroCustomHeight: value } ); }
						} ),
						props.attributes.rcmiBlogHeroCustomHeight ? el( Fragment, null,
							el( RangeControl, {
								label: __( 'Desktop height (vh)', 'rcmi-toolkit' ),
								value: props.attributes.rcmiBlogHeroDesktopHeight,
								onChange: function ( value ) { props.setAttributes( { rcmiBlogHeroDesktopHeight: value } ); },
								min: 60,
								max: 100,
								step: 1
							} ),
							el( RangeControl, {
								label: __( 'Mobile height (vh)', 'rcmi-toolkit' ),
								value: props.attributes.rcmiBlogHeroMobileHeight,
								onChange: function ( value ) { props.setAttributes( { rcmiBlogHeroMobileHeight: value } ); },
								min: 60,
								max: 100,
								step: 1,
								help: __( 'Applies below 768px.', 'rcmi-toolkit' )
							} )
						) : null
					)
				)
			);
		};
	} );

	addFilter( 'blocks.getSaveContent.extraProps', 'rcmi-toolkit/blog-hero-height-style', function ( extraProps, blockType, attributes ) {
		var className = attributes.className || '';
		if ( blockType.name !== 'core/group' || className.split( /\s+/ ).indexOf( 'rcmi-blog-hero' ) === -1 ) {
			return extraProps;
		}
		extraProps.style = Object.assign( {}, extraProps.style );
		if ( attributes.rcmiBlogHeroCustomHeight ) {
			extraProps.style[ '--rcmi-blog-hero-desktop-height' ] = attributes.rcmiBlogHeroDesktopHeight + 'vh';
			extraProps.style[ '--rcmi-blog-hero-mobile-height' ] = attributes.rcmiBlogHeroMobileHeight + 'vh';
		}
		return extraProps;
	} );

	addFilter( 'editor.BlockListBlock', 'rcmi-toolkit/blog-hero-height-preview', function ( BlockListBlock ) {
		return function ( props ) {
			var attributes = props.attributes || {};
			var className = attributes.className || '';
			if ( props.name !== 'core/group' || className.split( /\s+/ ).indexOf( 'rcmi-blog-hero' ) === -1 ) {
				return el( BlockListBlock, props );
			}
			var wrapperProps = Object.assign( {}, props.wrapperProps );
			wrapperProps.style = Object.assign( {}, wrapperProps.style );
			if ( attributes.rcmiBlogHeroCustomHeight ) {
				wrapperProps.style[ '--rcmi-blog-hero-desktop-height' ] = attributes.rcmiBlogHeroDesktopHeight + 'vh';
				wrapperProps.style[ '--rcmi-blog-hero-mobile-height' ] = attributes.rcmiBlogHeroMobileHeight + 'vh';
			}
			return el( BlockListBlock, Object.assign( {}, props, { wrapperProps: wrapperProps } ) );
		};
	} );

	// ============================================================
	// MobileImagePicker — stable top-level component.
	// Provides a canvas-based 2:3 portrait cropper for mobile images.
	// Extracted from the parallax block's edit() so it is not recreated
	// on every render (which caused crop-modal state loss).
	// ============================================================
	var MobileImagePicker = function ( props ) {
		var label = props.label;
		var mobileUrl = props.mobileUrl;
		var onSelect = props.onSelect;
		var onRemove = props.onRemove;

		// cropImage: null = no modal, {url,id,nw,nh} = showing crop
		var cropImage = useState( null );
		var displayW = useState( 0 );
		var displayH = useState( 0 );
		var cropX = useState( 0 );  // crop box offset in display px
		var cropY = useState( 0 );
		var uploading = useState( false );
		var dragRef = useRef( null );
		var imgRef = useRef( null );

		// Max display width for the crop modal
		var MAX_DISPLAY = 400;

		// Compute crop box size (largest 2:3 box within displayed image)
		var boxW, boxH;
		if ( displayW[0] && displayH[0] ) {
			var imgAR = displayW[0] / displayH[0];
			var cropAR = 2 / 3;
			if ( imgAR > cropAR ) {
				// Image wider than 2:3 → box height = image height
				boxH = displayH[0];
				boxW = boxH * cropAR;
			} else {
				// Image taller than 2:3 → box width = image width
				boxW = displayW[0];
				boxH = boxW / cropAR;
			}
		}

		var handleMediaSelect = function ( media ) {
			var img = new Image();
			img.onload = function () {
				var scale = Math.min( 1, MAX_DISPLAY / img.naturalWidth );
				var dw = Math.round( img.naturalWidth * scale );
				var dh = Math.round( img.naturalHeight * scale );
				displayW[1]( dw );
				displayH[1]( dh );
				// Center the crop box
				cropX[1]( Math.round( ( dw - ( dh * 2 / 3 > dw ? dw : dh * 2 / 3 ) ) / 2 ) );
				cropY[1]( Math.round( ( dh - ( dw * 3 / 2 > dh ? dh : dw * 3 / 2 ) ) / 2 ) );
				cropImage[1]( { url: media.url, id: media.id, nw: img.naturalWidth, nh: img.naturalHeight } );
			};
			img.src = media.url;
		};

		// Recompute centered crop box when image loads
		useEffect( function () {
			if ( cropImage[0] && displayW[0] && displayH[0] ) {
				var ar = displayW[0] / displayH[0];
				var bw, bh;
				if ( ar > 2 / 3 ) {
					bh = displayH[0];
					bw = bh * 2 / 3;
				} else {
					bw = displayW[0];
					bh = bw * 3 / 2;
				}
				cropX[1]( Math.round( ( displayW[0] - bw ) / 2 ) );
				cropY[1]( Math.round( ( displayH[0] - bh ) / 2 ) );
			}
		}, [ cropImage[0], displayW[0], displayH[0] ] );

		var handleCrop = function () {
			if ( ! cropImage[0] ) { return; }
			uploading[1]( true );

			var scale = cropImage[0].nw / displayW[0];
			var bw, bh;
			if ( displayW[0] / displayH[0] > 2 / 3 ) {
				bh = displayH[0]; bw = bh * 2 / 3;
			} else {
				bw = displayW[0]; bh = bw * 3 / 2;
			}
			var sx = Math.round( cropX[0] * scale );
			var sy = Math.round( cropY[0] * scale );
			var sw = Math.round( bw * scale );
			var sh = Math.round( bh * scale );

			var img = new Image();
			img.crossOrigin = 'anonymous';
			img.onload = function () {
				var canvas = document.createElement( 'canvas' );
				canvas.width = sw;
				canvas.height = sh;
				var ctx = canvas.getContext( '2d' );
				ctx.drawImage( img, sx, sy, sw, sh, 0, 0, sw, sh );
				canvas.toBlob( function ( blob ) {
					var formData = new FormData();
					formData.append( 'file', blob, 'mobile-crop-' + Date.now() + '.png' );
					wp.apiFetch( {
						path: '/wp/v2/media',
						method: 'POST',
						body: formData
					} ).then( function ( response ) {
						onSelect( response.id, response.source_url );
						cropImage[1]( null );
						uploading[1]( false );
					} ).catch( function ( err ) {
						uploading[1]( false );
						window.alert( 'Upload failed: ' + ( err.message || 'Unknown error' ) );
					} );
				}, 'image/png' );
			};
			img.src = cropImage[0].url;
		};

		// Drag handlers for crop box
		var onMouseDown = function ( e ) {
			e.preventDefault();
			dragRef.current = {
				startX: e.clientX,
				startY: e.clientY,
				origX: cropX[0],
				origY: cropY[0]
			};
			var onMove = function ( ev ) {
				if ( ! dragRef.current ) { return; }
				var dx = ev.clientX - dragRef.current.startX;
				var dy = ev.clientY - dragRef.current.startY;
				var nx = dragRef.current.origX + dx;
				var ny = dragRef.current.origY + dy;
				// Clamp within image bounds
				nx = Math.max( 0, Math.min( nx, displayW[0] - boxW ) );
				ny = Math.max( 0, Math.min( ny, displayH[0] - boxH ) );
				cropX[1]( nx );
				cropY[1]( ny );
			};
			var onUp = function () {
				dragRef.current = null;
				document.removeEventListener( 'mousemove', onMove );
				document.removeEventListener( 'mouseup', onUp );
			};
			document.addEventListener( 'mousemove', onMove );
			document.addEventListener( 'mouseup', onUp );
		};

		return el( 'div', null,
			// Label + choose button
			el( 'label', { style: { display: 'block', fontWeight: '600', marginBottom: '4px', marginTop: '12px' } }, __( 'Mobile image (portrait crop)', 'rcmi-toolkit' ) ),
			el( MediaUpload, {
				onSelect: handleMediaSelect,
				allowedTypes: 'image',
				value: 0,
				render: function ( obj ) {
					return el( wp.components.Button, {
						onClick: obj.open,
						variant: 'secondary',
						className: 'rcmi-image-picker-btn'
					}, mobileUrl ? __( 'Replace Mobile Image (Crop)', 'rcmi-toolkit' ) : __( 'Choose Mobile Image (Crop)', 'rcmi-toolkit' ) );
				}
			} ),
			// Preview + remove
			mobileUrl ? el( 'div', { className: 'rcmi-image-preview' },
				el( 'img', { src: mobileUrl, alt: label + ' (mobile)' } ),
				el( wp.components.Button, {
					onClick: onRemove,
					variant: 'tertiary',
					isDestructive: true
				}, __( 'Remove mobile image', 'rcmi-toolkit' ) )
			) : null,
			el( 'p', { style: { color: '#666', fontSize: '12px', marginTop: '4px' } },
				__( 'Crop to portrait (2:3 ratio). Used on screens <768px with object-fit:cover.', 'rcmi-toolkit' )
			),
			// Crop modal
			cropImage[0] ? el( wp.components.Modal, {
				title: __( 'Crop to Portrait (2:3)', 'rcmi-toolkit' ),
				onRequestClose: function () { cropImage[1]( null ); },
				shouldCloseOnClickOutside: ! uploading[0],
				shouldCloseOnEsc: ! uploading[0],
				style: { maxWidth: '500px' }
			},
				el( 'div', { style: { position: 'relative', display: 'inline-block', userSelect: 'none' } },
					el( 'img', {
						ref: function ( r ) { imgRef.current = r; },
						src: cropImage[0].url,
						alt: '',
						style: { display: 'block', maxWidth: MAX_DISPLAY + 'px', height: 'auto' }
					} ),
					// Dark overlay
					el( 'div', {
						style: {
							position: 'absolute', top: 0, left: 0,
							width: '100%', height: '100%',
							background: 'rgba(0,0,0,0.5)',
							pointerEvents: 'none'
						}
					} ),
					// Crop box "hole" — use box-shadow trick to cut out
					el( 'div', {
						onMouseDown: onMouseDown,
						style: {
							position: 'absolute',
							left: cropX[0] + 'px',
							top: cropY[0] + 'px',
							width: ( boxW || 0 ) + 'px',
							height: ( boxH || 0 ) + 'px',
							cursor: 'move',
							boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)',
							border: '2px solid #fff',
							background: 'transparent'
						}
					} )
				),
				el( 'div', { style: { display: 'flex', gap: '8px', marginTop: '16px', justifyContent: 'flex-end' } },
					uploading[0] ? el( wp.components.Spinner ) : null,
					el( wp.components.Button, {
						onClick: function () { cropImage[1]( null ); },
						variant: 'tertiary',
						disabled: uploading[0]
					}, __( 'Cancel', 'rcmi-toolkit' ) ),
					el( wp.components.Button, {
						onClick: handleCrop,
						variant: 'primary',
						disabled: uploading[0]
					}, __( 'Crop & Save', 'rcmi-toolkit' ) )
				)
			) : null
		);
	};

	// UH brand color palette (matches theme.json). Used as the default
	// swatch set for ColorPalette controls in our custom blocks.
	var UH_COLORS = [
		{ name: 'White',          color: '#FFFFFF', slug: 'uh-white' },
		{ name: 'Black',          color: '#000000', slug: 'uh-black' },
		{ name: 'UH Red',         color: '#C8102E', slug: 'uh-red' },
		{ name: 'Slate',          color: '#54585A', slug: 'uh-slate' },
		{ name: 'Brick',          color: '#960C22', slug: 'uh-brick' },
		{ name: 'Chocolate',      color: '#640817', slug: 'uh-chocolate' },
		{ name: 'Cream',          color: '#FFF9D9', slug: 'uh-cream' },
		{ name: 'Gray',           color: '#888B8D', slug: 'uh-gray' },
		{ name: 'Gold',           color: '#F6BE00', slug: 'uh-gold' },
		{ name: 'Mustard',        color: '#D89B00', slug: 'uh-mustard' },
		{ name: 'Ocher',          color: '#B97800', slug: 'uh-ocher' },
		{ name: 'Teal',           color: '#00B388', slug: 'uh-teal' },
		{ name: 'Green',          color: '#00866C', slug: 'uh-green' },
		{ name: 'Forest',         color: '#005950', slug: 'uh-forest' },
		{ name: 'Background Alt', color: '#F4F5F5', slug: 'bg-alt' },
		{ name: 'Background Dark',color: '#101112', slug: 'bg-dark' },
		{ name: 'Border',         color: '#DEE1E2', slug: 'border' }
	];

	// ============================================================
	// Compact color selector: a small swatch button that opens a
	// dropdown with UH brand color swatches + custom color picker.
	// Saves vertical space vs. the full inline ColorPalette.
	// ============================================================
	function renderColorSelector( label, value, onChange ) {
		return el( 'div', { style: { marginBottom: '12px' } },
			el( 'label', { style: { display: 'block', fontWeight: '600', marginBottom: '4px', fontSize: '11px' } }, label ),
			el( Dropdown, {
				renderToggle: function ( ref ) {
					return el( wp.components.Button, {
						onClick: ref.onToggle,
						'aria-expanded': ref.isOpen,
						variant: 'secondary',
						style: { width: '100%', justifyContent: 'flex-start', padding: '4px 8px', height: '28px' }
					},
						el( 'span', {
							style: {
								display: 'inline-block', width: '16px', height: '16px',
								borderRadius: '50%', marginRight: '8px',
								background: value || 'transparent',
								border: value ? '1px solid #ccc' : '1px dashed #ccc',
								verticalAlign: 'middle'
							}
						} ),
						el( 'span', { style: { fontSize: '12px', verticalAlign: 'middle' } },
							value ? value : __( 'Select color', 'rcmi-toolkit' )
						)
					);
				},
				renderContent: function () {
					return el( 'div', { style: { padding: '8px', width: '220px' } },
						el( ColorPalette, {
							value: value,
							colors: UH_COLORS,
							onChange: function ( color ) {
								onChange( color || '' );
							},
							disableCustomColors: false,
							clearable: true
						} )
					);
				}
			} )
		);
	}

	// ============================================================
	// Reusable multi-stop gradient picker.
	// Builds inspector controls for up to 6 color stops with
	// color, opacity, and position, plus type (linear/radial)
	// and angle (for linear). Returns an array of elements.
	// ============================================================

	function hexToRgba( hex, alpha ) {
		var h = ( hex || '#ffffff' ).replace( '#', '' );
		if ( h.length === 3 ) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
		var r = parseInt( h.substr( 0, 2 ), 16 );
		var g = parseInt( h.substr( 2, 2 ), 16 );
		var b = parseInt( h.substr( 4, 2 ), 16 );
		// Use isNaN check, not || (0 is falsy but valid for black #000000)
		if ( isNaN( r ) ) { r = 255; }
		if ( isNaN( g ) ) { g = 255; }
		if ( isNaN( b ) ) { b = 255; }
		return 'rgba(' + r + ',' + g + ',' + b + ',' + ( alpha != null ? alpha : 1 ) + ')';
	}

	function buildGradientCSS( stops, type, angle ) {
		if ( ! stops || ! stops.length ) { return 'transparent'; }
		var parts = stops.map( function ( s ) {
			return hexToRgba( s.color, s.opacity ) + ' ' + ( s.position || 0 ) + '%';
		} );
		if ( type === 'radial' ) {
			return 'radial-gradient(circle at center, ' + parts.join( ', ' ) + ')';
		}
		return 'linear-gradient(' + ( angle || 90 ) + 'deg, ' + parts.join( ', ' ) + ')';
	}

	// Default 3-stop gradient (matches the old hardcoded scrim).
	function defaultScrimStops( baseColor, baseOpacity ) {
		return [
			{ color: baseColor || '#f8f5ee', opacity: baseOpacity != null ? baseOpacity : 0.85, position: 0 },
			{ color: baseColor || '#f8f5ee', opacity: ( baseOpacity != null ? baseOpacity : 0.85 ) * 0.4, position: 40 },
			{ color: baseColor || '#f8f5ee', opacity: 0, position: 65 }
		];
	}

	// Render the gradient picker controls.
	// onChange( newStops, newType, newAngle ) is called with updated values.
	function renderGradientPicker( stops, type, angle, onChange ) {
		var maxStops = 6;
		stops = stops && stops.length ? stops : defaultScrimStops( '#ffffff', 0.9 );
		type = type || 'linear';
		angle = angle != null ? angle : 90;

		function updateStop( idx, key, val ) {
			var newStops = stops.map( function ( s, i ) {
				var ns = Object.assign( {}, s );
				if ( i === idx ) { ns[ key ] = val; }
				return ns;
			} );
			onChange( newStops, type, angle );
		}

		function addStop() {
			if ( stops.length >= maxStops ) { return; }
			var lastPos = stops.length ? stops[ stops.length - 1 ].position : 50;
			var newStop = { color: '#ffffff', opacity: 0.5, position: Math.min( 100, lastPos + 20 ) };
			onChange( stops.concat( [ newStop ] ), type, angle );
		}

		function removeStop( idx ) {
			if ( stops.length <= 1 ) { return; }
			onChange( stops.filter( function ( _, i ) { return i !== idx; } ), type, angle );
		}

		var stopControls = stops.map( function ( stop, idx ) {
			return el( 'div', {
				key: 'grad-stop-' + idx,
				style: { borderBottom: '1px solid #e0e0e0', paddingBottom: '12px', marginBottom: '12px' }
			},
				el( 'div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' } },
					el( 'strong', null, __( 'Stop ' + ( idx + 1 ), 'rcmi-toolkit' ) ),
					stops.length > 1 ? el( wp.components.Button, {
						onClick: function () { removeStop( idx ); },
						variant: 'tertiary',
						isDestructive: true,
						isSmall: true
					}, __( 'Remove', 'rcmi-toolkit' ) ) : null
				),
				el( 'label', { style: { display: 'block', fontWeight: '600', marginBottom: '4px' } }, __( 'Color', 'rcmi-toolkit' ) ),
				renderColorSelector( __( 'Color', 'rcmi-toolkit' ), stop.color || '#ffffff', function ( v ) { updateStop( idx, 'color', v ); } ),
				el( RangeControl, {
					label: __( 'Opacity', 'rcmi-toolkit' ),
					value: stop.opacity != null ? stop.opacity : 1,
					onChange: function ( v ) { updateStop( idx, 'opacity', v ); },
					min: 0,
					max: 1,
					step: 0.05
				} ),
				el( RangeControl, {
					label: __( 'Position (%)', 'rcmi-toolkit' ),
					value: stop.position || 0,
					onChange: function ( v ) { updateStop( idx, 'position', v ); },
					min: 0,
					max: 100,
					step: 1
				} )
			);
		} );

		return [
			// Gradient type toggle.
			el( SelectControl, {
				key: 'grad-type',
				label: __( 'Gradient type', 'rcmi-toolkit' ),
				value: type,
				options: [
					{ label: 'Linear', value: 'linear' },
					{ label: 'Radial', value: 'radial' }
				],
				onChange: function ( v ) { onChange( stops, v, angle ); }
			} ),
			// Angle control (linear only).
			type === 'linear' ? el( RangeControl, {
				key: 'grad-angle',
				label: __( 'Angle (degrees)', 'rcmi-toolkit' ),
				value: angle,
				onChange: function ( v ) { onChange( stops, type, v ); },
				min: 0,
				max: 360,
				step: 15
			} ) : null,
			// Live preview bar.
			el( 'label', {
				key: 'grad-preview-label',
				style: { display: 'block', fontWeight: '600', marginBottom: '4px' }
			}, __( 'Gradient preview', 'rcmi-toolkit' ) ),
			el( 'div', {
				key: 'grad-preview',
				style: {
					height: '40px',
					borderRadius: '4px',
					border: '1px solid #ddd',
					background: buildGradientCSS( stops, type, angle ),
					marginBottom: '16px'
				}
			} ),
			// Stop controls.
			stopControls,
			// Add stop button.
			stops.length < maxStops ? el( wp.components.Button, {
				key: 'grad-add',
				onClick: addStop,
				variant: 'secondary',
				isSmall: true,
				style: { width: '100%', justifyContent: 'center' }
			}, __( '+ Add color stop', 'rcmi-toolkit' ) ) : null
		];
	}

	// ============================================================
	// Custom inline formats: always-visible toolbar controls.
	//
	// Toolbar layout (left → right), controlled by priority:
	//   [Block icon] [Drag] [Move ↑↓]
	//   [Bold] [Italic]              ← core (priority 1-2)
	//   [Font Family ▾]              ← priority 4
	//   [Font Size ▾]                ← priority 5
	//   [Highlight]                  ← priority 6
	//   [Align text]                 ← core (priority 10)
	// ============================================================
	var registerFormatType = wp.richText.registerFormatType;
	var unregisterFormatType = wp.richText.unregisterFormatType;
	var BlockControls = wp.blockEditor.BlockControls;
	var ToolbarButton = wp.components.ToolbarButton;
	var ToolbarItem = wp.components.ToolbarItem;
	var Dropdown = wp.components.Dropdown;
	var DropdownMenu = wp.components.DropdownMenu;
	var MenuGroup = wp.components.MenuGroup;
	var MenuItem = wp.components.MenuItem;
	var ColorPalette = wp.components.ColorPalette;
	var applyFormat = wp.richText.applyFormat;
	var removeFormat = wp.richText.removeFormat;
	var getActiveFormat = wp.richText.getActiveFormat;
	var toggleFormat = wp.richText.toggleFormat;

	// Unregister core text-color so our custom one can use the same className
	try { unregisterFormatType( 'core/text-color' ); } catch ( e ) {}

	function getColors() {
		var s = wp.data.select( 'core/editor' ).getEditorSettings();
		return s.colors || [];
	}

	var fontFamilies = [
		{ slug: 'display', name: 'League Gothic', fontFamily: "'League Gothic', 'Arial Narrow', sans-serif" },
		{ slug: 'body', name: 'Source Sans 3', fontFamily: "'Source Sans 3', -apple-system, BlinkMacSystemFont, sans-serif" },
		{ slug: 'serif', name: 'Crimson Pro', fontFamily: "'Crimson Pro', Georgia, serif" }
	];

	var fontSizes = [
		{ slug: 'small', name: 'Small', size: '0.78rem' },
		{ slug: 'medium', name: 'Medium', size: '1rem' },
		{ slug: 'large', name: 'Large', size: '1.1rem' },
		{ slug: 'x-large', name: 'Extra Large', size: '1.35rem' },
		{ slug: 'xx-large', name: 'Display', size: '2rem' },
		{ slug: 'xxx-large', name: 'Hero', size: '3.75rem' }
	];

	// --- Font Family dropdown (priority 4) ---
	registerFormatType( 'rcmi/font-family', {
		title: __( 'Font Family', 'rcmi-toolkit' ),
		tagName: 'span',
		className: 'has-inline-font-family',
		attributes: { style: 'style', class: 'class' },
		priority: 4,
		edit: function ( props ) {
			var activeFont = __( 'Font Family', 'rcmi-toolkit' );
			var fmt = getActiveFormat( props.value, 'rcmi/font-family' );
			if ( fmt && fmt.attributes.style ) {
				var m = fmt.attributes.style.match( /font-family:\s*([^;]+)/ );
				if ( m ) {
					for ( var i = 0; i < fontFamilies.length; i++ ) {
						if ( fontFamilies[ i ].fontFamily === m[ 1 ].trim() ) { activeFont = fontFamilies[ i ].name; break; }
					}
				}
			}
			return el( BlockControls, null,
				el( Dropdown, {
					renderToggle: function ( ref ) {
						return el( ToolbarButton, {
							onClick: ref.onToggle,
							'aria-expanded': ref.isOpen
						}, activeFont );
					},
					renderContent: function () {
						return el( 'div', { style: { padding: '4px', minWidth: '160px' } },
							fontFamilies.map( function ( f ) {
								return el( 'button', {
									key: f.slug,
									onClick: function () {
										props.onChange( applyFormat( props.value, {
											type: 'rcmi/font-family',
											attributes: { style: 'font-family: ' + f.fontFamily, class: 'has-' + f.slug + '-font' }
										} ) );
									},
									style: { display: 'block', width: '100%', padding: '8px 12px', textAlign: 'left', fontFamily: f.fontFamily, fontSize: '14px', cursor: 'pointer', background: 'transparent', border: 'none' }
								}, f.name );
							} )
						);
					}
				} )
			);
		}
	} );

	// --- Font Size dropdown (priority 5) ---
	registerFormatType( 'rcmi/font-size', {
		title: __( 'Font Size', 'rcmi-toolkit' ),
		tagName: 'span',
		className: 'has-inline-font-size',
		attributes: { style: 'style' },
		priority: 5,
		edit: function ( props ) {
			var activeSize = __( 'Font Size', 'rcmi-toolkit' );
			var fmt = getActiveFormat( props.value, 'rcmi/font-size' );
			if ( fmt && fmt.attributes.style ) {
				var m = fmt.attributes.style.match( /font-size:\s*([^;]+)/ );
				if ( m ) {
					for ( var i = 0; i < fontSizes.length; i++ ) {
						if ( fontSizes[ i ].size === m[ 1 ].trim() ) { activeSize = fontSizes[ i ].name; break; }
					}
				}
			}
			return el( BlockControls, null,
				el( Dropdown, {
					renderToggle: function ( ref ) {
						return el( ToolbarButton, {
							onClick: ref.onToggle,
							'aria-expanded': ref.isOpen
						}, activeSize );
					},
					renderContent: function () {
						return el( 'div', { style: { padding: '4px', minWidth: '140px' } },
							fontSizes.map( function ( f ) {
								return el( 'button', {
									key: f.slug,
									onClick: function () {
										props.onChange( applyFormat( props.value, {
											type: 'rcmi/font-size',
											attributes: { style: 'font-size: ' + f.size }
										} ) );
									},
									style: { display: 'block', width: '100%', padding: '8px 12px', textAlign: 'left', fontSize: f.size, cursor: 'pointer', background: 'transparent', border: 'none' }
								}, f.name );
							} )
						);
					}
				} )
			);
		}
	} );

	// --- Line Height dropdown (priority 5.5) ---
	var lineHeights = [
		{ slug: 'tight',   name: __( 'Tight', 'rcmi-toolkit' ),   value: '0.8' },
		{ slug: 'snug',    name: __( 'Snug', 'rcmi-toolkit' ),    value: '1.0' },
		{ slug: 'normal',  name: __( 'Normal', 'rcmi-toolkit' ),  value: '1.2' },
		{ slug: 'relaxed', name: __( 'Relaxed', 'rcmi-toolkit' ), value: '1.4' },
		{ slug: 'loose',   name: __( 'Loose', 'rcmi-toolkit' ),   value: '1.6' }
	];

	registerFormatType( 'rcmi/line-height', {
		title: __( 'Line Height', 'rcmi-toolkit' ),
		tagName: 'span',
		className: 'has-inline-line-height',
		attributes: { style: 'style' },
		priority: 5.5,
		edit: function ( props ) {
			var activeLH = __( 'Line Height', 'rcmi-toolkit' );
			var fmt = getActiveFormat( props.value, 'rcmi/line-height' );
			if ( fmt && fmt.attributes.style ) {
				var m = fmt.attributes.style.match( /line-height:\s*([^;]+)/ );
				if ( m ) {
					for ( var i = 0; i < lineHeights.length; i++ ) {
						if ( lineHeights[ i ].value === m[ 1 ].trim() ) { activeLH = lineHeights[ i ].name; break; }
					}
				}
			}
			return el( BlockControls, null,
				el( Dropdown, {
					renderToggle: function ( ref ) {
						return el( ToolbarButton, {
							onClick: ref.onToggle,
							'aria-expanded': ref.isOpen
						}, activeLH );
					},
					renderContent: function () {
						return el( 'div', { style: { padding: '4px', minWidth: '140px' } },
							lineHeights.map( function ( lh ) {
								return el( 'button', {
									key: lh.slug,
									onClick: function () {
										props.onChange( applyFormat( props.value, {
											type: 'rcmi/line-height',
											attributes: { style: 'line-height: ' + lh.value }
										} ) );
									},
									style: { display: 'block', width: '100%', padding: '8px 12px', textAlign: 'left', lineHeight: lh.value, fontSize: '14px', cursor: 'pointer', background: 'transparent', border: 'none' }
								}, lh.name );
							} )
						);
					}
				} )
			);
		}
	} );

	// --- Text Color (priority 6) ---
	// Icon: "A" with a color bar underneath that reflects the active color.
	function makeTextColorIcon( color ) {
		var swatch = color || 'currentColor';
		return el( 'svg', { width: 20, height: 20, viewBox: '0 0 20 20', xmlns: 'http://www.w3.org/2000/svg', 'aria-hidden': true },
			el( 'path', { d: 'M10 2.5 4.5 15h2.2l1.1-2.8h4.4l1.1 2.8h2.2L10 2.5zm0 3.2 1.5 4.6h-3L10 5.7z', fill: 'currentColor' } ),
			el( 'rect', { x: 3.5, y: 16, width: 13, height: 2, rx: 1, fill: swatch } )
		);
	}

	registerFormatType( 'rcmi/text-color', {
		title: __( 'Text Color', 'rcmi-toolkit' ),
		tagName: 'mark',
		className: 'has-inline-color',
		attributes: { style: 'style', class: 'class' },
		priority: 6,
		edit: function ( props ) {
			var activeColor;
			var fmt = getActiveFormat( props.value, 'rcmi/text-color' );
			if ( fmt ) {
				var cls = ( fmt.attributes.class || '' ).split( /\s+/ );
				var colors = getColors();
				for ( var c = 0; c < cls.length; c++ ) {
					var match = cls[ c ].match( /^has-(.+)-color$/ );
					if ( match && match[ 1 ] !== 'inline' ) {
						for ( var i = 0; i < colors.length; i++ ) {
							if ( colors[ i ].slug === match[ 1 ] ) { activeColor = colors[ i ].color; break; }
						}
						if ( activeColor ) break;
					}
				}
				if ( ! activeColor ) {
					var style = fmt.attributes.style || '';
					var m = style.match( /(?:^|;)color:\s*([^;]+)/ );
					if ( m ) { activeColor = m[ 1 ].trim(); }
				}
			}
			return el( BlockControls, null,
				el( Dropdown, {
					renderToggle: function ( ref ) {
						return el( ToolbarButton, {
							icon: makeTextColorIcon( activeColor ),
							label: __( 'Text Color', 'rcmi-toolkit' ),
							isPressed: props.isActive,
							onClick: ref.onToggle,
							'aria-expanded': ref.isOpen
						} );
					},
					renderContent: function () {
						return el( 'div', { style: { padding: '8px' } },
							el( ColorPalette, {
								value: activeColor,
								colors: UH_COLORS,
								onChange: function ( color ) {
									if ( ! color ) {
										props.onChange( removeFormat( props.value, { type: 'rcmi/text-color' } ) );
									} else {
										var colors = UH_COLORS;
										var preset = null;
										for ( var i = 0; i < colors.length; i++ ) {
											if ( colors[ i ].color === color ) { preset = colors[ i ]; break; }
										}
										var attrs;
										if ( preset ) {
											attrs = { class: 'has-inline-color has-' + preset.slug + '-color', style: 'color:' + color + ';background-color:rgba(0, 0, 0, 0)' };
										} else {
											attrs = { class: 'has-inline-color', style: 'color:' + color + ';background-color:rgba(0, 0, 0, 0)' };
										}
										props.onChange( applyFormat( props.value, { type: 'rcmi/text-color', attributes: attrs } ) );
									}
								}
							} )
						);
					}
				} )
			);
		}
	} );

	// --- Highlight (background color, priority 7) ---
	// Icon: marker pen with a color bar that reflects the active highlight color.
	function makeHighlightIcon( color ) {
		var swatch = color || 'currentColor';
		return el( 'svg', { width: 20, height: 20, viewBox: '0 0 20 20', xmlns: 'http://www.w3.org/2000/svg', 'aria-hidden': true },
			el( 'path', { d: 'm4 13.8 7.8-7.8 3.5 3.5-7.8 7.8H4v-3.5zm8.8-8.8 1.1-1.1a1.6 1.6 0 0 1 2.3 0l.7.7a1.6 1.6 0 0 1 0 2.3l-1.1 1.1-3-3z', fill: 'currentColor' } ),
			el( 'path', { d: 'M3 17.5h14', stroke: swatch, 'stroke-width': 2.5, 'stroke-linecap': 'round' } )
		);
	}

	registerFormatType( 'rcmi/highlight', {
		title: __( 'Highlight', 'rcmi-toolkit' ),
		tagName: 'mark',
		className: 'has-inline-highlight',
		attributes: { style: 'style' },
		priority: 7,
		edit: function ( props ) {
			var activeColor;
			var fmt = getActiveFormat( props.value, 'rcmi/highlight' );
			if ( fmt && fmt.attributes.style ) {
				var m = fmt.attributes.style.match( /background-color:\s*([^;]+)/ );
				if ( m ) { activeColor = m[ 1 ].trim(); }
			}
			return el( BlockControls, null,
				el( Dropdown, {
					renderToggle: function ( ref ) {
						return el( ToolbarButton, {
							icon: makeHighlightIcon( activeColor ),
							label: __( 'Highlight', 'rcmi-toolkit' ),
							isPressed: props.isActive,
							onClick: ref.onToggle,
							'aria-expanded': ref.isOpen
						} );
					},
					renderContent: function () {
						return el( 'div', { style: { padding: '8px' } },
							el( ColorPalette, {
								value: activeColor,
								colors: UH_COLORS,
								onChange: function ( color ) {
									if ( ! color ) {
										props.onChange( removeFormat( props.value, { type: 'rcmi/highlight' } ) );
									} else {
										props.onChange( applyFormat( props.value, {
											type: 'rcmi/highlight',
											attributes: { style: 'background-color:' + color }
										} ) );
									}
								}
							} )
						);
					}
				} )
			);
		}
	} );

	// --- Underline toolbar button ---
	// core/underline is keyboard-only (Ctrl+U) by WP design — this proxy
	// adds a visible button that toggles the SAME core/underline mark,
	// so the button and shortcut interoperate on identical markup.
	registerFormatType( 'rcmi/underline', {
		title: __( 'Underline', 'rcmi-toolkit' ),
		tagName: 'span',
		className: 'rcmi-underline-proxy',
		priority: 3,
		edit: function ( props ) {
			return el( BlockControls, null,
				el( ToolbarButton, {
					icon: 'editor-underline',
					label: __( 'Underline', 'rcmi-toolkit' ),
					isPressed: !! getActiveFormat( props.value, 'core/underline' ),
					onClick: function () {
						props.onChange( toggleFormat( props.value, {
							type: 'core/underline',
							attributes: { style: 'text-decoration: underline;' },
							title: __( 'Underline', 'rcmi-toolkit' )
						} ) );
					}
				} )
			);
		}
	} );

	// Block: rcmi/quote-block
	// Large pull quote with quotation marks and citation.
	// ============================================================
	// ============================================================
	// Block: rcmi/section
	// Generic RCMI container — full-bleed section with a 1280px wrap
	// inside, matching the width/gutters every other RCMI block uses.
	// ============================================================
	registerBlockType( 'rcmi/section', {
		apiVersion: 3,
		title: __( 'RCMI Section', 'rcmi-toolkit' ),
		description: __( 'A page section that centers content at the standard RCMI width with the site\u2019s gutters and section spacing.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'grid-view',
		supports: {
			html: false,
			anchor: true,
			align: [ 'wide', 'full' ],
		},
		attributes: {
			bg:           { type: 'string', default: 'none' },
			bgCustom:     { type: 'string', default: '' },
			paddingY:     { type: 'string', default: 'normal' },
			contentWidth: { type: 'string', default: 'wide' },
		},
		edit: function ( props ) {
			var attrs = props.attributes;
			var setAttributes = props.setAttributes;
			var sectionClasses = [ 'rcmi-section' ];
			if ( attrs.bg === 'alt' || attrs.bg === 'primary' ) sectionClasses.push( 'bg-' + attrs.bg );
			if ( attrs.paddingY === 'tight' ) sectionClasses.push( '-tight' );
			if ( attrs.paddingY === 'none' ) sectionClasses.push( '-flat' );
			var wrapClasses = [ 'wrap' ];
			if ( attrs.contentWidth === 'narrow' ) wrapClasses.push( '-narrow' );
			if ( attrs.contentWidth === 'full' ) wrapClasses.push( '-full' );
			var blockProps = useBlockProps( {
				className: sectionClasses.join( ' ' ) + ' rcmi-section-editor',
				style: ( attrs.bg === 'custom' && attrs.bgCustom ) ? { backgroundColor: attrs.bgCustom } : undefined
			} );
			// Theme palette for the custom-background ColorPalette.
			var sectionColors = useSelect( function ( select ) {
				var settings = select( 'core/block-editor' ).getSettings() || {};
				return ( settings.color && settings.color.palette ) || settings.colors || [];
			}, [] );
			var bgPalette = sectionColors && sectionColors.length ? sectionColors : UH_COLORS;
			// Only seed the placeholder template when the block has no inner
			// blocks yet — same remount-safety pattern as quote-block/cta-band.
			var hasInnerBlocks = useSelect( function ( select ) {
				var block = select( 'core/block-editor' ).getBlock( props.clientId );
				return !!( block && block.innerBlocks && block.innerBlocks.length );
			}, [ props.clientId ] );
			return el( Fragment, null,
				el( InspectorControls, null,
					el( PanelBody, { title: __( 'Section', 'rcmi-toolkit' ), initialOpen: true },
						el( SelectControl, {
							label: __( 'Background', 'rcmi-toolkit' ),
							value: attrs.bg,
							options: [
								{ label: __( 'None (white)', 'rcmi-toolkit' ), value: 'none' },
								{ label: __( 'Light gray', 'rcmi-toolkit' ), value: 'alt' },
								{ label: __( 'UH Red', 'rcmi-toolkit' ), value: 'primary' },
								{ label: __( 'Custom color', 'rcmi-toolkit' ), value: 'custom' },
							],
							onChange: function ( value ) { setAttributes( { bg: value } ); }
						} ),
						attrs.bg === 'custom' ? el( Fragment, null,
							el( BaseControl, { label: __( 'Custom background', 'rcmi-toolkit' ), className: 'rcmi-color-field' },
								el( ColorPalette, {
									colors: bgPalette,
									value: attrs.bgCustom,
									clearable: true,
									onChange: function ( v ) { setAttributes( { bgCustom: v || '' } ); }
								} )
							),
							el( 'p', { className: 'rcmi-color-help' }, __( 'Paints a flat background only — inner blocks keep their own text colors.', 'rcmi-toolkit' ) )
						) : null,
						el( SelectControl, {
							label: __( 'Vertical padding', 'rcmi-toolkit' ),
							value: attrs.paddingY,
							options: [
								{ label: __( 'Normal', 'rcmi-toolkit' ), value: 'normal' },
								{ label: __( 'Compact', 'rcmi-toolkit' ), value: 'tight' },
								{ label: __( 'None', 'rcmi-toolkit' ), value: 'none' },
							],
							onChange: function ( value ) { setAttributes( { paddingY: value } ); }
						} ),
						el( SelectControl, {
							label: __( 'Content width', 'rcmi-toolkit' ),
							help: __( 'Wide matches every RCMI block (1280px). Narrow suits prose. Full keeps gutters but removes the width cap.', 'rcmi-toolkit' ),
							value: attrs.contentWidth,
							options: [
								{ label: __( 'Wide — 1280px (default)', 'rcmi-toolkit' ), value: 'wide' },
								{ label: __( 'Narrow — 820px', 'rcmi-toolkit' ), value: 'narrow' },
								{ label: __( 'Full — edge to edge', 'rcmi-toolkit' ), value: 'full' },
							],
							onChange: function ( value ) { setAttributes( { contentWidth: value } ); }
						} )
					)
				),
				el( 'section', blockProps,
					el( 'div', { className: wrapClasses.join( ' ' ) },
						el( InnerBlocks, {
							template: hasInnerBlocks ? undefined : [ [ 'core/paragraph', { placeholder: __( 'Add blocks to this section…', 'rcmi-toolkit' ) } ] ],
							templateLock: false,
							renderAppender: InnerBlocks.ButtonBlockAppender
						} )
					)
				)
			);
		},
		save: function () {
			return el( InnerBlocks.Content );
		}
	} );

	registerBlockType( 'rcmi/quote-block', {
		apiVersion: 3,
		title: __( 'RCMI Quote Block', 'rcmi-toolkit' ),
		description: __( 'Large pull quote with quotation marks and citation.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'format-quote',
		supports: {
			html: false,
			align: [ 'full', 'wide' ],
			color: {
				text: true,
				background: false,
				gradient: false,
				link: false,
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			quote:    { type: 'string', default: "Chronic disease doesn't yield to single disciplines or single institutions. It yields to relationships — built slowly, across communities, and measured in lives improved." },
			citeName: { type: 'string', default: 'RCMI Coordinating Center' },
			citeRole: { type: 'string', default: 'Guiding Principle' }
		},
		edit: function ( props ) {
			var blockProps = useBlockProps( { className: 'rcmi-quote-editor' } );
			// Reactive check: only pass the template when the block has no
			// inner blocks. This prevents the template from being re-applied
			// on re-render/re-mount (which would seed new blocks and mark
			// the post as dirty after save).
			var hasInnerBlocks = useSelect( function ( select ) {
				var block = select( 'core/block-editor' ).getBlock( props.clientId );
				return !!( block && block.innerBlocks && block.innerBlocks.length );
			}, [ props.clientId ] );
			var quoteTemplate = [
				[ 'core/paragraph', {
					placeholder: __( 'Quote text…', 'rcmi-toolkit' ),
					content: "Chronic disease doesn't yield to single disciplines or single institutions. It yields to relationships — built slowly, across communities, and measured in lives improved."
				} ],
				[ 'core/paragraph', {
					placeholder: __( 'Citation…', 'rcmi-toolkit' ),
					content: 'RCMI Coordinating Center, Guiding Principle',
					className: 'cite'
				} ]
			];
			return el( 'section', blockProps,
				el( 'div', { className: 'wrap quote-block' },
					el( 'div', { className: 'quote-mark' }, '\u201C' ),
					el( 'div', { className: 'quote-body' },
						el( InnerBlocks, {
							allowedBlocks: [ 'core/paragraph', 'core/heading', 'core/list', 'core/quote', 'core/image' ],
							template: hasInnerBlocks ? undefined : quoteTemplate,
							templateLock: false
						} )
					),
					el( 'div', { className: 'quote-mark quote-mark-close' }, '\u201D' )
				)
			);
		},
		save: function () {
			// InnerBlocks content is serialized between the block delimiters.
			// The render_callback wraps it with the quote-block layout.
			return el( InnerBlocks.Content );
		}
	} );

	// ============================================================
	// Block: rcmi/cta-band
	// Call-to-action band with heading + buttons.
	// ============================================================
	registerBlockType( 'rcmi/cta-band', {
		apiVersion: 3,
		title: __( 'RCMI CTA Band', 'rcmi-toolkit' ),
		description: __( 'A call-to-action band with heading on the left and buttons on the right.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'megaphone',
		supports: {
			html: false,
			align: [ 'full', 'wide' ],
			color: {
				text: true,
				background: false,
				gradient: false,
				link: false,
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			heading:     { type: 'string', default: 'Ready to start?' },
			text:        { type: 'string', default: 'Find the support you need to move your research forward.' },
			btn1Text:    { type: 'string', default: 'Request Support' },
			btn1Link:    { type: 'string', default: '/#start' },
			btn1Style:   { type: 'string', default: 'btn-outline' },
			btn2Text:    { type: 'string', default: 'Explore Research' },
			btn2Link:    { type: 'string', default: '/cores/#investigator' },
			btn2Style:   { type: 'string', default: 'btn-primary' }
		},
		edit: function ( props ) {
			var blockProps = useBlockProps( { className: 'rcmi-cta-editor' } );
			// Reactive check: only pass the template when the block has no
			// inner blocks (same fix as quote-block and parallax).
			var hasInnerBlocks = useSelect( function ( select ) {
				var block = select( 'core/block-editor' ).getBlock( props.clientId );
				return !!( block && block.innerBlocks && block.innerBlocks.length );
			}, [ props.clientId ] );
			var ctaTemplate = [
				[ 'core/columns', {}, [
					[ 'core/column', { className: 'cta-copy' }, [
						[ 'core/heading', {
							level: 2,
							placeholder: __( 'Heading…', 'rcmi-toolkit' ),
							content: 'Ready to start?'
						} ],
						[ 'core/paragraph', {
							placeholder: __( 'Text…', 'rcmi-toolkit' ),
							content: 'Find the support you need to move your research forward.'
						} ]
					] ],
					[ 'core/column', { className: 'cta-actions' }, [
						[ 'core/buttons', {}, [
							[ 'core/button', {
								text: 'Request Support',
								url: '/#start',
								className: 'btn-outline',
								style: {
									color: { background: 'transparent', text: '#ffffff' },
									border: { radius: '999px', color: '#ffffff', width: '1px', style: 'solid' },
									spacing: { padding: { top: '14px', right: '26px', bottom: '14px', left: '26px' } }
								}
							} ],
							[ 'core/button', {
								text: 'Explore Research',
								url: '/cores/#investigator',
								className: 'btn-primary',
								style: {
									color: { background: '#ffffff', text: '#C8102E' },
									border: { radius: '999px', color: '#ffffff', width: '1px', style: 'solid' },
									spacing: { padding: { top: '14px', right: '26px', bottom: '14px', left: '26px' } }
								}
							} ]
						] ]
					] ]
				] ]
			];
			return el( 'section', blockProps,
				el( 'div', { className: 'wrap' },
					el( 'div', { className: 'cta-band' },
						el( InnerBlocks, {
							allowedBlocks: [ 'core/columns', 'core/heading', 'core/paragraph', 'core/buttons', 'core/image', 'core/spacer', 'core/separator', 'core/group' ],
							template: hasInnerBlocks ? undefined : ctaTemplate,
							templateLock: false
						} )
					)
				)
			);
		},
		save: function () {
			// InnerBlocks content is serialized between the block delimiters.
			// The render_callback wraps it with the CTA band layout.
			return el( InnerBlocks.Content );
		}
	} );

	// ============================================================
	// Block: rcmi/impact-stats-block
	// Four-stat grid with large numbers, labels, descriptions, CTA.
	// ============================================================
	registerBlockType( 'rcmi/impact-stats-block', {
		apiVersion: 3,
		title: __( 'RCMI Impact Stats (Editable)', 'rcmi-toolkit' ),
		description: __( '1–6 stat grid with large numbers, labels, descriptions, and a CTA button.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'chart-bar',
		supports: {
			html: false,
			align: [ 'full', 'wide' ],
			color: {
				text: true,
				background: false,
				gradient: false,
				link: false,
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			statCount:  { type: 'number', default: 4 },
			stat1Value: { type: 'string', default: '62' },
			stat1Label: { type: 'string', default: 'Active Investigators' },
			stat1Desc:  { type: 'string', default: 'Researchers advancing chronic disease science across Houston and beyond.' },
			stat2Value: { type: 'string', default: '38' },
			stat2Label: { type: 'string', default: 'Community Partnerships' },
			stat2Desc:  { type: 'string', default: 'Trusted relationships helping shape relevant, equitable research.' },
			stat3Value: { type: 'string', default: '19' },
			stat3Label: { type: 'string', default: 'Counties Served' },
			stat3Desc:  { type: 'string', default: 'Research capacity and support reaching communities throughout the region.' },
			stat4Value: { type: 'string', default: '24' },
			stat4Label: { type: 'string', default: 'Active Research Projects' },
			stat4Desc:  { type: 'string', default: 'Studies translating strong ideas into meaningful real-world impact.' },
			stat5Value: { type: 'string', default: '' },
			stat5Label: { type: 'string', default: '' },
			stat5Desc:  { type: 'string', default: '' },
			stat6Value: { type: 'string', default: '' },
			stat6Label: { type: 'string', default: '' },
			stat6Desc:  { type: 'string', default: '' },
			ctaText:    { type: 'string', default: 'Learn More' },
			ctaLink:    { type: 'string', default: '/dashboard/' }
		},
		edit: function ( props ) {
			var attrs = props.attributes, setAttributes = props.setAttributes;
			var blockProps = useBlockProps( { className: 'rcmi-impact-stats-editor' } );
			var statEl = function ( n ) {
				var prefix = 'stat' + n;
				return el( 'article', { className: 'impact-stat' },
					el( RichText, {
						tagName: 'strong',
						value: attrs[prefix + 'Value'],
						onChange: function ( v ) { var u = {}; u[prefix + 'Value'] = v; setAttributes( u ); },
						placeholder: __( 'Value…', 'rcmi-toolkit' ),
						allowedFormats: [ 'core/bold', 'core/italic', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
					} ),
					el( RichText, {
						tagName: 'span',
						value: attrs[prefix + 'Label'],
						onChange: function ( v ) { var u = {}; u[prefix + 'Label'] = v; setAttributes( u ); },
						placeholder: __( 'Label…', 'rcmi-toolkit' ),
						allowedFormats: [ 'core/bold', 'core/italic', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
					} ),
					el( RichText, {
						tagName: 'p',
						value: attrs[prefix + 'Desc'],
						onChange: function ( v ) { var u = {}; u[prefix + 'Desc'] = v; setAttributes( u ); },
						placeholder: __( 'Description…', 'rcmi-toolkit' ),
						allowedFormats: [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
					} )
				);
			};
			var stats = [];
			for ( var i = 1; i <= ( attrs.statCount || 4 ); i++ ) {
				stats.push( statEl( i ) );
			}
			return el( Fragment, null,
				el( InspectorControls, null,
					el( PanelBody, { title: __( 'Layout', 'rcmi-toolkit' ), initialOpen: true },
						el( RangeControl, {
							label: __( 'Number of Stats', 'rcmi-toolkit' ),
							value: attrs.statCount || 4,
							min: 1,
							max: 6,
							onChange: function ( v ) { setAttributes( { statCount: v } ); }
						} )
					),
					el( PanelBody, { title: __( 'CTA Button', 'rcmi-toolkit' ), initialOpen: false },
						el( TextControl, { label: __( 'Button Text', 'rcmi-toolkit' ), value: attrs.ctaText, onChange: function ( v ) { setAttributes( { ctaText: v } ); } } ),
						el( TextControl, { label: __( 'Button Link', 'rcmi-toolkit' ), value: attrs.ctaLink, onChange: function ( v ) { setAttributes( { ctaLink: v } ); } } )
					)
				),
				el( 'div', blockProps,
					el( 'div', { className: 'wrap impact-stats-wrap' },
						el( 'div', { className: 'impact-stats', style: { gridTemplateColumns: 'repeat(' + ( attrs.statCount || 4 ) + ', 1fr)' } },
							stats,
							el( 'div', { className: 'impact-stats-cta' },
								el( 'a', { href: attrs.ctaLink, className: 'btn btn-primary',
													style: { borderRadius: ( attrs.buttonRadius != null ? attrs.buttonRadius : 999 ) + 'px' }, onClick: function ( e ) { e.preventDefault(); } }, attrs.ctaText + ' \u2192' )
							)
						)
					)
				)
			);
		},
		save: function () {
			// Server-side rendered (dynamic block).
			return null;
		}
	} );

	// ============================================================
	// Block: rcmi/role-selector-block
	// "I am..." section with 6 role cards.
	// ============================================================
	registerBlockType( 'rcmi/role-selector-block', {
		apiVersion: 3,
		title: __( 'RCMI Role Selector (Editable)', 'rcmi-toolkit' ),
		description: __( '"I am..." section with role cards for different audiences.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'groups',
		supports: {
			html: false,
			align: [ 'full', 'wide' ],
			color: {
				text: true,
				background: false,
				gradient: false,
				link: false,
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			eyebrow: { type: 'string', default: 'Start Collaborating' },
			heading: { type: 'string', default: 'I am\u2026' },
			note:    { type: 'string', default: 'Choose the path that fits you best. Every route leads to the resources most relevant to you.' },
			roles: { type: 'array', default: [
				{ title: 'An early-stage investigator', desc: 'Find pilot funding, mentoring, and training pathways to launch your research.', link: '/cores/#investigator' },
				{ title: 'A community organization', desc: 'Join the Community Advisory Board or propose a shared research priority.', link: '/cores/#community' },
				{ title: 'A student', desc: 'Explore training opportunities and see where your research idea could go.', link: '/journey/' },
				{ title: 'A faculty member', desc: 'Request biostatistics, data science, or research navigation support.', link: '/cores/#research' },
				{ title: 'A healthcare organization', desc: 'Explore implementation support and shared chronic-disease priorities.', link: '/partners/' },
				{ title: 'A funder', desc: 'Review outcomes, publications, and funding leveraged to date.', link: '/publications/' }
			] },
			scrimStops: { type: 'array', default: [
				{ color: '#ffffff', opacity: 0.9, position: 0 },
				{ color: '#ffffff', opacity: 0.54, position: 50 },
				{ color: '#ffffff', opacity: 0, position: 100 }
			] },
			scrimType: { type: 'string', default: 'linear' },
			scrimAngle: { type: 'number', default: 125 },
			bgImageId: { type: 'number', default: 0 },
			bgImageUrl: { type: 'string', default: '' }
		},
		edit: function ( props ) {
			var attrs = props.attributes, setAttributes = props.setAttributes;
			var blockProps = useBlockProps( {
			className: 'rcmi-role-selector-editor collaborating-section',
			style: attrs.bgImageUrl ? {
				backgroundImage: 'url(' + attrs.bgImageUrl + ')',
				backgroundSize: 'cover',
				backgroundPosition: 'center'
			} : undefined
		} );
			var roles = attrs.roles || [];

			var updateRole = function ( idx, key, val ) {
				var newRoles = roles.map( function ( r, i ) {
					if ( i !== idx ) return r;
					var nr = Object.assign( {}, r );
					nr[ key ] = val;
					return nr;
				} );
				setAttributes( { roles: newRoles } );
			};
			var addRole = function () {
				setAttributes( { roles: roles.concat( [ { title: '', desc: '', link: '#' } ] ) } );
			};
			var removeRole = function ( idx ) {
				if ( roles.length <= 1 ) return;
				setAttributes( { roles: roles.filter( function ( _, i ) { return i !== idx; } ) } );
			};

			// Roles management panel: add/remove/reorder role cards.
			var rolesPanel = el( PanelBody, { title: __( 'Role Cards', 'rcmi-toolkit' ), initialOpen: false },
				roles.map( function ( role, idx ) {
					return el( 'div', { key: 'role-mgmt-' + idx, style: { borderBottom: '1px solid #f0f0f0', paddingBottom: '10px', marginBottom: '10px' } },
						el( 'div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' } },
							el( 'span', { style: { fontSize: '12px', fontWeight: '600' } }, __( 'Card ' + ( idx + 1 ), 'rcmi-toolkit' ) ),
							el( 'div', null,
								idx > 0 ? el( wp.components.Button, {
									onClick: function () {
										var newRoles = roles.slice();
										var tmp = newRoles[ idx - 1 ];
										newRoles[ idx - 1 ] = newRoles[ idx ];
										newRoles[ idx ] = tmp;
										setAttributes( { roles: newRoles } );
									},
									variant: 'tertiary', isSmall: true, icon: 'arrow-up-alt2'
								} ) : null,
								idx < roles.length - 1 ? el( wp.components.Button, {
									onClick: function () {
										var newRoles = roles.slice();
										var tmp = newRoles[ idx + 1 ];
										newRoles[ idx + 1 ] = newRoles[ idx ];
										newRoles[ idx ] = tmp;
										setAttributes( { roles: newRoles } );
									},
									variant: 'tertiary', isSmall: true, icon: 'arrow-down-alt2'
								} ) : null,
								roles.length > 1 ? el( wp.components.Button, {
									onClick: function () { removeRole( idx ); },
									variant: 'tertiary', isDestructive: true, isSmall: true
								}, __( 'Remove', 'rcmi-toolkit' ) ) : null
							)
						),
						el( TextControl, { label: __( 'Title', 'rcmi-toolkit' ), value: role.title, onChange: function ( v ) { updateRole( idx, 'title', v ); } } ),
						el( TextareaControl, { label: __( 'Description', 'rcmi-toolkit' ), value: role.desc, onChange: function ( v ) { updateRole( idx, 'desc', v ); } } ),
						el( TextControl, { label: __( 'Link URL', 'rcmi-toolkit' ), value: role.link, onChange: function ( v ) { updateRole( idx, 'link', v ); } } )
					);
				} ),
				el( wp.components.Button, {
					onClick: function () { addRole(); },
					variant: 'secondary', isSmall: true, style: { marginTop: '10px' }
				}, __( '+ Add Card', 'rcmi-toolkit' ) )
			);

			var roleEl = function ( role, idx ) {
				return el( 'a', { key: 'role-' + idx, href: role.link, className: 'role-card', onClick: function ( e ) { e.preventDefault(); } },
					el( RichText, {
						tagName: 'h4',
						value: role.title,
						onChange: function ( v ) { updateRole( idx, 'title', v ); },
						placeholder: __( 'Role title…', 'rcmi-toolkit' ),
						allowedFormats: [ 'core/bold', 'core/italic', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
					} ),
					el( RichText, {
						tagName: 'p',
						value: role.desc,
						onChange: function ( v ) { updateRole( idx, 'desc', v ); },
						placeholder: __( 'Description…', 'rcmi-toolkit' ),
						allowedFormats: [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
					} ),
					el( 'span', { className: 'role-link' }, 'Start here \u2192' )
				);
			};
			return el( Fragment, null,
				el( InspectorControls, null,
					el( PanelBody, { title: __( 'Background & Scrim', 'rcmi-toolkit' ), initialOpen: false },
						el( 'p', null, __( 'Background Image', 'rcmi-toolkit' ) ),
						el( MediaUpload, {
							onSelect: function ( media ) {
								setAttributes( { bgImageId: media.id, bgImageUrl: media.url } );
							},
							allowedTypes: 'image',
							value: attrs.bgImageId,
							render: function ( obj ) {
								return el( wp.components.Button, {
									onClick: obj.open,
									className: 'rcmi-image-picker-btn',
									variant: 'secondary'
								},
									attrs.bgImageUrl ? __( 'Replace Background Image', 'rcmi-toolkit' ) : __( 'Choose Background Image', 'rcmi-toolkit' )
								);
							}
						} ),
						attrs.bgImageUrl ? el( 'div', { className: 'rcmi-image-preview' },
							el( 'img', { src: attrs.bgImageUrl, alt: __( 'Background preview', 'rcmi-toolkit' ) } ),
							el( wp.components.Button, {
								onClick: function () { setAttributes( { bgImageId: 0, bgImageUrl: '' } ); },
								variant: 'tertiary',
								isDestructive: true
							}, __( 'Remove image', 'rcmi-toolkit' ) )
						) : null,
						renderGradientPicker( attrs.scrimStops, attrs.scrimType, attrs.scrimAngle, function ( stops, type, angle ) {
							setAttributes( { scrimStops: stops, scrimType: type, scrimAngle: angle } );
						} )
					),
					rolesPanel
				),
				el( 'section', blockProps,
					el( 'div', { className: 'rcmi-section-scrim', 'aria-hidden': 'true', style: { background: buildGradientCSS( attrs.scrimStops, attrs.scrimType, attrs.scrimAngle ) } } ),
					el( 'div', { className: 'wrap' },
						el( 'div', { className: 'section-head' },
							el( 'div', null,
								el( RichText, {
									tagName: 'span',
									className: 'eyebrow',
									value: attrs.eyebrow,
									onChange: function ( v ) { setAttributes( { eyebrow: v } ); },
									placeholder: __( 'Eyebrow…', 'rcmi-toolkit' ),
									allowedFormats: [ 'core/bold', 'core/italic', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
								} ),
								el( RichText, {
									tagName: 'h2',
									value: attrs.heading,
									onChange: function ( v ) { setAttributes( { heading: v } ); },
									placeholder: __( 'Heading…', 'rcmi-toolkit' ),
									allowedFormats: [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
								} )
							),
							el( RichText, {
								tagName: 'p',
								className: 'section-note',
								value: attrs.note,
								onChange: function ( v ) { setAttributes( { note: v } ); },
								placeholder: __( 'Note…', 'rcmi-toolkit' ),
								allowedFormats: [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
							} )
						),
						el( 'div', { className: 'role-grid' },
							roles.map( function ( role, idx ) { return roleEl( role, idx ); } )
						)
					)
				)
			);
		},
		save: function () {
			// Server-side rendered (dynamic block).
			return null;
		}
	} );

	// ============================================================
	// Block: rcmi/impact-strip-block
	// Interactive tabbed section with 5 tabs, each with heading,
	// note, 4 cards, and a button. Uses a tabs JSON attribute.
	// ============================================================
	registerBlockType( 'rcmi/impact-strip-block', {
		apiVersion: 3,
		title: __( 'RCMI Impact Strip (Editable)', 'rcmi-toolkit' ),
		description: __( 'Interactive tabbed section with five tabs, each showing a section head and card grid.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'table-row-after',
		supports: {
			html: false,
			align: [ 'full', 'wide' ],
			color: {
				text: true,
				background: false,
				gradient: false,
				link: false,
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			tabs: {
				type: 'array',
				default: [
					{ id: 'develop', label: 'Develop', heading: 'Growing the next generation <strong>of research leaders</strong>', note: 'We invest early and often in the people who will carry chronic disease research forward — through funding, mentorship, and structured training pathways.', buttons: [ { text: 'View More', link: '#' } ], btnText: 'View More', btnLink: '#', bgImageId: 0, bgImageUrl: '', scrimStops: [ { color: '#ffffff', opacity: 0.9, position: 0 }, { color: '#ffffff', opacity: 0.54, position: 50 }, { color: '#ffffff', opacity: 0, position: 100 } ], scrimType: 'linear', scrimAngle: 90, cards: [
						{ tag: 'People', title: 'Investigator Development', desc: 'Individualized pathways that move early-stage researchers from idea to independent funding.' },
						{ tag: 'Funding', title: 'Pilot Awards', desc: 'Seed funding for promising, high-risk / high-reward chronic disease research.' },
						{ tag: 'Guidance', title: 'Mentoring', desc: 'Paired mentorship with senior faculty across biostatistics, design, and dissemination.' },
						{ tag: 'Skills', title: 'Training', desc: 'Workshops and cohort programs covering methods, grant writing, and community-engaged research.' }
					] },
					{ id: 'build', label: 'Build', heading: 'Research capacity that scales with <strong>ambition</strong>', note: 'Shared infrastructure — statistical, technical, and navigational — so investigators spend less time re-building the basics and more time discovering.', buttons: [ { text: 'View More', link: '#' } ], btnText: 'View More', btnLink: '#', bgImageId: 0, bgImageUrl: '', scrimStops: [ { color: '#ffffff', opacity: 0.9, position: 0 }, { color: '#ffffff', opacity: 0.54, position: 50 }, { color: '#ffffff', opacity: 0, position: 100 } ], scrimType: 'linear', scrimAngle: 90, cards: [
						{ tag: 'Capacity', title: 'Research Capacity', desc: 'Institutional infrastructure that supports rigorous, reproducible science at every stage.' },
						{ tag: 'Methods', title: 'Biostatistics', desc: 'Consultation on study design, analysis plans, and power calculations.' },
						{ tag: 'Data', title: 'Data Science', desc: 'Support for data management, integration, and advanced analytics.' },
						{ tag: 'Access', title: 'Research Resources', desc: 'Shared tools, templates, and navigation support across the research lifecycle.' }
					] },
					{ id: 'partner', label: 'Partner', heading: 'Community at the center, <strong>not the edge</strong>', note: 'Research is designed with communities, not delivered to them. Our engagement model shares power over priorities and process.', buttons: [ { text: 'View More', link: '#' } ], btnText: 'View More', btnLink: '#', bgImageId: 0, bgImageUrl: '', scrimStops: [ { color: '#ffffff', opacity: 0.9, position: 0 }, { color: '#ffffff', opacity: 0.54, position: 50 }, { color: '#ffffff', opacity: 0, position: 100 } ], scrimType: 'linear', scrimAngle: 90, cards: [
						{ tag: 'Engagement', title: 'Community Engagement', desc: 'Ongoing, two-way relationships between researchers and community organizations.' },
						{ tag: 'Governance', title: 'Community Advisory Board', desc: 'Community leaders shape priorities, review protocols, and guide dissemination.' },
						{ tag: 'Model', title: 'Value-Based Community Engagement', desc: 'A framework that measures and reinforces mutual value across every partnership.' },
						{ tag: 'Network', title: 'Community Partnerships', desc: 'A growing network of trusted organizations across Houston\u2019s diverse communities.' }
					] },
					{ id: 'accelerate', label: 'Accelerate', heading: 'From question to real-world impact, <strong>faster</strong>', note: 'Core services and translational infrastructure exist to remove friction between a good idea and a funded, executed study.', buttons: [ { text: 'View More', link: '#' } ], btnText: 'View More', btnLink: '#', bgImageId: 0, bgImageUrl: '', scrimStops: [ { color: '#ffffff', opacity: 0.9, position: 0 }, { color: '#ffffff', opacity: 0.54, position: 50 }, { color: '#ffffff', opacity: 0, position: 100 } ], scrimType: 'linear', scrimAngle: 90, cards: [
						{ tag: 'Portfolio', title: 'Research Projects', desc: 'An active portfolio spanning prevention, treatment, and implementation science.' },
						{ tag: 'Infrastructure', title: 'Core Services', desc: 'Shared cores in biostatistics, community engagement, and administration.' },
						{ tag: 'Growth', title: 'Innovation', desc: 'New methods and technologies piloted to strengthen chronic disease research.' },
						{ tag: 'Bridge', title: 'Translational Science', desc: 'Moving discoveries from bench and community into practice and policy.' }
					] },
					{ id: 'improve', label: 'Improve', heading: 'We measure what matters, <strong>in public</strong>', note: 'Impact isn\u2019t a year-end summary — it\u2019s a living, monthly record of progress toward better chronic disease outcomes.', buttons: [ { text: 'View More', link: '#' } ], btnText: 'View More', btnLink: '#', bgImageId: 0, bgImageUrl: '', scrimStops: [ { color: '#ffffff', opacity: 0.9, position: 0 }, { color: '#ffffff', opacity: 0.54, position: 50 }, { color: '#ffffff', opacity: 0, position: 100 } ], scrimType: 'linear', scrimAngle: 90, cards: [
						{ tag: 'Voices', title: 'Impact Stories', desc: 'Real accounts of problems studied, lessons learned, and what\u2019s next.' },
						{ tag: 'Evidence', title: 'Publications', desc: 'Findings organized by theme, not by committee.' },
						{ tag: 'Live', title: 'Outcomes Dashboard', desc: 'Monthly-updated metrics on investigators, funding, and communities served.' },
						{ tag: 'Focus', title: 'Chronic Disease Priorities', desc: 'Priorities set together with the communities most affected.' }
					] }
				]
			},
			transition: { type: 'string', default: 'none' },
			height: { type: 'number', default: 0 },
			tabBtnBgColor: { type: 'string', default: '#fbf7f0' },
			tabBtnTextColor: { type: 'string', default: '#7d2832' },
			tabBtnActiveBgColor: { type: 'string', default: '#ffffff' },
			tabBtnActiveTextColor: { type: 'string', default: '#c8102e' },
			// Global gradient: when enabled, overrides per-tab scrim gradients.
			globalScrim: { type: 'boolean', default: false },
			globalScrimStops: { type: 'array', default: [
				{ color: '#ffffff', opacity: 0.9, position: 0 },
				{ color: '#ffffff', opacity: 0.54, position: 50 },
				{ color: '#ffffff', opacity: 0, position: 100 }
			] },
			globalScrimType: { type: 'string', default: 'linear' },
			globalScrimAngle: { type: 'number', default: 90 },
			buttonRadius: { type: 'number', default: 999 }
		},
		edit: function ( props ) {
			var attrs = props.attributes, setAttributes = props.setAttributes;
			var activeTab = useState( 0 );
			var activeTabIndex = activeTab[0];
			var setActiveTabIndex = activeTab[1];
			var blockProps = useBlockProps( { className: 'rcmi-impact-strip-block-editor' } );
			var tabs = attrs.tabs || [];

			var updateTab = function ( idx, key, val ) {
				var newTabs = tabs.map( function ( t, i ) {
					if ( i !== idx ) return t;
					var nt = Object.assign( {}, t );
					nt[ key ] = val;
					return nt;
				} );
				setAttributes( { tabs: newTabs } );
			};
			var addTab = function () {
				var newId = 'tab-' + Date.now();
				var newTab = {
					id: newId, label: __( 'New Tab', 'rcmi-toolkit' ),
					heading: '', note: '',
					buttons: [ { text: '', link: '#' } ],
					bgImageId: 0, bgImageUrl: '',
					scrimStops: [ { color: '#ffffff', opacity: 0.9, position: 0 }, { color: '#ffffff', opacity: 0.54, position: 50 }, { color: '#ffffff', opacity: 0, position: 100 } ],
					scrimType: 'linear', scrimAngle: 90,
					cards: [ { tag: '', title: '', desc: '' } ]
				};
				setAttributes( { tabs: tabs.concat( [ newTab ] ) } );
			};
			var removeTab = function ( idx ) {
				if ( tabs.length <= 1 ) return;
				var newTabs = tabs.filter( function ( _, i ) { return i !== idx; } );
				setAttributes( { tabs: newTabs } );
				if ( activeTabIndex >= newTabs.length ) {
					setActiveTabIndex( newTabs.length - 1 );
				}
			};
			var updateCard = function ( tabIdx, cardIdx, key, val ) {
				var newTabs = tabs.map( function ( t, i ) {
					if ( i !== tabIdx ) return t;
					var nt = Object.assign( {}, t );
					nt.cards = nt.cards.map( function ( c, ci ) {
						if ( ci !== cardIdx ) return c;
						var nc = Object.assign( {}, c );
						nc[ key ] = val;
						return nc;
					} );
					return nt;
				} );
				setAttributes( { tabs: newTabs } );
			};
			var addCard = function ( tabIdx ) {
				var newTabs = tabs.map( function ( t, i ) {
					if ( i !== tabIdx ) return t;
					var nt = Object.assign( {}, t );
					nt.cards = ( nt.cards || [] ).concat( [ { tag: '', title: '', desc: '' } ] );
					return nt;
				} );
				setAttributes( { tabs: newTabs } );
			};
			var removeCard = function ( tabIdx, cardIdx ) {
				var newTabs = tabs.map( function ( t, i ) {
					if ( i !== tabIdx ) return t;
					var nt = Object.assign( {}, t );
					nt.cards = ( nt.cards || [] ).filter( function ( _, ci ) { return ci !== cardIdx; } );
					return nt;
				} );
				setAttributes( { tabs: newTabs } );
			};
			var addButton = function ( tabIdx ) {
				var newTabs = tabs.map( function ( t, i ) {
					if ( i !== tabIdx ) return t;
					var nt = Object.assign( {}, t );
					nt.buttons = ( nt.buttons || [] ).concat( [ { text: '', link: '#' } ] );
					return nt;
				} );
				setAttributes( { tabs: newTabs } );
			};
			var removeButton = function ( tabIdx, btnIdx ) {
				var newTabs = tabs.map( function ( t, i ) {
					if ( i !== tabIdx ) return t;
					var nt = Object.assign( {}, t );
					nt.buttons = ( nt.buttons || [] ).filter( function ( _, bi ) { return bi !== btnIdx; } );
					return nt;
				} );
				setAttributes( { tabs: newTabs } );
			};
			var updateButton = function ( tabIdx, btnIdx, key, val ) {
				var newTabs = tabs.map( function ( t, i ) {
					if ( i !== tabIdx ) return t;
					var nt = Object.assign( {}, t );
					nt.buttons = ( nt.buttons || [] ).map( function ( b, bi ) {
						if ( bi !== btnIdx ) return b;
						var nb = Object.assign( {}, b );
						nb[ key ] = val;
						return nb;
					} );
					return nt;
				} );
				setAttributes( { tabs: newTabs } );
			};

			// Transition settings panel.
			var transitionPanel = el( PanelBody, { title: __( 'Tab Transition', 'rcmi-toolkit' ), initialOpen: true },
				el( SelectControl, {
					label: __( 'Transition effect', 'rcmi-toolkit' ),
					value: attrs.transition,
					options: [
						{ value: 'none',    label: __( 'None (instant switch)', 'rcmi-toolkit' ) },
						{ value: 'fade',    label: __( 'Fade (ease in/out)', 'rcmi-toolkit' ) },
						{ value: 'slide',   label: __( 'Slide (horizontal scroll)', 'rcmi-toolkit' ) },
						{ value: 'curtain', label: __( 'Curtain (vertical scroll)', 'rcmi-toolkit' ) },
						{ value: 'wipe',    label: __( 'Wipe (clip-path reveal)', 'rcmi-toolkit' ) },
						{ value: 'reveal',  label: __( 'Reveal (zoom + fade)', 'rcmi-toolkit' ) }
					],
					onChange: function ( v ) { setAttributes( { transition: v } ); }
				} ),
				el( 'p', { style: { color: '#666', fontSize: '12px', marginTop: 0 } }, __( 'Animation played when switching tabs. "Fade" cross-fades. "Slide" scrolls horizontally. "Curtain" scrolls vertically. "Wipe" reveals the new panel with a clip-path sweep. "Reveal" zooms the new panel in while fading.', 'rcmi-toolkit' ) )
			);

			// Layout panel: height + colors.
			var layoutPanel = el( PanelBody, { title: __( 'Layout', 'rcmi-toolkit' ), initialOpen: false },
				el( RangeControl, {
					label: __( 'Tab panel height (px)', 'rcmi-toolkit' ),
					value: attrs.height,
					onChange: function ( v ) { setAttributes( { height: v } ); },
					min: 0, max: 800, step: 10,
					help: __( 'Fixed height for all tab panels. Set to 0 for auto height.', 'rcmi-toolkit' )
				} ),
				renderColorSelector( __( 'Inactive Button Background', 'rcmi-toolkit' ), attrs.tabBtnBgColor, function ( v ) { setAttributes( { tabBtnBgColor: v } ); } ),
				renderColorSelector( __( 'Inactive Button Text Color', 'rcmi-toolkit' ), attrs.tabBtnTextColor, function ( v ) { setAttributes( { tabBtnTextColor: v } ); } ),
				renderColorSelector( __( 'Active Button Background', 'rcmi-toolkit' ), attrs.tabBtnActiveBgColor, function ( v ) { setAttributes( { tabBtnActiveBgColor: v } ); } ),
				renderColorSelector( __( 'Active Button Text Color', 'rcmi-toolkit' ), attrs.tabBtnActiveTextColor, function ( v ) { setAttributes( { tabBtnActiveTextColor: v } ); } )
			);

			// Global gradient panel: set one gradient for all tabs at once.
			var globalScrimPanel = el( PanelBody, { title: __( 'Global Background Gradient', 'rcmi-toolkit' ), initialOpen: false },
				el( 'p', { style: { color: '#666', fontSize: '12px', marginTop: 0 } }, __( 'When enabled, this gradient overrides the per-tab background gradient for all tabs.', 'rcmi-toolkit' ) ),
				el( ToggleControl, {
					label: __( 'Enable global gradient', 'rcmi-toolkit' ),
					checked: !! attrs.globalScrim,
					onChange: function ( v ) { setAttributes( { globalScrim: v } ); }
				} ),
				attrs.globalScrim ? el( Fragment, null,
					renderGradientPicker( attrs.globalScrimStops, attrs.globalScrimType, attrs.globalScrimAngle, function ( stops, type, angle ) {
						setAttributes( { globalScrimStops: stops, globalScrimType: type, globalScrimAngle: angle } );
					} )
				) : null
			);

			// Tabs management panel: add/remove tabs.
			var tabsPanel = el( PanelBody, { title: __( 'Tabs', 'rcmi-toolkit' ), initialOpen: false },
				tabs.map( function ( tab, idx ) {
					return el( 'div', { key: 'tab-mgmt-' + idx, style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f0f0f0' } },
						el( 'span', { style: { fontSize: '13px' } }, ( idx + 1 ) + '. ' + tab.label ),
						el( 'div', null,
							idx > 0 ? el( wp.components.Button, {
								onClick: function () {
									var newTabs = tabs.slice();
									var tmp = newTabs[ idx - 1 ];
									newTabs[ idx - 1 ] = newTabs[ idx ];
									newTabs[ idx ] = tmp;
									setAttributes( { tabs: newTabs } );
									if ( activeTabIndex === idx ) setActiveTabIndex( idx - 1 );
									else if ( activeTabIndex === idx - 1 ) setActiveTabIndex( idx );
								},
								variant: 'tertiary',
								isSmall: true,
								icon: 'arrow-up-alt2'
							} ) : null,
							idx < tabs.length - 1 ? el( wp.components.Button, {
								onClick: function () {
									var newTabs = tabs.slice();
									var tmp = newTabs[ idx + 1 ];
									newTabs[ idx + 1 ] = newTabs[ idx ];
									newTabs[ idx ] = tmp;
									setAttributes( { tabs: newTabs } );
									if ( activeTabIndex === idx ) setActiveTabIndex( idx + 1 );
									else if ( activeTabIndex === idx + 1 ) setActiveTabIndex( idx );
								},
								variant: 'tertiary',
								isSmall: true,
								icon: 'arrow-down-alt2'
							} ) : null,
							tabs.length > 1 ? el( wp.components.Button, {
								onClick: function () { removeTab( idx ); },
								variant: 'tertiary',
								isDestructive: true,
								isSmall: true
							}, __( 'Remove', 'rcmi-toolkit' ) ) : null
						)
					);
				} ),
				el( wp.components.Button, {
					onClick: function () { addTab(); },
					variant: 'secondary',
					isSmall: true,
					style: { marginTop: '10px' }
				}, __( '+ Add Tab', 'rcmi-toolkit' ) )
			);

			// Build inspector controls for each tab.
			var tabPanels = tabs.map( function ( tab, idx ) {
				return el( PanelBody, { title: __( 'Tab: ' + tab.label, 'rcmi-toolkit' ), initialOpen: false, key: 'tab-panel-' + idx },
					el( TextControl, { label: __( 'Tab Label', 'rcmi-toolkit' ), value: tab.label, onChange: function ( v ) { updateTab( idx, 'label', v ); } } ),
					el( MediaUpload, {
						onSelect: function ( media ) {
							var u = {}; u.tabs = tabs.map( function ( t, i ) {
								if ( i !== idx ) return t;
								var nt = Object.assign( {}, t );
								nt.bgImageId = media.id;
								nt.bgImageUrl = media.url;
								return nt;
							} );
							setAttributes( u );
						},
						allowedTypes: 'image',
						value: tab.bgImageId,
						render: function ( obj ) {
							return el( wp.components.Button, { onClick: obj.open, variant: 'secondary', className: 'rcmi-image-picker-btn' },
								tab.bgImageUrl ? __( 'Replace Background Image', 'rcmi-toolkit' ) : __( 'Choose Background Image', 'rcmi-toolkit' )
							);
						}
					} ),
					tab.bgImageUrl ? el( 'div', { className: 'rcmi-image-preview' },
						el( 'img', { src: tab.bgImageUrl, alt: __( 'Tab background', 'rcmi-toolkit' ) } ),
						el( wp.components.Button, {
							onClick: function () {
								var u = {}; u.tabs = tabs.map( function ( t, i ) {
									if ( i !== idx ) return t;
									var nt = Object.assign( {}, t );
									nt.bgImageId = 0;
									nt.bgImageUrl = '';
									return nt;
								} );
								setAttributes( u );
							},
							variant: 'tertiary',
							isDestructive: true
						}, __( 'Remove image', 'rcmi-toolkit' ) )
					) : null,
					// Per-tab gradient scrim controls.
					el( 'div', { key: 'tab-grad-' + idx }, renderGradientPicker( tab.scrimStops, tab.scrimType, tab.scrimAngle, function ( stops, type, angle ) {
						var u = {}; u.tabs = tabs.map( function ( t, i ) {
							if ( i !== idx ) return t;
							var nt = Object.assign( {}, t );
							nt.scrimStops = stops;
							nt.scrimType = type;
							nt.scrimAngle = angle;
							return nt;
						} );
						setAttributes( u );
					} ) ),
					// Cards section: list each card with remove button + add card button.
					el( 'div', { style: { borderTop: '1px solid #e0e0e0', paddingTop: '12px', marginTop: '12px' } },
						el( 'strong', null, __( 'Cards', 'rcmi-toolkit' ) ),
						( tab.cards || [] ).map( function ( card, ci ) {
							return el( 'div', { key: 'card-' + ci, style: { borderBottom: '1px solid #f0f0f0', paddingBottom: '10px', marginBottom: '10px' } },
								el( 'div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' } },
									el( 'span', { style: { fontSize: '12px', fontWeight: '600' } }, __( 'Card ' + ( ci + 1 ), 'rcmi-toolkit' ) ),
									( tab.cards || [] ).length > 1 ? el( wp.components.Button, {
										onClick: function () { removeCard( idx, ci ); },
										variant: 'tertiary',
										isDestructive: true,
										isSmall: true
									}, __( 'Remove', 'rcmi-toolkit' ) ) : null
								),
								el( TextControl, { label: __( 'Tag', 'rcmi-toolkit' ), value: card.tag, onChange: function ( v ) { updateCard( idx, ci, 'tag', v ); } } ),
								el( TextControl, { label: __( 'Title', 'rcmi-toolkit' ), value: card.title, onChange: function ( v ) { updateCard( idx, ci, 'title', v ); } } ),
								el( TextareaControl, { label: __( 'Description', 'rcmi-toolkit' ), value: card.desc, onChange: function ( v ) { updateCard( idx, ci, 'desc', v ); } } )
							);
						} ),
						( tab.cards || [] ).length < 8 ? el( wp.components.Button, {
							onClick: function () { addCard( idx ); },
							variant: 'secondary',
							isSmall: true
						}, __( '+ Add Card', 'rcmi-toolkit' ) ) : null
					),
					// Buttons section: list each button with remove + add button.
					el( 'div', { style: { borderTop: '1px solid #e0e0e0', paddingTop: '12px', marginTop: '12px' } },
						el( 'strong', null, __( 'Buttons', 'rcmi-toolkit' ) ),
						( tab.buttons || [] ).map( function ( btn, bi ) {
							return el( 'div', { key: 'btn-' + bi, style: { borderBottom: '1px solid #f0f0f0', paddingBottom: '10px', marginBottom: '10px' } },
								el( 'div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' } },
									el( 'span', { style: { fontSize: '12px', fontWeight: '600' } }, __( 'Button ' + ( bi + 1 ), 'rcmi-toolkit' ) ),
									el( wp.components.Button, {
										onClick: function () { removeButton( idx, bi ); },
										variant: 'tertiary',
										isDestructive: true,
										isSmall: true
									}, __( 'Remove', 'rcmi-toolkit' ) )
								),
								el( TextControl, { label: __( 'Text', 'rcmi-toolkit' ), value: btn.text, onChange: function ( v ) { updateButton( idx, bi, 'text', v ); } } ),
								el( TextControl, { label: __( 'Link', 'rcmi-toolkit' ), value: btn.link, onChange: function ( v ) { updateButton( idx, bi, 'link', v ); } } )
							);
						} ),
						el( wp.components.Button, {
							onClick: function () { addButton( idx ); },
							variant: 'secondary',
							isSmall: true
						}, __( '+ Add Button', 'rcmi-toolkit' ) )
					)
				);
			} );

			// Build editor preview — show tab buttons + active tab content.
			var activeTabData = tabs[ activeTabIndex ] || tabs[ 0 ] || {};
			// Pass tab button colors as CSS custom properties on .impact-strip
			// so the .is-active class can apply the correct colors via CSS.
			var stripStyle = {};
			if ( attrs.tabBtnBgColor ) { stripStyle['--tab-btn-bg'] = attrs.tabBtnBgColor; }
			if ( attrs.tabBtnTextColor ) { stripStyle['--tab-btn-text'] = attrs.tabBtnTextColor; }
			if ( attrs.tabBtnActiveBgColor ) { stripStyle['--tab-btn-active-bg'] = attrs.tabBtnActiveBgColor; }
			if ( attrs.tabBtnActiveTextColor ) { stripStyle['--tab-btn-active-text'] = attrs.tabBtnActiveTextColor; }
			return el( Fragment, null,
				el( InspectorControls, null, [ transitionPanel, layoutPanel, globalScrimPanel, tabsPanel ].concat( tabPanels ) ),
				el( 'div', blockProps,
					el( 'section', { className: 'impact-overview' },
						el( 'div', { className: 'wrap' },
							el( 'div', { className: 'impact-strip', style: stripStyle },
								el( 'div', { className: 'impact-steps', role: 'tablist' },
									tabs.map( function ( tab, idx ) {
										var isActive = idx === activeTabIndex;
										return el( 'button', { key: 'btn-' + idx, className: 'impact-step' + ( isActive ? ' is-active' : '' ), role: 'tab', type: 'button', onClick: function () { setActiveTabIndex( idx ); } },
											el( 'span', { className: 'impact-step-copy' }, el( 'strong', null, tab.label ) )
										);
									} )
								)
							)
						)
					),
					el( 'section', { className: 'tab-panel is-active', style: Object.assign(
						{ height: attrs.height ? attrs.height + 'px' : undefined },
						activeTabData.bgImageUrl ? { backgroundImage: 'url(' + activeTabData.bgImageUrl + ')' } : {}
					) },
						el( 'div', { className: 'rcmi-tab-scrim', 'aria-hidden': 'true', style: { background: buildGradientCSS(
							attrs.globalScrim ? attrs.globalScrimStops : activeTabData.scrimStops,
							attrs.globalScrim ? attrs.globalScrimType : activeTabData.scrimType,
							attrs.globalScrim ? attrs.globalScrimAngle : activeTabData.scrimAngle
						) } } ),
						el( 'div', { className: 'wrap' },
							el( 'div', { className: 'section-head' },
								el( 'div', null, el( RichText, {
									tagName: 'h2',
									value: activeTabData.heading,
									onChange: function ( v ) { updateTab( activeTabIndex, 'heading', v ); },
									placeholder: __( 'Heading…', 'rcmi-toolkit' ),
									allowedFormats: [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
								} ) ),
								el( RichText, {
									tagName: 'p',
									className: 'section-note',
									value: activeTabData.note,
									onChange: function ( v ) { updateTab( activeTabIndex, 'note', v ); },
									placeholder: __( 'Note…', 'rcmi-toolkit' ),
									allowedFormats: [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
								} )
							),
							el( 'div', { className: 'card-grid' },
								( activeTabData.cards || [] ).map( function ( card, ci ) {
									return el( 'div', { className: 'card', key: 'pc-' + ci },
										el( RichText, {
											tagName: 'span',
											className: 'tag',
											value: card.tag,
											onChange: function ( v ) { updateCard( activeTabIndex, ci, 'tag', v ); },
											placeholder: __( 'Tag…', 'rcmi-toolkit' ),
											allowedFormats: [ 'core/bold', 'core/italic', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
										} ),
										el( RichText, {
											tagName: 'h4',
											value: card.title,
											onChange: function ( v ) { updateCard( activeTabIndex, ci, 'title', v ); },
											placeholder: __( 'Title…', 'rcmi-toolkit' ),
											allowedFormats: [ 'core/bold', 'core/italic', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
										} ),
										el( RichText, {
											tagName: 'p',
											value: card.desc,
											onChange: function ( v ) { updateCard( activeTabIndex, ci, 'desc', v ); },
											placeholder: __( 'Description…', 'rcmi-toolkit' ),
											allowedFormats: [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ]
										} )
									);
								} )
							),
							( activeTabData.buttons || [] ).length > 0 ? el( 'div', { style: { marginTop: 'var(--space-5)', display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' } },
								( activeTabData.buttons || [] ).map( function ( btn, bi ) {
									return el( RichText, {
										key: 'pb-' + bi,
										tagName: 'a',
										className: 'btn btn-primary',
													style: { borderRadius: ( attrs.buttonRadius != null ? attrs.buttonRadius : 999 ) + 'px' },
										value: btn.text,
										onChange: function ( v ) { updateButton( activeTabIndex, bi, 'text', v ); },
										placeholder: __( 'Button text…', 'rcmi-toolkit' ),
										allowedFormats: []
									} );
								} )
							) : null
						)
					)
				)
			);
		},
		save: function () {
			// Server-side rendered (dynamic block) so height, colors,
			// transitions, and tab data always reflect the latest attributes.
			return null;
		}
	} );

	// ============================================================
	// Block: rcmi/slide (child of rcmi/slide-block)
	// A single slide with background image, gradient scrim, content
	// alignment, and free-form InnerBlocks content (same flexibility
	// as the RCMI Hero block). Used inside rcmi/slide-block.
	// ============================================================
	registerBlockType( 'rcmi/slide', {
		apiVersion: 3,
		title: __( 'RCMI Slide', 'rcmi-toolkit' ),
		description: __( 'A single slide with background image, gradient scrim, and editable content. Place inside the RCMI Slide Block.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'images-alt',
		parent: [ 'rcmi/slide-block' ],
		supports: {
			html: false,
			color: {
				text: true,
				background: false,
				gradient: false,
				link: false,
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			bgImageId:         { type: 'number', default: 0 },
			bgImageUrl:        { type: 'string', default: '' },
			bgPositionX:       { type: 'number', default: 50 },
			bgPositionY:       { type: 'number', default: 50 },
			bgScale:           { type: 'number', default: 120 },
			bgMobileImageId:   { type: 'number', default: 0 },
			bgMobileImageUrl:  { type: 'string', default: '' },
			bgMobileScale:     { type: 'number', default: 110 },
			bgMobilePositionX: { type: 'number', default: 50 },
			bgMobilePositionY: { type: 'number', default: 50 },
			scrimStops:        { type: 'array', default: [
				{ color: '#f8f5ee', opacity: 0.85, position: 0 },
				{ color: '#f8f5ee', opacity: 0.34, position: 40 },
				{ color: '#f8f5ee', opacity: 0, position: 65 }
			] },
			scrimType:         { type: 'string', default: 'linear' },
			scrimAngle:        { type: 'number', default: 90 },
			contentAlign:      { type: 'string', default: 'left' },
		},
		edit: function ( props ) {
			var attrs = props.attributes, setAttributes = props.setAttributes;
			var blockProps = useBlockProps( { className: 'rcmi-slide-editor' } );

			// Follow the editor's Desktop/Tablet/Mobile preview so the
			// background preview can show the dedicated mobile crop when
			// one is set (matching the <source> swap on the frontend).
			var deviceTypeState = useState( ( wp.data.select( 'core/editor' ).getDeviceType && wp.data.select( 'core/editor' ).getDeviceType() ) || 'Desktop' );
			var deviceType = deviceTypeState[0];
			useEffect( function () {
				if ( ! wp.data || ! wp.data.subscribe ) {
					return undefined;
				}
				var updateDeviceType = function () {
					var selector = wp.data.select( 'core/editor' );
					var next = selector.getDeviceType ? selector.getDeviceType() : 'Desktop';
					if ( next ) {
						deviceTypeState[1]( next );
					}
				};
				return wp.data.subscribe( updateDeviceType );
			}, [] );

			var switchToDevicePreview = function ( device ) {
				if ( wp.data && wp.data.dispatch && wp.data.dispatch( 'core/editor' ) && wp.data.dispatch( 'core/editor' ).setDeviceType ) {
					wp.data.dispatch( 'core/editor' ).setDeviceType( device );
				}
			};

			// Transient focal position while a FocalPointPicker drag is in
			// progress — same pattern as the hero block: onDrag updates this
			// state only (no attribute write per pointermove, so undo history
			// stays clean); onChange commits the final value once, then
			// clears the transient.
			var focalDragState = useState( null );
			var focalDrag = focalDragState[0]; // { xKey, yKey, posX, posY, isMobile }
			var setFocalDrag = focalDragState[1];

			// Slide posX/posY are plain object-position values — the picker
			// maps directly, no inversion. Dragging (or typing in the numeric
			// fields of) a picker also switches the editor device preview so
			// the change is immediately visible.
			var focalHandlers = function ( isMobile ) {
				var xKey = isMobile ? 'bgMobilePositionX' : 'bgPositionX';
				var yKey = isMobile ? 'bgMobilePositionY' : 'bgPositionY';
				var device = isMobile ? 'Mobile' : 'Desktop';
				return {
					onDragStart: function () { switchToDevicePreview( device ); },
					onDrag: function ( f ) {
						setFocalDrag( {
							xKey: xKey, yKey: yKey, isMobile: isMobile,
							posX: rcmiDirFocalToPct( f.x ),
							posY: rcmiDirFocalToPct( f.y )
						} );
					},
					onChange: function ( f ) {
						var u = {};
						u[ xKey ] = rcmiDirFocalToPct( f.x );
						u[ yKey ] = rcmiDirFocalToPct( f.y );
						setAttributes( u );
						setFocalDrag( null );
						switchToDevicePreview( device );
					}
				};
			};

			var scrimGradient = buildGradientCSS( attrs.scrimStops, attrs.scrimType, attrs.scrimAngle );

			// Background image — an oversized object-fit:cover <img> panned
			// by object-position + a translate within the scale slack (same
			// formula as the PHP render). posX/posY are plain object-position
			// values, so both axes offset by (50 - pos). On the Mobile
			// preview the dedicated mobile image/scale/position is shown
			// when set — otherwise the desktop image is the fallback,
			// matching PHP. A mobile-only image only previews on Mobile.
			var useMobileImg = deviceType === 'Mobile' && !! attrs.bgMobileImageUrl;
			var bgImg = null;
			if ( useMobileImg || attrs.bgImageUrl ) {
				var dragFor = focalDrag && focalDrag.isMobile === useMobileImg ? focalDrag : null;
				var bgScale = useMobileImg ? ( attrs.bgMobileScale ?? 110 ) : ( attrs.bgScale ?? 120 );
				var bgPosX = dragFor ? dragFor.posX : ( useMobileImg ? ( attrs.bgMobilePositionX ?? 50 ) : ( attrs.bgPositionX ?? 50 ) );
				var bgPosY = dragFor ? dragFor.posY : ( useMobileImg ? ( attrs.bgMobilePositionY ?? 50 ) : ( attrs.bgPositionY ?? 50 ) );
				var bgSlack = Math.max( 0, bgScale - 100 ) / 2;
				var bgRange = Math.max( 100, bgSlack );
				// Pan offsets are clamped to the scaled image's slack —
				// matches the PHP render, so the preview can't show a gap.
				var posOffsetX = rcmiClampImagePanPercent( ( 50 - bgPosX ) * bgRange / bgScale, bgScale );
				var posOffsetY = rcmiClampImagePanPercent( ( 50 - bgPosY ) * bgRange / bgScale, bgScale );
				bgImg = el( 'img', {
					className: 'rcmi-slide-bg',
					src: useMobileImg ? attrs.bgMobileImageUrl : attrs.bgImageUrl,
					alt: '',
					'aria-hidden': 'true',
					style: {
						position: 'absolute',
						top: '50%',
						left: '50%',
						width: bgScale + '%',
						height: bgScale + '%',
						maxWidth: 'none',
						maxHeight: 'none',
						objectFit: bgScale >= 100 ? 'cover' : 'contain',
						objectPosition: bgPosX + '% ' + bgPosY + '%',
						transform: 'translate(calc(-50% + ' + posOffsetX + '%),calc(-50% + ' + posOffsetY + '%))',
						pointerEvents: 'none',
						zIndex: 0
					}
				} );
			}

			// Content alignment style
			var copyStyle = {};
			if ( attrs.contentAlign === 'center' ) {
				copyStyle.maxWidth = '760px';
				copyStyle.margin = '0 auto';
			} else if ( attrs.contentAlign === 'right' ) {
				copyStyle.maxWidth = '570px';
				copyStyle.marginLeft = 'auto';
				copyStyle.marginRight = '0';
			}

			// Text color support
			var colorClass = '';
			if ( attrs.textColor ) {
				colorClass = ' has-text-color has-' + attrs.textColor + '-color';
			}

			// Generate unique spectraId values for Spectra blocks in template
			var genSpectraId = function () {
				var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
				var part1 = '', part2 = '';
				for ( var i = 0; i < 8; i++ ) { part1 += chars.charAt( Math.floor( Math.random() * chars.length ) ); }
				for ( var j = 0; j < 6; j++ ) { part2 += chars.charAt( Math.floor( Math.random() * chars.length ) ); }
				return 'spectra-' + part1 + '-' + part2;
			};

			// Check whether this block already has inner blocks
			var hasInnerBlocks = useSelect( function ( select ) {
				var block = select( 'core/block-editor' ).getBlock( props.clientId );
				return !!( block && block.innerBlocks && block.innerBlocks.length );
			}, [ props.clientId ] );

			// Default template — mirrors the RCMI Hero block
			var slideTemplate = [
				[ 'core/heading', {
					level: 1,
					placeholder: __( 'Heading…', 'rcmi-toolkit' ),
					content: 'Advancing Chronic Disease Research.'
				} ],
				[ 'core/group', { layout: { type: 'flex', flexWrap: 'nowrap' } }, [
					[ 'core/group', { layout: { type: 'flex', flexWrap: 'nowrap' } }, [
						[ 'spectra/icons', { spectraId: genSpectraId() }, [
							[ 'spectra/icon', {
								icon: 'minus',
								size: '18px',
								textColor: '#C8102E',
								responsiveControls: { lg: { size: '18px' } },
								spectraId: genSpectraId()
							} ]
						] ]
					] ],
					[ 'core/paragraph', {
						placeholder: __( 'Eyebrow…', 'rcmi-toolkit' ),
						content: ' Accelerating Real‑World Impact.'
					} ]
				] ],
				[ 'core/paragraph', {
					placeholder: __( 'Lede text…', 'rcmi-toolkit' ),
					content: 'Building research capacity, developing investigators, and partnering with communities to improve chronic disease outcomes across Houston and beyond.',
					className: 'lede'
				} ],
				[ 'core/group', { layout: { type: 'flex', flexWrap: 'nowrap' } }, [
					[ 'spectra/buttons', { spectraId: genSpectraId() }, [
						[ 'spectra/button', {
							text: 'Learn More',
							style: { border: { radius: { topLeft: '12px', topRight: '12px', bottomLeft: '12px', bottomRight: '12px' } } },
							spectraId: genSpectraId()
						} ]
					] ]
				] ]
			];

			// Content alignment buttons
			var alignButtons = el( 'div', { style: { display: 'flex', gap: '4px', marginTop: '4px' } },
				[ 'left', 'center', 'right' ].map( function ( a ) {
					return el( wp.components.Button, {
						key: 'align-' + a,
						onClick: function () { setAttributes( { contentAlign: a } ); },
						variant: attrs.contentAlign === a ? 'primary' : 'secondary',
						isPressed: attrs.contentAlign === a
					}, a.charAt( 0 ).toUpperCase() + a.slice( 1 ) );
				} )
			);

			// Inspector controls
			var inspector = el( InspectorControls, null,
				// Background image
				el( PanelBody, { title: __( 'Background Image', 'rcmi-toolkit' ), initialOpen: true },
					el( MediaUpload, {
						onSelect: function ( media ) { setAttributes( { bgImageId: media.id, bgImageUrl: media.url } ); },
						allowedTypes: 'image',
						value: attrs.bgImageId,
						render: function ( obj ) {
							return el( wp.components.Button, { onClick: obj.open, variant: 'secondary', className: 'rcmi-image-picker-btn' },
								attrs.bgImageUrl ? __( 'Replace Background Image', 'rcmi-toolkit' ) : __( 'Choose Background Image', 'rcmi-toolkit' )
							);
						}
					} ),
					attrs.bgImageUrl ? el( 'div', { className: 'rcmi-image-preview' },
						el( 'img', { src: attrs.bgImageUrl, alt: __( 'Slide background', 'rcmi-toolkit' ) } ),
						el( wp.components.Button, { onClick: function () { setAttributes( { bgImageId: 0, bgImageUrl: '' } ); }, variant: 'tertiary', isDestructive: true }, __( 'Remove image', 'rcmi-toolkit' ) )
					) : null,
					attrs.bgImageUrl ? el( FocalPointPicker, Object.assign( {
						label: __( 'Background focal point', 'rcmi-toolkit' ),
						url: attrs.bgImageUrl,
						value: { x: ( attrs.bgPositionX ?? 50 ) / 100, y: ( attrs.bgPositionY ?? 50 ) / 100 },
						help: __( 'Drag the point to choose which part of the image stays in view.', 'rcmi-toolkit' )
					}, focalHandlers( false ) ) ) : null,
					el( RangeControl, { label: __( 'Background Scale (%)', 'rcmi-toolkit' ), value: attrs.bgScale, onChange: function ( v ) { setAttributes( { bgScale: v } ); }, min: 100, max: 300, step: 5 } )
				),
				// Mobile background image
				el( PanelBody, { title: __( 'Mobile Background', 'rcmi-toolkit' ), initialOpen: false },
					el( 'p', { style: { fontSize: '12px', color: '#666', margin: '0 0 8px' } }, __( 'Optional image for screens <768px.', 'rcmi-toolkit' ) ),
					el( MediaUpload, {
						onSelect: function ( media ) { setAttributes( { bgMobileImageId: media.id, bgMobileImageUrl: media.url } ); },
						allowedTypes: 'image',
						value: attrs.bgMobileImageId,
						render: function ( obj ) {
							return el( wp.components.Button, { onClick: obj.open, variant: 'secondary', isSmall: true },
								attrs.bgMobileImageUrl ? __( 'Replace Mobile Image', 'rcmi-toolkit' ) : __( 'Choose Mobile Image', 'rcmi-toolkit' )
							);
						}
					} ),
					attrs.bgMobileImageUrl ? el( wp.components.Button, { onClick: function () { setAttributes( { bgMobileImageId: 0, bgMobileImageUrl: '' } ); }, variant: 'tertiary', isDestructive: true, isSmall: true }, __( 'Remove mobile image', 'rcmi-toolkit' ) ) : null,
					attrs.bgMobileImageUrl ? el( Fragment, null,
						el( RangeControl, { label: __( 'Mobile Scale (%)', 'rcmi-toolkit' ), value: attrs.bgMobileScale, onChange: function ( v ) { setAttributes( { bgMobileScale: v } ); }, min: 25, max: 300, step: 5 } ),
						el( FocalPointPicker, Object.assign( {
							label: __( 'Mobile focal point', 'rcmi-toolkit' ),
							url: attrs.bgMobileImageUrl,
							value: { x: ( attrs.bgMobilePositionX ?? 50 ) / 100, y: ( attrs.bgMobilePositionY ?? 50 ) / 100 },
							help: __( 'Drag the point to choose which part of the mobile image stays in view.', 'rcmi-toolkit' )
						}, focalHandlers( true ) ) )
					) : null
				),
				// Gradient scrim
				el( PanelBody, { title: __( 'Gradient Scrim', 'rcmi-toolkit' ), initialOpen: false },
					renderGradientPicker( attrs.scrimStops, attrs.scrimType, attrs.scrimAngle, function ( stops, type, angle ) {
						setAttributes( { scrimStops: stops, scrimType: type, scrimAngle: angle } );
					} )
				),
				// Content alignment
				el( PanelBody, { title: __( 'Content Alignment', 'rcmi-toolkit' ), initialOpen: false },
					el( 'label', { style: { display: 'block', fontWeight: '600', marginBottom: '4px' } }, __( 'Content alignment', 'rcmi-toolkit' ) ),
					alignButtons
				)
			);

			return el( Fragment, null,
				inspector,
				el( 'div', blockProps,
					el( 'section', { className: 'rcmi-slide' + colorClass, style: { position: 'relative', display: 'flex', alignItems: 'center', overflow: 'hidden' } },
						bgImg,
						el( 'div', { className: 'rcmi-slide-scrim', style: { background: scrimGradient } } ),
						el( 'div', { className: 'wrap rcmi-slide-inner' },
							el( 'div', { className: 'rcmi-slide-copy', style: copyStyle },
								el( InnerBlocks, {
									allowedBlocks: [ 'core/heading', 'core/paragraph', 'core/buttons', 'core/list', 'core/image', 'core/spacer', 'core/separator', 'core/group', 'spectra/buttons', 'spectra/button', 'spectra/container' ],
									template: hasInnerBlocks ? undefined : slideTemplate,
									renderAppender: InnerBlocks.ButtonBlockAppender
								} )
							)
						)
					)
				)
			);
		},
		save: function () {
			// InnerBlocks content is serialized between the block delimiters.
			// The render_callback wraps it with the slide layout.
			return el( InnerBlocks.Content );
		}
	} );

	// ============================================================
	// Block: rcmi/slide-block (parent slider container)
	// Full-bleed slider with static background images, gradient scrim,
	// and free-form content per slide (via InnerBlocks). Navigation
	// via arrows and/or dots. Optional auto-play, random first slide,
	// and GSAP transitions. Each slide is an rcmi/slide child block.
	// ============================================================
	registerBlockType( 'rcmi/slide-block', {
		apiVersion: 3,
		title: __( 'RCMI Slide Block', 'rcmi-toolkit' ),
		description: __( 'Full-bleed slider with background images, gradient scrim, and editable content per slide. Auto-play, random start, arrows/dots navigation.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'images-alt',
		supports: {
			html: false,
			align: [ 'full', 'wide' ],
			color: {
				text: true,
				background: false,
				gradient: false,
				link: false,
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			autoplay:         { type: 'boolean', default: false },
			autoplayInterval: { type: 'number', default: 5 },
			pauseOnHover:     { type: 'boolean', default: true },
			randomStart:      { type: 'boolean', default: false },
			loop:             { type: 'boolean', default: true },
			transition:       { type: 'string', default: 'fade' },
			showArrows:       { type: 'boolean', default: true },
			showDots:         { type: 'boolean', default: true },
			navPosition:      { type: 'string', default: 'bottom' },
			height:           { type: 'number', default: 80 },
			globalScrim:      { type: 'boolean', default: false },
			globalScrimStops: { type: 'array', default: [
				{ color: '#f8f5ee', opacity: 0.85, position: 0 },
				{ color: '#f8f5ee', opacity: 0.34, position: 40 },
				{ color: '#f8f5ee', opacity: 0, position: 65 }
			] },
			globalScrimType:  { type: 'string', default: 'linear' },
			globalScrimAngle: { type: 'number', default: 90 },
			buttonRadius:     { type: 'number', default: 999 }
		},
		edit: function ( props ) {
			var attrs = props.attributes, setAttributes = props.setAttributes;
			var blockProps = useBlockProps( { className: 'rcmi-slide-block-editor' } );

			// Check whether this block already has inner blocks
			var hasInnerBlocks = useSelect( function ( select ) {
				var block = select( 'core/block-editor' ).getBlock( props.clientId );
				return !!( block && block.innerBlocks && block.innerBlocks.length );
			}, [ props.clientId ] );

			// Default template: two rcmi/slide children
			var sliderTemplate = [
				[ 'rcmi/slide' ],
				[ 'rcmi/slide' ]
			];

			// Settings panel
			var settingsPanel = el( PanelBody, { title: __( 'Slider Settings', 'rcmi-toolkit' ), initialOpen: true },
				el( ToggleControl, { label: __( 'Auto-play', 'rcmi-toolkit' ), checked: !! attrs.autoplay, onChange: function ( v ) { setAttributes( { autoplay: v } ); } } ),
				attrs.autoplay ? el( Fragment, null,
					el( RangeControl, { label: __( 'Interval (seconds)', 'rcmi-toolkit' ), value: attrs.autoplayInterval, onChange: function ( v ) { setAttributes( { autoplayInterval: v } ); }, min: 3, max: 10, step: 1 } ),
					el( ToggleControl, { label: __( 'Pause on hover', 'rcmi-toolkit' ), checked: !! attrs.pauseOnHover, onChange: function ( v ) { setAttributes( { pauseOnHover: v } ); } } )
				) : null,
				el( ToggleControl, { label: __( 'Random first slide on page load', 'rcmi-toolkit' ), checked: !! attrs.randomStart, onChange: function ( v ) { setAttributes( { randomStart: v } ); }, help: __( 'Picks a random slide as the starting slide each time the page loads.', 'rcmi-toolkit' ) } ),
				el( ToggleControl, { label: __( 'Loop (infinite)', 'rcmi-toolkit' ), checked: !! attrs.loop, onChange: function ( v ) { setAttributes( { loop: v } ); } } ),
				el( SelectControl, {
					label: __( 'Transition effect', 'rcmi-toolkit' ),
					value: attrs.transition,
					options: [
						{ value: 'none',    label: __( 'None (instant switch)', 'rcmi-toolkit' ) },
						{ value: 'fade',    label: __( 'Fade (cross-fade)', 'rcmi-toolkit' ) },
						{ value: 'slide',   label: __( 'Slide (horizontal)', 'rcmi-toolkit' ) },
						{ value: 'curtain', label: __( 'Curtain (vertical)', 'rcmi-toolkit' ) },
						{ value: 'wipe',    label: __( 'Wipe (clip-path reveal)', 'rcmi-toolkit' ) },
						{ value: 'reveal',  label: __( 'Reveal (zoom + fade)', 'rcmi-toolkit' ) }
					],
					onChange: function ( v ) { setAttributes( { transition: v } ); }
				} ),
				el( RangeControl, { label: __( 'Height (vh)', 'rcmi-toolkit' ), value: attrs.height, onChange: function ( v ) { setAttributes( { height: v } ); }, min: 30, max: 100, step: 5, help: __( 'Global height for all slides.', 'rcmi-toolkit' ) } ),
				el( RangeControl, { label: __( 'Button radius (px)', 'rcmi-toolkit' ), value: attrs.buttonRadius, onChange: function ( v ) { setAttributes( { buttonRadius: v } ); }, min: 0, max: 999, step: 1, help: __( '0 = square, 999 = fully rounded (pill).', 'rcmi-toolkit' ) } )
			);

			// Navigation panel
			var navPanel = el( PanelBody, { title: __( 'Navigation', 'rcmi-toolkit' ), initialOpen: false },
				el( ToggleControl, { label: __( 'Show arrow buttons', 'rcmi-toolkit' ), checked: !! attrs.showArrows, onChange: function ( v ) { setAttributes( { showArrows: v } ); } } ),
				el( ToggleControl, { label: __( 'Show dot indicators', 'rcmi-toolkit' ), checked: !! attrs.showDots, onChange: function ( v ) { setAttributes( { showDots: v } ); } } ),
				el( SelectControl, {
					label: __( 'Navigation position', 'rcmi-toolkit' ),
					value: attrs.navPosition,
					options: [
						{ value: 'top', label: __( 'Top', 'rcmi-toolkit' ) },
						{ value: 'bottom', label: __( 'Bottom', 'rcmi-toolkit' ) }
					],
					onChange: function ( v ) { setAttributes( { navPosition: v } ); }
				} )
			);

			// Global gradient panel
			var globalScrimPanel = el( PanelBody, { title: __( 'Global Background Gradient', 'rcmi-toolkit' ), initialOpen: false },
				el( 'p', { style: { color: '#666', fontSize: '12px', marginTop: 0 } }, __( 'When enabled, this gradient overrides the per-slide gradient for all slides.', 'rcmi-toolkit' ) ),
				el( ToggleControl, { label: __( 'Enable global gradient', 'rcmi-toolkit' ), checked: !! attrs.globalScrim, onChange: function ( v ) { setAttributes( { globalScrim: v } ); } } ),
				attrs.globalScrim ? el( Fragment, null,
					renderGradientPicker( attrs.globalScrimStops, attrs.globalScrimType, attrs.globalScrimAngle, function ( stops, type, angle ) {
						setAttributes( { globalScrimStops: stops, globalScrimType: type, globalScrimAngle: angle } );
					} )
				) : null
			);

			return el( Fragment, null,
				el( InspectorControls, null, [ settingsPanel, navPanel, globalScrimPanel ] ),
				el( 'div', Object.assign( {}, blockProps, { style: Object.assign( {}, blockProps.style || {}, { '--rcmi-slide-height': attrs.height + 'vh' } ) } ),
					el( 'div', { className: 'rcmi-slide-block-editor-label' }, __( 'Slide Block — add slides below', 'rcmi-toolkit' ) ),
					el( InnerBlocks, {
						allowedBlocks: [ 'rcmi/slide' ],
						template: hasInnerBlocks ? undefined : sliderTemplate,
						renderAppender: InnerBlocks.ButtonBlockAppender
					} )
				)
			);
		},
		save: function () {
			// InnerBlocks content (rcmi/slide children) is serialized
			// between the block delimiters. The render_callback wraps it
			// with the slider track + navigation.
			return el( InnerBlocks.Content );
		}
	} );

	// ============================================================
	// Block: rcmi/parallax (also serves as the hero block)
	// Two modes: "static" (single background image, like the old hero block)
	// and "parallax" (three image layers that scroll at different speeds).
	// Includes editable gradient scrim and content alignment controls.
	//
	// The hero preset is exposed by PHP via window.rcmiToolkitHeroPreset and
	// is applied to newly inserted blocks via setAttributes in edit() (not
	// as attribute defaults, which would cause WordPress to strip matching
	// attributes from existing blocks on save).
	// ============================================================
	registerBlockType( 'rcmi/parallax', {
		apiVersion: 3,
		title: __( 'RCMI Hero', 'rcmi-toolkit' ),
		description: __( 'Hero section with background image. Switch to Parallax mode for a 3-layer depth effect. Includes editable gradient scrim and content alignment.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'images-alt2',
		supports: {
			html: false,
			align: [ 'full', 'wide' ],
			color: {
				text: true,      // Enables text-color format button in RichText toolbar
				background: false,
				gradient: false,
				link: false,     // Don't color <a> elements (button keeps its own color)
			},
			typography: {
				fontFamily: true,
				textAlign: true,
			},
		},
		attributes: {
			mode:        { type: 'string', default: 'static' }, // 'static' or 'parallax'
			// Static mode: single background image
			bgImageId:   { type: 'number', default: 0 },
			bgImageUrl:  { type: 'string', default: '' },
			// Parallax mode: three layers with speeds
			bgSpeed:     { type: 'number', default: 0.2 },
			midImageId:  { type: 'number', default: 0 },
			midImageUrl: { type: 'string', default: '' },
			midSpeed:    { type: 'number', default: 0.45 },
			fgImageId:   { type: 'number', default: 0 },
			fgImageUrl:  { type: 'string', default: '' },
			fgSpeed:     { type: 'number', default: 0.7 },
			// Content layer speed (text + button as 4th parallax layer)
			contentSpeed: { type: 'number', default: 0.1 },
			// Layer z-index (stacking order). Lower = further back.
			// Defaults match the original CSS: bg=0, mid=1, fg=2, scrim=3, content=4.
			bgZIndex:     { type: 'number', default: 0 },
			midZIndex:    { type: 'number', default: 1 },
			fgZIndex:     { type: 'number', default: 2 },
			scrimZIndex:  { type: 'number', default: 3 },
			contentZIndex:{ type: 'number', default: 4 },
			// Parallax mode: 'scroll' (on scroll), 'mouse' (follows mouse)
			parallaxMode: { type: 'string', default: 'scroll' },
			// Layout
			height:      { type: 'number', default: 80 },
			// Mobile parallax intensity (0-2): multiplier for parallax speed on small screens
			mobileIntensity: { type: 'number', default: 0.7 },
			tabletScaleMultiplier: { type: 'number', default: 0.75 },
			// Per-layer position (object-position) and scale (visual zoom).
			// Position X/Y: 0-100% controls which part of the image is visible.
			// Scale: 100-300% controls image size relative to the section —
			// bigger = more parallax headroom and deeper zoom.
			bgPositionX:  { type: 'number', default: 50 },
			bgPositionY:  { type: 'number', default: 50 },
			bgScale:      { type: 'number', default: 200 },
			midPositionX: { type: 'number', default: 50 },
			midPositionY: { type: 'number', default: 50 },
			midScale:     { type: 'number', default: 200 },
			fgPositionX:  { type: 'number', default: 50 },
			fgPositionY:  { type: 'number', default: 50 },
			fgScale:      { type: 'number', default: 200 },
			// Per-layer mobile scale & position (used on screens <768px).
			'bgMobileScale':    { type: 'number', default: 100 },
			'bgMobilePositionX':{ type: 'number', default: 50 },
			'bgMobilePositionY':{ type: 'number', default: 50 },
			'midMobileScale':    { type: 'number', default: 100 },
			'midMobilePositionX':{ type: 'number', default: 50 },
			'midMobilePositionY':{ type: 'number', default: 50 },
			'fgMobileScale':    { type: 'number', default: 100 },
			'fgMobilePositionX':{ type: 'number', default: 50 },
			'fgMobilePositionY':{ type: 'number', default: 50 },
			// Per-layer mobile image (optional). If set, used on screens
			// <768px. User should pre-crop to portrait before uploading.
			bgMobileImageId:  { type: 'number', default: 0 },
			bgMobileImageUrl: { type: 'string', default: '' },
			midMobileImageId:  { type: 'number', default: 0 },
			midMobileImageUrl: { type: 'string', default: '' },
			fgMobileImageId:  { type: 'number', default: 0 },
			fgMobileImageUrl: { type: 'string', default: '' },
			// Gradient scrim (editable multi-stop overlay for text readability)
			scrimStops:  { type: 'array', default: [
				{ color: '#f8f5ee', opacity: 0.85, position: 0 },
				{ color: '#f8f5ee', opacity: 0.34, position: 40 },
				{ color: '#f8f5ee', opacity: 0, position: 65 }
			] },
			scrimType:   { type: 'string', default: 'linear' },
			scrimAngle:  { type: 'number', default: 90 },
			// Content alignment
			contentAlign: { type: 'string', default: 'left' }, // 'left', 'center', 'right'
			// Content fields
			eyebrow:     { type: 'string', default: 'Accelerating Real‑World Impact.' },
			headline:    { type: 'string', default: 'Advancing Chronic<br> Disease Research.' },
			lede:        { type: 'string', default: 'Building research capacity, developing investigators, and partnering with communities to improve chronic disease outcomes across Houston and beyond.' },
			buttonText:  { type: 'string', default: 'Request Support' },
			buttonLink:  { type: 'string', default: '#start' }
		},
		edit: function ( props ) {
			var attrs = props.attributes, setAttributes = props.setAttributes;
			var isParallax = attrs.mode === 'parallax';
			var deviceTypeState = useState( ( wp.data.select( 'core/editor' ).getDeviceType && wp.data.select( 'core/editor' ).getDeviceType() ) || 'Desktop' );
			var deviceType = deviceTypeState[0];
			var blockProps = useBlockProps( { className: 'rcmi-parallax-editor', style: { minHeight: attrs.height + 'vh' } } );

			// Follow WordPress's Desktop / Tablet / Mobile preview toolbar.
			// The editor store changes device type when the preview toolbar is
			// used; subscribing here makes the block preview update immediately.
			useEffect( function () {
				if ( ! wp.data || ! wp.data.subscribe ) {
					return undefined;
				}
				var updateDeviceType = function () {
					var selector = wp.data.select( 'core/editor' );
					var next = selector.getDeviceType ? selector.getDeviceType() : 'Desktop';
					if ( next ) {
						// Always pass the latest store value. The previous
						// comparison used a stale initial value, so switching
						// Mobile → Desktop could leave the preview in Mobile.
						deviceTypeState[1]( next );
					}
				};
				return wp.data.subscribe( updateDeviceType );
			}, [] );

			// Check whether this block already has inner blocks in the store.
			// This is reactive (triggers re-render when inner blocks change),
			// so the template is passed only when the block is empty — seeding
			// new blocks — and removed once InnerBlocks have been committed,
			// so deletions are respected. This fixes a bug where the old
			// templateApplied useRef pattern removed the template before
			// InnerBlocks had time to process it on first insert.
			var hasInnerBlocks = useSelect( function ( select ) {
				var block = select( 'core/block-editor' ).getBlock( props.clientId );
				return !!( block && block.innerBlocks && block.innerBlocks.length );
			}, [ props.clientId ] );

			// Apply the Home hero preset to newly inserted blocks.
			// The preset is exposed by PHP via window.rcmiToolkitHeroPreset.
			// We only apply it once, and only when the block appears freshly
			// inserted (mode is still 'static' and no images have been set).
			// This does NOT change attribute defaults, so existing blocks keep
			// their saved attributes when re-saved in the editor.
			var presetApplied = useRef( false );
			useEffect( function () {
				if ( presetApplied.current ) {
					return;
				}
				presetApplied.current = true;
				var preset = window.rcmiToolkitHeroPreset;
				if ( ! preset || ! preset.attributes ) {
					return;
				}
				if ( attrs.mode === 'static' && ! attrs.bgImageId && ! attrs.midImageId && ! attrs.fgImageId ) {
					setAttributes( preset.attributes );
				}
			}, [] );

			// Helper: convert hex + alpha to rgba string.
			var hexToRgba = function ( hex, alpha ) {
				var h = ( hex || '#f8f5ee' ).replace( '#', '' );
				if ( h.length === 3 ) { h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2]; }
				var r = parseInt( h.substr( 0, 2 ), 16 );
				var g = parseInt( h.substr( 2, 2 ), 16 );
				var b = parseInt( h.substr( 4, 2 ), 16 );
				if ( isNaN( r ) ) { r = 255; }
				if ( isNaN( g ) ) { g = 255; }
				if ( isNaN( b ) ) { b = 255; }
				return 'rgba(' + r + ',' + g + ',' + b + ',' + ( Math.round( alpha * 100 ) / 100 ) + ')';
			};

			// Build the scrim gradient style from multi-stop picker.
			var scrimGradient = buildGradientCSS( attrs.scrimStops, attrs.scrimType, attrs.scrimAngle );

			// Helper: switch the editor to a specific device preview so the
			// user can immediately see the effect of setting changes.
			var switchToDevicePreview = function ( device ) {
				if ( wp.data && wp.data.dispatch && wp.data.dispatch( 'core/editor' ) && wp.data.dispatch( 'core/editor' ).setDeviceType ) {
					wp.data.dispatch( 'core/editor' ).setDeviceType( device );
				}
			};
			var switchToMobilePreview = function () { switchToDevicePreview( 'Mobile' ); };
			var switchToDesktopPreview = function () { switchToDevicePreview( 'Desktop' ); };

			// Transient focal position while a FocalPointPicker drag is in
			// progress. The picker only fires onChange on release, so without
			// this the layer preview would not follow the pointer. onDrag
			// updates this state (no attribute write per pointermove, so undo
			// history stays clean); onChange commits and clears it.
			var focalDragState = useState( null );
			var focalDrag = focalDragState[0]; // { xKey, yKey, posX, posY } in stored units
			var setFocalDrag = focalDragState[1];

			// Stored posX/posY are pan amounts, not focal positions:
			// high posX slides the image right (revealing its LEFT edge),
			// high posY slides it up (revealing the BOTTOM). The picker dot
			// marks which part stays in view, so X inverts but Y does not.
			var focalValue = function ( posX, posY ) {
				return { x: ( 100 - posX ) / 100, y: posY / 100 };
			};
			var focalHandlers = function ( xKey, yKey ) {
				return {
					onDrag: function ( f ) {
						setFocalDrag( {
							xKey: xKey, yKey: yKey,
							posX: 100 - rcmiDirFocalToPct( f.x ),
							posY: rcmiDirFocalToPct( f.y )
						} );
					},
					onChange: function ( f ) {
						var u = {};
						u[ xKey ] = 100 - rcmiDirFocalToPct( f.x );
						u[ yKey ] = rcmiDirFocalToPct( f.y );
						setAttributes( u );
						setFocalDrag( null );
					}
				};
			};

			// Layer picker for parallax mode. Each layer panel uses a
			// TabPanel to split Desktop and Mobile controls so only the
			// relevant breakpoint's settings are visible at a time.
			// The active tab follows the editor's device preview.
			var layerPicker = function ( label, urlKey, idKey, speedKey, posXKey, posYKey, scaleKey, mobileIdKey, mobileUrlKey, mobileScaleKey, mobilePosXKey, mobilePosYKey ) {
				// Determine which tab to show based on the editor device
				// preview. Mobile → 'mobile'; Desktop/Tablet → 'desktop'.
				var activeTab = ( deviceType === 'Mobile' ) ? 'mobile' : 'desktop';

				return el( PanelBody, { title: label, initialOpen: urlKey === 'bgImageUrl' },
					el( TabPanel, {
						className: 'rcmi-layer-tabs',
						initialTabName: activeTab,
						key: activeTab, // remount when device changes
						onSelect: function ( tabName ) {
							// Switching the tab also switches the editor
							// device preview, so the user sees the result
							// of the breakpoint they're editing.
							if ( tabName === 'mobile' ) {
								switchToMobilePreview();
							} else {
								switchToDesktopPreview();
							}
						},
						tabs: [
							{ name: 'desktop', title: __( 'Desktop', 'rcmi-toolkit' ), className: 'rcmi-layer-tab-desktop' },
							{ name: 'mobile', title: __( 'Mobile', 'rcmi-toolkit' ), className: 'rcmi-layer-tab-mobile' }
						]
					}, function ( tab ) {
						if ( tab.name === 'mobile' ) {
							// ---- Mobile tab ----
							if ( ! attrs[ urlKey ] ) {
								return el( 'p', { style: { color: '#666', fontSize: '12px' } },
									__( 'Set a desktop image first, then add a mobile crop.', 'rcmi-toolkit' ) );
							}
							return el( 'div', { className: 'rcmi-layer-tab-content' },
								// Mobile image picker with built-in 2:3 portrait cropper.
								el( MobileImagePicker, {
									label: label,
									mobileUrl: attrs[ mobileUrlKey ],
									onSelect: function ( id, url ) {
										var u = {}; u[ mobileIdKey ] = id; u[ mobileUrlKey ] = url;
										setAttributes( u );
									},
									onRemove: function () {
										var u = {}; u[ mobileIdKey ] = 0; u[ mobileUrlKey ] = '';
										setAttributes( u );
									}
								} ),
								// Mobile scale & position sliders.
								el( 'div', { style: { borderTop: '1px solid #e0e0e0', paddingTop: '12px', marginTop: '12px' } },
									el( RangeControl, {
										label: __( 'Mobile scale (%)', 'rcmi-toolkit' ),
										value: attrs[ mobileScaleKey ],
										onChange: function ( v ) { var u = {}; u[ mobileScaleKey ] = v; setAttributes( u ); },
										min: 25,
										max: 300,
										help: __( 'Image size on mobile. 100% = fills section, higher = zoom in.', 'rcmi-toolkit' )
									} ),
									( attrs[ mobileUrlKey ] || attrs[ urlKey ] ) ? el( FocalPointPicker, Object.assign( {
										label: __( 'Mobile focal point', 'rcmi-toolkit' ),
										url: attrs[ mobileUrlKey ] || attrs[ urlKey ],
										value: focalValue( attrs[ mobilePosXKey ] ?? 50, attrs[ mobilePosYKey ] ?? 50 ),
										help: __( 'Drag the point to choose which part of the mobile image stays in view.', 'rcmi-toolkit' )
									}, focalHandlers( mobilePosXKey, mobilePosYKey ) ) ) : null
								)
							);
						}
						// ---- Desktop tab ----
						return el( 'div', { className: 'rcmi-layer-tab-content' },
							el( MediaUpload, {
								onSelect: function ( media ) {
									var u = {};
									u[ idKey ] = media.id;
									u[ urlKey ] = media.url;
									setAttributes( u );
								},
								allowedTypes: 'image',
								value: attrs[ idKey ],
								render: function ( obj ) {
									return el( wp.components.Button, {
										onClick: obj.open,
										variant: 'secondary',
										className: 'rcmi-image-picker-btn'
									}, attrs[ urlKey ] ? __( 'Replace Image', 'rcmi-toolkit' ) : __( 'Choose Image', 'rcmi-toolkit' ) );
								}
							} ),
							attrs[ urlKey ] ? el( 'div', { className: 'rcmi-image-preview' },
								el( 'img', { src: attrs[ urlKey ], alt: label } ),
								el( wp.components.Button, {
									onClick: function () { var u = {}; u[ idKey ] = 0; u[ urlKey ] = ''; setAttributes( u ); },
									variant: 'tertiary',
									isDestructive: true
								}, __( 'Remove image', 'rcmi-toolkit' ) )
							) : null,
							el( 'div', { style: { borderTop: '1px solid #e0e0e0', paddingTop: '12px', marginTop: '12px' } },
								el( RangeControl, {
									label: __( 'Parallax speed', 'rcmi-toolkit' ),
									value: attrs[ speedKey ],
									onChange: function ( v ) { var u = {}; u[ speedKey ] = v; setAttributes( u ); },
									min: -2,
									max: 2,
									step: 0.05,
									help: __( 'Positive = layer drifts down on scroll, negative = layer rises. 0 = static. Direction is solely determined by the sign. Speed controls how quickly the available travel is used — 1 sweeps it fully across the section transit, larger values reach the cap sooner. Travel itself is capped by image scale and focal position so edges stay filled — increase scale for more travel.', 'rcmi-toolkit' )
								} ),
								attrs[ urlKey ] ? el( FocalPointPicker, Object.assign( {
									label: __( 'Focal point', 'rcmi-toolkit' ),
									url: attrs[ urlKey ],
									value: focalValue( attrs[ posXKey ] ?? 50, attrs[ posYKey ] ?? 50 ),
									help: __( 'Drag the point to choose which part of the image stays in view.', 'rcmi-toolkit' )
								}, focalHandlers( posXKey, posYKey ) ) ) : null,
								el( RangeControl, {
									label: __( 'Scale (%)', 'rcmi-toolkit' ),
									value: attrs[ scaleKey ],
									onChange: function ( v ) { var u = {}; u[ scaleKey ] = v; setAttributes( u ); },
									min: 25,
									max: 300,
									step: 5,
									help: __( 'Image zoom. 100% = fills section, 200% = 2× headroom (default), 300% = deep zoom. Below 100% = windowed (shows section background around image).', 'rcmi-toolkit' )
								} )
							)
						);
					} )
				);
			};

			// Layer preview for the editor — renders an <img> element matching
			// the front-end: positioned at 50%/50%, sized to scale% of the
			// section, with object-fit:cover. object-fit:cover locks the
			// aspect ratio (crops, never stretches). Panning uses two
			// mechanisms: object-position (works at any scale, in the cover-
			// crop dimension) and transform (works at scale > 100%, both
			// dimensions). At scale 100%, only object-position works.
			var layerPreview = function ( url, label, zIndex, posX, posY, scale ) {
				// Matches the PHP render callback: scale% × scale%
				// of section, centered. object-fit:cover at scale >= 100 so
				// the image always fills the layer box (contain would
				// letterbox on aspect mismatch, e.g. empty side bands on
				// ultra-wide screens); below 100 = windowed mode → contain.
				// Position X/Y controls the layer transform (pan).
				var objectFit = scale >= 100 ? 'cover' : 'contain';
				var imgSlack = Math.max( 0, scale - 100 ) / 2;
				var range = Math.max( 100, imgSlack );
				// Pan offsets are clamped to the scaled image's slack so the
				// preview matches the bounded PHP/frontend output — an
				// extreme focal point can no longer slide an edge inside.
				var posOffsetX = rcmiClampImagePanPercent( ( posX - 50 ) * range / scale, scale );
				// Y axis inverted: high posY = up. object-position uses
				// (100 - posY) and transform offset uses (50 - posY).
				var posOffsetY = rcmiClampImagePanPercent( ( 50 - posY ) * range / scale, scale );
				if ( url ) {
					return el( 'img', {
						className: 'rcmi-parallax-layer-preview',
						src: url,
						alt: '',
						style: {
							zIndex: zIndex,
							width: scale + '%',
							height: scale + '%',
							maxWidth: 'none',
							maxHeight: 'none',
							objectFit: objectFit,
							objectPosition: posX + '% ' + ( 100 - posY ) + '%',
							'--pos-x': posOffsetX + '%',
							'--pos-y': posOffsetY + '%',
							transform: 'translate(calc(-50% + var(--pos-x)),calc(-50% + var(--pos-y)))'
						}
					} );
				}
				return el( 'div', {
					className: 'rcmi-parallax-layer-preview is-empty',
					style: { zIndex: zIndex }
				}, el( 'span', { className: 'rcmi-layer-label' }, label ) );
			};

			// Select the same layer values the frontend uses for the current
			// editor device preview. Mobile uses the dedicated mobile image,
			// scale, and position. Tablet uses the tablet scale multiplier
			// with interpolated pan matching the 768px responsive boundary
			// (panFactor ≈ 0 at tablet width, per frontend.js interpolation).
			var previewLayer = function ( url, mobileUrl, label, zIndex, posXKey, posYKey, scale, mobilePosXKey, mobilePosYKey, mobileScale ) {
				var isMobilePreview = deviceType === 'Mobile';
				var isTabletPreview = deviceType === 'Tablet';
				var previewUrl = isMobilePreview && mobileUrl ? mobileUrl : url;
				var previewScale = scale;
				// In-progress focal drags override the committed attributes so
				// the preview tracks the pointer before onChange fires.
				var posOf = function ( xKey, yKey ) {
					return focalDrag && focalDrag.xKey === xKey && focalDrag.yKey === yKey
						? [ focalDrag.posX, focalDrag.posY ]
						: [ attrs[ xKey ] ?? 50, attrs[ yKey ] ?? 50 ];
				};
				var dPos = posOf( posXKey, posYKey );
				var mPos = posOf( mobilePosXKey, mobilePosYKey );
				var previewPosX = dPos[0];
				var previewPosY = dPos[1];

				if ( isMobilePreview ) {
					previewScale = mobileScale;
					previewPosX = mPos[0];
					previewPosY = mPos[1];
				} else if ( isTabletPreview ) {
					// Tablet: scale × tabletMult, pan interpolated to ~0
					// at the 768px boundary (matching frontend.js where
					// panFactor = 0 when w <= TABLET_WIDTH).
					previewScale = scale * ( attrs.tabletScaleMultiplier || 0.75 );
					// Use 50/50 for object-position centering, and set
					// transform pan to 0 by passing 50/50 (offset = 0).
					previewPosX = 50;
					previewPosY = 50;
				}

				return layerPreview( previewUrl, label, zIndex, previewPosX, previewPosY, previewScale );
			};

			// Alignment buttons.
			var alignButtons = el( 'div', { style: { display: 'flex', gap: '8px', marginBottom: '8px' } },
				[ 'left', 'center', 'right' ].map( function ( a ) {
					return el( wp.components.Button, {
						key: 'align-' + a,
						onClick: function () { setAttributes( { contentAlign: a } ); },
						variant: attrs.contentAlign === a ? 'primary' : 'secondary',
						isPressed: attrs.contentAlign === a
					}, a.charAt( 0 ).toUpperCase() + a.slice( 1 ) );
				} )
			);

			// Build inspector controls.
			var inspectorChildren = [
				// Mode toggle — always first.
				el( PanelBody, { title: __( 'Hero Mode', 'rcmi-toolkit' ), initialOpen: true },
					el( SelectControl, {
						label: __( 'Display mode', 'rcmi-toolkit' ),
						value: attrs.mode,
						options: [
							{ value: 'static', label: __( 'Static (single background image)', 'rcmi-toolkit' ) },
							{ value: 'parallax', label: __( 'Parallax (3-layer depth effect)', 'rcmi-toolkit' ) }
						],
						onChange: function ( v ) { setAttributes( { mode: v } ); }
					} )
				)
			];

			if ( isParallax ) {
				// Parallax mode: show 3 layer pickers with position + scale.
				inspectorChildren.push(
					layerPicker( __( 'Background Layer (slowest)', 'rcmi-toolkit' ), 'bgImageUrl', 'bgImageId', 'bgSpeed', 'bgPositionX', 'bgPositionY', 'bgScale', 'bgMobileImageId', 'bgMobileImageUrl', 'bgMobileScale', 'bgMobilePositionX', 'bgMobilePositionY' ),
					layerPicker( __( 'Middle Layer', 'rcmi-toolkit' ), 'midImageUrl', 'midImageId', 'midSpeed', 'midPositionX', 'midPositionY', 'midScale', 'midMobileImageId', 'midMobileImageUrl', 'midMobileScale', 'midMobilePositionX', 'midMobilePositionY' ),
					layerPicker( __( 'Foreground Layer (fastest)', 'rcmi-toolkit' ), 'fgImageUrl', 'fgImageId', 'fgSpeed', 'fgPositionX', 'fgPositionY', 'fgScale', 'fgMobileImageId', 'fgMobileImageUrl', 'fgMobileScale', 'fgMobilePositionX', 'fgMobilePositionY' )
				);
			} else {
				// Static mode: single background image with position + scale.
				inspectorChildren.push(
					el( PanelBody, { title: __( 'Background Image', 'rcmi-toolkit' ), initialOpen: true },
						el( MediaUpload, {
							onSelect: function ( media ) {
								setAttributes( { bgImageId: media.id, bgImageUrl: media.url } );
							},
							allowedTypes: 'image',
							value: attrs.bgImageId,
							render: function ( obj ) {
								return el( wp.components.Button, {
									onClick: obj.open,
									variant: 'secondary',
									className: 'rcmi-image-picker-btn'
								}, attrs.bgImageUrl ? __( 'Replace Background Image', 'rcmi-toolkit' ) : __( 'Choose Background Image', 'rcmi-toolkit' ) );
							}
						} ),
						attrs.bgImageUrl ? el( 'div', { className: 'rcmi-image-preview' },
							el( 'img', { src: attrs.bgImageUrl, alt: __( 'Background preview', 'rcmi-toolkit' ) } ),
							el( wp.components.Button, {
								onClick: function () { setAttributes( { bgImageId: 0, bgImageUrl: '' } ); },
								variant: 'tertiary',
								isDestructive: true
							}, __( 'Remove image', 'rcmi-toolkit' ) )
						) : null,
						attrs.bgImageUrl ? el( FocalPointPicker, Object.assign( {
							label: __( 'Focal point', 'rcmi-toolkit' ),
							url: attrs.bgImageUrl,
							value: focalValue( attrs.bgPositionX ?? 50, attrs.bgPositionY ?? 50 ),
							help: __( 'Drag the point to choose which part of the image stays in view.', 'rcmi-toolkit' )
						}, focalHandlers( 'bgPositionX', 'bgPositionY' ) ) ) : null,
						el( RangeControl, {
							label: __( 'Scale (%)', 'rcmi-toolkit' ),
							value: attrs.bgScale,
							onChange: function ( v ) { setAttributes( { bgScale: v } ); },
							min: 25, max: 300, step: 5,
							help: __( 'Image zoom. 100% = fills section, 200% = 2× headroom (default), 300% = deep zoom. Below 100% = windowed.', 'rcmi-toolkit' )
						} )
					)
				);
			}

			// Reorganized inspector panels (after the layer panels above):
			//   1. Movement — parallax mode, content speed, mobile intensity, tablet multiplier
			//   2. Hero Layout — section height, content alignment
			//   3. Readability Overlay — gradient scrim picker
			//   4. Advanced Stacking — z-index controls (collapsed by default)
			inspectorChildren.push(
				// ---- Movement panel (parallax only) ----
				isParallax ? el( PanelBody, { title: __( 'Movement', 'rcmi-toolkit' ), initialOpen: false },
					el( 'label', { style: { display: 'block', fontWeight: '600', marginBottom: '4px' } }, __( 'Parallax mode', 'rcmi-toolkit' ) ),
					el( 'div', { style: { display: 'flex', gap: '8px', marginBottom: '8px' } },
						[ 'scroll', 'mouse' ].map( function ( m ) {
							return el( wp.components.Button, {
								key: 'mode-' + m,
								onClick: function () { setAttributes( { parallaxMode: m } ); },
								variant: attrs.parallaxMode === m ? 'primary' : 'secondary',
								isPressed: attrs.parallaxMode === m
							}, m.charAt( 0 ).toUpperCase() + m.slice( 1 ) );
						} )
					),
					el( 'p', { style: { color: '#666', fontSize: '12px', marginTop: 0 } }, __( 'Scroll = layers move as you scroll (default). Mouse = layers follow mouse position.', 'rcmi-toolkit' ) ),
					el( RangeControl, {
						label: __( 'Content layer speed (text + button)', 'rcmi-toolkit' ),
						value: attrs.contentSpeed,
						onChange: function ( v ) { setAttributes( { contentSpeed: v } ); },
						min: -2,
						max: 2,
						step: 0.05,
						help: __( 'Positive = content drifts down on scroll, negative = content rises. 0 = fixed. Direction is solely determined by the sign.', 'rcmi-toolkit' )
					} ),
					el( RangeControl, {
						label: __( 'Mobile parallax intensity', 'rcmi-toolkit' ),
						value: attrs.mobileIntensity,
						onChange: function ( v ) { setAttributes( { mobileIntensity: v } ); },
						min: 0,
						max: 2,
						step: 0.05,
						help: __( '0 = no parallax on mobile, 1 = normal intensity, 2 = double intensity. Movement is limited to available image headroom; increase mobile scale for more travel.', 'rcmi-toolkit' )
					} ),
					el( RangeControl, {
						label: __( 'Tablet scale multiplier', 'rcmi-toolkit' ),
						value: attrs.tabletScaleMultiplier,
						onChange: function ( v ) { setAttributes( { tabletScaleMultiplier: v } ); },
						min: 0.25,
						max: 1,
						step: 0.05,
						help: __( 'Scales layers on tablet (768–1440px). 0.75 = 75% of desktop scale. E.g., desktop 200% → tablet 150%.', 'rcmi-toolkit' )
					} )
				) : null,

				// ---- Hero Layout panel ----
				el( PanelBody, { title: __( 'Hero Layout', 'rcmi-toolkit' ), initialOpen: false },
					el( RangeControl, {
						label: __( 'Section height (viewport %)', 'rcmi-toolkit' ),
						value: attrs.height,
						onChange: function ( v ) { setAttributes( { height: v } ); },
						min: 40,
						max: 100,
						step: 5
					} ),
					el( 'label', { style: { display: 'block', fontWeight: '600', marginBottom: '4px', marginTop: '12px' } }, __( 'Content alignment', 'rcmi-toolkit' ) ),
					alignButtons
				),

				// ---- Readability Overlay panel ----
				el( PanelBody, { title: __( 'Readability Overlay', 'rcmi-toolkit' ), initialOpen: false },
					el( 'p', { style: { color: '#666', fontSize: '12px', marginTop: 0 } }, __( 'Overlay that darkens/tints the background for text readability.', 'rcmi-toolkit' ) ),
					renderGradientPicker( attrs.scrimStops, attrs.scrimType, attrs.scrimAngle, function ( stops, type, angle ) {
						setAttributes( { scrimStops: stops, scrimType: type, scrimAngle: angle } );
					} )
				),

				// ---- Advanced Stacking panel (collapsed by default) ----
				el( PanelBody, { title: __( 'Advanced Stacking', 'rcmi-toolkit' ), initialOpen: false },
					el( 'p', { style: { color: '#666', fontSize: '12px', marginTop: 0 } }, __( 'Control the stacking order of layers. Lower numbers appear further back, higher numbers appear in front. The scrim stays between image layers and text.', 'rcmi-toolkit' ) ),
					isParallax ? el( Fragment, null,
						el( RangeControl, {
							label: __( 'Background layer z-index', 'rcmi-toolkit' ),
							value: attrs.bgZIndex,
							onChange: function ( v ) { setAttributes( { bgZIndex: v } ); },
							min: 0, max: 10, step: 1
						} ),
						el( RangeControl, {
							label: __( 'Middle layer z-index', 'rcmi-toolkit' ),
							value: attrs.midZIndex,
							onChange: function ( v ) { setAttributes( { midZIndex: v } ); },
							min: 0, max: 10, step: 1
						} ),
						el( RangeControl, {
							label: __( 'Foreground layer z-index', 'rcmi-toolkit' ),
							value: attrs.fgZIndex,
							onChange: function ( v ) { setAttributes( { fgZIndex: v } ); },
							min: 0, max: 10, step: 1
						} )
					) : el( RangeControl, {
						label: __( 'Background image z-index', 'rcmi-toolkit' ),
						value: attrs.bgZIndex,
						onChange: function ( v ) { setAttributes( { bgZIndex: v } ); },
						min: 0, max: 10, step: 1
					} ),
					el( RangeControl, {
						label: __( 'Gradient scrim z-index', 'rcmi-toolkit' ),
						value: attrs.scrimZIndex,
						onChange: function ( v ) { setAttributes( { scrimZIndex: v } ); },
						min: 0, max: 10, step: 1,
						help: __( 'The gradient overlay. Set between image layers and text for readability, or above text to dim it.', 'rcmi-toolkit' )
					} ),
					el( RangeControl, {
						label: __( 'Text content z-index', 'rcmi-toolkit' ),
						value: attrs.contentZIndex,
						onChange: function ( v ) { setAttributes( { contentZIndex: v } ); },
						min: 0, max: 10, step: 1,
						help: __( 'Set higher than image layers to keep text on top, or lower to hide text behind images.', 'rcmi-toolkit' )
					} ),
					el( 'div', { style: { marginTop: '12px', display: 'flex', gap: '8px' } },
						el( wp.components.Button, {
							onClick: function () { setAttributes( { bgZIndex: 0, midZIndex: 1, fgZIndex: 2, scrimZIndex: 3, contentZIndex: 4 } ); },
							variant: 'secondary',
							isSmall: true
						}, __( 'Reset to defaults', 'rcmi-toolkit' ) )
					)
				)
			);

			// Build editor preview.
			var previewChildren = [];

			if ( isParallax ) {
				previewChildren.push(
					el( 'div', { className: 'rcmi-parallax-layers' },
						previewLayer( attrs.bgImageUrl, attrs.bgMobileImageUrl, __( 'Background', 'rcmi-toolkit' ), attrs.bgZIndex, 'bgPositionX', 'bgPositionY', attrs.bgScale, 'bgMobilePositionX', 'bgMobilePositionY', attrs.bgMobileScale ),
						previewLayer( attrs.midImageUrl, attrs.midMobileImageUrl, __( 'Middle', 'rcmi-toolkit' ), attrs.midZIndex, 'midPositionX', 'midPositionY', attrs.midScale, 'midMobilePositionX', 'midMobilePositionY', attrs.midMobileScale ),
						previewLayer( attrs.fgImageUrl, attrs.fgMobileImageUrl, __( 'Foreground', 'rcmi-toolkit' ), attrs.fgZIndex, 'fgPositionX', 'fgPositionY', attrs.fgScale, 'fgMobilePositionX', 'fgMobilePositionY', attrs.fgMobileScale )
					)
				);
			} else {
				// Static mode: single background image with position + scale.
				previewChildren.push(
					previewLayer( attrs.bgImageUrl, attrs.bgMobileImageUrl, __( 'Background', 'rcmi-toolkit' ), attrs.bgZIndex, 'bgPositionX', 'bgPositionY', attrs.bgScale, 'bgMobilePositionX', 'bgMobilePositionY', attrs.bgMobileScale )
				);
			}

			// Scrim overlay preview (z-index from scrimZIndex attribute).
			previewChildren.push(
				el( 'div', { className: 'rcmi-parallax-scrim', style: { background: scrimGradient, zIndex: attrs.scrimZIndex } } )
			);

			// Content preview — alignment only changes the horizontal
			// position of the content block, not the text alignment within
			// (that's controlled by individual inner blocks).
			var copyStyle = { zIndex: attrs.contentZIndex };
			if ( attrs.contentAlign === 'center' ) {
				copyStyle.maxWidth = '760px';
				copyStyle.margin = '0 auto';
			} else if ( attrs.contentAlign === 'right' ) {
				copyStyle.maxWidth = '570px';
				copyStyle.marginLeft = 'auto';
				copyStyle.marginRight = '0';
			}

			// InnerBlocks content area — editors can add/reorder/remove
			// any block (heading, paragraph, buttons, images, etc.).
			// Template seeds the default hero content on new instances only.
			// After the first render, template is not passed so that deleting
			// all inner blocks doesn't re-seed the default content.
			//
			// Generate unique spectraId values for Spectra blocks so each new
			// hero gets its own IDs (Spectra uses these for styling/state).
			var genSpectraId = function () {
				var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
				var part1 = '', part2 = '';
				for ( var i = 0; i < 8; i++ ) { part1 += chars.charAt( Math.floor( Math.random() * chars.length ) ); }
				for ( var j = 0; j < 6; j++ ) { part2 += chars.charAt( Math.floor( Math.random() * chars.length ) ); }
				return 'spectra-' + part1 + '-' + part2;
			};
			var heroTemplate = [
				[ 'core/heading', {
					level: 1,
					placeholder: __( 'Headline…', 'rcmi-toolkit' ),
					content: 'Advancing Chronic Disease Research.',
					spectraAnimationType: 'fade'
				} ],
				// Eyebrow row: red Spectra "minus" icon + eyebrow text in a flex group.
				// Matches the Home page hero (page 7) — the icon supplies the red
				// glyph; the paragraph carries the eyebrow copy without a className
				// so theme .eyebrow CSS isn't relied on for the glyph.
				[ 'core/group', { layout: { type: 'flex', flexWrap: 'nowrap' } }, [
					[ 'core/group', { layout: { type: 'flex', flexWrap: 'nowrap' } }, [
						[ 'spectra/icons', { spectraId: genSpectraId() }, [
							[ 'spectra/icon', {
								icon: 'minus',
								size: '18px',
								textColor: '#C8102E',
								responsiveControls: { lg: { size: '18px' } },
								spectraId: genSpectraId()
							} ]
						] ]
					] ],
					[ 'core/paragraph', {
						placeholder: __( 'Eyebrow…', 'rcmi-toolkit' ),
						content: ' Accelerating Real‑World Impact.'
					} ]
				] ],
				[ 'core/paragraph', {
					placeholder: __( 'Lede text…', 'rcmi-toolkit' ),
					content: 'Building research capacity, developing investigators, and partnering with communities to improve chronic disease outcomes across Houston and beyond.',
					className: 'lede',
					style: { spacing: { padding: { top: 'var:preset|spacing|20', bottom: 'var:preset|spacing|20' } } }
				} ],
				[ 'core/group', { layout: { type: 'flex', flexWrap: 'nowrap' } }, [
					[ 'spectra/buttons', { spectraId: genSpectraId() }, [
						[ 'spectra/button', {
							text: 'Learn More',
							style: { border: { radius: { topLeft: '12px', topRight: '12px', bottomLeft: '12px', bottomRight: '12px' } } },
							responsiveControls: { lg: { style: { border: { radius: { topLeft: '12px', topRight: '12px', bottomLeft: '12px', bottomRight: '12px' } } } } },
							spectraId: genSpectraId()
						} ]
					] ]
				] ]
			];
			previewChildren.push(
				el( 'div', { className: 'wrap rcmi-parallax-inner', style: { zIndex: attrs.contentZIndex } },
					el( 'div', { className: 'rcmi-parallax-copy', style: copyStyle },
						el( InnerBlocks, {
							allowedBlocks: [ 'core/heading', 'core/paragraph', 'core/buttons', 'core/list', 'core/image', 'core/spacer', 'core/separator', 'core/group', 'spectra/buttons', 'spectra/button', 'spectra/container' ],
							template: hasInnerBlocks ? undefined : heroTemplate,
							templateLock: false
						} )
					)
				)
			);

			return el( Fragment, null,
				el( InspectorControls, null, inspectorChildren ),
				el( 'section', blockProps, previewChildren )
			);
		},
		save: function () {
			// InnerBlocks content is serialized between the block delimiters.
			// The render_callback wraps it with parallax layers + scrim.
			return el( InnerBlocks.Content );
		}
	} );

	function storyMediaPicker( label, imageId, imageUrl, onSelect ) {
		return el( MediaUploadCheck, null,
			el( MediaUpload, {
				onSelect: onSelect,
				allowedTypes: [ 'image' ],
				value: imageId,
				render: function ( obj ) {
					return el( wp.components.Button, {
						onClick: obj.open,
						variant: imageUrl ? 'secondary' : 'primary'
					}, imageUrl ? __( 'Replace image', 'rcmi-toolkit' ) : label );
				}
			} )
		);
	}

	function storyImageAttributes() {
		return {
			imageId: { type: 'number', default: 0 },
			imageUrl: { type: 'string', default: '' },
			imageAlt: { type: 'string', default: '' },
			caption: { type: 'string', default: '' },
			credit: { type: 'string', default: '' },
			positionX: { type: 'number', default: 50 },
			positionY: { type: 'number', default: 50 }
		};
	}

	function storyImageStyle( attrs ) {
		return { objectPosition: attrs.positionX + '% ' + attrs.positionY + '%' };
	}

	function storyFocalPicker( props ) {
		var attrs = props.attributes;
		if ( ! attrs.imageUrl ) { return null; }
		return el( FocalPointPicker, {
			label: __( 'Focal point', 'rcmi-toolkit' ),
			url: attrs.imageUrl,
			value: { x: attrs.positionX / 100, y: attrs.positionY / 100 },
			onChange: function ( f ) {
				props.setAttributes( { positionX: rcmiDirFocalToPct( f.x ), positionY: rcmiDirFocalToPct( f.y ) } );
			},
			help: __( 'Drag the point to choose which part of the image stays in view.', 'rcmi-toolkit' )
		} );
	}

	function storyCaption( attrs ) {
		if ( ! attrs.caption && ! attrs.credit ) { return null; }
		return el( 'figcaption', { className: 'rcmi-story-caption' },
			attrs.caption ? el( 'span', null, attrs.caption ) : null,
			attrs.credit ? el( 'span', { className: 'rcmi-story-credit' }, attrs.credit ) : null
		);
	}

	function storyAltWarning( attrs ) {
		if ( ! attrs.imageUrl || attrs.imageAlt ) { return null; }
		return el( wp.components.Notice, { className: 'rcmi-story-alt-warning', status: 'warning', isDismissible: false }, __( 'Add alternative text for this meaningful image, or leave it empty only if the image is decorative.', 'rcmi-toolkit' ) );
	}

	registerBlockType( 'rcmi/story-featured-image', {
		apiVersion: 3,
		title: __( 'Featured Story Image', 'rcmi-toolkit' ),
		description: __( 'A story image that also becomes the post thumbnail.', 'rcmi-toolkit' ),
		category: 'rcmi-stories',
		icon: 'format-image',
		supports: { html: false, reusable: false, align: [ 'wide', 'full' ] },
		attributes: Object.assign( storyImageAttributes(), {
			aspect: { type: 'string', default: 'cinematic' }
		} ),
		edit: function ( props ) {
			var attrs = props.attributes;
			var featuredId = useSelect( function ( select ) {
				return select( 'core/editor' ).getEditedPostAttribute( 'featured_media' );
			}, [] );
			var featuredMedia = useSelect( function ( select ) {
				return featuredId ? select( 'core' ).getEntityRecord( 'postType', 'attachment', featuredId ) : null;
			}, [ featuredId ] );
			useEffect( function () {
				if ( featuredMedia && featuredId !== attrs.imageId ) {
					props.setAttributes( {
						imageId: featuredId,
						imageUrl: featuredMedia.source_url || '',
						imageAlt: featuredMedia.alt_text || ''
					} );
				}
			}, [ featuredId, featuredMedia ] );
			var onSelect = function ( media ) {
				props.setAttributes( { imageId: media.id, imageUrl: media.url, imageAlt: media.alt || '' } );
				wp.data.dispatch( 'core/editor' ).editPost( { featured_media: media.id } );
			};
			var blockProps = useBlockProps( { className: 'rcmi-story-featured rcmi-story-aspect-' + attrs.aspect } );
			return el( Fragment, null,
				el( InspectorControls, null,
					el( PanelBody, { title: __( 'Image settings', 'rcmi-toolkit' ), initialOpen: true },
						el( SelectControl, { label: __( 'Image shape', 'rcmi-toolkit' ), value: attrs.aspect, options: [
							{ label: __( 'Cinematic (16:9)', 'rcmi-toolkit' ), value: 'cinematic' },
							{ label: __( 'Editorial (4:3)', 'rcmi-toolkit' ), value: 'editorial' },
							{ label: __( 'Portrait (3:4)', 'rcmi-toolkit' ), value: 'portrait' }
						], onChange: function ( value ) { props.setAttributes( { aspect: value } ); } } ),
						storyFocalPicker( props ),
						el( TextControl, { label: __( 'Alternative text', 'rcmi-toolkit' ), value: attrs.imageAlt, onChange: function ( value ) { props.setAttributes( { imageAlt: value } ); } } )
					)
				),
				el( 'figure', blockProps,
					attrs.imageUrl ? el( 'img', { src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : el( 'div', { className: 'rcmi-story-media-placeholder' }, storyMediaPicker( __( 'Choose featured image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ), el( 'p', null, __( 'This image will also be used on the Stories listing.', 'rcmi-toolkit' ) ) ),
					attrs.imageUrl ? el( 'div', { className: 'rcmi-story-media-tools' }, storyMediaPicker( __( 'Choose featured image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ) ) : null,
					storyAltWarning( attrs ),
					el( 'figcaption', { className: 'rcmi-story-caption' },
						el( RichText, { tagName: 'span', value: attrs.caption, placeholder: __( 'Write a caption…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { caption: value } ); } } ),
						el( RichText, { tagName: 'span', className: 'rcmi-story-credit', value: attrs.credit, placeholder: __( 'Photo credit…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { credit: value } ); } } )
					)
				)
			);
		},
		save: function ( props ) {
			var attrs = props.attributes;
			return el( 'figure', useBlockProps.save( { className: 'rcmi-story-featured rcmi-story-aspect-' + attrs.aspect } ),
				attrs.imageUrl ? el( 'img', { src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : null,
				storyCaption( attrs )
			);
		}
	} );

	registerBlockType( 'rcmi/story-text', {
		apiVersion: 3,
		title: __( 'Narrative Text', 'rcmi-toolkit' ),
		description: __( 'A focused long-form text section with optional heading.', 'rcmi-toolkit' ),
		category: 'rcmi-stories',
		icon: 'text-page',
		supports: { html: false, reusable: false },
		attributes: {
			eyebrow: { type: 'string', default: '' },
			heading: { type: 'string', default: '' },
			body: { type: 'string', default: '' },
			width: { type: 'string', default: 'standard' },
			dropCap: { type: 'boolean', default: false }
		},
		edit: function ( props ) {
			var attrs = props.attributes;
			return el( Fragment, null,
				el( InspectorControls, null, el( PanelBody, { title: __( 'Text layout', 'rcmi-toolkit' ), initialOpen: true },
					el( SelectControl, { label: __( 'Reading width', 'rcmi-toolkit' ), value: attrs.width, options: [
						{ label: __( 'Standard', 'rcmi-toolkit' ), value: 'standard' },
						{ label: __( 'Narrow', 'rcmi-toolkit' ), value: 'narrow' },
						{ label: __( 'Wide', 'rcmi-toolkit' ), value: 'wide' }
					], onChange: function ( value ) { props.setAttributes( { width: value } ); } } ),
					el( ToggleControl, { label: __( 'Drop cap', 'rcmi-toolkit' ), checked: attrs.dropCap, onChange: function ( value ) { props.setAttributes( { dropCap: value } ); } } )
				) ),
				el( 'section', useBlockProps( { className: 'rcmi-story-text rcmi-story-width-' + attrs.width + ( attrs.dropCap ? ' has-drop-cap' : '' ) } ),
					el( RichText, { tagName: 'p', className: 'rcmi-story-eyebrow', value: attrs.eyebrow, placeholder: __( 'Optional section label…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { eyebrow: value } ); } } ),
					el( RichText, { tagName: 'h2', value: attrs.heading, placeholder: __( 'Section heading…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { heading: value } ); } } ),
					el( RichText, { tagName: 'div', multiline: 'p', className: 'rcmi-story-prose', value: attrs.body, placeholder: __( 'Start writing your story…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { body: value } ); } } )
				)
			);
		},
		save: function ( props ) {
			var attrs = props.attributes;
			return el( 'section', useBlockProps.save( { className: 'rcmi-story-text rcmi-story-width-' + attrs.width + ( attrs.dropCap ? ' has-drop-cap' : '' ) } ),
				attrs.eyebrow ? el( RichText.Content, { tagName: 'p', className: 'rcmi-story-eyebrow', value: attrs.eyebrow } ) : null,
				attrs.heading ? el( RichText.Content, { tagName: 'h2', value: attrs.heading } ) : null,
				el( RichText.Content, { tagName: 'div', className: 'rcmi-story-prose', value: attrs.body } )
			);
		}
	} );

	registerBlockType( 'rcmi/story-image', {
		apiVersion: 3,
		title: __( 'Story Image', 'rcmi-toolkit' ),
		description: __( 'An editorial image with caption and credit.', 'rcmi-toolkit' ),
		category: 'rcmi-stories',
		icon: 'cover-image',
		supports: { html: false, reusable: false, align: [ 'wide', 'full' ] },
		attributes: Object.assign( storyImageAttributes(), { size: { type: 'string', default: 'wide' } } ),
		edit: function ( props ) {
			var attrs = props.attributes;
			var onSelect = function ( media ) { props.setAttributes( { imageId: media.id, imageUrl: media.url, imageAlt: media.alt || '' } ); };
			return el( Fragment, null,
				el( InspectorControls, null, el( PanelBody, { title: __( 'Image settings', 'rcmi-toolkit' ), initialOpen: true },
					el( SelectControl, { label: __( 'Display size', 'rcmi-toolkit' ), value: attrs.size, options: [
						{ label: __( 'Reading column', 'rcmi-toolkit' ), value: 'standard' },
						{ label: __( 'Wide', 'rcmi-toolkit' ), value: 'wide' },
						{ label: __( 'Full width', 'rcmi-toolkit' ), value: 'full' }
					], onChange: function ( value ) { props.setAttributes( { size: value } ); } } ),
					storyFocalPicker( props ),
					el( TextControl, { label: __( 'Alternative text', 'rcmi-toolkit' ), value: attrs.imageAlt, onChange: function ( value ) { props.setAttributes( { imageAlt: value } ); } } )
				) ),
				el( 'figure', useBlockProps( { className: 'rcmi-story-image rcmi-story-image-' + attrs.size } ),
					attrs.imageUrl ? el( 'img', { src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : el( 'div', { className: 'rcmi-story-media-placeholder' }, storyMediaPicker( __( 'Choose story image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ) ),
					attrs.imageUrl ? el( 'div', { className: 'rcmi-story-media-tools' }, storyMediaPicker( __( 'Choose story image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ) ) : null,
					storyAltWarning( attrs ),
					el( 'figcaption', { className: 'rcmi-story-caption' },
						el( RichText, { tagName: 'span', value: attrs.caption, placeholder: __( 'Write a caption…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { caption: value } ); } } ),
						el( RichText, { tagName: 'span', className: 'rcmi-story-credit', value: attrs.credit, placeholder: __( 'Photo credit…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { credit: value } ); } } )
					)
				)
			);
		},
		save: function ( props ) {
			var attrs = props.attributes;
			return el( 'figure', useBlockProps.save( { className: 'rcmi-story-image rcmi-story-image-' + attrs.size } ), attrs.imageUrl ? el( 'img', { src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : null, storyCaption( attrs ) );
		}
	} );

	registerBlockType( 'rcmi/story-split', {
		apiVersion: 3,
		title: __( 'Image + Text', 'rcmi-toolkit' ),
		description: __( 'A responsive split section with an image and narrative.', 'rcmi-toolkit' ),
		category: 'rcmi-stories',
		icon: 'columns',
		supports: { html: false, reusable: false, align: [ 'wide', 'full' ] },
		attributes: Object.assign( storyImageAttributes(), {
			eyebrow: { type: 'string', default: '' }, heading: { type: 'string', default: '' }, body: { type: 'string', default: '' }, imageSide: { type: 'string', default: 'left' }, layout: { type: 'string', default: 'standard' }, tone: { type: 'string', default: 'light' }
		} ),
		edit: function ( props ) {
			var attrs = props.attributes;
			var layoutClass = attrs.layout && attrs.layout !== 'standard' ? ' is-layout-' + attrs.layout : '';
			var onSelect = function ( media ) { props.setAttributes( { imageId: media.id, imageUrl: media.url, imageAlt: media.alt || '' } ); };
			var image = el( 'div', { className: 'rcmi-story-split-media' }, attrs.imageUrl ? el( 'img', { src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : el( 'div', { className: 'rcmi-story-media-placeholder' }, storyMediaPicker( __( 'Choose image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ) ), attrs.imageUrl ? el( 'div', { className: 'rcmi-story-media-tools' }, storyMediaPicker( __( 'Choose image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ) ) : null, storyAltWarning( attrs ) );
			var copy = el( 'div', { className: 'rcmi-story-split-copy' },
				el( RichText, { tagName: 'p', className: 'rcmi-story-eyebrow', value: attrs.eyebrow, placeholder: __( 'Section label…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { eyebrow: value } ); } } ),
				el( RichText, { tagName: 'h2', value: attrs.heading, placeholder: __( 'Section heading…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { heading: value } ); } } ),
				el( RichText, { tagName: 'div', multiline: 'p', className: 'rcmi-story-prose', value: attrs.body, placeholder: __( 'Write your narrative…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { body: value } ); } } )
			);
			return el( Fragment, null,
				el( InspectorControls, null, el( PanelBody, { title: __( 'Section layout', 'rcmi-toolkit' ), initialOpen: true },
					el( SelectControl, { label: __( 'Layout style', 'rcmi-toolkit' ), value: attrs.layout, options: [ { label: __( 'Standard split', 'rcmi-toolkit' ), value: 'standard' }, { label: __( 'One-third image', 'rcmi-toolkit' ), value: 'third' }, { label: __( 'Floating image', 'rcmi-toolkit' ), value: 'float' } ], onChange: function ( value ) { props.setAttributes( { layout: value } ); } } ),
					el( SelectControl, { label: __( 'Image position', 'rcmi-toolkit' ), value: attrs.imageSide, options: [ { label: __( 'Left', 'rcmi-toolkit' ), value: 'left' }, { label: __( 'Right', 'rcmi-toolkit' ), value: 'right' } ], onChange: function ( value ) { props.setAttributes( { imageSide: value } ); } } ),
					el( SelectControl, { label: __( 'Color treatment', 'rcmi-toolkit' ), value: attrs.tone, options: [ { label: __( 'Light', 'rcmi-toolkit' ), value: 'light' }, { label: __( 'Dark', 'rcmi-toolkit' ), value: 'dark' }, { label: __( 'Brand red', 'rcmi-toolkit' ), value: 'red' } ], onChange: function ( value ) { props.setAttributes( { tone: value } ); } } ),
					storyFocalPicker( props ),
					el( TextControl, { label: __( 'Alternative text', 'rcmi-toolkit' ), value: attrs.imageAlt, onChange: function ( value ) { props.setAttributes( { imageAlt: value } ); } } )
				) ),
				el( 'section', useBlockProps( { className: 'rcmi-story-split is-image-' + attrs.imageSide + layoutClass + ' is-tone-' + attrs.tone } ), attrs.layout !== 'standard' || attrs.imageSide === 'left' ? image : copy, attrs.layout !== 'standard' || attrs.imageSide === 'left' ? copy : image )
			);
		},
		save: function ( props ) {
			var attrs = props.attributes;
			var layoutClass = attrs.layout && attrs.layout !== 'standard' ? ' is-layout-' + attrs.layout : '';
			var image = el( 'div', { className: 'rcmi-story-split-media' }, attrs.imageUrl ? el( 'img', { src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : null );
			var copy = el( 'div', { className: 'rcmi-story-split-copy' }, attrs.eyebrow ? el( RichText.Content, { tagName: 'p', className: 'rcmi-story-eyebrow', value: attrs.eyebrow } ) : null, attrs.heading ? el( RichText.Content, { tagName: 'h2', value: attrs.heading } ) : null, el( RichText.Content, { tagName: 'div', className: 'rcmi-story-prose', value: attrs.body } ) );
			return el( 'section', useBlockProps.save( { className: 'rcmi-story-split is-image-' + attrs.imageSide + layoutClass + ' is-tone-' + attrs.tone } ), attrs.layout !== 'standard' || attrs.imageSide === 'left' ? image : copy, attrs.layout !== 'standard' || attrs.imageSide === 'left' ? copy : image );
		}
	} );

	registerBlockType( 'rcmi/story-quote', {
		apiVersion: 3,
		title: __( 'Story Pull Quote', 'rcmi-toolkit' ),
		description: __( 'A bold editorial quote that creates rhythm in a story.', 'rcmi-toolkit' ),
		category: 'rcmi-stories',
		icon: 'format-quote',
		supports: { html: false, reusable: false, align: [ 'wide', 'full' ] },
		attributes: { quote: { type: 'string', default: '' }, citation: { type: 'string', default: '' }, context: { type: 'string', default: '' }, tone: { type: 'string', default: 'slate' } },
		edit: function ( props ) {
			var attrs = props.attributes;
			return el( Fragment, null,
				el( InspectorControls, null, el( PanelBody, { title: __( 'Quote style', 'rcmi-toolkit' ), initialOpen: true }, el( SelectControl, { label: __( 'Color treatment', 'rcmi-toolkit' ), value: attrs.tone, options: [ { label: __( 'Slate', 'rcmi-toolkit' ), value: 'slate' }, { label: __( 'Red', 'rcmi-toolkit' ), value: 'red' }, { label: __( 'Light', 'rcmi-toolkit' ), value: 'light' } ], onChange: function ( value ) { props.setAttributes( { tone: value } ); } } ) ) ),
				el( 'figure', useBlockProps( { className: 'rcmi-story-quote is-tone-' + attrs.tone } ),
					el( RichText, { tagName: 'blockquote', value: attrs.quote, placeholder: __( 'A memorable line from the story…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { quote: value } ); } } ),
					el( 'figcaption', null, el( RichText, { tagName: 'strong', value: attrs.citation, placeholder: __( 'Name or source…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { citation: value } ); } } ), el( RichText, { tagName: 'span', value: attrs.context, placeholder: __( 'Role or context…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { context: value } ); } } ) )
				)
			);
		},
		save: function ( props ) {
			var attrs = props.attributes;
			return el( 'figure', useBlockProps.save( { className: 'rcmi-story-quote is-tone-' + attrs.tone } ), el( RichText.Content, { tagName: 'blockquote', value: attrs.quote } ), ( attrs.citation || attrs.context ) ? el( 'figcaption', null, attrs.citation ? el( RichText.Content, { tagName: 'strong', value: attrs.citation } ) : null, attrs.context ? el( RichText.Content, { tagName: 'span', value: attrs.context } ) : null ) : null );
		}
	} );

	registerBlockType( 'rcmi/story-immersive', {
		apiVersion: 3,
		title: __( 'Immersive Image', 'rcmi-toolkit' ),
		description: __( 'A full-width image with cinematic text overlay.', 'rcmi-toolkit' ),
		category: 'rcmi-stories',
		icon: 'cover-image',
		supports: { html: false, reusable: false, align: [ 'full' ] },
		attributes: Object.assign( storyImageAttributes(), {
			eyebrow: { type: 'string', default: '' }, heading: { type: 'string', default: '' }, body: { type: 'string', default: '' }, height: { type: 'number', default: 80 }, contentPosition: { type: 'string', default: 'bottom-left' }, scrim: { type: 'number', default: 65 }
		} ),
		edit: function ( props ) {
			var attrs = props.attributes;
			var onSelect = function ( media ) { props.setAttributes( { imageId: media.id, imageUrl: media.url, imageAlt: media.alt || '' } ); };
			return el( Fragment, null,
				el( InspectorControls, null, el( PanelBody, { title: __( 'Immersive layout', 'rcmi-toolkit' ), initialOpen: true },
					el( RangeControl, { label: __( 'Section height (vh)', 'rcmi-toolkit' ), value: attrs.height, min: 50, max: 100, onChange: function ( value ) { props.setAttributes( { height: value } ); } } ),
					el( SelectControl, { label: __( 'Text position', 'rcmi-toolkit' ), value: attrs.contentPosition, options: [ { label: __( 'Bottom left', 'rcmi-toolkit' ), value: 'bottom-left' }, { label: __( 'Center', 'rcmi-toolkit' ), value: 'center' }, { label: __( 'Top left', 'rcmi-toolkit' ), value: 'top-left' } ], onChange: function ( value ) { props.setAttributes( { contentPosition: value } ); } } ),
					el( RangeControl, { label: __( 'Overlay strength', 'rcmi-toolkit' ), value: attrs.scrim, min: 20, max: 90, onChange: function ( value ) { props.setAttributes( { scrim: value } ); } } ),
					storyFocalPicker( props ),
					el( TextControl, { label: __( 'Alternative text', 'rcmi-toolkit' ), value: attrs.imageAlt, onChange: function ( value ) { props.setAttributes( { imageAlt: value } ); } } )
				) ),
				el( 'section', useBlockProps( { className: 'rcmi-story-immersive is-position-' + attrs.contentPosition, style: { minHeight: attrs.height + 'vh', '--rcmi-story-scrim': attrs.scrim / 100 } } ),
					attrs.imageUrl ? el( 'img', { className: 'rcmi-story-immersive-media', src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : el( 'div', { className: 'rcmi-story-media-placeholder' }, storyMediaPicker( __( 'Choose immersive image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ) ),
					el( 'div', { className: 'rcmi-story-immersive-scrim', 'aria-hidden': 'true' } ),
					el( 'div', { className: 'rcmi-story-immersive-copy' },
						el( RichText, { tagName: 'p', className: 'rcmi-story-eyebrow', value: attrs.eyebrow, placeholder: __( 'Section label…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { eyebrow: value } ); } } ),
						el( RichText, { tagName: 'h2', value: attrs.heading, placeholder: __( 'A powerful moment…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { heading: value } ); } } ),
						el( RichText, { tagName: 'p', value: attrs.body, placeholder: __( 'Add context for this scene…', 'rcmi-toolkit' ), onChange: function ( value ) { props.setAttributes( { body: value } ); } } )
					),
					attrs.imageUrl ? el( 'div', { className: 'rcmi-story-media-tools' }, storyMediaPicker( __( 'Choose immersive image', 'rcmi-toolkit' ), attrs.imageId, attrs.imageUrl, onSelect ) ) : null,
					storyAltWarning( attrs )
				)
			);
		},
		save: function ( props ) {
			var attrs = props.attributes;
			return el( 'section', useBlockProps.save( { className: 'rcmi-story-immersive is-position-' + attrs.contentPosition, style: { minHeight: attrs.height + 'vh', '--rcmi-story-scrim': attrs.scrim / 100 } } ),
				attrs.imageUrl ? el( 'img', { className: 'rcmi-story-immersive-media', src: attrs.imageUrl, alt: attrs.imageAlt, style: storyImageStyle( attrs ) } ) : null,
				el( 'div', { className: 'rcmi-story-immersive-scrim', 'aria-hidden': 'true' } ),
				el( 'div', { className: 'rcmi-story-immersive-copy' }, attrs.eyebrow ? el( RichText.Content, { tagName: 'p', className: 'rcmi-story-eyebrow', value: attrs.eyebrow } ) : null, attrs.heading ? el( RichText.Content, { tagName: 'h2', value: attrs.heading } ) : null, attrs.body ? el( RichText.Content, { tagName: 'p', value: attrs.body } ) : null )
			);
		}
	} );

	// ============================================================
	// Block: rcmi/table
	// Editable data table with cell merging (colspan/rowspan),
	// separate header/body colors, UH color theme presets,
	// striped/bordered options, and scroll/stack mobile modes.
	// ============================================================

	// [rcmi-table-helpers-start]
	// Pure grid helpers — no wp.* dependencies (extractable for tests).
	// Grid model: rows is a rectangular array; every grid slot has a cell.
	// A merge root carries colSpan/rowSpan > 1; covered slots are hidden:true.

	function rcmiTableCell( content ) {
		return { content: content || '', colSpan: 1, rowSpan: 1, hidden: false };
	}

	function rcmiTableNormalizeCell( cell ) {
		var c = Object.assign( { content: '', colSpan: 1, rowSpan: 1, hidden: false }, cell || {} );
		c.colSpan = Math.max( 1, parseInt( c.colSpan, 10 ) || 1 );
		c.rowSpan = Math.max( 1, parseInt( c.rowSpan, 10 ) || 1 );
		c.hidden = !! c.hidden;
		return c;
	}

	// Returns [row, col] of the merge root covering slot (r, c).
	// If the slot is a normal cell, returns (r, c) itself.
	function rcmiTableRootAt( rows, r, c ) {
		var cell = rows[ r ] && rows[ r ][ c ];
		if ( cell && ! cell.hidden ) {
			return [ r, c ];
		}
		for ( var i = 0; i < rows.length; i++ ) {
			for ( var j = 0; j < rows[ i ].length; j++ ) {
				var x = rows[ i ][ j ];
				if ( x.hidden ) {
					continue;
				}
				if ( i <= r && r < i + ( x.rowSpan || 1 ) && j <= c && c < j + ( x.colSpan || 1 ) ) {
					return [ i, j ];
				}
			}
		}
		return [ r, c ];
	}

	// Deep-normalizes rows into a rectangular grid, padding ragged rows.
	// Padded slots covered by an existing merge become hidden placeholders.
	function rcmiTableClone( rows ) {
		var out = ( rows || [] ).map( function ( row ) {
			return ( row || [] ).map( rcmiTableNormalizeCell );
		} );
		var cols = 0;
		out.forEach( function ( row ) { cols = Math.max( cols, row.length ); } );
		out.forEach( function ( row, r ) {
			while ( row.length < cols ) {
				var c = row.length;
				var root = rcmiTableRootAt( out, r, c );
				row.push( ( root[ 0 ] === r && root[ 1 ] === c )
					? rcmiTableCell()
					: { content: '', colSpan: 1, rowSpan: 1, hidden: true } );
			}
		} );
		return out;
	}

	// Selection rect spanning anchor/head, expanded outward until every
	// merge it touches is fully contained.
	function rcmiTableRect( rows, a, b ) {
		var rect = {
			r1: Math.min( a.r, b.r ), r2: Math.max( a.r, b.r ),
			c1: Math.min( a.c, b.c ), c2: Math.max( a.c, b.c )
		};
		var changed = true, guard = 0;
		while ( changed && guard++ < 60 ) {
			changed = false;
			for ( var r = rect.r1; r <= rect.r2; r++ ) {
				for ( var c = rect.c1; c <= rect.c2; c++ ) {
					var root = rcmiTableRootAt( rows, r, c );
					var cell = rows[ root[ 0 ] ][ root[ 1 ] ];
					var rEnd = root[ 0 ] + ( cell.rowSpan || 1 ) - 1;
					var cEnd = root[ 1 ] + ( cell.colSpan || 1 ) - 1;
					if ( root[ 0 ] < rect.r1 ) { rect.r1 = root[ 0 ]; changed = true; }
					if ( root[ 1 ] < rect.c1 ) { rect.c1 = root[ 1 ]; changed = true; }
					if ( rEnd > rect.r2 ) { rect.r2 = rEnd; changed = true; }
					if ( cEnd > rect.c2 ) { rect.c2 = cEnd; changed = true; }
				}
			}
		}
		return rect;
	}

	function rcmiTableInRect( rect, r, c ) {
		return !! rect && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2;
	}

	// Merge the (already expanded) rect: top-left slot becomes the root.
	function rcmiTableMerge( rows, rect ) {
		var next = rcmiTableClone( rows );
		var root = next[ rect.r1 ][ rect.c1 ];
		root.rowSpan = rect.r2 - rect.r1 + 1;
		root.colSpan = rect.c2 - rect.c1 + 1;
		for ( var r = rect.r1; r <= rect.r2; r++ ) {
			for ( var c = rect.c1; c <= rect.c2; c++ ) {
				if ( r === rect.r1 && c === rect.c1 ) {
					continue;
				}
				next[ r ][ c ].hidden = true;
				next[ r ][ c ].colSpan = 1;
				next[ r ][ c ].rowSpan = 1;
			}
		}
		return next;
	}

	// Split the merge covering (r, c): covered slots become normal cells
	// again (any content they stored while hidden resurfaces).
	function rcmiTableSplit( rows, r, c ) {
		var next = rcmiTableClone( rows );
		var root = rcmiTableRootAt( next, r, c );
		var cell = next[ root[ 0 ] ][ root[ 1 ] ];
		var rs = cell.rowSpan || 1, cs = cell.colSpan || 1;
		if ( rs === 1 && cs === 1 ) {
			return next;
		}
		for ( var i = root[ 0 ]; i < root[ 0 ] + rs; i++ ) {
			for ( var j = root[ 1 ]; j < root[ 1 ] + cs; j++ ) {
				if ( i === root[ 0 ] && j === root[ 1 ] ) {
					continue;
				}
				next[ i ][ j ].hidden = false;
			}
		}
		cell.rowSpan = 1;
		cell.colSpan = 1;
		return next;
	}

	// Insert a row at index `at`. Vertical merges spanning the insertion
	// line grow by one row; their new slots stay hidden.
	function rcmiTableInsertRow( rows, at ) {
		var next = rcmiTableClone( rows );
		var cols = next[ 0 ] ? next[ 0 ].length : 0;
		var extended = {};
		var newRow = [];
		for ( var c = 0; c < cols; c++ ) {
			var covered = false;
			if ( at > 0 ) {
				var root = rcmiTableRootAt( next, at - 1, c );
				var cell = next[ root[ 0 ] ][ root[ 1 ] ];
				var key = root[ 0 ] + ':' + root[ 1 ];
				covered = root[ 0 ] + ( cell.rowSpan || 1 ) - 1 >= at;
				if ( covered && ! extended[ key ] ) {
					extended[ key ] = true;
					cell.rowSpan = ( cell.rowSpan || 1 ) + 1;
				}
			}
			newRow.push( covered ? { content: '', colSpan: 1, rowSpan: 1, hidden: true } : rcmiTableCell() );
		}
		next.splice( at, 0, newRow );
		return next;
	}

	// Insert a column at index `at`. Horizontal merges spanning the
	// insertion line grow by one column; their new slots stay hidden.
	function rcmiTableInsertCol( rows, at ) {
		var next = rcmiTableClone( rows );
		var extended = {};
		next.forEach( function ( row, r ) {
			var covered = false;
			if ( at > 0 ) {
				var root = rcmiTableRootAt( next, r, at - 1 );
				var cell = next[ root[ 0 ] ][ root[ 1 ] ];
				var key = root[ 0 ] + ':' + root[ 1 ];
				covered = root[ 1 ] + ( cell.colSpan || 1 ) - 1 >= at;
				if ( covered && ! extended[ key ] ) {
					extended[ key ] = true;
					cell.colSpan = ( cell.colSpan || 1 ) + 1;
				}
			}
			row.splice( at, 0, covered ? { content: '', colSpan: 1, rowSpan: 1, hidden: true } : rcmiTableCell() );
		} );
		return next;
	}

	// Delete row `at`. Merges rooted in the row promote the cell directly
	// below the root (keeping content and remaining span); merges crossing
	// the row shrink by one.
	function rcmiTableDeleteRow( rows, at ) {
		var next = rcmiTableClone( rows );
		if ( next.length <= 1 ) {
			return next;
		}
		var cols = next[ 0 ].length;
		var seen = {};
		for ( var c = 0; c < cols; c++ ) {
			var root = rcmiTableRootAt( next, at, c );
			var key = root[ 0 ] + ':' + root[ 1 ];
			if ( seen[ key ] ) {
				continue;
			}
			seen[ key ] = true;
			var cell = next[ root[ 0 ] ][ root[ 1 ] ];
			var rs = cell.rowSpan || 1;
			if ( root[ 0 ] === at ) {
				if ( rs > 1 && at + 1 < next.length ) {
					var below = next[ at + 1 ][ root[ 1 ] ];
					below.hidden = false;
					below.colSpan = cell.colSpan || 1;
					below.rowSpan = rs - 1;
					below.content = cell.content || below.content || '';
				}
			} else {
				cell.rowSpan = Math.max( 1, rs - 1 );
			}
		}
		next.splice( at, 1 );
		return next;
	}

	// Delete column `at`. Merges rooted in the column promote the cell
	// directly right of the root (keeping content and remaining span);
	// merges crossing the column shrink by one. Single-column merges
	// rooted here live entirely inside the deleted column and vanish.
	function rcmiTableDeleteCol( rows, at ) {
		var next = rcmiTableClone( rows );
		if ( ! next[ 0 ] || next[ 0 ].length <= 1 ) {
			return next;
		}
		var seen = {};
		for ( var r = 0; r < next.length; r++ ) {
			var root = rcmiTableRootAt( next, r, at );
			var key = root[ 0 ] + ':' + root[ 1 ];
			var cell = next[ root[ 0 ] ][ root[ 1 ] ];
			if ( ! seen[ key ] ) {
				seen[ key ] = true;
				var cs = cell.colSpan || 1;
				if ( root[ 1 ] === at && cs > 1 && at + 1 < next[ r ].length ) {
					var right = next[ r ][ at + 1 ];
					right.hidden = false;
					right.colSpan = cs - 1;
					right.rowSpan = cell.rowSpan || 1;
					right.content = cell.content || right.content || '';
				} else if ( root[ 1 ] !== at ) {
					cell.colSpan = Math.max( 1, cs - 1 );
				}
			}
			next[ r ].splice( at, 1 );
		}
		return next;
	}

	// Resolve which rows render as header <th> rows. New blocks store
	// `headerRowIdx` (indices anywhere in the table); older saves carry
	// `hasHeader` + `headerRows` meaning "the first N rows". Both normalize
	// to a sorted list of indices.
	function rcmiTableHeaderSet( attrs, rowCount ) {
		if ( Array.isArray( attrs.headerRowIdx ) ) {
			return attrs.headerRowIdx.filter( function ( i ) {
				return typeof i === 'number' && i >= 0 && i < rowCount;
			} ).sort( function ( a, b ) { return a - b; } );
		}
		var n = attrs.hasHeader ? Math.min( Math.max( 1, attrs.headerRows || 1 ), rowCount ) : 0;
		var out = [];
		for ( var i = 0; i < n; i++ ) { out.push( i ); }
		return out;
	}

	// Count of contiguous header rows starting at row 0 — those render in
	// <thead>. Flagged rows below the prefix are mid-table section headers.
	function rcmiTableTheadCount( headerSet ) {
		var n = 0;
		while ( headerSet.indexOf( n ) !== -1 ) { n++; }
		return n;
	}

	// Renumber a header index set when rows are inserted (insIdx = index the
	// new row landed at) or deleted (delIdx). Either may be null.
	function rcmiTableShiftHeaderIdx( set, insIdx, delIdx ) {
		var out = [];
		set.forEach( function ( i ) {
			if ( delIdx !== null ) {
				if ( i === delIdx ) { return; }
				if ( i > delIdx ) { i--; }
			}
			if ( insIdx !== null && i >= insIdx ) { i++; }
			out.push( i );
		} );
		return out.sort( function ( a, b ) { return a - b; } );
	}
	// [rcmi-table-helpers-end]

	var RCMI_TABLE_THEMES = [
		{ label: __( 'UH Red', 'rcmi-toolkit' ), value: 'uh-red' },
		{ label: __( 'Brick', 'rcmi-toolkit' ), value: 'brick' },
		{ label: __( 'Teal', 'rcmi-toolkit' ), value: 'teal' },
		{ label: __( 'Forest Green', 'rcmi-toolkit' ), value: 'forest' },
		{ label: __( 'Slate', 'rcmi-toolkit' ), value: 'slate' },
		{ label: __( 'Dark', 'rcmi-toolkit' ), value: 'dark' },
		{ label: __( 'Gold', 'rcmi-toolkit' ), value: 'gold' },
		{ label: __( 'Cream', 'rcmi-toolkit' ), value: 'cream' },
		{ label: __( 'Minimal', 'rcmi-toolkit' ), value: 'minimal' }
	];

	function rcmiTableDefaultRows() {
		return [
			[ rcmiTableCell( 'Name' ), rcmiTableCell( 'Role' ), rcmiTableCell( 'Department' ) ],
			[ rcmiTableCell(), rcmiTableCell(), rcmiTableCell() ],
			[ rcmiTableCell(), rcmiTableCell(), rcmiTableCell() ],
			[ rcmiTableCell(), rcmiTableCell(), rcmiTableCell() ]
		];
	}

	function rcmiTableClasses( attrs ) {
		var theme = attrs.theme || 'uh-red';
		var cls = 'rcmi-table-block rcmi-table--' + theme;
		if ( attrs.striped ) {
			cls += ' rcmi-table--striped';
		}
		if ( attrs.bordered ) {
			cls += ' rcmi-table--bordered';
		}
		if ( attrs.mobileMode === 'stack' ) {
			cls += ' rcmi-table--stack';
		}
		return cls;
	}

	function rcmiTableVars( attrs ) {
		var vars = {};
		if ( attrs.headerBg ) { vars[ '--rcmi-tbl-head-bg' ] = attrs.headerBg; }
		if ( attrs.headerText ) { vars[ '--rcmi-tbl-head-text' ] = attrs.headerText; }
		if ( attrs.bodyBg ) { vars[ '--rcmi-tbl-body-bg' ] = attrs.bodyBg; }
		if ( attrs.bodyText ) { vars[ '--rcmi-tbl-body-text' ] = attrs.bodyText; }
		if ( attrs.minWidth > 0 ) { vars[ '--rcmi-tbl-min' ] = attrs.minWidth + 'px'; }
		if ( attrs.textAlign && attrs.textAlign !== 'left' ) { vars[ '--rcmi-tbl-align' ] = attrs.textAlign; }
		if ( attrs.headerAlign ) { vars[ '--rcmi-tbl-head-align' ] = attrs.headerAlign; }
		return vars;
	}

	var RcmiTableEdit = function ( props ) {
		var attrs = props.attributes, setAttributes = props.setAttributes;
		var rows = rcmiTableClone( attrs.rows );
		var cols = rows.length ? rows[ 0 ].length : 0;

		var selState = useState( null );
		var sel = selState[ 0 ], setSel = selState[ 1 ];
		var cellEditState = useState( null );
		var cellEdit = cellEditState[ 0 ], setCellEdit = cellEditState[ 1 ];
		var dragging = useRef( false );
		var shiftPicking = useRef( false );

		useEffect( function () {
			var clear = function () { dragging.current = false; shiftPicking.current = false; };
			var keyup = function ( e ) { if ( 'Shift' === e.key ) { shiftPicking.current = false; } };
			// Capture phase: editor chrome can stopPropagation a bubble listener.
			// window blur covers mouse released outside an iframed canvas.
			document.addEventListener( 'mouseup', clear, true );
			document.addEventListener( 'keyup', keyup, true );
			window.addEventListener( 'blur', clear );
			return function () {
				document.removeEventListener( 'mouseup', clear, true );
				document.removeEventListener( 'keyup', keyup, true );
				window.removeEventListener( 'blur', clear );
			};
		}, [] );

		var rect = sel ? rcmiTableRect( rows, sel.anchor, sel.head ) : null;
		var selRoot = sel ? rcmiTableRootAt( rows, sel.head.r, sel.head.c ) : null;
		var selCell = selRoot ? rows[ selRoot[ 0 ] ][ selRoot[ 1 ] ] : null;
		var canMerge = !!( rect && ( rect.r2 > rect.r1 || rect.c2 > rect.c1 ) );
		var canSplit = !!( selCell && ( ( selCell.rowSpan || 1 ) > 1 || ( selCell.colSpan || 1 ) > 1 ) );
		var pos = sel ? sel.head : { r: rows.length - 1, c: cols - 1 };

		var editorColors = useSelect( function ( select ) {
			var settings = select( 'core/block-editor' ).getSettings() || {};
			return ( settings.color && settings.color.palette ) || settings.colors || [];
		}, [] );

		// Header rows can live anywhere; the contiguous prefix renders in
		// <thead>, flagged rows below it are mid-table section headers.
		var headerSet = rcmiTableHeaderSet( attrs, rows.length );
		var theadCount = rcmiTableTheadCount( headerSet );

		var headerLabels = [];
		if ( theadCount ) {
			// Labels come from the last top header row — closest to the data.
			for ( var lc = 0; lc < cols; lc++ ) {
				var hr = rcmiTableRootAt( rows, theadCount - 1, lc );
				headerLabels[ lc ] = ( rows[ hr[ 0 ] ][ hr[ 1 ] ].content || '' ).replace( /<[^>]*>/g, '' ).trim();
			}
		}

		var updateCell = function ( r, c, content ) {
			var next = rows.map( function ( row ) {
				return row.map( function ( cell ) { return Object.assign( {}, cell ); } );
			} );
			next[ r ][ c ].content = content;
			setAttributes( { rows: next } );
		};
		var commit = function ( next ) { setAttributes( { rows: next } ); };
		// Row ops must also renumber headerRowIdx so header flags follow rows.
		var commitRows = function ( next, insIdx, delIdx ) {
			var idx = rcmiTableShiftHeaderIdx( headerSet, insIdx === undefined ? null : insIdx, delIdx === undefined ? null : delIdx );
			setAttributes( { rows: next, headerRowIdx: idx, hasHeader: idx.length > 0 } );
		};
		var setRowHeader = function ( r, on ) {
			var idx = headerSet.slice();
			if ( on && idx.indexOf( r ) === -1 ) { idx.push( r ); idx.sort( function ( a, b ) { return a - b; } ); }
			if ( ! on ) { idx = idx.filter( function ( i ) { return i !== r; } ); }
			setAttributes( { headerRowIdx: idx, hasHeader: idx.length > 0 } );
		};
		var insertHeaderRow = function ( after ) {
			var at = after ? pos.r + 1 : pos.r;
			var idx = rcmiTableShiftHeaderIdx( headerSet, at, null );
			idx.push( at );
			setAttributes( {
				rows: rcmiTableInsertRow( rows, at ),
				headerRowIdx: idx,
				hasHeader: true
			} );
		};
		var mergeSelection = function () {
			if ( ! canMerge ) {
				return;
			}
			commit( rcmiTableMerge( rows, rect ) );
			setSel( { anchor: { r: rect.r1, c: rect.c1 }, head: { r: rect.r1, c: rect.c1 } } );
		};
		var splitSelection = function () {
			if ( ! canSplit ) {
				return;
			}
			commit( rcmiTableSplit( rows, sel.head.r, sel.head.c ) );
		};

		var onCellMouseDown = function ( r, c ) {
			return function ( e ) {
				if ( e.shiftKey ) {
					e.preventDefault();
					shiftPicking.current = true;
					setSel( { anchor: sel ? sel.anchor : { r: r, c: c }, head: { r: r, c: c } } );
				} else {
					shiftPicking.current = false;
					setSel( { anchor: { r: r, c: c }, head: { r: r, c: c } } );
				}
				dragging.current = true;
			};
		};
		var onCellMouseEnter = function ( r, c ) {
			return function ( e ) {
				if ( dragging.current && shiftPicking.current && e.shiftKey && sel ) {
					setSel( { anchor: sel.anchor, head: { r: r, c: c } } );
				}
			};
		};
		var onCellFocus = function ( r, c ) {
			return function () {
				if ( ! shiftPicking.current && ( ! sel || sel.head.r !== r || sel.head.c !== c ) ) {
					setSel( { anchor: { r: r, c: c }, head: { r: r, c: c } } );
				}
			};
		};

		// Drill-down menu for Edit table — DropdownMenu's function child
		// renders inside its NavigableMenu, so sections get arrow-key nav.
		var menuSectionState = useState( null );
		var menuSection = menuSectionState[ 0 ], setMenuSection = menuSectionState[ 1 ];
		var posIsHeader = headerSet.indexOf( pos.r ) !== -1;

		var tableMenuSections = {
			insert: {
				title: __( 'Insert', 'rcmi-toolkit' ),
				items: [
					{ title: __( 'Row before', 'rcmi-toolkit' ), onClick: function () { commitRows( rcmiTableInsertRow( rows, pos.r ), pos.r ); } },
					{ title: __( 'Row after', 'rcmi-toolkit' ), onClick: function () { commitRows( rcmiTableInsertRow( rows, pos.r + 1 ), pos.r + 1 ); } },
					{ title: __( 'Header before', 'rcmi-toolkit' ), onClick: function () { insertHeaderRow( false ); } },
					{ title: __( 'Header after', 'rcmi-toolkit' ), onClick: function () { insertHeaderRow( true ); } },
					{ title: __( 'Column before', 'rcmi-toolkit' ), onClick: function () { commit( rcmiTableInsertCol( rows, pos.c ) ); } },
					{ title: __( 'Column after', 'rcmi-toolkit' ), onClick: function () { commit( rcmiTableInsertCol( rows, pos.c + 1 ) ); } }
				]
			},
			'delete': {
				title: __( 'Delete', 'rcmi-toolkit' ),
				items: [
					{ title: __( 'Row', 'rcmi-toolkit' ), isDisabled: rows.length <= 1, onClick: function () { commitRows( rcmiTableDeleteRow( rows, pos.r ), null, pos.r ); setSel( null ); } },
					{ title: __( 'Column', 'rcmi-toolkit' ), isDisabled: cols <= 1, onClick: function () { commit( rcmiTableDeleteCol( rows, pos.c ) ); setSel( null ); } }
				]
			},
			append: {
				title: __( 'Add at end', 'rcmi-toolkit' ),
				items: [
					{ title: __( 'Row', 'rcmi-toolkit' ), onClick: function () { commit( rcmiTableInsertRow( rows, rows.length ) ); } },
					{ title: __( 'Column', 'rcmi-toolkit' ), onClick: function () { commit( rcmiTableInsertCol( rows, cols ) ); } }
				]
			}
		};

		var tableMenuContent = function ( args ) {
			var close = function () { setMenuSection( null ); args.onClose(); };
			var item = function ( it ) {
				return el( MenuItem, {
					key: it.title,
					isDisabled: it.isDisabled,
					onClick: function () { it.onClick(); close(); }
				}, it.title );
			};
			if ( ! menuSection ) {
				return el( MenuGroup, null,
					Object.keys( tableMenuSections ).map( function ( key ) {
						return el( MenuItem, {
							key: key,
							shortcut: '›',
							'aria-haspopup': 'menu',
							onClick: function () { setMenuSection( key ); }
						}, tableMenuSections[ key ].title );
					} ),
					el( MenuItem, {
						onClick: function () { setRowHeader( pos.r, ! posIsHeader ); close(); }
					}, posIsHeader ? __( 'Remove row from header', 'rcmi-toolkit' ) : __( 'Make row a header', 'rcmi-toolkit' ) )
				);
			}
			return el( MenuGroup, null,
				el( MenuItem, {
					onClick: function () { setMenuSection( null ); }
				}, __( 'Back', 'rcmi-toolkit' ) ),
				tableMenuSections[ menuSection ].items.map( item )
			);
		};

		var colorField = function ( label, attrKey ) {
			return el( BaseControl, { label: label, className: 'rcmi-color-field' },
				el( ColorPalette, {
					colors: editorColors,
					value: attrs[ attrKey ] || '',
					clearable: true,
					onChange: function ( v ) {
						var u = {};
						u[ attrKey ] = v || '';
						setAttributes( u );
					}
				} )
			);
		};

		var cellFormats = [
			'core/bold', 'core/italic', 'core/underline', 'core/strikethrough',
			'core/code', 'core/link', 'core/subscript', 'core/superscript',
			'core/keyboard', 'core/non-breaking-space', 'core/language',
			'core/footnote', 'core/image',
			'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family',
			'rcmi/font-size', 'rcmi/line-height', 'rcmi/underline'
		];

		var renderCell = function ( r, c, tag, isHeaderCell ) {
			var cell = rows[ r ][ c ];
			if ( cell.hidden ) {
				return null;
			}
			var cellProps = {
				key: 'cell-' + r + '-' + c,
				className: 'rcmi-td'
					+ ( rcmiTableInRect( rect, r, c ) ? ' is-in-range' : '' )
					+ ( sel && sel.head.r === r && sel.head.c === c ? ' is-head' : '' ),
				onMouseDown: onCellMouseDown( r, c ),
				onMouseEnter: onCellMouseEnter( r, c ),
				onFocus: onCellFocus( r, c )
			};
			if ( cell.colSpan > 1 ) {
				cellProps.colSpan = cell.colSpan;
			}
			if ( cell.rowSpan > 1 ) {
				cellProps.rowSpan = cell.rowSpan;
			}
			if ( isHeaderCell ) {
				cellProps.scope = 'col';
			} else if ( attrs.colHeader && c === 0 ) {
				cellProps.scope = 'row';
			} else if ( theadCount && headerLabels[ c ] ) {
				cellProps[ 'data-label' ] = headerLabels[ c ];
			}
			if ( attrs.colHeader && c === 0 ) {
				tag = 'th';
			}
			var structured = RcmiTableCellEditor && RcmiTableCellEditor.isStructured( cell.content );
			return el( tag, cellProps,
				structured
					? el( 'div', {
						className: 'rcmi-td-inner rcmi-td-structured',
						onClick: function () { setSel( { anchor: { r: r, c: c }, head: { r: r, c: c } } ); }
					},
						RcmiTableCellEditor.renderPreview( cell.content ),
						el( Button, {
							variant: 'secondary',
							className: 'rcmi-td-edit-btn',
							onClick: function () { setCellEdit( { r: r, c: c } ); }
						}, __( 'Edit content', 'rcmi-toolkit' ) )
					)
					: el( RichText, {
						tagName: 'div',
						className: 'rcmi-td-inner',
						value: cell.content,
						onChange: function ( v ) { updateCell( r, c, v ); },
						placeholder: isHeaderCell ? __( 'Header…', 'rcmi-toolkit' ) : __( 'Cell…', 'rcmi-toolkit' ),
						allowedFormats: cellFormats
					} )
			);
		};

		var bodyStart = theadCount;
		var blockProps = useBlockProps( {
			className: rcmiTableClasses( attrs ),
			style: rcmiTableVars( attrs )
		} );

		return el( Fragment, null,
			cellEdit && RcmiTableCellEditor ? el( RcmiTableCellEditor.Component, {
				content: rows[ cellEdit.r ][ cellEdit.c ].content || '',
				onClose: function () { setCellEdit( null ); },
				onApply: function ( html ) {
					updateCell( cellEdit.r, cellEdit.c, html );
					setCellEdit( null );
				}
			} ) : null,
			el( BlockControls, null,
				el( ToolbarGroup, null,
					el( ToolbarButton, {
						label: __( 'Merge selected cells', 'rcmi-toolkit' ),
						onClick: mergeSelection,
						disabled: ! canMerge
					}, __( 'Merge', 'rcmi-toolkit' ) ),
					el( ToolbarButton, {
						label: __( 'Split merged cell', 'rcmi-toolkit' ),
						onClick: splitSelection,
						disabled: ! canSplit
					}, __( 'Split', 'rcmi-toolkit' ) ),
					el( ToolbarButton, {
						label: __( 'Edit cell content', 'rcmi-toolkit' ),
						onClick: function () {
							if ( selRoot ) {
								setCellEdit( { r: selRoot[ 0 ], c: selRoot[ 1 ] } );
							}
						},
						disabled: ! selCell
					}, __( 'Edit cell content', 'rcmi-toolkit' ) )
				),
				el( ToolbarItem, null,
					function ( toggleProps ) {
						return el( DropdownMenu, {
							icon: 'editor-table',
							label: __( 'Edit table', 'rcmi-toolkit' ),
							noIcons: true,
							toggleProps: toggleProps,
							onToggle: function () { setMenuSection( null ); },
							children: tableMenuContent
						} );
					}
				),
				el( AlignmentControl, {
					value: attrs.textAlign,
					onChange: function ( v ) { setAttributes( { textAlign: v || 'left' } ); }
				} )
			),
			el( InspectorControls, null,
				el( PanelBody, { title: __( 'Table Style', 'rcmi-toolkit' ), initialOpen: true },
					el( SelectControl, {
						label: __( 'Color theme', 'rcmi-toolkit' ),
						value: attrs.theme,
						options: RCMI_TABLE_THEMES,
						onChange: function ( v ) { setAttributes( { theme: v } ); }
					} ),
					el( ToggleControl, {
						label: __( 'Header row', 'rcmi-toolkit' ),
						help: __( 'Top row renders as table headers. Use Edit table → Insert header to add header rows anywhere.', 'rcmi-toolkit' ),
						checked: headerSet.indexOf( 0 ) !== -1,
						onChange: function ( v ) { setRowHeader( 0, v ); }
					} ),
					el( ToggleControl, {
						label: __( 'First column header', 'rcmi-toolkit' ),
						help: __( 'Left column cells render as row headers.', 'rcmi-toolkit' ),
						checked: attrs.colHeader,
						onChange: function ( v ) { setAttributes( { colHeader: v } ); }
					} ),
					el( ToggleControl, {
						label: __( 'Striped rows', 'rcmi-toolkit' ),
						checked: attrs.striped,
						onChange: function ( v ) { setAttributes( { striped: v } ); }
					} ),
					el( ToggleControl, {
						label: __( 'Bordered cells', 'rcmi-toolkit' ),
						checked: attrs.bordered,
						onChange: function ( v ) { setAttributes( { bordered: v } ); }
					} ),
					el( SelectControl, {
						label: __( 'Header text align', 'rcmi-toolkit' ),
						value: attrs.headerAlign,
						options: [
							{ label: __( 'Same as body', 'rcmi-toolkit' ), value: '' },
							{ label: __( 'Left', 'rcmi-toolkit' ), value: 'left' },
							{ label: __( 'Center', 'rcmi-toolkit' ), value: 'center' },
							{ label: __( 'Right', 'rcmi-toolkit' ), value: 'right' }
						],
						onChange: function ( v ) { setAttributes( { headerAlign: v } ); }
					} ),
					el( SelectControl, {
						label: __( 'Body text align', 'rcmi-toolkit' ),
						value: attrs.textAlign,
						options: [
							{ label: __( 'Left', 'rcmi-toolkit' ), value: 'left' },
							{ label: __( 'Center', 'rcmi-toolkit' ), value: 'center' },
							{ label: __( 'Right', 'rcmi-toolkit' ), value: 'right' }
						],
						onChange: function ( v ) { setAttributes( { textAlign: v || 'left' } ); }
					} )
				),
				el( PanelBody, { title: __( 'Colors', 'rcmi-toolkit' ), initialOpen: false },
					el( 'p', { className: 'rcmi-color-help' }, __( 'Overrides the selected theme. Clear a color to return to the theme default.', 'rcmi-toolkit' ) ),
					colorField( __( 'Header background', 'rcmi-toolkit' ), 'headerBg' ),
					colorField( __( 'Header text', 'rcmi-toolkit' ), 'headerText' ),
					colorField( __( 'Body background', 'rcmi-toolkit' ), 'bodyBg' ),
					colorField( __( 'Body text', 'rcmi-toolkit' ), 'bodyText' )
				),
				el( PanelBody, { title: __( 'Mobile', 'rcmi-toolkit' ), initialOpen: false },
					el( SelectControl, {
						label: __( 'On small screens', 'rcmi-toolkit' ),
						value: attrs.mobileMode,
						options: [
							{ label: __( 'Scroll horizontally', 'rcmi-toolkit' ), value: 'scroll' },
							{ label: __( 'Stack rows as cards', 'rcmi-toolkit' ), value: 'stack' }
						],
						onChange: function ( v ) { setAttributes( { mobileMode: v } ); }
					} ),
					attrs.mobileMode !== 'stack' ? el( RangeControl, {
						label: __( 'Minimum table width (px)', 'rcmi-toolkit' ),
						help: __( 'Wide tables scroll horizontally on narrow screens. 0 = auto.', 'rcmi-toolkit' ),
						value: attrs.minWidth,
						min: 0,
						max: 1600,
						step: 40,
						onChange: function ( v ) { setAttributes( { minWidth: v || 0 } ); }
					} ) : null,
					el( 'p', { className: 'rcmi-color-help' }, __( 'Shift-click or shift-drag to select a cell range, then use Merge. Click a merged cell and use Split to undo.', 'rcmi-toolkit' ) )
				)
			),
			el( 'figure', blockProps,
				el( 'div', { className: 'rcmi-table-scroll' },
					el( 'table', null,
						theadCount ? el( 'thead', null,
							rows.slice( 0, theadCount ).map( function ( row, r ) {
								return el( 'tr', { key: 'head-' + r },
									row.map( function ( cell, c ) {
										return renderCell( r, c, 'th', true );
									} )
								);
							} )
						) : null,
						el( 'tbody', null,
							rows.map( function ( row, r ) {
								if ( r < bodyStart ) {
									return null;
								}
								var isHeadRow = headerSet.indexOf( r ) !== -1;
								return el( 'tr', { key: 'row-' + r, className: isHeadRow ? 'rcmi-head-row' : undefined },
									row.map( function ( cell, c ) {
										return renderCell( r, c, isHeadRow ? 'th' : 'td', isHeadRow );
									} )
								);
							} )
						)
					)
				),
				el( RichText, {
					tagName: 'figcaption',
					className: 'rcmi-table-caption',
					value: attrs.caption,
					onChange: function ( v ) { setAttributes( { caption: v } ); },
					placeholder: __( 'Table caption (optional)…', 'rcmi-toolkit' ),
					allowedFormats: [ 'core/bold', 'core/italic', 'core/link' ]
				} )
			)
		);
	};

	registerBlockType( 'rcmi/table', {
		apiVersion: 3,
		title: __( 'RCMI Table', 'rcmi-toolkit' ),
		description: __( 'Data table with cell merging, UH color themes, separate header/body colors, and responsive modes.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'editor-table',
		keywords: [ 'table', 'data', 'grid', 'directory' ],
		supports: {
			html: false,
			anchor: true,
			align: [ 'wide', 'full' ]
		},
		attributes: {
			rows:       { type: 'array', default: rcmiTableDefaultRows() },
			hasHeader:  { type: 'boolean', default: true },
			colHeader:  { type: 'boolean', default: false },
			theme:      { type: 'string', default: 'uh-red' },
			headerBg:   { type: 'string', default: '' },
			headerText: { type: 'string', default: '' },
			bodyBg:     { type: 'string', default: '' },
			bodyText:   { type: 'string', default: '' },
			striped:    { type: 'boolean', default: true },
			bordered:   { type: 'boolean', default: false },
			mobileMode: { type: 'string', default: 'scroll' },
			minWidth:   { type: 'number', default: 0 },
			textAlign:  { type: 'string', default: 'left' },
			headerAlign: { type: 'string', default: '' },
			headerRows: { type: 'number', default: 1 },
			// Row indices flagged as headers (may sit anywhere in the table).
			// Absent on pre-flag saves, which use hasHeader + headerRows.
			headerRowIdx: { type: 'array' },
			caption:    { type: 'string', default: '' }
		},
		edit: RcmiTableEdit,
		save: function () {
			// Server-side rendered (dynamic block).
			return null;
		}
	} );

	// ============================================================
	// Block: rcmi/directory
	// Staff/people directory grid — photo, name, degree, title,
	// optional bio/email/phone/profile link, 1/2/3/4/6 columns.
	// ============================================================

	function rcmiDirInitials( name ) {
		var clean = ( name || '' ).replace( /<[^>]*>/g, ' ' ).replace( /\s+/g, ' ' ).trim();
		var parts = clean.split( ' ' ).filter( function ( p ) {
			return p && ! /^(dr|mr|mrs|ms|prof)\.?$/i.test( p );
		} );
		if ( ! parts.length ) {
			return '';
		}
		var first = parts[ 0 ].charAt( 0 );
		var last = parts.length > 1 ? parts[ parts.length - 1 ].charAt( 0 ) : '';
		return ( first + last ).toUpperCase();
	}

	function rcmiDirDefaultPeople() {
		return [
			{ imageId: 0, imageUrl: '', imageAlt: '', positionX: 50, positionY: 50, name: 'Dr. Jane Smith', degree: 'PhD', title: 'Principal Investigator', bio: '', email: '', phone: '', link: '' },
			{ imageId: 0, imageUrl: '', imageAlt: '', positionX: 50, positionY: 50, name: 'John Doe', degree: 'MS', title: 'Research Coordinator', bio: '', email: '', phone: '', link: '' },
			{ imageId: 0, imageUrl: '', imageAlt: '', positionX: 50, positionY: 50, name: 'Maria Garcia', degree: 'MPH', title: 'Community Liaison', bio: '', email: '', phone: '', link: '' }
		];
	}

	// [rcmi-image-pan-helpers-start]
	// Bounds for the BASE pan (focal-position transform) on image layers —
	// the units are % of the image's own size, matching --pos-x/--pos-y in
	// translate(calc(-50% + var(--pos-x))…). A layer at scale% of the
	// section has (scale-100)/2% section slack per edge, which is
	// 50*(scale-100)/scale percent of the image itself. Pans beyond that
	// slide an edge inside the section and reveal a gap. Below 100% the
	// layer is intentionally windowed, so the pan passes through
	// unclamped. Same formula as rcmi_clamp_image_pan_percent() in PHP and
	// the copy in src/frontend.js — keep all three in sync.
	function rcmiClampImagePanPercent( panPercent, scale ) {
		panPercent = parseFloat( panPercent );
		scale = parseFloat( scale );
		if ( ! isFinite( panPercent ) || ! isFinite( scale ) || scale <= 0 ) {
			return 0;
		}
		if ( scale < 100 ) {
			return panPercent;
		}
		var limit = 50 * ( scale - 100 ) / scale;
		return Math.max( -limit, Math.min( limit, panPercent ) );
	}
	// [rcmi-image-pan-helpers-end]

	// Convert a FocalPointPicker value ({x,y} — floats 0–1 or '50%' strings
	// depending on WP version) into the 0–100 object-position scale we store.
	function rcmiDirFocalToPct( v ) {
		var n = typeof v === 'number' ? v * 100 : parseFloat( v );
		return isNaN( n ) ? 50 : Math.max( 0, Math.min( 100, Math.round( n ) ) );
	}

	var rcmiDirNameFormats = [ 'core/bold', 'core/italic', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ];
	var rcmiDirBioFormats = [ 'core/bold', 'core/italic', 'core/link', 'rcmi/text-color', 'rcmi/highlight', 'rcmi/font-family', 'rcmi/font-size' ];

	var rcmiDirectoryPersonAttributes = {
		imageId:   { type: 'number', default: 0 },
		imageUrl:  { type: 'string', default: '' },
		imageAlt:  { type: 'string', default: '' },
		positionX: { type: 'number', default: 50 },
		positionY: { type: 'number', default: 50 },
		name:      { type: 'string', default: '' },
		degree:    { type: 'string', default: '' },
		title:     { type: 'string', default: '' },
		bio:       { type: 'string', default: '' },
		email:     { type: 'string', default: '' },
		phone:     { type: 'string', default: '' },
		link:      { type: 'string', default: '' }
	};

	var RcmiDirectoryPersonEdit = function ( props ) {
		var attrs = props.attributes, setAttributes = props.setAttributes;
		var initials = rcmiDirInitials( attrs.name );
		var showProfileLink = !!( props.context && props.context[ 'rcmi/showProfileLink' ] );
		var posX = attrs.positionX == null ? 50 : attrs.positionX;
		var posY = attrs.positionY == null ? 50 : attrs.positionY;
		var blockProps = useBlockProps( { className: 'rcmi-person' } );

		return el( Fragment, null,
			el( InspectorControls, null,
				el( PanelBody, { title: __( 'Profile', 'rcmi-toolkit' ), initialOpen: true },
					el( TextControl, {
						label: __( 'Profile link', 'rcmi-toolkit' ),
						value: attrs.link,
						onChange: function ( v ) { setAttributes( { link: v } ); },
						placeholder: 'https://…'
					} ),
					attrs.imageUrl ? el( FocalPointPicker, {
						label: __( 'Focal point', 'rcmi-toolkit' ),
						url: attrs.imageUrl,
						value: { x: posX / 100, y: posY / 100 },
						onChange: function ( f ) {
							setAttributes( {
								positionX: rcmiDirFocalToPct( f.x ),
								positionY: rcmiDirFocalToPct( f.y )
							} );
						}
					} ) : null,
					attrs.imageUrl ? el( TextControl, {
						label: __( 'Photo alt text', 'rcmi-toolkit' ),
						value: attrs.imageAlt,
						onChange: function ( v ) { setAttributes( { imageAlt: v } ); }
					} ) : null,
					attrs.imageUrl ? el( Button, {
						variant: 'secondary',
						isDestructive: true,
						onClick: function () { setAttributes( { imageId: 0, imageUrl: '', imageAlt: '' } ); }
					}, __( 'Remove photo', 'rcmi-toolkit' ) ) : null
				)
			),
			el( 'article', blockProps,
				el( 'div', { className: 'rcmi-person-photo' + ( attrs.imageUrl ? '' : ' is-empty' ) },
					el( MediaUploadCheck, null,
						el( MediaUpload, {
							onSelect: function ( media ) {
								setAttributes( { imageId: media.id, imageUrl: media.url, imageAlt: media.alt || attrs.imageAlt || '' } );
							},
							allowedTypes: [ 'image' ],
							value: attrs.imageId,
							render: function ( obj ) {
								return el( 'button', {
									type: 'button',
									className: 'rcmi-dir-photo-btn',
									onClick: obj.open,
									title: attrs.imageUrl ? __( 'Replace photo', 'rcmi-toolkit' ) : __( 'Add photo', 'rcmi-toolkit' )
								},
									attrs.imageUrl
										? el( 'img', { src: attrs.imageUrl, alt: attrs.imageAlt || '', style: { objectPosition: posX + '% ' + posY + '%' } } )
										: el( Fragment, null,
											el( 'span', { className: 'rcmi-person-initials', 'aria-hidden': 'true' }, initials || '?' ),
											el( 'span', { className: 'rcmi-dir-photo-hint' }, __( 'Add photo', 'rcmi-toolkit' ) )
										)
								);
							}
						} )
					)
				),
				el( 'div', { className: 'rcmi-person-body' },
					el( RichText, {
						tagName: 'h3',
						className: 'rcmi-person-name',
						value: attrs.name,
						onChange: function ( v ) { setAttributes( { name: v } ); },
						placeholder: __( 'Name…', 'rcmi-toolkit' ),
						allowedFormats: rcmiDirNameFormats
					} ),
					el( RichText, {
						tagName: 'p',
						className: 'rcmi-person-degree',
						value: attrs.degree,
						onChange: function ( v ) { setAttributes( { degree: v } ); },
						placeholder: __( 'Degree / credentials…', 'rcmi-toolkit' ),
						allowedFormats: rcmiDirNameFormats
					} ),
					el( RichText, {
						tagName: 'p',
						className: 'rcmi-person-title',
						value: attrs.title,
						onChange: function ( v ) { setAttributes( { title: v } ); },
						placeholder: __( 'Title / role…', 'rcmi-toolkit' ),
						allowedFormats: rcmiDirNameFormats
					} ),
					el( RichText, {
						tagName: 'p',
						className: 'rcmi-person-bio',
						value: attrs.bio,
						onChange: function ( v ) { setAttributes( { bio: v } ); },
						placeholder: __( 'Short bio (optional)…', 'rcmi-toolkit' ),
						allowedFormats: rcmiDirBioFormats
					} ),
					el( 'div', { className: 'rcmi-person-contact' },
						el( RichText, {
							tagName: 'span',
							className: 'rcmi-person-email',
							value: attrs.email,
							onChange: function ( v ) { setAttributes( { email: v } ); },
							placeholder: __( 'Email…', 'rcmi-toolkit' ),
							allowedFormats: rcmiDirNameFormats
						} ),
						el( RichText, {
							tagName: 'span',
							className: 'rcmi-person-phone',
							value: attrs.phone,
							onChange: function ( v ) { setAttributes( { phone: v } ); },
							placeholder: __( 'Phone…', 'rcmi-toolkit' ),
							allowedFormats: rcmiDirNameFormats
						} )
					),
					( attrs.link && showProfileLink ) ? el( 'span', { className: 'rcmi-person-link' }, __( 'View profile →', 'rcmi-toolkit' ) ) : null
				)
			)
		);
	};

	// Shared opt-in card layout for the rcmi/directory and rcmi/feature-cards
	// parents: cardMaxWidth caps each card (0 = fill columns), cardAlignment
	// justifies the rows. Renders a flex wrapper class + CSS vars consumed by
	// .rcmi-card-layout in rcmi-blocks.css (mirrored server-side by
	// rcmi_card_layout() in rcmi-toolkit.php).
	var rcmiCardLayout = function ( attrs, cols ) {
		var maxW = parseInt( attrs.cardMaxWidth, 10 );
		maxW = ( isNaN( maxW ) || maxW <= 0 ) ? 0 : Math.max( 200, Math.min( maxW, 800 ) );
		var align = [ 'left', 'center', 'right' ].indexOf( attrs.cardAlignment ) !== -1 ? attrs.cardAlignment : 'left';
		if ( ! maxW && align === 'left' ) {
			return null;
		}
		return {
			className: ' rcmi-card-layout' + ( align !== 'left' ? ' rcmi-card-layout--' + align : '' ),
			style: {
				'--rcmi-card-columns': cols,
				'--rcmi-card-max-width': maxW ? maxW + 'px' : '100%',
				'--rcmi-card-justify': align === 'left' ? 'flex-start' : ( align === 'center' ? 'center' : 'flex-end' )
			}
		};
	};

	var rcmiCardLayoutControls = function ( attrs, setAttributes ) {
		var maxW = parseInt( attrs.cardMaxWidth, 10 );
		maxW = ( isNaN( maxW ) || maxW <= 0 ) ? 0 : Math.max( 200, Math.min( maxW, 800 ) );
		var align = [ 'left', 'center', 'right' ].indexOf( attrs.cardAlignment ) !== -1 ? attrs.cardAlignment : 'left';
		return el( Fragment, null,
			el( SelectControl, {
				label: __( 'Card width', 'rcmi-toolkit' ),
				value: maxW ? 'custom' : 'auto',
				options: [
					{ label: __( 'Automatic (fill columns)', 'rcmi-toolkit' ), value: 'auto' },
					{ label: __( 'Custom', 'rcmi-toolkit' ), value: 'custom' }
				],
				help: __( 'Caps each card without changing the column limit; cards shrink on smaller screens.', 'rcmi-toolkit' ),
				onChange: function ( v ) {
					setAttributes( { cardMaxWidth: v === 'custom' ? ( maxW || 360 ) : 0 } );
				}
			} ),
			maxW ? el( RangeControl, {
				label: __( 'Maximum card width (px)', 'rcmi-toolkit' ),
				value: maxW,
				min: 200,
				max: 800,
				step: 10,
				allowReset: true,
				resetFallbackValue: 360,
				onChange: function ( v ) { setAttributes( { cardMaxWidth: parseInt( v, 10 ) || 0 } ); }
			} ) : null,
			el( SelectControl, {
				label: __( 'Card alignment', 'rcmi-toolkit' ),
				value: align,
				options: [
					{ label: __( 'Left', 'rcmi-toolkit' ), value: 'left' },
					{ label: __( 'Center', 'rcmi-toolkit' ), value: 'center' },
					{ label: __( 'Right', 'rcmi-toolkit' ), value: 'right' }
				],
				help: __( 'Aligns each row of cards inside the grid; text inside cards is unchanged.', 'rcmi-toolkit' ),
				onChange: function ( v ) { setAttributes( { cardAlignment: v } ); }
			} )
		);
	};

	var RcmiDirectoryEdit = function ( props ) {
		var attrs = props.attributes, setAttributes = props.setAttributes;
		var cols = [ 1, 2, 3, 4, 6 ].indexOf( attrs.columns ) !== -1 ? attrs.columns : 3;
		var clientId = props.clientId;

		var editorColors = useSelect( function ( select ) {
			var settings = select( 'core/block-editor' ).getSettings() || {};
			return ( settings.color && settings.color.palette ) || settings.colors || [];
		}, [] );
		var dirColors = editorColors && editorColors.length ? editorColors : UH_COLORS;

		var dirColorField = function ( label, attrKey ) {
			return el( BaseControl, { label: label, className: 'rcmi-color-field' },
				el( ColorPalette, {
					colors: dirColors,
					value: attrs[ attrKey ] || '',
					clearable: true,
					onChange: function ( v ) {
						var u = {};
						u[ attrKey ] = v || '';
						setAttributes( u );
					}
				} )
			);
		};

		var personCount = useSelect( function ( select ) {
			var block = select( 'core/block-editor' ).getBlock( clientId );
			return block && block.innerBlocks ? block.innerBlocks.length : 0;
		}, [ clientId ] );

		// One-time migration: directories saved before profiles became child
		// blocks carry profiles in the `people` attribute — convert them once.
		useEffect( function () {
			var people = attrs.people || [];
			if ( people.length && ! personCount ) {
				wp.data.dispatch( 'core/block-editor' ).replaceInnerBlocks(
					clientId,
					people.map( function ( p ) { return wp.blocks.createBlock( 'rcmi/directory-person', p ); } )
				);
				setAttributes( { people: [] } );
			}
		}, [ clientId ] );

		var addPerson = function () {
			wp.data.dispatch( 'core/block-editor' ).insertBlock(
				wp.blocks.createBlock( 'rcmi/directory-person' ), personCount, clientId
			);
		};

		var cardLayout = rcmiCardLayout( attrs, cols );
		var dirStyle = {
			'--rcmi-dir-initials-bg': attrs.initialsBg || undefined,
			'--rcmi-dir-initials-text': attrs.initialsText || undefined
		};
		if ( cardLayout ) {
			for ( var ck in cardLayout.style ) { dirStyle[ ck ] = cardLayout.style[ ck ]; }
		}
		var blockProps = useBlockProps( {
			className: 'rcmi-directory rcmi-directory--cols-' + cols
				+ ' rcmi-directory--photo-' + ( attrs.photoStyle || 'circle' )
				+ ' rcmi-directory--' + ( attrs.cardStyle || 'card' )
				+ ( cardLayout ? cardLayout.className : '' ),
			style: dirStyle
		} );

		return el( Fragment, null,
			el( BlockControls, null,
				el( ToolbarGroup, null,
					el( ToolbarButton, {
						icon: 'plus',
						label: __( 'Add person', 'rcmi-toolkit' ),
						onClick: addPerson
					} )
				)
			),
			el( InspectorControls, null,
				el( PanelBody, { title: __( 'Layout', 'rcmi-toolkit' ), initialOpen: true },
					el( SelectControl, {
						label: __( 'Columns', 'rcmi-toolkit' ),
						value: cols,
						options: [
							{ label: '1', value: 1 },
							{ label: '2', value: 2 },
							{ label: '3', value: 3 },
							{ label: '4', value: 4 },
							{ label: '6', value: 6 }
						],
						onChange: function ( v ) { setAttributes( { columns: parseInt( v, 10 ) || 3 } ); }
					} ),
					rcmiCardLayoutControls( attrs, setAttributes ),
					el( SelectControl, {
						label: __( 'Photo style', 'rcmi-toolkit' ),
						value: attrs.photoStyle,
						options: [
							{ label: __( 'Circle', 'rcmi-toolkit' ), value: 'circle' },
							{ label: __( 'Rounded square', 'rcmi-toolkit' ), value: 'rounded' },
							{ label: __( 'Full-width portrait', 'rcmi-toolkit' ), value: 'portrait' }
						],
						onChange: function ( v ) { setAttributes( { photoStyle: v } ); }
					} ),
					el( SelectControl, {
						label: __( 'Card style', 'rcmi-toolkit' ),
						value: attrs.cardStyle,
						options: [
							{ label: __( 'Card', 'rcmi-toolkit' ), value: 'card' },
							{ label: __( 'Plain', 'rcmi-toolkit' ), value: 'plain' }
						],
						onChange: function ( v ) { setAttributes( { cardStyle: v } ); }
					} ),
					el( ToggleControl, {
						label: __( 'Show "View profile" link', 'rcmi-toolkit' ),
						checked: !! attrs.showProfileLink,
						onChange: function ( v ) { setAttributes( { showProfileLink: v } ); }
					} ),
					el( ToggleControl, {
						label: __( 'Open profile links in a new tab', 'rcmi-toolkit' ),
						checked: attrs.linkNewTab,
						onChange: function ( v ) { setAttributes( { linkNewTab: v } ); }
					} )
				),
				el( PanelBody, { title: __( 'Photo Placeholder', 'rcmi-toolkit' ), initialOpen: false },
					el( 'p', { className: 'rcmi-color-help' }, __( 'Shown when a profile has no photo. Defaults to a slate background with white initials — clear a color to return to the default.', 'rcmi-toolkit' ) ),
					dirColorField( __( 'Placeholder background', 'rcmi-toolkit' ), 'initialsBg' ),
					dirColorField( __( 'Initials color', 'rcmi-toolkit' ), 'initialsText' )
				)
			),
			el( 'div', blockProps,
				el( InnerBlocks, {
					allowedBlocks: [ 'rcmi/directory-person' ],
					template: rcmiDirDefaultPeople().map( function ( p ) { return [ 'rcmi/directory-person', p ]; } ),
					templateLock: false,
					renderAppender: function () {
						return el( 'button', {
							type: 'button',
							className: 'rcmi-directory-add',
							onClick: addPerson
						}, '+ ' + __( 'Add person', 'rcmi-toolkit' ) );
					}
				} )
			)
		);
	};

	registerBlockType( 'rcmi/directory-person', {
		apiVersion: 3,
		title: __( 'Directory profile', 'rcmi-toolkit' ),
		description: __( 'A single staff profile card — photo, name, degree, title, contact details.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'id',
		parent: [ 'rcmi/directory' ],
		usesContext: [ 'rcmi/linkNewTab', 'rcmi/showProfileLink' ],
		supports: {
			html: false
		},
		attributes: rcmiDirectoryPersonAttributes,
		edit: RcmiDirectoryPersonEdit,
		save: function () {
			// Server-side rendered (dynamic block).
			return null;
		}
	} );

	registerBlockType( 'rcmi/directory', {
		apiVersion: 3,
		title: __( 'RCMI Directory', 'rcmi-toolkit' ),
		description: __( 'Staff directory grid — photo, name, degree, and title cards in 1–6 columns.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'id-alt',
		keywords: [ 'staff', 'people', 'team', 'directory', 'faculty' ],
		supports: {
			html: false,
			anchor: true,
			align: [ 'wide', 'full' ]
		},
		attributes: {
			columns:         { type: 'number', default: 3 },
			photoStyle:      { type: 'string', default: 'circle' },
			cardStyle:       { type: 'string', default: 'card' },
			linkNewTab:      { type: 'boolean', default: false },
			showProfileLink: { type: 'boolean', default: false },
			initialsBg:      { type: 'string', default: '' },
			initialsText:    { type: 'string', default: '' },
			cardMaxWidth:    { type: 'number', default: 0 },
			cardAlignment:   { type: 'string', default: 'left' },
			// Legacy: pre-InnerBlocks directories stored profiles in this
			// attribute; the edit component migrates them to person blocks.
			people:          { type: 'array', default: [] }
		},
		providesContext: {
			'rcmi/linkNewTab': 'linkNewTab',
			'rcmi/showProfileLink': 'showProfileLink'
		},
		edit: RcmiDirectoryEdit,
		save: function () {
			// Dynamic block, but InnerBlocks.Content must be returned so the
			// rcmi/directory-person children are preserved in saved markup.
			return el( InnerBlocks.Content );
		}
	} );


	// ============================================================
	// Blocks: rcmi/feature-cards + rcmi/feature-card
	// Card grid with two families chosen per grid: 'content' cards
	// (Bootstrap-style image + text — image-top/overlay/horizontal/
	// text layouts) and 'hover' cards (Codrops HoverEffectIdeas
	// ports). Link modes per card: a URL alone makes the whole card
	// clickable via a stretched link on the title; a URL + CTA label
	// makes the label the single link (text or button style).
	// ============================================================

	var rcmiFcEffects = [ 'lily', 'sadie', 'layla', 'oscar', 'ruby', 'honey', 'zoe', 'apollo' ];
	var rcmiFcFormats = [ 'core/bold', 'core/italic' ];
	var rcmiFcTypes = [ 'content', 'hover', 'icon', 'half' ];
	var rcmiFcType = function ( v ) { return rcmiFcTypes.indexOf( v ) !== -1 ? v : 'content'; };

	// Icon cards use WordPress core's Dashicons font. The full list is read
	// server-side from wp-includes/css/dashicons.css (window.rcmiToolkitDashicons);
	// the bundled snapshot below keeps the picker complete even if the inline
	// list is missing or partial. Excludes the .dashicons-before helper.
	var rcmiFcBundledIcons = (
	 'admin-appearance admin-collapse admin-comments admin-customizer admin-generic admin-home ' +
	 'admin-links admin-media admin-multisite admin-network admin-page admin-plugins admin-post ' +
	 'admin-settings admin-site admin-site-alt admin-site-alt2 admin-site-alt3 admin-tools ' +
	 'admin-users airplane album align-center align-full-width align-left align-none ' +
	 'align-pull-left align-pull-right align-right align-wide amazon analytics archive ' +
	 'arrow-down arrow-down-alt arrow-down-alt2 arrow-left arrow-left-alt arrow-left-alt2 ' +
	 'arrow-right arrow-right-alt arrow-right-alt2 arrow-up arrow-up-alt arrow-up-alt2 ' +
	 'arrow-up-duplicate art awards backup bank beer bell block-default book book-alt ' +
	 'buddicons-activity buddicons-bbpress-logo buddicons-buddypress-logo buddicons-community ' +
	 'buddicons-forums buddicons-friends buddicons-groups buddicons-pm buddicons-replies ' +
	 'buddicons-topics buddicons-tracking building businessman businessperson businesswoman ' +
	 'button calculator calendar calendar-alt camera camera-alt car carrot cart category ' +
	 'chart-area chart-bar chart-line chart-pie clipboard clock cloud cloud-saved cloud-upload ' +
	 'code-standards coffee color-picker columns controls-back controls-forward controls-pause ' +
	 'controls-play controls-repeat controls-skipback controls-skipforward controls-volumeoff ' +
	 'controls-volumeon cover-image dashboard database database-add database-export ' +
	 'database-import database-remove database-view desktop dismiss download drumstick edit ' +
	 'edit-large edit-page editor-aligncenter editor-alignleft editor-alignright editor-bold ' +
	 'editor-break editor-code editor-code-duplicate editor-contract editor-customchar ' +
	 'editor-distractionfree editor-expand editor-help editor-indent editor-insertmore ' +
	 'editor-italic editor-justify editor-kitchensink editor-ltr editor-ol editor-ol-rtl ' +
	 'editor-outdent editor-paragraph editor-paste-text editor-paste-word editor-quote ' +
	 'editor-removeformatting editor-rtl editor-spellcheck editor-strikethrough editor-table ' +
	 'editor-textcolor editor-ul editor-underline editor-unlink editor-video ellipsis email ' +
	 'email-alt email-alt2 embed-audio embed-generic embed-photo embed-post embed-video ' +
	 'excerpt-view exerpt-view exit external facebook facebook-alt feedback filter flag food ' +
	 'format-aside format-audio format-chat format-gallery format-image format-links ' +
	 'format-quote format-standard format-status format-video forms fullscreen-alt ' +
	 'fullscreen-exit-alt games google googleplus grid-view groups hammer heading heart hidden ' +
	 'hourglass html id id-alt image-crop image-filter image-flip-horizontal image-flip-vertical ' +
	 'image-rotate image-rotate-left image-rotate-right images-alt images-alt2 index-card info ' +
	 'info-outline insert insert-after insert-before instagram laptop layout leftright lightbulb ' +
	 'linkedin list-view location location-alt lock lock-duplicate marker media-archive ' +
	 'media-audio media-code media-default media-document media-interactive media-spreadsheet ' +
	 'media-text media-video megaphone menu menu-alt menu-alt2 menu-alt3 microphone migrate ' +
	 'minus money money-alt move nametag networking no no-alt open-folder palmtree paperclip pdf ' +
	 'performance pets phone pinterest playlist-audio playlist-video plugins-checked plus ' +
	 'plus-alt plus-alt2 podio portfolio post-status post-trash pressthis printer privacy ' +
	 'products randomize reddit redo remove rest-api rss saved schedule screenoptions search ' +
	 'share share-alt share-alt2 share1 shield shield-alt shortcode slides smartphone smiley ' +
	 'sort sos spotify star-empty star-filled star-half sticky store superhero superhero-alt ' +
	 'table-col-after table-col-before table-col-delete table-row-after table-row-before ' +
	 'table-row-delete tablet tag tagcloud testimonial text text-page thumbs-down thumbs-up ' +
	 'tickets tickets-alt tide translation trash twitch twitter twitter-alt undo ' +
	 'universal-access universal-access-alt unlock update update-alt upload vault video-alt ' +
	 'video-alt2 video-alt3 visibility warning welcome-add-page welcome-comments ' +
	 'welcome-edit-page welcome-learn-more welcome-view-site welcome-widgets-menus ' +
	 'welcome-write-blog whatsapp wordpress wordpress-alt xing yes yes-alt youtube'
	).split( ' ' );
	var rcmiFcExtraIcons = Array.isArray( window.rcmiToolkitDashicons ) ? window.rcmiToolkitDashicons : [];
	var rcmiFcDashicons = Array.from( new Set( rcmiFcBundledIcons.concat( rcmiFcExtraIcons ) ) ).filter( function ( name ) {
		return name !== 'before' && /^[a-z0-9-]+$/.test( name );
	} ).sort();
	var rcmiFcIconLabel = function ( name ) {
		return name.replace( /-/g, ' ' ).replace( /^./, function ( c ) { return c.toUpperCase(); } );
	};

	// Palette color field shared by the grid and per-card Colors panels.
	var rcmiFcColorControl = function ( label, value, onChange, colors ) {
		return el( BaseControl, { label: label, className: 'rcmi-color-field' },
			el( ColorPalette, {
				colors: colors,
				value: value || '',
				clearable: true,
				onChange: function ( v ) { onChange( v || '' ); }
			} )
		);
	};

	// Searchable Dashicons grid. Used in the card sidebar and in the
	// canvas dropdown that opens when the card's icon is clicked.
	var RcmiFcIconPicker = function ( props ) {
		var queryState = useState( '' );
		var query = queryState[ 0 ], setQuery = queryState[ 1 ];
		var q = query.trim().toLowerCase().replace( /^dashicons-/, '' );
		var terms = q.split( /[\s-]+/ ).filter( Boolean );
		var matches = rcmiFcDashicons.filter( function ( name ) {
			var hay = name.replace( /-/g, ' ' );
			return terms.every( function ( t ) { return hay.indexOf( t ) !== -1; } );
		} );
		return el( 'div', { className: 'rcmi-fc-iconpicker' },
			el( TextControl, {
				label: __( 'Search icons', 'rcmi-toolkit' ),
				hideLabelFromVision: true,
				placeholder: __( 'Search icons…', 'rcmi-toolkit' ),
				value: query,
				onChange: setQuery,
				__nextHasNoMarginBottom: true
			} ),
			el( 'div', { className: 'rcmi-fc-iconpicker__grid', role: 'listbox', 'aria-label': __( 'Icons', 'rcmi-toolkit' ) },
				matches.length ? matches.map( function ( name ) {
					var selected = name === props.value;
					return el( 'button', {
						key: name,
						type: 'button',
						role: 'option',
						'aria-selected': selected,
						className: 'rcmi-fc-iconpicker__item' + ( selected ? ' is-selected' : '' ),
						title: rcmiFcIconLabel( name ),
						'aria-label': rcmiFcIconLabel( name ),
						onClick: function () { props.onChange( name ); }
					}, el( 'span', { className: 'dashicons dashicons-' + name, 'aria-hidden': 'true' } ) );
				} ) : el( 'p', { className: 'rcmi-fc-iconpicker__empty' }, __( 'No icons match.', 'rcmi-toolkit' ) )
			),
			el( 'p', { className: 'rcmi-fc-iconpicker__count' },
				matches.length + ' / ' + rcmiFcDashicons.length + ' ' + __( 'icons', 'rcmi-toolkit' )
			)
		);
	};

	// Plain-text version of a RichText-stored label (sidebar fields must
	// not show raw markup). Uses wp.htmlEntities.decodeEntities when the
	// package is present; falls back to stripping tags + common entities.
	var rcmiFcPlainLabel = function ( html ) {
		var text = ( html || '' ).replace( /<[^>]*>/g, '' );
		if ( wp.htmlEntities && wp.htmlEntities.decodeEntities ) {
			return wp.htmlEntities.decodeEntities( text );
		}
		return text
			.replace( /&amp;/g, '&' ).replace( /&lt;/g, '<' ).replace( /&gt;/g, '>' )
			.replace( /&quot;/g, '"' ).replace( /&#0?39;|&apos;/g, '\'' ).replace( /&nbsp;/g, ' ' );
	};

	// Split body text into one HTML fragment per <br>-separated line, keeping
	// formatting balanced inside each fragment (a <strong> run spanning a break
	// is closed and reopened rather than nesting two half-open tags in items).
	var rcmiFcLines = function ( html ) {
		return wp.richText.split( wp.richText.create( { html: html || '' } ), '\n' ).map( function ( value ) {
			return wp.richText.toHTMLString( { value: value } );
		} );
	};

	var rcmiFcValidList = function ( t ) { return t === 'ul' || t === 'ol' ? t : ''; };
	var rcmiFcAlign = function ( v ) { return [ 'left', 'center', 'right' ].indexOf( v ) !== -1 ? v : ''; };

	// Expand stored text into editable parts: one part per list item and one
	// part per consecutive run of same-alignment plain lines (their <br>s
	// stay inside the part so typing a break does not remount it). Legacy
	// textList applies to every line; textListLines and textAlignLines
	// annotate mixed content line-by-line.
	var rcmiFcParts = function ( attrs ) {
		var types = attrs.textListLines || [];
		var aligns = attrs.textAlignLines || [];
		if ( ! types.length && ! aligns.length && ! rcmiFcValidList( attrs.textList ) ) {
			return [ { type: '', html: attrs.text || '', align: '' } ];
		}
		var parts = [];
		rcmiFcLines( attrs.text ).forEach( function ( html, i ) {
			var type = rcmiFcValidList( types.length ? types[ i ] : attrs.textList );
			var align = rcmiFcAlign( aligns[ i ] );
			var prev = parts[ parts.length - 1 ];
			if ( ! type && prev && ! prev.type && prev.align === align ) { prev.html += '<br>' + html; }
			else { parts.push( { type: type, html: html, align: align } ); }
		} );
		return parts;
	};

	// Pack parts back to attributes: uniform content keeps the legacy
	// textList + empty textListLines; mixed content writes per-line types.
	// Alignments store as a parallel per-line array (empty when unset).
	var rcmiFcPack = function ( parts ) {
		var types = [], aligns = [];
		parts.forEach( function ( p ) {
			p.html.split( /<br\s*\/?>/i ).forEach( function () {
				types.push( p.type );
				aligns.push( rcmiFcAlign( p.align ) );
			} );
		} );
		var same = types.every( function ( t ) { return t === types[ 0 ]; } );
		return {
			text: parts.map( function ( p ) { return p.html; } ).join( '<br>' ),
			textList: same ? types[ 0 ] : '',
			textListLines: same ? [] : types,
			textAlignLines: aligns.some( Boolean ) ? aligns : []
		};
	};

	// Split a part's html at a selection (or the caret's whole line) into
	// before/toggled/after parts — formats preserved via rich-text slices,
	// one adjacent <br> consumed at each cut boundary.
	var rcmiFcListSelection = function ( part, type, a, b ) {
		var value = wp.richText.create( { html: part.html } ), text = value.text;
		var start = Math.min( a, b ), end = Math.max( a, b );
		if ( start === end ) {
			start = text.slice( 0, start ).lastIndexOf( '\n' ) + 1;
			end = text.indexOf( '\n', end );
			if ( end < 0 ) { end = text.length; }
		}
		if ( end > start && text[ end - 1 ] === '\n' ) { end--; }
		var html = function ( from, to ) {
			return wp.richText.toHTMLString( { value: wp.richText.slice( value, from, to ) } );
		};
		var result = [];
		if ( start > 0 && ! ( start === 1 && text[ 0 ] === '\n' ) ) {
			result.push( { type: part.type, align: part.align, html: html( 0, start - ( text[ start - 1 ] === '\n' ? 1 : 0 ) ) } );
		}
		var index = result.length;
		var next = type === part.type ? '' : type;
		rcmiFcLines( html( start, end ) ).forEach( function ( line ) {
			result.push( { type: next, align: part.align, html: line } );
		} );
		if ( end < text.length && ! ( end === text.length - 1 && text[ end ] === '\n' ) ) {
			result.push( { type: part.type, align: part.align, html: html( end + ( text[ end ] === '\n' ? 1 : 0 ), text.length ) } );
		}
		return { parts: result, index: index };
	};

	// Align the whole lines a selection touches: the part splits into
	// before/aligned/after plain parts at line boundaries (list items are
	// single lines, so an li aligns wholesale). Returns the focus index and
	// the caret's column inside its line.
	var rcmiFcAlignSelection = function ( part, align, a, b ) {
		var text = wp.richText.create( { html: part.html } ).text;
		var start = Math.min( a, b ), end = Math.max( a, b );
		var first = text.slice( 0, start ).split( '\n' ).length - 1;
		var last = text.slice( 0, end > start ? end - 1 : end ).split( '\n' ).length - 1;
		var lines = rcmiFcLines( part.html );
		var result = [];
		if ( first ) {
			result.push( { type: part.type, align: part.align, html: lines.slice( 0, first ).join( '<br>' ) } );
		}
		var index = result.length;
		result.push( { type: part.type, align: rcmiFcAlign( align ), html: lines.slice( first, last + 1 ).join( '<br>' ) } );
		if ( last + 1 < lines.length ) {
			result.push( { type: part.type, align: part.align, html: lines.slice( last + 1 ).join( '<br>' ) } );
		}
		return { parts: result, index: index, offset: start - ( text.slice( 0, start ).lastIndexOf( '\n' ) + 1 ) };
	};

	// Icon-card design presets: one setAttributes patch of plain attribute
	// values — there is no stored preset name; "Custom" is derived whenever
	// any owned attribute or iconDesign key no longer matches a preset.
	var rcmiFcDefaultDesign = {
		cardBg: '', cardText: '', accentColor: '', cardRadius: 0,
		iconStyle: 'circle', iconSize: 'md', iconAlign: 'center', textAlign: 'center', iconHover: 'none', iconColor: '', iconBg: '',
		iconDesign: {}
	};
	var rcmiFcAcademic = {
		cardBg: '#FFFFFF', cardText: '#474D55', accentColor: '#C8102E', cardRadius: 12,
		iconStyle: 'square', iconSize: 'sm', iconAlign: 'left', textAlign: 'left', iconHover: 'none', iconColor: '#C8102E', iconBg: '#FCECEF',
		iconDesign: {
			edge: 'top', border: 3, borderColor: '#C8102E', shadow: 'subtle', padding: 28,
			titleSize: 24, titleWeight: 700, titleCase: 'none', titleColor: '#24252A', bodySize: 16, leading: 1.5,
			bullet: 'disc', marker: '#C8102E', itemGap: 8, divider: true, dividerColor: '#E1E4E7', dividerWidth: 1,
			bottom: true, iconRadius: 12, roomy: true
		}
	};
	var rcmiFcPresets = {
		default: rcmiFcDefaultDesign,
		academic: rcmiFcAcademic,
		modern: Object.assign( {}, rcmiFcAcademic, {
			iconStyle: 'plain', iconColor: '#005950', cardRadius: 16,
			iconDesign: Object.assign( {}, rcmiFcAcademic.iconDesign, { edge: 'none', shadow: 'medium', marker: '#005950', bullet: 'check' } )
		} ),
		minimal: Object.assign( {}, rcmiFcDefaultDesign, {
			iconStyle: 'plain', iconAlign: 'left', textAlign: 'left', iconSize: 'sm',
			iconDesign: { edge: 'none', padding: 20, titleCase: 'none', titleSize: 22, bodySize: 16, itemGap: 6 }
		} ),
		red: Object.assign( {}, rcmiFcAcademic, {
			cardBg: '#C8102E', cardText: '#FFFFFF', iconColor: '#FFFFFF', iconBg: '#C8102E', accentColor: '#FFFFFF',
			iconDesign: { edge: 'none', titleCase: 'none', titleSize: 24, bodySize: 16, itemGap: 8, divider: true, dividerColor: '#F795A6', bottom: true, roomy: true }
		} )
	};
	// Attributes a preset owns besides iconDesign (layout/link/content keys
	// are never preset-owned, so they neither apply nor match presets).
	var rcmiFcPresetKeys = [ 'cardBg', 'cardText', 'accentColor', 'cardRadius', 'iconStyle', 'iconSize', 'iconAlign', 'textAlign', 'iconHover', 'iconColor', 'iconBg' ];
	var rcmiFcDesignEq = function ( a, b ) {
		a = a || {}; b = b || {};
		var ka = Object.keys( a ), kb = Object.keys( b );
		return ka.length === kb.length && ka.every( function ( k ) { return a[ k ] === b[ k ]; } );
	};

	// Translate the iconDesign object into opt-in classes + CSS custom
	// properties for the grid wrapper. Pure — PHP mirrors this in
	// rcmi_fc_design(); anything outside the allowlists is dropped.
	var rcmiFcDesign = function ( d ) {
		var cls = '', vars = {};
		if ( ! d || typeof d !== 'object' ) { return { className: '', style: {} }; }
		var hex = function ( v ) { return typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test( v ) ? v : ''; };
		// Strict numeric: real numbers or numeric strings only — '20px',
		// arrays, booleans and other malformed types are dropped.
		var num = function ( k, min, max ) {
			var v = d[ k ];
			if ( typeof v === 'string' ) { v = v.trim(); }
			if ( ( typeof v !== 'number' && typeof v !== 'string' ) || v === '' || ! isFinite( Number( v ) ) ) { return null; }
			return Math.min( max, Math.max( min, Number( v ) ) );
		};
		var n;
		if ( [ 'none', 'all', 'top', 'bottom', 'left', 'right' ].indexOf( d.edge ) !== -1 ) { cls += ' rcmi-fc-grid--edge-' + d.edge; }
		if ( [ 'none', 'subtle', 'medium', 'strong' ].indexOf( d.shadow ) !== -1 ) { cls += ' rcmi-fc-grid--shadow-' + d.shadow; }
		if ( [ 'disc', 'circle', 'square', 'check' ].indexOf( d.bullet ) !== -1 ) { cls += ' rcmi-fc-grid--bullet-' + d.bullet; }
		if ( d.divider === true ) { cls += ' rcmi-fc-grid--divider'; }
		if ( d.bottom === true ) { cls += ' rcmi-fc-grid--bottom'; }
		if ( d.roomy === true ) { cls += ' rcmi-fc-grid--roomy'; }
		if ( ( n = num( 'border', 1, 12 ) ) !== null ) { vars[ '--rcmi-fc-border' ] = n + 'px'; }
		if ( hex( d.borderColor ) ) { vars[ '--rcmi-fc-border-color' ] = hex( d.borderColor ); }
		if ( ( n = num( 'padding', 0, 72 ) ) !== null ) { vars[ '--rcmi-fc-design-padding' ] = n + 'px'; }
		// Title keys also emit a presence class so CSS only restyles the
		// heading when that specific option is set.
		if ( ( n = num( 'titleSize', 14, 48 ) ) !== null ) { vars[ '--rcmi-fc-title-size' ] = n + 'px'; cls += ' rcmi-fc-grid--title-size'; }
		if ( [ 400, 600, 700, 800 ].indexOf( d.titleWeight ) !== -1 ) { vars[ '--rcmi-fc-title-weight' ] = d.titleWeight; cls += ' rcmi-fc-grid--title-weight'; }
		if ( [ 'none', 'uppercase', 'capitalize', 'lowercase' ].indexOf( d.titleCase ) !== -1 ) { vars[ '--rcmi-fc-title-case' ] = d.titleCase; cls += ' rcmi-fc-grid--title-case'; }
		if ( hex( d.titleColor ) ) { vars[ '--rcmi-fc-title-color' ] = hex( d.titleColor ); cls += ' rcmi-fc-grid--title-color'; }
		if ( ( n = num( 'bodySize', 12, 28 ) ) !== null ) { vars[ '--rcmi-fc-body-size' ] = n + 'px'; }
		if ( ( n = num( 'leading', 1, 2.2 ) ) !== null ) { vars[ '--rcmi-fc-leading' ] = n; }
		if ( hex( d.marker ) ) { vars[ '--rcmi-fc-marker' ] = hex( d.marker ); }
		if ( ( n = num( 'itemGap', 0, 32 ) ) !== null ) { vars[ '--rcmi-fc-item-gap' ] = n + 'px'; }
		if ( hex( d.dividerColor ) ) { vars[ '--rcmi-fc-divider-color' ] = hex( d.dividerColor ); }
		if ( ( n = num( 'dividerWidth', 1, 8 ) ) !== null ) { vars[ '--rcmi-fc-divider-width' ] = n + 'px'; }
		if ( ( n = num( 'iconRadius', 0, 48 ) ) !== null ) { vars[ '--rcmi-fc-icon-radius' ] = n + 'px'; }
		if ( cls || Object.keys( vars ).length ) { cls += ' rcmi-fc-grid--designed'; }
		return { className: cls, style: vars };
	};

	var rcmiFeatureCardAttributes = {
		imageId:    { type: 'number', default: 0 },
		imageUrl:   { type: 'string', default: '' },
		imageAlt:   { type: 'string', default: '' },
		positionX:  { type: 'number', default: 50 },
		positionY:  { type: 'number', default: 50 },
		imageSide:  { type: 'string', default: 'left' },
		imageWidth: { type: 'number', default: 50 },
		eyebrow:    { type: 'string', default: '' },
		title:      { type: 'string', default: '' },
		text:       { type: 'string', default: '' },
		textList:   { type: 'string', default: '' },
		textListLines: { type: 'array', default: [] },
		textAlignLines: { type: 'array', default: [] },
		buttonText: { type: 'string', default: '' },
		ctaStyle:   { type: 'string', default: 'text' },
		url:        { type: 'string', default: '' },
		icon:       { type: 'string', default: '' },
		cardBg:     { type: 'string', default: '' },
		cardText:   { type: 'string', default: '' },
		accentColor: { type: 'string', default: '' },
		iconColor:  { type: 'string', default: '' },
		iconBg:     { type: 'string', default: '' }
	};

	var RcmiFeatureCardEdit = function ( props ) {
		var attrs = props.attributes, setAttributes = props.setAttributes;
		var ctx = props.context || {};
		var cardType = rcmiFcType( ctx[ 'rcmi/fcType' ] );
		var layout = ctx[ 'rcmi/fcLayout' ] || 'image-top';
		var effect = rcmiFcEffects.indexOf( ctx[ 'rcmi/fcEffect' ] ) !== -1 ? ctx[ 'rcmi/fcEffect' ] : 'lily';
		var heading = [ 'h2', 'h3', 'h4' ].indexOf( ctx[ 'rcmi/fcHeading' ] ) !== -1 ? ctx[ 'rcmi/fcHeading' ] : 'h3';
		var isHover = cardType === 'hover';
		var isIcon = cardType === 'icon';
		var isHalf = cardType === 'half';
		var showImage = ! isIcon && ( isHalf || isHover || layout !== 'text' );
		var iconName = ( attrs.icon || '' ).replace( /^dashicons-/, '' );
		var posX = attrs.positionX == null ? 50 : attrs.positionX;
		var posY = attrs.positionY == null ? 50 : attrs.positionY;
		var ctaStyle = isHalf || attrs.ctaStyle === 'button' ? 'button' : 'text';
		var ctaLabel = ( attrs.buttonText || '' ).replace( /<[^>]*>/g, '' ).trim();
		// CTA mode needs a URL and a non-empty label; a URL alone keeps the
		// legacy whole-card stretched link. The editor preview uses inert
		// spans only — real anchors exist in frontend markup — and the
		// title's DOM stays mounted whether or not a URL is set.
		var hasCta = !! attrs.url && ctaLabel !== '';
		var wholeCard = ! isHalf && !! attrs.url && ! hasCta;
		var classes = 'rcmi-fc' + ( isHover ? ' rcmi-fc--effect-' + effect : '' )
			+ ( isIcon ? ' rcmi-fc--icon' : '' )
			+ ( isHalf && attrs.imageSide === 'right' ? ' rcmi-fc--image-right' : '' )
			+ ( wholeCard ? ' rcmi-fc--linked' : '' )
			+ ( hasCta ? ' rcmi-fc--has-cta' : '' );
		// Per-card color overrides (hover cards keep the grid colors).
		var cardStyle = {};
		var imageWidth = Math.max( 20, Math.min( 70, Math.round( attrs.imageWidth == null ? 50 : attrs.imageWidth ) ) );
		if ( isHalf && imageWidth !== 50 ) {
			cardStyle[ '--rcmi-fc-image-width' ] = imageWidth + '%';
		}
		if ( ! isHover ) {
			if ( attrs.cardBg ) { cardStyle[ '--rcmi-fc-bg' ] = attrs.cardBg; }
			if ( attrs.cardText ) {
				cardStyle[ '--rcmi-fc-text' ] = attrs.cardText;
				// Per-card text color wins over a grid heading color too.
				if ( isIcon ) { cardStyle[ '--rcmi-fc-title-color' ] = attrs.cardText; }
			}
			if ( attrs.accentColor ) { cardStyle[ '--rcmi-fc-accent' ] = attrs.accentColor; }
		}
		if ( isIcon ) {
			if ( attrs.iconColor ) { cardStyle[ '--rcmi-fc-icon-color' ] = attrs.iconColor; }
			if ( attrs.iconBg ) { cardStyle[ '--rcmi-fc-icon-bg' ] = attrs.iconBg; }
		}
		var blockProps = useBlockProps( { className: classes, style: cardStyle } );

		var editorColors = useSelect( function ( select ) {
			var settings = select( 'core/block-editor' ).getSettings() || {};
			return ( settings.color && settings.color.palette ) || settings.colors || [];
		}, [] );
		var cardColors = editorColors && editorColors.length ? editorColors : UH_COLORS;
		var cardColorField = function ( label, key ) {
			return rcmiFcColorControl( label, attrs[ key ], function ( v ) {
				var u = {};
				u[ key ] = v;
				setAttributes( u );
			}, cardColors );
		};

		var onSelectImage = function ( media ) {
			setAttributes( { imageId: media.id, imageUrl: media.url, imageAlt: media.alt || attrs.imageAlt || '' } );
		};

		var titleText = el( RichText, {
			tagName: 'span',
			value: attrs.title,
			onChange: function ( v ) { setAttributes( { title: v } ); },
			placeholder: __( 'Card title…', 'rcmi-toolkit' ),
			allowedFormats: rcmiFcFormats
		} );
		var titleEl = el( heading, { className: 'rcmi-fc-title' }, titleText );
		var bareLink = ( wholeCard && ctaLabel === '' && ! ( attrs.title || '' ).replace( /<[^>]*>/g, '' ).trim() ) ? el( 'span', {
			className: 'rcmi-fc-link rcmi-fc-link--bare',
			'aria-hidden': 'true'
		} ) : null;
		var parts = rcmiFcParts( attrs );
		var cardClientId = props.clientId;
		var activePart = useSelect( function ( select ) {
			var start = select( 'core/block-editor' ).getSelectionStart();
			if ( start.clientId !== cardClientId ) { return -1; }
			var m = /^text-(\d+)$/.exec( start.attributeKey || '' );
			return m ? parseInt( m[ 1 ], 10 ) : -1;
		}, [ cardClientId ] );
		var focusText = function ( key, offset ) {
			wp.data.dispatch( 'core/block-editor' ).selectionChange( cardClientId, key, offset, offset );
		};
		// Splice parts, persist the packed attributes, then focus — stepping
		// back over plain groups that merge on re-derive so the caret lands in
		// the mounted field.
		var replace = function ( at, count, insert, focusIndex, offset ) {
			var updated = parts.slice();
			updated.splice.apply( updated, [ at, count ].concat( insert ) );
			setAttributes( rcmiFcPack( updated ) );
			if ( focusIndex >= 0 && focusIndex < updated.length ) {
				var fi = focusIndex;
				while ( fi > 0 && updated[ fi ] && ! updated[ fi ].type && updated[ fi - 1 ] && ! updated[ fi - 1 ].type && updated[ fi ].align === updated[ fi - 1 ].align ) {
					offset += wp.richText.create( { html: updated[ fi - 1 ].html } ).text.length + 1;
					fi--;
				}
				focusText( 'text-' + fi, offset );
			}
		};
		// Run a selection transform (list toggle, alignment) on the active
		// part using the current caret/selection offsets; a selection ending
		// in another field degrades to a caret.
		var applySelection = function ( transform, value ) {
			var part = parts[ activePart ];
			if ( ! part ) { return; }
			var store = wp.data.select( 'core/block-editor' );
			var start = store.getSelectionStart(), end = store.getSelectionEnd();
			var a = start.offset, b = end.offset;
			if ( typeof a !== 'number' ) { a = 0; b = 0; }
			else if ( end.clientId !== cardClientId || end.attributeKey !== start.attributeKey || typeof b !== 'number' ) { b = a; }
			var out = transform( part, value, a, b );
			replace( activePart, 1, out.parts, activePart + out.index, out.offset || 0 );
		};
		// Merge two adjacent parts at a boundary (Backspace/Delete), keeping
		// the first part's list type and alignment; Backspace at the start of
		// the first list item unlists it instead.
		var mergeParts = function ( item, forward ) {
			if ( ! forward && item.idx === 0 && item.part.type ) {
				replace( item.idx, 1, [ { type: '', html: item.part.html, align: item.part.align } ], item.idx, 0 );
				return;
			}
			var at = forward ? item.idx : item.idx - 1;
			var first = parts[ at ], other = parts[ at + 1 ];
			if ( ! first || ! other ) { return; }
			var offset = wp.richText.create( { html: first.html } ).text.length;
			replace( at, 2, [ { type: first.type, html: first.html + other.html, align: first.align } ], at, offset );
		};
		var listButton = function ( type, icon, label ) {
			return el( ToolbarButton, {
				icon: icon,
				label: label,
				isPressed: activePart >= 0 && !! parts[ activePart ] && parts[ activePart ].type === type,
				onClick: function () { applySelection( rcmiFcListSelection, type ); }
			} );
		};
		var alignSelection = function ( value ) { applySelection( rcmiFcAlignSelection, value ); };
		var listTools = parts[ activePart ] ? el( BlockControls, { group: 'inline' },
			el( ToolbarGroup, null,
				listButton( 'ul', 'editor-ul', __( 'Bulleted list', 'rcmi-toolkit' ) ),
				listButton( 'ol', 'editor-ol', __( 'Numbered list', 'rcmi-toolkit' ) )
			),
			el( AlignmentControl, {
				value: parts[ activePart ].align || undefined,
				onChange: alignSelection
			} )
		) : null;

		// Group consecutive same-type parts into semantic lists; plain runs
		// are a single part already merged by rcmiFcParts.
		var groups = [];
		parts.forEach( function ( part, idx ) {
			var g = groups[ groups.length - 1 ];
			if ( part.type && g && g.type === part.type ) { g.items.push( { idx: idx, part: part } ); }
			else { groups.push( { type: part.type, items: [ { idx: idx, part: part } ] } ); }
		} );
		var textEl = el( 'div', { className: 'rcmi-fc-text rcmi-fc-copy' },
			groups.map( function ( g, gi ) {
				if ( ! g.type ) {
					var p = g.items[ 0 ];
					return el( RichText, {
						key: 't' + p.idx,
						identifier: 'text-' + p.idx,
						tagName: 'p',
						value: p.part.html,
						allowedFormats: rcmiFcFormats,
						style: p.part.align ? { textAlign: p.part.align } : undefined,
						placeholder: __( 'Card text…', 'rcmi-toolkit' ),
						onChange: function ( v ) { replace( p.idx, 1, [ { type: '', html: v, align: p.part.align } ] ); },
						onMerge: function ( forward ) { mergeParts( p, forward ); }
					} );
				}
				return el( g.type, { key: 'l' + gi }, g.items.map( function ( it ) {
					return el( RichText, {
						key: 't' + it.idx,
						identifier: 'text-' + it.idx,
						tagName: 'li',
						value: it.part.html,
						allowedFormats: rcmiFcFormats,
						style: it.part.align
							? it.part.align === 'left'
								? { textAlign: 'left' }
								: { textAlign: it.part.align, listStylePosition: 'inside' }
							: undefined,
						placeholder: __( 'List item…', 'rcmi-toolkit' ),
						onChange: function ( v ) {
							var lines = /<br\s*\/?>/i.test( v ) ? rcmiFcLines( v ) : [ v ];
							var ins = lines.map( function ( line ) { return { type: it.part.type, align: it.part.align, html: line }; } );
							replace( it.idx, 1, ins, lines.length > 1 ? it.idx + lines.length - 1 : -1, 0 );
						},
						onKeyDown: function ( event ) {
							if ( event.key !== 'Enter' || event.isComposing ) { return; }
							var store = wp.data.select( 'core/block-editor' );
							var start = store.getSelectionStart().offset, end = store.getSelectionEnd().offset;
							if ( typeof start !== 'number' || typeof end !== 'number' ) { return; }
							event.preventDefault();
							if ( '' === it.part.html.replace( /<[^>]*>/g, '' ).trim() ) {
								// Enter on an empty item leaves the list.
								replace( it.idx, 1, [ { type: '', html: '', align: it.part.align } ], it.idx, 0 );
								return;
							}
							var rich = wp.richText.create( { html: it.part.html } );
							rich.start = Math.min( start, end );
							rich.end = Math.max( start, end );
							var sp = wp.richText.split( rich, rich.start, rich.end );
							replace( it.idx, 1, [
								{ type: it.part.type, align: it.part.align, html: wp.richText.toHTMLString( { value: sp[ 0 ] } ) },
								{ type: it.part.type, align: it.part.align, html: wp.richText.toHTMLString( { value: sp[ 1 ] } ) }
							], it.idx + 1, 0 );
						},
						onMerge: function ( forward ) { mergeParts( it, forward ); }
					} );
				} ) );
			} )
		);

		var imageButton = el( MediaUploadCheck, null,
			el( MediaUpload, {
				onSelect: onSelectImage,
				allowedTypes: [ 'image' ],
				value: attrs.imageId,
				render: function ( obj ) {
					return el( 'button', {
						type: 'button',
						className: 'rcmi-fc-img-btn',
						onClick: obj.open,
						title: attrs.imageUrl ? __( 'Replace image', 'rcmi-toolkit' ) : __( 'Add image', 'rcmi-toolkit' )
					},
						attrs.imageUrl
							? el( 'img', {
								className: 'rcmi-fc-img',
								src: attrs.imageUrl,
								alt: attrs.imageAlt || '',
								style: ( posX === 50 && posY === 50 ) ? undefined : { objectPosition: posX + '% ' + posY + '%' }
							} )
							: el( 'span', { className: 'rcmi-fc-img-hint' }, __( 'Add image', 'rcmi-toolkit' ) )
					);
				}
			} )
		);

		var inspector = el( InspectorControls, null,
			el( PanelBody, { title: __( 'Link', 'rcmi-toolkit' ), initialOpen: true },
				// Plain URL field — avoids the suggestion-popover layout
				// changes URLInput makes while typing.
				el( TextControl, {
					label: __( 'Card URL', 'rcmi-toolkit' ),
					type: 'text',
					value: attrs.url,
					onChange: function ( v ) { setAttributes( { url: v } ); },
					placeholder: 'https://example.edu/page',
					help: __( 'Accepts absolute (https://…) or site-relative (/path/) links.', 'rcmi-toolkit' )
				} ),
				el( TextControl, {
					label: __( 'Link / button text', 'rcmi-toolkit' ),
					// Plain-text mirror of buttonText so the sidebar never
					// shows raw <strong>/<em> markup; bold/italic can still
					// be applied by editing the label on the card itself.
					value: rcmiFcPlainLabel( attrs.buttonText ),
					onChange: function ( v ) { setAttributes( { buttonText: v } ); },
					placeholder: __( 'Read more', 'rcmi-toolkit' ),
					help: isHalf
						? __( 'Enter a URL and button text to show one button.', 'rcmi-toolkit' )
						: __( 'With a URL this label becomes the card\'s only link; leave it empty to make the whole card clickable. Bold/italic can be applied inline on the card.', 'rcmi-toolkit' )
				} ),
				isHalf ? null : el( SelectControl, {
					label: __( 'CTA style', 'rcmi-toolkit' ),
					value: ctaStyle,
					options: [
						{ label: __( 'Text link', 'rcmi-toolkit' ), value: 'text' },
						{ label: __( 'Button', 'rcmi-toolkit' ), value: 'button' }
					],
					onChange: function ( v ) { setAttributes( { ctaStyle: v === 'button' ? 'button' : 'text' } ); }
				} )
			),
			isIcon ? el( PanelBody, { title: __( 'Icon', 'rcmi-toolkit' ), initialOpen: true },
				el( 'div', { className: 'rcmi-fc-iconpicker__current' },
					iconName
						? el( Fragment, null,
							el( 'span', { className: 'dashicons dashicons-' + iconName, 'aria-hidden': 'true' } ),
							el( 'span', null, rcmiFcIconLabel( iconName ) )
						)
						: el( 'span', null, __( 'No icon selected', 'rcmi-toolkit' ) ),
					iconName ? el( Button, {
						variant: 'link',
						isDestructive: true,
						onClick: function () { setAttributes( { icon: '' } ); }
					}, __( 'Remove', 'rcmi-toolkit' ) ) : null
				),
				el( RcmiFcIconPicker, {
					value: iconName,
					onChange: function ( v ) { setAttributes( { icon: v } ); }
				} )
			) : null,
			! isHover ? el( PanelBody, { title: __( 'Card colors', 'rcmi-toolkit' ), initialOpen: isIcon },
				el( 'p', { className: 'components-base-control__help' },
					__( 'Overrides the grid colors for this card only. Clear a color to use the grid setting.', 'rcmi-toolkit' )
				),
				isIcon ? cardColorField( __( 'Icon color', 'rcmi-toolkit' ), 'iconColor' ) : null,
				isIcon ? cardColorField( __( 'Icon background', 'rcmi-toolkit' ), 'iconBg' ) : null,
				cardColorField( __( 'Card background', 'rcmi-toolkit' ), 'cardBg' ),
				cardColorField( __( 'Card text', 'rcmi-toolkit' ), 'cardText' ),
				cardColorField( __( 'Accent (eyebrow & link)', 'rcmi-toolkit' ), 'accentColor' )
			) : null,
			showImage ? el( PanelBody, { title: __( 'Image', 'rcmi-toolkit' ), initialOpen: isHalf },
				isHalf ? el( SelectControl, {
					label: __( 'Image side', 'rcmi-toolkit' ),
					value: attrs.imageSide === 'right' ? 'right' : 'left',
					options: [
						{ label: __( 'Left', 'rcmi-toolkit' ), value: 'left' },
						{ label: __( 'Right', 'rcmi-toolkit' ), value: 'right' }
					],
					onChange: function ( v ) { setAttributes( { imageSide: v } ); }
				} ) : null,
				isHalf ? el( RangeControl, {
					label: __( 'Image width (%)', 'rcmi-toolkit' ),
					value: imageWidth,
					min: 20,
					max: 70,
					step: 1,
					allowReset: true,
					resetFallbackValue: 50,
					help: __( 'The text panel fills the remaining width. On mobile the image stacks above the text.', 'rcmi-toolkit' ),
					onChange: function ( v ) { setAttributes( { imageWidth: v == null ? 50 : v } ); }
				} ) : null,
				el( MediaUploadCheck, null,
					el( MediaUpload, {
						onSelect: onSelectImage,
						allowedTypes: [ 'image' ],
						value: attrs.imageId,
						render: function ( obj ) {
							return el( Button, { variant: 'secondary', onClick: obj.open },
								attrs.imageUrl ? __( 'Replace image', 'rcmi-toolkit' ) : __( 'Select image', 'rcmi-toolkit' )
							);
						}
					} )
				),
				attrs.imageUrl ? el( FocalPointPicker, {
					label: __( 'Focal point', 'rcmi-toolkit' ),
					url: attrs.imageUrl,
					value: { x: posX / 100, y: posY / 100 },
					onChange: function ( f ) {
						setAttributes( {
							positionX: rcmiDirFocalToPct( f.x ),
							positionY: rcmiDirFocalToPct( f.y )
						} );
					}
				} ) : null,
				attrs.imageUrl ? el( TextControl, {
					label: __( 'Image alt text', 'rcmi-toolkit' ),
					value: attrs.imageAlt,
					onChange: function ( v ) { setAttributes( { imageAlt: v } ); }
				} ) : null,
				attrs.imageUrl ? el( Button, {
					variant: 'secondary',
					isDestructive: true,
					onClick: function () { setAttributes( { imageId: 0, imageUrl: '', imageAlt: '' } ); }
				}, __( 'Remove image', 'rcmi-toolkit' ) ) : null
			) : null
		);

		// Non-navigating preview of the CTA (the real anchor is frontend-only).
		// Mounted whenever a URL is set so typing the label inline never
		// unmounts the field; half-page cards always mount it (a URL + label
		// is the card's only link mode).
		var ctaEl = ( isHalf || attrs.url ) ? el( 'span', {
				className: 'rcmi-fc-cta' + ( ctaStyle === 'button' ? ' rcmi-fc-cta--button' : '' )
			},
				el( RichText, {
					tagName: 'span',
					value: attrs.buttonText,
					onChange: function ( v ) { setAttributes( { buttonText: v } ); },
					placeholder: __( 'Link / button text…', 'rcmi-toolkit' ),
					allowedFormats: rcmiFcFormats
				} ),
				ctaStyle === 'button' ? null : el( 'span', { 'aria-hidden': 'true' }, ' →' )
			) : null;

		if ( isHover ) {
			return el( Fragment, null,
				inspector,
				listTools,
				el( 'figure', blockProps,
					bareLink,
					imageButton,
					el( 'figcaption', null,
						el( 'div', { className: 'rcmi-fc-cap' }, titleEl, textEl ),
						ctaEl
					)
				)
			);
		}

		// Icon cards: clicking the icon opens the same picker in a popover.
		var iconEl = isIcon ? el( wp.components.Dropdown, {
			className: 'rcmi-fc-icon-dropdown',
			contentClassName: 'rcmi-fc-iconpicker-popover',
			popoverProps: { placement: 'bottom-start' },
			renderToggle: function ( t ) {
				return el( 'button', {
					type: 'button',
					className: 'rcmi-fc-icon' + ( iconName ? '' : ' rcmi-fc-icon--empty' ),
					onClick: t.onToggle,
					'aria-expanded': t.isOpen,
					title: iconName ? __( 'Change icon', 'rcmi-toolkit' ) : __( 'Choose icon', 'rcmi-toolkit' )
				}, el( 'span', { className: 'dashicons dashicons-' + ( iconName || 'plus-alt2' ), 'aria-hidden': 'true' } ) );
			},
			renderContent: function ( c ) {
				return el( RcmiFcIconPicker, {
					value: iconName,
					onChange: function ( v ) { setAttributes( { icon: v } ); c.onClose(); }
				} );
			}
		} ) : null;

		return el( Fragment, null,
			inspector,
			listTools,
			el( 'article', blockProps,
				bareLink,
				iconEl,
				showImage ? el( 'div', { className: 'rcmi-fc-media' }, imageButton ) : null,
				el( 'div', { className: 'rcmi-fc-body' },
					el( RichText, {
						tagName: 'p',
						className: 'rcmi-fc-eyebrow',
						value: attrs.eyebrow,
						onChange: function ( v ) { setAttributes( { eyebrow: v } ); },
						placeholder: __( 'Eyebrow…', 'rcmi-toolkit' ),
						allowedFormats: rcmiFcFormats
					} ),
					titleEl,
					textEl,
					ctaEl
				)
			)
		);
	};

	// Measures the visible half-page card's copy-panel height (border-box,
	// padding included) and the card's rendered height for the Card height
	// control's dynamic minimum. Returns null on mobile or with no card,
	// where height is always automatic.
	var useHalfCardSize = function ( gridRef, enabled ) {
		var size = useState( null );
		useEffect( function () {
			var grid = gridRef.current;
			if ( ! enabled || ! grid ) {
				size[ 1 ]( null );
				return;
			}
			var win = grid.ownerDocument.defaultView;
			var mobile = win.matchMedia( '(max-width: 700px)' );
			var measure = function () {
				var body = Array.prototype.find.call( grid.querySelectorAll( '.rcmi-fc-body' ), function ( node ) {
					return node.offsetWidth > 0;
				} );
				if ( ! body || mobile.matches ) {
					size[ 1 ]( null );
					return;
				}
				// Computed CSS pixels aren't scaled by Gutenberg's zoom transform.
				var min = Math.ceil( parseFloat( win.getComputedStyle( body ).height ) );
				var height = body.parentElement.offsetHeight;
				size[ 1 ]( function ( old ) {
					return old && old.min === min && old.height === height ? old : { min: min, height: height };
				} );
			};
			var resize = new win.ResizeObserver( measure );
			var observe = function () {
				resize.disconnect();
				grid.querySelectorAll( '.rcmi-fc, .rcmi-fc-body' ).forEach( function ( node ) {
					resize.observe( node, { box: 'border-box' } );
				} );
				measure();
			};
			var changes = new win.MutationObserver( function ( records ) {
				if ( records.some( function ( record ) { return ! record.target.closest( '.rcmi-fc-body' ); } ) ) {
					observe();
				}
			} );
			changes.observe( grid, { childList: true, subtree: true } );
			mobile.addEventListener( 'change', measure );
			observe();
			return function () {
				resize.disconnect();
				changes.disconnect();
				mobile.removeEventListener( 'change', measure );
			};
		}, [ enabled, gridRef ] );
		return size[ 0 ];
	};

	var RcmiFeatureCardsEdit = function ( props ) {
		var attrs = props.attributes, setAttributes = props.setAttributes;
		var cols = [ 1, 2, 3, 4 ].indexOf( attrs.columns ) !== -1 ? attrs.columns : 3;
		var clientId = props.clientId;
		var cardType = rcmiFcType( attrs.cardType );
		var isHover = cardType === 'hover';
		var isIcon = cardType === 'icon';
		var isHalf = cardType === 'half';
		var layout = attrs.layout || 'image-top';
		// Half-page cards are always a single full-width split row; columns,
		// ratio, overlay colors and the card width cap don't apply.
		if ( isHalf ) {
			cols = 1;
			layout = 'half';
		}
		var showRatio = ! isHalf && ! isIcon && ( isHover || ( layout !== 'text' && layout !== 'horizontal' ) );
		var showOverlay = ! isHalf && ! isIcon && ( isHover || layout === 'overlay' );
		var iconStyle = [ 'plain', 'circle', 'square' ].indexOf( attrs.iconStyle ) !== -1 ? attrs.iconStyle : 'circle';
		var iconSize = [ 'sm', 'md', 'lg' ].indexOf( attrs.iconSize ) !== -1 ? attrs.iconSize : 'md';
		var iconAlign = [ 'left', 'center', 'right' ].indexOf( attrs.iconAlign ) !== -1 ? attrs.iconAlign : 'center';
		var textAlign = [ 'left', 'center', 'right' ].indexOf( attrs.textAlign ) !== -1 ? attrs.textAlign : 'center';
		var iconHover = [ 'zoom', 'tilt', 'spin', 'fill', 'lift' ].indexOf( attrs.iconHover ) !== -1 ? attrs.iconHover : 'none';
		var cardRadius = Math.max( 0, Math.min( 40, parseInt( attrs.cardRadius, 10 ) || 0 ) );
		var halfHeight = Math.max( 0, Math.min( 2000, parseInt( attrs.halfHeight, 10 ) || 0 ) );
		var gridRef = useRef( null );
		var halfSize = useHalfCardSize( gridRef, isHalf );
		var minHeight = halfSize ? halfSize.min : 0;

		var editorColors = useSelect( function ( select ) {
			var settings = select( 'core/block-editor' ).getSettings() || {};
			return ( settings.color && settings.color.palette ) || settings.colors || [];
		}, [] );
		var fcColors = editorColors && editorColors.length ? editorColors : UH_COLORS;

		var fcColorField = function ( label, attrKey ) {
			return el( BaseControl, { label: label, className: 'rcmi-color-field' },
				el( ColorPalette, {
					colors: fcColors,
					value: attrs[ attrKey ] || '',
					clearable: true,
					onChange: function ( v ) {
						var u = {};
						u[ attrKey ] = v || '';
						setAttributes( u );
					}
				} )
			);
		};

		var cardCount = useSelect( function ( select ) {
			var block = select( 'core/block-editor' ).getBlock( clientId );
			return block && block.innerBlocks ? block.innerBlocks.length : 0;
		}, [ clientId ] );

		var addCard = function () {
			wp.data.dispatch( 'core/block-editor' ).insertBlock(
				wp.blocks.createBlock( 'rcmi/feature-card' ), cardCount, clientId
			);
		};

		var cardLayout = isHalf ? null : rcmiCardLayout( attrs, cols );
		// Icon-card design system: iconDesign holds only user-set keys; the
		// selected preset name is derived (never stored) so any deviation
		// reads "Custom".
		var d = attrs.iconDesign || {};
		var setDesign = function ( key, v ) {
			var next = Object.assign( {}, d );
			if ( v == null || v === '' || v === false ) { delete next[ key ]; }
			else { next[ key ] = v; }
			setAttributes( { iconDesign: next } );
		};
		var matchedPreset = isIcon ? ( function () {
			var found = Object.keys( rcmiFcPresets ).filter( function ( name ) {
				var p = rcmiFcPresets[ name ];
				return rcmiFcDesignEq( d, p.iconDesign ) && rcmiFcPresetKeys.every( function ( k ) {
					return attrs[ k ] === undefined ? p[ k ] === '' || p[ k ] === 0 || p[ k ] === undefined : attrs[ k ] === p[ k ];
				} );
			} );
			return found.length ? found[ 0 ] : 'custom';
		} )() : 'custom';
		var design = isIcon ? rcmiFcDesign( d ) : { className: '', style: {} };
		var fcStyle = {
			'--rcmi-fc-bg': attrs.cardBg || undefined,
			'--rcmi-fc-text': attrs.cardText || undefined,
			'--rcmi-fc-accent': attrs.accentColor || undefined,
			'--rcmi-fc-overlay': attrs.overlayColor || undefined,
			'--rcmi-fc-overlay-opacity': ( attrs.overlayOpacity == null ? 50 : attrs.overlayOpacity ) / 100,
			'--rcmi-fc-icon-color': attrs.iconColor || undefined,
			'--rcmi-fc-icon-bg': attrs.iconBg || undefined,
			'--rcmi-fc-radius': cardRadius ? cardRadius + 'px' : undefined,
			'--rcmi-fc-half-height': isHalf && halfHeight ? halfHeight + 'px' : undefined
		};
		if ( cardLayout ) {
			for ( var ck2 in cardLayout.style ) { fcStyle[ ck2 ] = cardLayout.style[ ck2 ]; }
		}
		for ( var dk in design.style ) { fcStyle[ dk ] = design.style[ dk ]; }
		var blockProps = useBlockProps( {
			ref: gridRef,
			className: 'rcmi-fc-grid rcmi-fc-grid--cols-' + cols
				+ ' rcmi-fc-grid--' + cardType
				+ ' rcmi-fc-grid--layout-' + ( isIcon ? 'text' : layout )
				+ ' rcmi-fc-grid--ratio-' + ( attrs.imageRatio || '4-3' )
				+ ( isIcon ? ' rcmi-fc-grid--icon-' + iconStyle + ' rcmi-fc-grid--icon-size-' + iconSize + ' rcmi-fc-grid--icon-align-' + iconAlign + ' rcmi-fc-grid--text-align-' + textAlign
					+ ( iconHover !== 'none' ? ' rcmi-fc-grid--icon-hover-' + iconHover : '' ) : '' )
				+ ( cardRadius ? ' rcmi-fc-grid--rounded' : '' )
				+ ( cardLayout ? cardLayout.className : '' )
				+ design.className,
			style: fcStyle
		} );

		// Half page previews one card per grid, so a fresh block inserts a
		// single placeholder card.
		var templateCard = [ 'rcmi/feature-card', { title: 'Card title', text: 'Short supporting text for this card.' } ];
		// Switching to Half page after insertion collapses Gutenberg's three
		// placeholder cards to the first — only when the extra cards are still
		// pristine defaults, so authored content is never dropped.
		var changeType = function ( v ) {
			if ( v === 'half' && ! isHalf ) {
				var cards = wp.data.select( 'core/block-editor' ).getBlocks( clientId );
				var defaults = wp.blocks.createBlock( templateCard[ 0 ], templateCard[ 1 ] ).attributes;
				var untouched = function ( card ) {
					return card.name === templateCard[ 0 ] && ! card.innerBlocks.length && Object.keys( Object.assign( {}, defaults, card.attributes ) ).every( function ( key ) { return card.attributes[ key ] === defaults[ key ]; } );
				};
				if ( cards.length === 3 && untouched( cards[ 1 ] ) && untouched( cards[ 2 ] ) ) {
					wp.data.dispatch( 'core/block-editor' ).replaceInnerBlocks( clientId, cards.slice( 0, 1 ), false );
				}
			}
			setAttributes( { cardType: rcmiFcType( v ) } );
		};

		return el( Fragment, null,
			isHalf ? null : el( BlockControls, null,
				el( ToolbarGroup, null,
					el( ToolbarButton, {
						icon: 'plus',
						label: __( 'Add card', 'rcmi-toolkit' ),
						onClick: addCard
					} )
				)
			),
			el( InspectorControls, null,
				el( PanelBody, { title: __( 'Layout', 'rcmi-toolkit' ), initialOpen: true },
					el( SelectControl, {
						label: __( 'Card type', 'rcmi-toolkit' ),
						value: cardType,
						options: [
							{ label: __( 'Content', 'rcmi-toolkit' ), value: 'content' },
							{ label: __( 'Hover reveal', 'rcmi-toolkit' ), value: 'hover' },
							{ label: __( 'Icon', 'rcmi-toolkit' ), value: 'icon' },
							{ label: __( 'Half page', 'rcmi-toolkit' ), value: 'half' }
						],
						help: isHalf
							? __( 'Use the Full width toolbar option for an edge-to-edge band; select a card to set its image side.', 'rcmi-toolkit' )
								+ ( cardCount > 1 ? ' ' + __( 'One card is previewed at a time. Select another card in List View to edit it. All saved cards appear on the page.', 'rcmi-toolkit' ) : '' )
							: ( isIcon ? __( 'Choose each card\'s icon by clicking it on the card, or in the card\'s Icon panel.', 'rcmi-toolkit' ) : undefined ),
						onChange: changeType
					} ),
					isIcon ? el( SelectControl, {
						label: __( 'Card design', 'rcmi-toolkit' ),
						value: matchedPreset,
						options: [
							{ label: __( 'Default', 'rcmi-toolkit' ), value: 'default' },
							{ label: __( 'Academic', 'rcmi-toolkit' ), value: 'academic' },
							{ label: __( 'Modern', 'rcmi-toolkit' ), value: 'modern' },
							{ label: __( 'Minimal', 'rcmi-toolkit' ), value: 'minimal' },
							{ label: __( 'UH Red', 'rcmi-toolkit' ), value: 'red' },
							{ label: __( 'Custom', 'rcmi-toolkit' ), value: 'custom', disabled: true }
						],
						help: __( 'Presets replace grid styling, not card content or individual overrides. Adjust any setting to customize.', 'rcmi-toolkit' ),
						onChange: function ( v ) { if ( rcmiFcPresets[ v ] ) { setAttributes( rcmiFcPresets[ v ] ); } }
					} ) : null,
					isHalf ? el( Fragment, null,
						halfSize && minHeight < 2000 ? el( RangeControl, {
							label: __( 'Card height (px)', 'rcmi-toolkit' ),
							value: Math.max( minHeight, halfHeight || Math.min( 2000, halfSize.height ) ),
							min: minHeight,
							max: 2000,
							step: 1,
							help: ( halfHeight ? '' : __( 'Automatic. ', 'rcmi-toolkit' ) ) + __( 'Minimum for this preview:', 'rcmi-toolkit' ) + ' ' + minHeight + 'px.',
							onChange: function ( v ) { if ( v != null ) { setAttributes( { halfHeight: Math.max( minHeight, Math.min( 2000, Math.round( v ) ) ) } ); } }
						} ) : el( 'p', null, halfSize ? __( 'Content fills the maximum card height. The card grows automatically.', 'rcmi-toolkit' ) : __( 'Height is automatic on mobile. Use a desktop preview to adjust it.', 'rcmi-toolkit' ) ),
						halfHeight ? el( Button, {
							variant: 'secondary',
							onClick: function () { setAttributes( { halfHeight: 0 } ); }
						}, __( 'Reset to automatic height', 'rcmi-toolkit' ) ) : null
					) : null,
					! isHalf ? el( SelectControl, {
						label: __( 'Columns', 'rcmi-toolkit' ),
						value: cols,
						options: [
							{ label: '1', value: 1 },
							{ label: '2', value: 2 },
							{ label: '3', value: 3 },
							{ label: '4', value: 4 }
						],
						onChange: function ( v ) { setAttributes( { columns: parseInt( v, 10 ) || 3 } ); }
					} ) : null,
					! isHalf ? rcmiCardLayoutControls( attrs, setAttributes ) : null,
					! isHover && ! isIcon && ! isHalf ? el( SelectControl, {
						label: __( 'Layout', 'rcmi-toolkit' ),
						value: layout,
						options: [
							{ label: __( 'Image top', 'rcmi-toolkit' ), value: 'image-top' },
							{ label: __( 'Image overlay', 'rcmi-toolkit' ), value: 'overlay' },
							{ label: __( 'Horizontal', 'rcmi-toolkit' ), value: 'horizontal' },
							{ label: __( 'Text only', 'rcmi-toolkit' ), value: 'text' }
						],
						onChange: function ( v ) { setAttributes( { layout: v } ); }
					} ) : null,
					isHover ? el( SelectControl, {
						label: __( 'Hover effect', 'rcmi-toolkit' ),
						value: attrs.effect,
						options: rcmiFcEffects.map( function ( name ) {
							return { label: name.charAt( 0 ).toUpperCase() + name.slice( 1 ), value: name };
						} ),
						onChange: function ( v ) { setAttributes( { effect: v } ); }
					} ) : null,
					showRatio ? el( SelectControl, {
						label: __( 'Image ratio', 'rcmi-toolkit' ),
						value: attrs.imageRatio,
						options: [
							{ label: '16:9', value: '16-9' },
							{ label: '4:3', value: '4-3' },
							{ label: '1:1', value: '1-1' },
							{ label: '3:4', value: '3-4' }
						],
						onChange: function ( v ) { setAttributes( { imageRatio: v } ); }
					} ) : null,
					el( RangeControl, {
						label: __( 'Corner radius (px)', 'rcmi-toolkit' ),
						value: cardRadius,
						onChange: function ( v ) { setAttributes( { cardRadius: Math.max( 0, Math.min( 40, parseInt( v, 10 ) || 0 ) ) } ); },
						min: 0,
						max: 40,
						step: 2,
						allowReset: true,
						resetFallbackValue: 0,
						help: __( 'Rounds the corners of every card in this grid. 0 = square.', 'rcmi-toolkit' )
					} ),
					el( SelectControl, {
						label: __( 'Heading level', 'rcmi-toolkit' ),
						value: attrs.headingLevel,
						options: [
							{ label: 'H2', value: 'h2' },
							{ label: 'H3', value: 'h3' },
							{ label: 'H4', value: 'h4' }
						],
						onChange: function ( v ) { setAttributes( { headingLevel: v } ); }
					} ),
					el( ToggleControl, {
						label: __( 'Open card links in a new tab', 'rcmi-toolkit' ),
						checked: attrs.linkNewTab,
						onChange: function ( v ) { setAttributes( { linkNewTab: v } ); }
					} )
				),
				isIcon ? el( PanelBody, { title: __( 'Icon Settings', 'rcmi-toolkit' ), initialOpen: false },
					el( SelectControl, {
						label: __( 'Icon style', 'rcmi-toolkit' ),
						value: iconStyle,
						options: [
							{ label: __( 'Circle', 'rcmi-toolkit' ), value: 'circle' },
							{ label: __( 'Rounded square', 'rcmi-toolkit' ), value: 'square' },
							{ label: __( 'Plain (no background)', 'rcmi-toolkit' ), value: 'plain' }
						],
						onChange: function ( v ) { setAttributes( { iconStyle: v } ); }
					} ),
					el( SelectControl, {
						label: __( 'Icon size', 'rcmi-toolkit' ),
						value: iconSize,
						options: [
							{ label: __( 'Small', 'rcmi-toolkit' ), value: 'sm' },
							{ label: __( 'Medium', 'rcmi-toolkit' ), value: 'md' },
							{ label: __( 'Large', 'rcmi-toolkit' ), value: 'lg' }
						],
						onChange: function ( v ) { setAttributes( { iconSize: v } ); }
					} ),
					el( SelectControl, {
						label: __( 'Icon alignment', 'rcmi-toolkit' ),
						value: iconAlign,
						options: [
							{ label: __( 'Left', 'rcmi-toolkit' ), value: 'left' },
							{ label: __( 'Center', 'rcmi-toolkit' ), value: 'center' },
							{ label: __( 'Right', 'rcmi-toolkit' ), value: 'right' }
						],
						onChange: function ( v ) { setAttributes( { iconAlign: v } ); }
					} ),
					el( SelectControl, {
						label: __( 'Hover effect', 'rcmi-toolkit' ),
						value: iconHover,
						options: [
							{ label: __( 'None', 'rcmi-toolkit' ), value: 'none' },
							{ label: __( 'Zoom icon', 'rcmi-toolkit' ), value: 'zoom' },
							{ label: __( 'Tilt icon', 'rcmi-toolkit' ), value: 'tilt' },
							{ label: __( 'Spin icon', 'rcmi-toolkit' ), value: 'spin' },
							{ label: __( 'Fill icon background', 'rcmi-toolkit' ), value: 'fill' },
							{ label: __( 'Lift card', 'rcmi-toolkit' ), value: 'lift' }
						],
						help: __( 'Plays when a visitor hovers over or tabs into a card. Motion is skipped for visitors who prefer reduced motion.', 'rcmi-toolkit' ),
						onChange: function ( v ) { setAttributes( { iconHover: v } ); }
					} ),
					el( SelectControl, {
						label: __( 'Text alignment', 'rcmi-toolkit' ),
						value: textAlign,
						options: [
							{ label: __( 'Left', 'rcmi-toolkit' ), value: 'left' },
							{ label: __( 'Center', 'rcmi-toolkit' ), value: 'center' },
							{ label: __( 'Right', 'rcmi-toolkit' ), value: 'right' }
						],
						onChange: function ( v ) { setAttributes( { textAlign: v } ); }
					} ),
					iconStyle === 'square' ? el( RangeControl, {
						label: __( 'Icon corner radius (px)', 'rcmi-toolkit' ),
						value: d.iconRadius === undefined ? 12 : d.iconRadius,
						min: 0,
						max: 48,
						step: 1,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'iconRadius', v ); }
					} ) : null
				) : null,
				isIcon ? el( PanelBody, { title: __( 'Card Appearance', 'rcmi-toolkit' ), initialOpen: false },
					el( SelectControl, {
						label: __( 'Card edge', 'rcmi-toolkit' ),
						value: d.edge || '',
						options: [
							{ label: __( 'Theme', 'rcmi-toolkit' ), value: '' },
							{ label: __( 'None', 'rcmi-toolkit' ), value: 'none' },
							{ label: __( 'All sides', 'rcmi-toolkit' ), value: 'all' },
							{ label: __( 'Top', 'rcmi-toolkit' ), value: 'top' },
							{ label: __( 'Bottom', 'rcmi-toolkit' ), value: 'bottom' },
							{ label: __( 'Left', 'rcmi-toolkit' ), value: 'left' },
							{ label: __( 'Right', 'rcmi-toolkit' ), value: 'right' }
						],
						help: __( 'A directional edge keeps the subtle card border and restyles that side.', 'rcmi-toolkit' ),
						onChange: function ( v ) { setDesign( 'edge', v ); }
					} ),
					d.edge && d.edge !== 'none' ? el( RangeControl, {
						label: __( 'Edge thickness (px)', 'rcmi-toolkit' ),
						value: d.border === undefined ? 3 : d.border,
						min: 1,
						max: 12,
						step: 1,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'border', v ); }
					} ) : null,
					d.edge && d.edge !== 'none' ? rcmiFcColorControl( __( 'Edge color', 'rcmi-toolkit' ), d.borderColor, function ( v ) { setDesign( 'borderColor', v ); }, fcColors ) : null,
					el( SelectControl, {
						label: __( 'Card shadow', 'rcmi-toolkit' ),
						value: d.shadow || '',
						options: [
							{ label: __( 'Theme', 'rcmi-toolkit' ), value: '' },
							{ label: __( 'None', 'rcmi-toolkit' ), value: 'none' },
							{ label: __( 'Subtle', 'rcmi-toolkit' ), value: 'subtle' },
							{ label: __( 'Medium', 'rcmi-toolkit' ), value: 'medium' },
							{ label: __( 'Strong', 'rcmi-toolkit' ), value: 'strong' }
						],
						onChange: function ( v ) { setDesign( 'shadow', v ); }
					} ),
					el( RangeControl, {
						label: __( 'Card padding (px)', 'rcmi-toolkit' ),
						value: d.padding === undefined ? 32 : d.padding,
						min: 0,
						max: 72,
						step: 1,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'padding', v ); }
					} ),
					( cols === 3 || cols === 4 ) ? el( ToggleControl, {
						label: __( 'Switch to two columns at 1050px', 'rcmi-toolkit' ),
						help: __( 'Keeps icon cards roomy on medium screens instead of squeezing to three across.', 'rcmi-toolkit' ),
						checked: d.roomy === true,
						onChange: function ( v ) { setDesign( 'roomy', v ); }
					} ) : null
				) : null,
				isIcon ? el( PanelBody, { title: __( 'Typography', 'rcmi-toolkit' ), initialOpen: false },
					el( RangeControl, {
						label: __( 'Heading size (px)', 'rcmi-toolkit' ),
						value: d.titleSize === undefined ? 24 : d.titleSize,
						min: 14,
						max: 48,
						step: 1,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'titleSize', v ); }
					} ),
					el( SelectControl, {
						label: __( 'Heading weight', 'rcmi-toolkit' ),
						value: d.titleWeight === undefined ? '' : String( d.titleWeight ),
						options: [
							{ label: __( 'Theme', 'rcmi-toolkit' ), value: '' },
							{ label: '400', value: '400' },
							{ label: '600', value: '600' },
							{ label: '700', value: '700' },
							{ label: '800', value: '800' }
						],
						onChange: function ( v ) { setDesign( 'titleWeight', v === '' ? null : parseInt( v, 10 ) ); }
					} ),
					el( SelectControl, {
						label: __( 'Capitalization', 'rcmi-toolkit' ),
						value: d.titleCase || '',
						options: [
							{ label: __( 'Theme', 'rcmi-toolkit' ), value: '' },
							{ label: __( 'As typed', 'rcmi-toolkit' ), value: 'none' },
							{ label: __( 'UPPERCASE', 'rcmi-toolkit' ), value: 'uppercase' },
							{ label: __( 'Capitalize', 'rcmi-toolkit' ), value: 'capitalize' },
							{ label: __( 'lowercase', 'rcmi-toolkit' ), value: 'lowercase' }
						],
						onChange: function ( v ) { setDesign( 'titleCase', v ); }
					} ),
					rcmiFcColorControl( __( 'Heading color', 'rcmi-toolkit' ), d.titleColor, function ( v ) { setDesign( 'titleColor', v ); }, fcColors ),
					el( RangeControl, {
						label: __( 'Text size (px)', 'rcmi-toolkit' ),
						value: d.bodySize === undefined ? 16 : d.bodySize,
						min: 12,
						max: 28,
						step: 1,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'bodySize', v ); }
					} ),
					el( RangeControl, {
						label: __( 'Line height', 'rcmi-toolkit' ),
						value: d.leading === undefined ? 1.5 : d.leading,
						min: 1,
						max: 2.2,
						step: 0.05,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'leading', v ); }
					} )
				) : null,
				isIcon ? el( PanelBody, { title: __( 'List Styling', 'rcmi-toolkit' ), initialOpen: false },
					el( SelectControl, {
						label: __( 'Bullet style', 'rcmi-toolkit' ),
						value: d.bullet || '',
						options: [
							{ label: __( 'Theme', 'rcmi-toolkit' ), value: '' },
							{ label: __( 'Disc', 'rcmi-toolkit' ), value: 'disc' },
							{ label: __( 'Circle', 'rcmi-toolkit' ), value: 'circle' },
							{ label: __( 'Square', 'rcmi-toolkit' ), value: 'square' },
							{ label: __( 'Checkmark', 'rcmi-toolkit' ), value: 'check' }
						],
						help: __( 'Applies to bulleted lines; numbered lists keep their numbering.', 'rcmi-toolkit' ),
						onChange: function ( v ) { setDesign( 'bullet', v ); }
					} ),
					rcmiFcColorControl( __( 'Marker color', 'rcmi-toolkit' ), d.marker, function ( v ) { setDesign( 'marker', v ); }, fcColors ),
					el( RangeControl, {
						label: __( 'Item spacing (px)', 'rcmi-toolkit' ),
						value: d.itemGap === undefined ? 8 : d.itemGap,
						min: 0,
						max: 32,
						step: 1,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'itemGap', v ); }
					} ),
					el( ToggleControl, {
						label: __( 'Divider above lists', 'rcmi-toolkit' ),
						help: __( 'Adds a rule between the text and a following list.', 'rcmi-toolkit' ),
						checked: d.divider === true,
						onChange: function ( v ) { setDesign( 'divider', v ); }
					} ),
					d.divider === true ? rcmiFcColorControl( __( 'Divider color', 'rcmi-toolkit' ), d.dividerColor, function ( v ) { setDesign( 'dividerColor', v ); }, fcColors ) : null,
					d.divider === true ? el( RangeControl, {
						label: __( 'Divider thickness (px)', 'rcmi-toolkit' ),
						value: d.dividerWidth === undefined ? 1 : d.dividerWidth,
						min: 1,
						max: 8,
						step: 1,
						allowReset: true,
						onChange: function ( v ) { setDesign( 'dividerWidth', v ); }
					} ) : null,
					el( ToggleControl, {
						label: __( 'Align the final list to the card bottom', 'rcmi-toolkit' ),
						help: __( 'List bottoms line up across a row of cards.', 'rcmi-toolkit' ),
						checked: d.bottom === true,
						onChange: function ( v ) { setDesign( 'bottom', v ); }
					} )
				) : null,
				el( PanelBody, { title: __( 'Colors', 'rcmi-toolkit' ), initialOpen: false },
					! isHover ? fcColorField( __( 'Card background', 'rcmi-toolkit' ), 'cardBg' ) : null,
					! isHover ? fcColorField( __( 'Card text', 'rcmi-toolkit' ), 'cardText' ) : null,
					fcColorField( __( 'Accent', 'rcmi-toolkit' ), 'accentColor' ),
					isIcon ? fcColorField( __( 'Icon color', 'rcmi-toolkit' ), 'iconColor' ) : null,
					isIcon && iconStyle !== 'plain' ? fcColorField( __( 'Icon background', 'rcmi-toolkit' ), 'iconBg' ) : null,
					showOverlay ? fcColorField( __( 'Overlay color', 'rcmi-toolkit' ), 'overlayColor' ) : null,
					showOverlay ? el( RangeControl, {
						label: __( 'Overlay opacity', 'rcmi-toolkit' ),
						value: attrs.overlayOpacity,
						onChange: function ( v ) { setAttributes( { overlayOpacity: v } ); },
						min: 0,
						max: 90,
						step: 5
					} ) : null
				)
			),
			el( 'div', blockProps,
				el( InnerBlocks, {
					allowedBlocks: [ 'rcmi/feature-card' ],
					template: isHalf ? [ templateCard ] : [ templateCard, templateCard, templateCard ],
					templateLock: false,
					renderAppender: isHalf && cardCount ? false : function () {
						return el( 'button', {
							type: 'button',
							className: 'rcmi-fc-add',
							onClick: addCard
						}, '+ ' + __( 'Add card', 'rcmi-toolkit' ) );
					}
				} )
			)
		);
	};

	registerBlockType( 'rcmi/feature-card', {
		apiVersion: 3,
		title: __( 'Feature card', 'rcmi-toolkit' ),
		description: __( 'A single card inside a Feature cards grid — image, eyebrow, title, text, optional link.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'index-card',
		parent: [ 'rcmi/feature-cards' ],
		usesContext: [ 'rcmi/fcType', 'rcmi/fcLayout', 'rcmi/fcEffect', 'rcmi/fcHeading', 'rcmi/fcNewTab' ],
		supports: {
			html: false
		},
		attributes: rcmiFeatureCardAttributes,
		edit: RcmiFeatureCardEdit,
		save: function () {
			// Server-side rendered (dynamic block).
			return null;
		}
	} );

	registerBlockType( 'rcmi/feature-cards', {
		apiVersion: 3,
		title: __( 'RCMI Feature Cards', 'rcmi-toolkit' ),
		description: __( 'Choose content, hover reveal, icon, or half-page cards with an image beside editable text.', 'rcmi-toolkit' ),
		category: 'rcmi-sections',
		icon: 'grid-view',
		keywords: [ 'feature', 'cards', 'grid', 'hover', 'icon' ],
		supports: {
			html: false,
			anchor: true,
			align: [ 'wide', 'full' ]
		},
		attributes: {
			columns:        { type: 'number', default: 3 },
			cardType:       { type: 'string', default: 'content' },
			layout:         { type: 'string', default: 'image-top' },
			effect:         { type: 'string', default: 'lily' },
			imageRatio:     { type: 'string', default: '4-3' },
			headingLevel:   { type: 'string', default: 'h3' },
			linkNewTab:     { type: 'boolean', default: false },
			cardMaxWidth:   { type: 'number', default: 0 },
			cardAlignment:  { type: 'string', default: 'left' },
			cardBg:         { type: 'string', default: '' },
			cardText:       { type: 'string', default: '' },
			accentColor:    { type: 'string', default: '' },
			overlayColor:   { type: 'string', default: '' },
			overlayOpacity: { type: 'number', default: 50 },
			iconStyle:      { type: 'string', default: 'circle' },
			iconSize:       { type: 'string', default: 'md' },
			iconAlign:      { type: 'string', default: 'center' },
			textAlign:      { type: 'string', default: 'center' },
			cardRadius:     { type: 'number', default: 0 },
			halfHeight:     { type: 'number', default: 0 },
			iconHover:      { type: 'string', default: 'none' },
			iconColor:      { type: 'string', default: '' },
			iconBg:         { type: 'string', default: '' },
			iconDesign:     { type: 'object', default: {} }
		},
		providesContext: {
			'rcmi/fcType':    'cardType',
			'rcmi/fcLayout':  'layout',
			'rcmi/fcEffect':  'effect',
			'rcmi/fcHeading': 'headingLevel',
			'rcmi/fcNewTab':  'linkNewTab'
		},
		edit: RcmiFeatureCardsEdit,
		save: function () {
			// Dynamic block, but InnerBlocks.Content must be returned so the
			// rcmi/feature-card children are preserved in saved markup.
			return el( InnerBlocks.Content );
		}
	} );

} )( window.wp );
