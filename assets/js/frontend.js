jQuery( document ).ready( function ( $ ) {
	/**
	 * Normalizes a string for variation name matching.
	 * Pure logic lives in pricing-core.js (TrafficFlowDynamicPricingAddon).
	 * @param {string} str String to normalize.
	 */
	function normalizeChars( str ) {
		return TrafficFlowDynamicPricingAddon.normalizeChars( str );
	}

	/**
	 * Main single-product cart form (Blocksy / locale layouts vary: some omit #main-container).
	 */
	function getMainProductCartForm() {
		const $specific = $(
			'#main-container #main article .product form.cart'
		).first();
		if ( $specific.length ) {
			return $specific;
		}
		return $( '.product form.cart' ).first();
	}

	/**
	 * Checks if the main product on the page is a variable product with a
	 * selected variation.
	 */
	function isMainProductVariable() {
		const $mainProductForm = getMainProductCartForm();
		const $variationSelect = $mainProductForm.find( '.variations select' );
		const selectedVariationName = $variationSelect.first().val();
		const $productElement = $mainProductForm.closest( '.product' );
		const hasVariableClass = $productElement.hasClass(
			'product-type-variable'
		);

		return (
			hasVariableClass &&
			$variationSelect.length > 0 &&
			selectedVariationName !== undefined &&
			selectedVariationName !== '' &&
			selectedVariationName !== null
		);
	}

	/**
	 * Gets the selected variation name from the main product.
	 */
	function getMainProductVariationName() {
		const $mainProductForm = getMainProductCartForm();
		const $variationSelect = $mainProductForm.find( '.variations select' );
		return $variationSelect.first().val();
	}

	/**
	 * Retrieves the pricing rules for a specific variation by its name.
	 * Uses the existing pricingRules object from blocksy-child theme.
	 * @param {string} variationName Variation name.
	 */
	function getPricingRulesForVariation( variationName ) {
		if ( typeof pricingRules === 'undefined' ) {
			return null;
		}

		return TrafficFlowDynamicPricingAddon.getPricingRulesForVariation(
			variationName,
			pricingRules
		);
	}

	/**
	 * Calculate TrafficFlow discounted price based on discount data.
	 * Pure logic lives in pricing-core.js (TrafficFlowDynamicPricingAddon).
	 * @param {number} basePrice    Base price.
	 * @param {string} variationKey Variation key.
	 */
	function calculateTrafficFlowPrice( basePrice, variationKey ) {
		const discountData =
			typeof trafficflow_discount_data !== 'undefined'
				? trafficflow_discount_data
				: null;
		const rules = typeof pricingRules !== 'undefined' ? pricingRules : null;
		const qtyInput = document.querySelector( 'input.qty' );
		const qty = qtyInput
			? Math.max( 1, parseInt( qtyInput.value, 10 ) || 1 )
			: 1;

		return TrafficFlowDynamicPricingAddon.calculateTrafficFlowPrice(
			basePrice,
			variationKey,
			discountData,
			rules,
			qty
		);
	}

	/**
	 * Calculate savings display text for TrafficFlow discounts.
	 * Pure logic lives in pricing-core.js (TrafficFlowDynamicPricingAddon).
	 * @param {number} basePrice        Base price.
	 * @param {number} trafficflowPrice Discounted price.
	 */
	function calculateSavingsDisplay( basePrice, trafficflowPrice ) {
		const discountData =
			typeof trafficflow_discount_data !== 'undefined'
				? trafficflow_discount_data
				: null;
		const l10n =
			typeof trafficflowDynamicPricingAddonL10n !== 'undefined'
				? trafficflowDynamicPricingAddonL10n
				: { save: 'Save' };
		const currencySymbol = $( '.woocommerce-Price-currencySymbol' )
			.first()
			.text();

		return TrafficFlowDynamicPricingAddon.calculateSavingsDisplay(
			basePrice,
			trafficflowPrice,
			discountData,
			l10n,
			currencySymbol
		);
	}

	/**
	 * Updates the price display for a selected variation
	 * @param {number|string} variationId Variation ID.
	 */
	function updateVariationPriceDisplay( variationId ) {
		if (
			typeof trafficflowDynamicPricingAddonVariationPrices === 'undefined'
		) {
			return;
		}
		if ( ! trafficflowDynamicPricingAddonVariationPrices[ variationId ] ) {
			return;
		}

		const variationData =
			trafficflowDynamicPricingAddonVariationPrices[ variationId ];
		const $container = $( '#product_total_price' );
		const $priceSpan = $container.find( '.trafficflow-price' );
		const $originalSpan = $container.find( '.trafficflow-original' );
		const $savingsSpan = $container.find( '.trafficflow-savings' );

		// Update price elements
		$priceSpan.html( variationData.price_html );

		if ( variationData.has_discount ) {
			$originalSpan.html( variationData.original_html ).show();

			if ( variationData.savings && variationData.savings.has_savings ) {
				$savingsSpan.html( variationData.savings.display_text ).show();
			} else {
				$savingsSpan.hide();
			}
		} else {
			$originalSpan.hide();
			$savingsSpan.hide();
		}
	}

	/**
	 * Resets the price display when no variation is selected
	 */
	function resetPriceDisplay() {
		const $container = $( '#product_total_price' );
		$container.find( '.trafficflow-price' ).html( '' );
		$container.find( '.trafficflow-original' ).hide();
		$container.find( '.trafficflow-savings' ).hide();
	}

	/**
	 * Retrieves the reseller margin tier data for a specific variation by its name.
	 * @param {string} variationName Variation name.
	 */
	function getMarginDataForVariation( variationName ) {
		if (
			typeof trafficflowDynamicPricingAddonMarginData === 'undefined' ||
			typeof TrafficFlowDynamicPricingAddon === 'undefined'
		) {
			return null;
		}
		return TrafficFlowDynamicPricingAddon.getPricingRulesForVariation(
			variationName,
			trafficflowDynamicPricingAddonMarginData
		);
	}

	/**
	 * Updates the reseller UVP + Marge card for the current variation.
	 * The UVP is always the single-piece end-customer price and the margin is the maximum
	 * across reseller tiers, so neither value depends on the selected quantity.
	 */
	function updateResellerMarginCard() {
		if (
			typeof trafficflowDynamicPricingAddonMarginData === 'undefined' ||
			typeof TrafficFlowDynamicPricingAddon === 'undefined'
		) {
			return;
		}

		const isVariable = isMainProductVariable();
		let $card;
		let marginData;
		if ( isVariable ) {
			const variationName = getMainProductVariationName();
			marginData = getMarginDataForVariation( variationName );
			$card = $(
				'.kn-reseller-margin[data-variation-name="' +
					variationName +
					'"]'
			).first();
			if ( ! $card.length ) {
				$( '.kn-reseller-margin[data-variation-name]' ).each(
					function () {
						if (
							normalizeChars(
								$( this ).attr( 'data-variation-name' )
							) === normalizeChars( variationName )
						) {
							$card = $( this );
							return false;
						}
					}
				);
			}
		} else {
			marginData = trafficflowDynamicPricingAddonMarginData.simple;
			$card = $(
				'.kn-reseller-margin:not([data-variation-name])'
			).first();
		}

		if ( ! marginData || ! $card || ! $card.length ) {
			return;
		}

		const computed = TrafficFlowDynamicPricingAddon.computeMarginDisplay(
			marginData.reseller_tiers,
			marginData.endcustomer_tiers
		);
		if ( ! computed ) {
			return;
		}

		const l10n =
			typeof trafficflowDynamicPricingAddonL10n !== 'undefined'
				? trafficflowDynamicPricingAddonL10n
				: {};
		const marginFormat = l10n.marginFormat || 'bis zu %s%%';
		const $uvpValue = $card.find( '.kn-reseller-margin__uvp-value' );
		const currencySymbol =
			$uvpValue
				.find( '.woocommerce-Price-currencySymbol' )
				.prop( 'outerHTML' ) || 'CHF';

		$uvpValue.html(
			`<span class="woocommerce-Price-amount amount">${ currencySymbol }&nbsp;${ computed.uvp.toFixed(
				2
			) }</span>`
		);
		$card
			.find( '.kn-reseller-margin__margin-value' )
			.text(
				marginFormat
					.replace( '%s', computed.maxMarginPct )
					.replace( '%%', '%' )
			);
	}

	/**
	 * The main function that updates the displayed price based on the
	 * selected quantity and variation. This is a direct adaptation of
	 * the logic from the blocksy-child theme.
	 * @param {number} qty Quantity.
	 */
	function updatePriceBasedOnQuantity( qty ) {
		// Check if pricingRules is available before proceeding
		if ( typeof pricingRules === 'undefined' ) {
			return; // Exit if pricingRules is not defined
		}

		const isVariable = isMainProductVariable();
		let variationName;
		if ( isVariable ) {
			variationName = getMainProductVariationName();
		}
		const pricingRulesVar = isVariable
			? getPricingRulesForVariation( variationName )
			: pricingRules;
		if ( ! pricingRulesVar ) {
			return; // Exit if no pricing rules found
		}

		const rules = Object.values( pricingRulesVar );
		const lowestPrice = Math.min(
			...rules.map( ( rule ) => parseFloat( rule.amount ) )
		);
		const matchingRule = rules.find( ( rule ) => {
			const from = parseInt( rule.from );
			const to = rule.to ? parseInt( rule.to ) : Infinity;
			const match = qty >= from && qty <= to;
			return match;
		} );
		const dynamicPrice = parseFloat(
			matchingRule ? matchingRule.amount : lowestPrice
		);
		const trafficflowPrice = calculateTrafficFlowPrice(
			dynamicPrice,
			variationName
		);
		const hasDiscount = trafficflowPrice < dynamicPrice;
		const $priceContainer = $( '#product_total_price.trafficflow-pricing' );
		const $priceElement = $priceContainer.find(
			'.trafficflow-price .woocommerce-Price-amount'
		);
		const $originalPriceElement = $priceContainer.find(
			'.trafficflow-original .woocommerce-Price-amount'
		);
		const currencySymbol =
			$priceElement
				.find( '.woocommerce-Price-currencySymbol' )
				.prop( 'outerHTML' ) || '';

		// Update the TrafficFlow discounted price
		if ( $priceElement.length ) {
			$priceElement.html(
				`${ currencySymbol }&nbsp;${ trafficflowPrice.toFixed( 2 ) }`
			);
		}

		// Update the original dynamic pricing price (only if discount exists)
		if ( $originalPriceElement.length && hasDiscount ) {
			$originalPriceElement.html(
				`${ currencySymbol }&nbsp;${ dynamicPrice.toFixed( 2 ) }`
			);
		} else if ( ! hasDiscount ) {
			$originalPriceElement.parent( '.trafficflow-original' ).hide();
		}

		// Update savings display (PHP-generated element)
		const $savingsElement = $priceContainer.find( '.trafficflow-savings' );
		if ( hasDiscount ) {
			const savingsText = calculateSavingsDisplay(
				dynamicPrice,
				trafficflowPrice
			);
			if ( savingsText && $savingsElement.length ) {
				$savingsElement.html( savingsText );
				$savingsElement.show();
			} else if ( savingsText && ! $savingsElement.length ) {
				const $originalPriceSpan = $priceContainer.find(
					'.trafficflow-original'
				);
				const $priceNoteDiv = $priceContainer.find( '.price-note' );

				if ( $originalPriceSpan.length && $priceNoteDiv.length ) {
					$priceNoteDiv.before(
						`<span class="trafficflow-savings">${ savingsText }</span>`
					);
				} else if ( $originalPriceSpan.length ) {
					$originalPriceSpan.after(
						`<span class="trafficflow-savings">${ savingsText }</span>`
					);
				} else {
					$priceContainer.append(
						`<span class="trafficflow-savings">${ savingsText }</span>`
					);
				}
			}
		} else {
			// Hide savings display if no discount (don't remove, just hide)
			if ( $savingsElement.length ) {
				$savingsElement.hide();
			}
		}
	}

	/**
	 * Function to handle quantity changes from any source
	 */
	function onQuantityChange() {
		const $mainProductForm = getMainProductCartForm();
		const $quantityInput = $mainProductForm.find(
			'input[name="quantity"]'
		);
		const qty = parseInt( $quantityInput.val(), 10 ) || 1;

		updatePriceBasedOnQuantity( qty );
		updateResellerMarginCard();
	}

	/**
	 * Handle TrafficFlow pricing for variable products
	 * Updates price display when variations change
	 */
	function initVariableProductPricing() {
		const $pricingContainer = $( '#product_total_price' );
		if (
			! $pricingContainer.length ||
			$pricingContainer.data( 'is-variable' ) !== true
		) {
			return;
		}

		// Listen for variation changes
		$( document.body ).on(
			'found_variation',
			'form.cart',
			function ( event, variation ) {
				updateVariationPriceDisplay( variation.variation_id );
				togglePricingTable();
				onQuantityChange();
			}
		);

		// Clear prices when no variation is selected
		$( document.body ).on( 'reset_data', 'form.cart', function () {
			resetPriceDisplay();
			togglePricingTable();
		} );
	}

	/**
	 * Function to toggle the visibility of the pricing table
	 */
	function togglePricingTable() {
		const isVariableProduct = isMainProductVariable();
		const selectedVariationName = getMainProductVariationName();
		const toggleSelector = '.dynamic_pricing_table, .kn-reseller-margin';

		if ( isVariableProduct ) {
			$( toggleSelector ).hide();

			$( toggleSelector + '[data-variation-name]' ).each( function () {
				if (
					normalizeChars(
						$( this ).attr( 'data-variation-name' )
					) === normalizeChars( selectedVariationName )
				) {
					$( this ).show();
				}
			} );
		} else {
			// For simple products, show the default (non-variation) elements.
			$( toggleSelector ).hide();
			$( toggleSelector ).filter( ':not([data-variation-name])' ).show();
		}
	}

	// Listen for clicks on plus/minus buttons.
	$( document ).on( 'click', '.plus, .minus', function () {
		setTimeout( () => {
			onQuantityChange();
		}, 100 );
	} );

	// Handle direct input changes to quantity field
	$( document ).on( 'change input', '.input-text.qty', function () {
		onQuantityChange();
	} );

	togglePricingTable();
	initVariableProductPricing();

	// Sync the reseller margin card to the initial quantity on load.
	if ( typeof trafficflowDynamicPricingAddonMarginData !== 'undefined' ) {
		onQuantityChange();
	}
} );
