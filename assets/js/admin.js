const wrapper = document.querySelectorAll( '.woocommerce_pricing_ruleset' );

wrapper.forEach( ( wrapper ) => {
	const uid = wrapper.id.match( /set_(\w+)/ )[ 1 ];
	const rulesTable = wrapper.querySelector(
		'#woocommerce-pricing-rules-table-set_' + uid
	);
	const dateFields = wrapper.querySelector(
		'.section.pricing-rule-date-fields'
	);
	const newContainer = document.createElement( 'div' );
	newContainer.classList.add( 'role-based-discounts' );
	newContainer.innerHTML = `
		<div class="discount-type-controls section">
			<label for="discount-type-set_${ uid }">${ trafficflowDynamicPricingAddonL10n.discountType }</label>
			<select class="discount-type" id="discount-type-set_${ uid }" name="trafficflow_discount_type[set_${ uid }]">
				<option value="none">${ trafficflowDynamicPricingAddonL10n.none }</option>
				<option value="fixed">${ trafficflowDynamicPricingAddonL10n.fixed }</option>
				<option value="percentage">${ trafficflowDynamicPricingAddonL10n.percentage }</option>
			</select>
		</div>
		<div class="discount-value-controls section">
			<label for="discount-value-set_${ uid }">${ trafficflowDynamicPricingAddonL10n.discountValue }</label>
			<input type="text" id="discount-value-set_${ uid }" class="discount-value" name="trafficflow_discount_value[set_${ uid }]">
		</div>
		<div class="discount-date-controls section pricing-rule-date-fields">
			<label for="discount-date-from-set_${ uid }">${ trafficflowDynamicPricingAddonL10n.discountDates }</label>
			<input type="text" id="discount-date-from-set_${ uid }" class="short date_from discount-date-from" name="trafficflow_discount_date_from[set_${ uid }]" title="${ trafficflowDynamicPricingAddonL10n.discountDateHint }" placeholder="${ trafficflowDynamicPricingAddonL10n.datePlaceholderFrom }" maxlength="10" pattern="[0-9]{4}-(0[1-9]|1[012])-(0[1-9]|1[0-9]|2[0-9]|3[01])">
			<input type="text" id="discount-date-to-set_${ uid }" class="short date_to discount-date-to" name="trafficflow_discount_date_to[set_${ uid }]" title="${ trafficflowDynamicPricingAddonL10n.discountDateHint }" placeholder="${ trafficflowDynamicPricingAddonL10n.datePlaceholderTo }" maxlength="10" pattern="[0-9]{4}-(0[1-9]|1[012])-(0[1-9]|1[0-9]|2[0-9]|3[01])">
			<div class="clear"></div>
		</div>
	`;

	dateFields.after( newContainer );

	const discountValueControls = newContainer.querySelector(
		'.discount-value-controls'
	);
	const discountDateControls = newContainer.querySelector(
		'.discount-date-controls'
	);
	const discountType = newContainer.querySelector( '.discount-type' );
	const discountValue = newContainer.querySelector( '.discount-value' );
	const discountDateFrom = newContainer.querySelector(
		'.discount-date-from'
	);
	const discountDateTo = newContainer.querySelector( '.discount-date-to' );

	// Helpers to work with WooCommerce localized numbers.
	const parseLocalizedNumber = ( raw ) => {
		if ( typeof raw !== 'string' ) {
			return null;
		}

		const trimmed = raw.trim();

		if ( trimmed === '' ) {
			return null;
		}

		// WooCommerce may expose separators globally or via wcSettings.
		const decimalSep =
			window.wc_decimal_separator ||
			( window.wcSettings &&
				window.wcSettings.currency &&
				window.wcSettings.currency.decimalSeparator ) ||
			'.';
		const thousandSep =
			window.wc_thousand_separator ||
			( window.wcSettings &&
				window.wcSettings.currency &&
				window.wcSettings.currency.thousandSeparator ) ||
			',';

		let normalized = trimmed;

		// Remove thousand separators.
		if ( thousandSep ) {
			const escThousand = thousandSep.replace(
				/[.*+?^${}()|[\]\\]/g,
				'\\$&'
			);
			normalized = normalized.replace(
				new RegExp( escThousand, 'g' ),
				''
			);
		}

		// Replace decimal separator with dot.
		if ( decimalSep && decimalSep !== '.' ) {
			const escDecimal = decimalSep.replace(
				/[.*+?^${}()|[\]\\]/g,
				'\\$&'
			);
			normalized = normalized.replace(
				new RegExp( escDecimal, 'g' ),
				'.'
			);
		}

		const parsed = parseFloat( normalized );

		return Number.isNaN( parsed ) ? null : parsed;
	};

	const formatLocalizedNumber = ( value, decimals = 2 ) => {
		if ( typeof value !== 'number' || Number.isNaN( value ) ) {
			return '';
		}

		const decimalSep =
			window.wc_decimal_separator ||
			( window.wcSettings &&
				window.wcSettings.currency &&
				window.wcSettings.currency.decimalSeparator ) ||
			'.';
		const thousandSep =
			window.wc_thousand_separator ||
			( window.wcSettings &&
				window.wcSettings.currency &&
				window.wcSettings.currency.thousandSeparator ) ||
			',';

		if ( typeof window.accounting !== 'undefined' ) {
			return window.accounting.formatNumber(
				value,
				decimals,
				thousandSep,
				decimalSep
			);
		}

		let result = value.toFixed( decimals );

		if ( decimalSep !== '.' ) {
			result = result.replace( '.', decimalSep );
		}

		return result;
	};

	const getLowestRuleAmount = () => {
		if ( ! rulesTable ) {
			return null;
		}

		const amountInputs =
			rulesTable.querySelectorAll( '.float_rule_number' );
		let lowest = null;

		amountInputs.forEach( ( input ) => {
			const parsed = parseLocalizedNumber( input.value );

			if ( parsed === null ) {
				return;
			}

			if ( lowest === null || parsed < lowest ) {
				lowest = parsed;
			}
		} );

		return lowest;
	};

	discountType.addEventListener( 'change', function () {
		const selectedValue = this.value;
		if ( selectedValue === 'fixed' || selectedValue === 'percentage' ) {
			discountValueControls.style.display = 'block';
			discountDateControls.style.display = 'block';
			discountValue.required = true;

			if ( selectedValue === 'fixed' ) {
				discountValue.placeholder =
					trafficflowDynamicPricingAddonL10n.enterFixedAmount;
				discountValue.min = '0';
				const lowestAmount = getLowestRuleAmount();
				discountValue.max =
					lowestAmount !== null ? String( lowestAmount ) : '';
				discountValue.step = '0.01';
			} else {
				discountValue.placeholder =
					trafficflowDynamicPricingAddonL10n.enterPercentage;
				discountValue.min = '0';
				discountValue.max = '100';
				discountValue.step = '0.01';
			}
		} else {
			discountValueControls.style.display = 'none';
			discountDateControls.style.display = 'none';
			discountValue.required = false;
			discountDateFrom.value = '';
			discountDateTo.value = '';
		}
	} );

	if ( typeof window.jQuery === 'function' && window.jQuery.fn.datepicker ) {
		const $ = window.jQuery;
		$( [ discountDateFrom, discountDateTo ] )
			.filter( ':not(.hasDatepicker)' )
			.datepicker( {
				defaultDate: '',
				dateFormat: 'yy-mm-dd',
				numberOfMonths: 1,
				showButtonPanel: true,
				showOn: 'button',
				buttonImage:
					typeof window.woocommerce_pricing_admin !== 'undefined'
						? window.woocommerce_pricing_admin.calendar_image
						: '',
				buttonImageOnly: true,
				onSelect( selectedDate ) {
					const option = $( this ).is( '.date_from' )
						? 'minDate'
						: 'maxDate';
					const instance = $( this ).data( 'datepicker' );
					const date = $.datepicker.parseDate(
						instance.settings.dateFormat ||
							$.datepicker._defaults.dateFormat,
						selectedDate,
						instance.settings
					);

					$( this )
						.parents( '.discount-date-controls' )
						.find( 'input' )
						.not( this )
						.datepicker( 'option', option, date );
				},
			} );
	}

	// Validate and clamp when the value is "final" using WooCommerce-style formatting.
	discountValue.addEventListener( 'change', function () {
		const parsed = parseLocalizedNumber( this.value );

		if ( parsed === null ) {
			return;
		}

		let value = parsed;

		const min =
			this.min !== '' && ! Number.isNaN( parseFloat( this.min ) )
				? parseFloat( this.min )
				: null;
		const max =
			this.max !== '' && ! Number.isNaN( parseFloat( this.max ) )
				? parseFloat( this.max )
				: null;

		if ( max !== null && value > max ) {
			value = max;
		}

		if ( min !== null && value < min ) {
			value = min;
		}

		this.value = formatLocalizedNumber( value );
	} );

	if ( rulesTable ) {
		rulesTable.addEventListener( 'input', ( event ) => {
			const target = event.target;

			if (
				! target.classList.contains( 'float_rule_number' ) ||
				discountType.value !== 'fixed'
			) {
				return;
			}

			const lowestAmount = getLowestRuleAmount();
			discountValue.max =
				lowestAmount !== null ? String( lowestAmount ) : '';

			discountValue.dispatchEvent( new Event( 'change' ) );
		} );
	}

	if (
		typeof window.trafficflowDynamicPricingAddonExistingDiscounts !==
			'undefined' &&
		window.trafficflowDynamicPricingAddonExistingDiscounts[ 'set_' + uid ]
	) {
		const existingData =
			window.trafficflowDynamicPricingAddonExistingDiscounts[
				'set_' + uid
			];
		discountType.value = existingData.discount_type;

		if ( existingData.discount_value ) {
			discountValue.value = existingData.discount_value;
		}

		discountType.dispatchEvent( new Event( 'change' ) );

		// Set after the change handler, which clears both when type is none.
		if ( existingData.date_from ) {
			discountDateFrom.value = existingData.date_from;
		}

		if ( existingData.date_to ) {
			discountDateTo.value = existingData.date_to;
		}
	}
} );
