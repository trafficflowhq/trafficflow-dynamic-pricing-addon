import { describe, expect, it } from 'vitest';
import TrafficFlowDynamicPricingAddon from '../../assets/js/pricing-core.js';

const l10n = { save: 'Save' };

function singleDiscount( type, value, requiredRoles = [] ) {
	return {
		user_roles: [],
		discounts: {
			set_1: {
				discount_type: type,
				discount_value: value,
				required_roles: requiredRoles,
			},
		},
	};
}

function savingsDisplay(
	basePrice,
	trafficflowPrice,
	discountData,
	currencySymbol = 'CHF'
) {
	return TrafficFlowDynamicPricingAddon.calculateSavingsDisplay(
		basePrice,
		trafficflowPrice,
		discountData,
		l10n,
		currencySymbol
	);
}

describe( 'calculateSavingsDisplay', () => {
	describe( 'with PHP-provided savings display data', () => {
		it( 'returns the server-rendered display text untouched', () => {
			const data = singleDiscount( 'percentage', '10' );
			data.savings_display = {
				has_savings: true,
				display_text: 'Sparen Sie 10%',
			};

			expect( savingsDisplay( 100, 90, data ) ).toBe( 'Sparen Sie 10%' );
		} );

		it( 'ignores the server text when the discounted price does not beat the base price', () => {
			const data = singleDiscount( 'percentage', '10' );
			data.savings_display = {
				has_savings: true,
				display_text: 'Sparen Sie 10%',
			};

			expect( savingsDisplay( 100, 100, data ) ).toBe( '' );
		} );

		it( 'falls back to the discount rules when has_savings is false', () => {
			const data = singleDiscount( 'percentage', '10' );
			data.savings_display = {
				has_savings: false,
				display_text: 'Sparen Sie 10%',
			};

			expect( savingsDisplay( 100, 90, data ) ).toBe( 'Save 10%' );
		} );
	} );

	describe( 'with a percentage discount', () => {
		it.each( [
			{ name: 'a whole percentage', value: '10', expected: 'Save 10%' },
			{
				name: 'a fractional percentage rounded to an integer',
				value: '12.5',
				expected: 'Save 13%',
			},
		] )( 'renders $name', ( { value, expected } ) => {
			const data = singleDiscount( 'percentage', value );

			expect( savingsDisplay( 100, 80, data ) ).toBe( expected );
		} );
	} );

	describe( 'with a fixed discount', () => {
		it( 'renders the discount amount with the page currency symbol', () => {
			const data = singleDiscount( 'fixed', '5' );

			expect( savingsDisplay( 100, 95, data, '€' ) ).toBe(
				'Save € 5.00'
			);
		} );

		it( 'falls back to CHF when no currency symbol is found', () => {
			const data = singleDiscount( 'fixed', '5' );

			expect( savingsDisplay( 100, 95, data, '' ) ).toBe(
				'Save CHF 5.00'
			);
		} );
	} );

	describe( 'with a role-restricted discount', () => {
		it( 'renders no savings when the user lacks the required role', () => {
			const data = singleDiscount( 'percentage', '10', [ 'reseller' ] );

			expect( savingsDisplay( 100, 90, data ) ).toBe( '' );
		} );

		it( 'renders the savings when the user has the required role', () => {
			const data = singleDiscount( 'percentage', '10', [ 'reseller' ] );
			data.user_roles = [ 'reseller' ];

			expect( savingsDisplay( 100, 90, data ) ).toBe( 'Save 10%' );
		} );
	} );

	describe( 'with competing discounts', () => {
		it( 'renders the discount that yields the lowest price', () => {
			const data = {
				user_roles: [],
				discounts: {
					set_1: {
						discount_type: 'percentage',
						discount_value: '10',
						required_roles: [],
					},
					set_2: {
						discount_type: 'fixed',
						discount_value: '20',
						required_roles: [],
					},
				},
			};

			expect( savingsDisplay( 100, 80, data ) ).toBe( 'Save CHF 20.00' );
		} );
	} );

	describe( 'without an applicable discount', () => {
		it( 'renders no savings for an unknown discount type', () => {
			expect( savingsDisplay( 100, 90, singleDiscount( 'bogo', '10' ) ) ).toBe( '' );
		} );

		it( 'renders no savings for a zero discount value', () => {
			expect(
				savingsDisplay( 100, 90, singleDiscount( 'percentage', 0 ) )
			).toBe( '' );
		} );

		it( 'renders no savings when discount data is missing', () => {
			expect( savingsDisplay( 100, 90, null ) ).toBe( '' );
		} );

		it( 'renders no savings when the discounts object is empty', () => {
			expect(
				savingsDisplay( 100, 90, { user_roles: [], discounts: {} } )
			).toBe( '' );
		} );

		it( 'renders no savings when a fixed discount wipes out the entire price', () => {
			expect(
				savingsDisplay( 10, 5, singleDiscount( 'fixed', '15' ) )
			).toBe( '' );
		} );
	} );

	describe( 'with the nested variable-product discount shape', () => {
		it.fails( 'renders the savings for the matching variation discount', () => {
			const data = {
				user_roles: [],
				is_variable: true,
				discounts: {
					'gruener tee extrakt': {
						set_1: {
							discount_type: 'percentage',
							discount_value: '10',
							required_roles: [],
						},
					},
				},
			};

			expect( savingsDisplay( 100, 90, data ) ).toBe( 'Save 10%' );
		} );
	} );
} );
