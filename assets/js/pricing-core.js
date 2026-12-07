( function ( root, factory ) {
	if ( typeof module === 'object' && module.exports ) {
		module.exports = factory();
	} else {
		root.TrafficFlowDynamicPricingAddon = factory();
	}
} )( typeof self !== 'undefined' ? self : this, function () {
	/**
	 * Normalizes a string by converting to lowercase, handling special
	 * characters, and removing extra whitespace. This helps in matching
	 * variation names which can be inconsistent.
	 */
	function normalizeChars( str ) {
		if ( ! str ) return '';
		return str
			.toLowerCase()
			.replace( /[-.']/g, ' ' )
			.replace( /ü/g, 'ue' )
			.replace( /ö/g, 'oe' )
			.replace( /ä/g, 'ae' )
			.replace( /[éèê]/g, 'e' )
			.replace( /[àâ]/g, 'a' )
			.replace( /[ïî]/g, 'i' )
			.replace( /[ôö]/g, 'o' )
			.replace( /[ùû]/g, 'u' )
			.replace( /ç/g, 'c' )
			.replace( /[^a-z0-9\s]/g, '' )
			.replace( /\s+/g, ' ' )
			.trim();
	}

	/**
	 * Retrieves the pricing rules for a specific variation by its name.
	 * It uses the normalizeChars function to ensure a match.
	 */
	function getPricingRulesForVariation( variationName, pricingRules ) {
		if ( ! variationName || ! pricingRules ) {
			return null;
		}

		const normalizedVariationName = normalizeChars( variationName );
		const matchingKey = Object.keys( pricingRules ).find(
			( key ) => normalizeChars( key ) === normalizedVariationName
		);

		return matchingKey ? pricingRules[ matchingKey ] : null;
	}

	/**
	 * Round a price to whole cents, half up, as the shop displays it.
	 *
	 * @param {number} value Raw price.
	 * @return {number} Price in whole cents.
	 */
	function roundPrice( value ) {
		return Math.round( Number( ( value * 100 ).toFixed( 6 ) ) ) / 100;
	}

	/**
	 * Calculate TrafficFlow discounted price based on discount data.
	 *
	 * @param {number} basePrice     Base price to discount.
	 * @param {string} variationKey  Selected variation name, if any.
	 * @param {Object} discountData  Shape of the trafficflow_discount_data global.
	 * @param {Object} pricingRules  Shape of the pricingRules global.
	 * @param {number} qty           Selected quantity.
	 */
	function calculateTrafficFlowPrice(
		basePrice,
		variationKey,
		discountData,
		pricingRules,
		qty
	) {
		if (
			! discountData ||
			! discountData.discounts ||
			Object.keys( discountData.discounts ).length === 0
		) {
			return parseFloat( basePrice.toFixed( 2 ) );
		}

		const userRoles = discountData.user_roles || [];
		let discounts = discountData.discounts;
		let bestPrice = basePrice;

		// If variationKey is provided, filter discounts to only those for the selected variation (normalized)
		if ( variationKey && typeof discounts === 'object' ) {
			const normalizedKey = normalizeChars( variationKey );
			const matchingKey = Object.keys( discounts ).find(
				( key ) => normalizeChars( key ) === normalizedKey
			);

			if ( matchingKey ) {
				discounts = { [ matchingKey ]: discounts[ matchingKey ] };
			}
		}

		// Find the best discount for the user
		for ( const [ setId, discountSet ] of Object.entries( discounts ) ) {
			// If discountSet is a single discount object, wrap it in an array for uniformity
			const discountObjects = Array.isArray( discountSet )
				? discountSet
				: typeof discountSet === 'object' &&
				  discountSet !== null &&
				  ! discountSet.discount_type
				? Object.values( discountSet )
				: [ discountSet ];

			discountObjects.forEach( ( discountData, idx ) => {
				// Check if the user qualifies for this discount based on roles
				const requiredRoles = discountData.required_roles || [];
				const userQualifies =
					requiredRoles.length === 0 ||
					userRoles.some( ( role ) =>
						requiredRoles.includes( role )
					);

				if ( ! userQualifies ) {
					return; // Skip this discount if user roles do not match
				}

				if (
					discountData.discount_type &&
					discountData.discount_value
				) {
					// Determine role-scoped base for this set from pricingRules and current qty; fallback to basePrice
					let roleBase = basePrice;
					try {
						const rulesForSet = pricingRules
							? pricingRules[ setId ]
							: undefined;
						const quantity = Math.max(
							1,
							parseInt( qty, 10 ) || 1
						);
						if ( Array.isArray( rulesForSet ) ) {
							for ( const rule of rulesForSet ) {
								const from = parseInt( rule.from, 10 ) || 1;
								const to =
									rule.to === '' ||
									rule.to === null ||
									typeof rule.to === 'undefined'
										? Number.MAX_SAFE_INTEGER
										: parseInt( rule.to, 10 ) ||
										  Number.MAX_SAFE_INTEGER;
								if ( quantity >= from && quantity <= to ) {
									if (
										typeof rule.amount !== 'undefined' &&
										rule.amount !== null
									) {
										roleBase = parseFloat( rule.amount );
									}
									break;
								}
							}
						}
					} catch ( e ) {
						// silently fallback to basePrice
					}

					let discountedPrice = roleBase;
					if ( discountData.discount_type === 'fixed' ) {
						const discountAmount = parseFloat(
							discountData.discount_value
						);
						discountedPrice = Math.max(
							0,
							roleBase - discountAmount
						);
					} else if ( discountData.discount_type === 'percentage' ) {
						const discount =
							roleBase *
							( parseFloat( discountData.discount_value ) / 100 );
						discountedPrice = roleBase - discount;
					}

					discountedPrice = roundPrice( discountedPrice );

					if ( discountedPrice < bestPrice && discountedPrice > 0 ) {
						bestPrice = discountedPrice;
					}
				}
			} );
		}

		return parseFloat( bestPrice.toFixed( 2 ) );
	}

	/**
	 * Calculate savings display text for TrafficFlow discounts.
	 *
	 * @param {number} basePrice        Base price before discount.
	 * @param {number} trafficflowPrice Discounted price.
	 * @param {Object} discountData     Shape of the trafficflow_discount_data global.
	 * @param {Object} l10n             Shape of the trafficflowDynamicPricingAddonL10n global.
	 * @param {string} currencySymbol   Currency symbol for fixed-amount savings.
	 */
	function calculateSavingsDisplay(
		basePrice,
		trafficflowPrice,
		discountData,
		l10n,
		currencySymbol
	) {
		if ( trafficflowPrice >= basePrice ) {
			return '';
		}

		if ( ! discountData ) {
			return '';
		}

		// Use pre-calculated savings display data from PHP if available (preferred method)
		// PHP handles translations, formatting, and currency properly for both percentage and fixed discounts
		if (
			discountData.savings_display &&
			discountData.savings_display.has_savings
		) {
			return discountData.savings_display.display_text;
		}

		// Fallback: calculate manually using discount rules data
		if (
			! discountData.discounts ||
			Object.keys( discountData.discounts ).length === 0
		) {
			return '';
		}

		const userRoles = discountData.user_roles || [];
		const discounts = discountData.discounts;
		let bestDiscount = null;
		let bestPrice = basePrice;

		// Find the best discount that would be applied to determine type
		for ( const [ setId, discountItem ] of Object.entries( discounts ) ) {
			// Check if the user qualifies for this discount based on roles
			const requiredRoles = discountItem.required_roles || [];
			const userQualifies =
				requiredRoles.length === 0 ||
				userRoles.some( ( role ) => requiredRoles.includes( role ) );

			if ( ! userQualifies ) {
				continue; // Skip if user does not qualify
			}
			if ( discountItem.discount_type && discountItem.discount_value ) {
				let discountedPrice = basePrice;

				if ( discountItem.discount_type === 'fixed' ) {
					// Fixed discount is an amount to subtract from base price
					const discountAmount = parseFloat(
						discountItem.discount_value
					);
					discountedPrice = Math.max( 0, basePrice - discountAmount );
				} else if ( discountItem.discount_type === 'percentage' ) {
					const discount =
						basePrice *
						( parseFloat( discountItem.discount_value ) / 100 );
					discountedPrice = basePrice - discount;
				}

				if ( discountedPrice < bestPrice && discountedPrice > 0 ) {
					bestPrice = discountedPrice;
					bestDiscount = discountItem;
				}
			}
		}

		if ( ! bestDiscount ) {
			return '';
		}

		// Generate savings text based on discount type (fallback when PHP data unavailable)
		if ( bestDiscount.discount_type === 'percentage' ) {
			return `${ l10n.save } ${ Math.round(
				bestDiscount.discount_value
			) }%`;
		} else if ( bestDiscount.discount_type === 'fixed' ) {
			// For fixed discount amounts, the savings is the discount value itself
			const discountAmount = parseFloat( bestDiscount.discount_value );
			return `${ l10n.save } ${
				currencySymbol || 'CHF'
			} ${ discountAmount.toFixed( 2 ) }`;
		}

		return '';
	}

	/**
	 * Resolve the non-discounted base price for the tier covering a quantity.
	 *
	 * @param {Array}  tiers List of { from, to, base }.
	 * @param {number} qty   The quantity to match.
	 * @return {number|null} The matching base price, or null when no tier covers the quantity.
	 */
	function resolveTierBase( tiers, qty ) {
		if ( ! Array.isArray( tiers ) ) {
			return null;
		}
		for ( const tier of tiers ) {
			const from = parseInt( tier.from, 10 ) || 1;
			const to =
				tier.to === null || tier.to === undefined || tier.to === ''
					? Infinity
					: parseInt( tier.to, 10 );
			if ( qty >= from && qty <= to ) {
				return parseFloat( tier.base );
			}
		}
		return null;
	}

	/**
	 * Compute the single-piece UVP and the maximum reseller margin.
	 *
	 * Mirrors the PHP tfdpa_compute_max_margin: the UVP is always the end-customer price for a
	 * single piece, every reseller tier's margin is measured against that fixed UVP, and the
	 * best (largest) margin — reached at the largest reseller quantity — is returned as the
	 * "up to" ceiling. Neither value depends on the currently selected quantity.
	 *
	 * @param {Array} resellerTiers    List of { from, to, base }.
	 * @param {Array} endcustomerTiers List of { from, to, base }.
	 * @return {Object|null} { uvp, maxMarginPct } or null when unusable.
	 */
	function computeMarginDisplay( resellerTiers, endcustomerTiers ) {
		const uvp = resolveTierBase( endcustomerTiers, 1 );
		if ( uvp === null || uvp <= 0 ) {
			return null;
		}

		let maxMargin = null;
		for ( const tier of resellerTiers || [] ) {
			const resellerBase = parseFloat( tier.base );
			if ( ! ( resellerBase > 0 ) ) {
				continue;
			}
			const margin = ( uvp - resellerBase ) / uvp;
			if ( maxMargin === null || margin > maxMargin ) {
				maxMargin = margin;
			}
		}

		if ( maxMargin === null || maxMargin <= 0 ) {
			return null;
		}

		return {
			uvp,
			maxMarginPct: Math.round( maxMargin * 100 ),
		};
	}

	return {
		normalizeChars,
		getPricingRulesForVariation,
		roundPrice,
		calculateTrafficFlowPrice,
		calculateSavingsDisplay,
		resolveTierBase,
		computeMarginDisplay,
	};
} );
