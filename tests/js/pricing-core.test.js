import { describe, expect, it } from 'vitest';
import TrafficFlowDynamicPricingAddon from '../../assets/js/pricing-core.js';
import percentage from '../fixtures/pricing/percentage-discount.json';
import fixedPrice from '../fixtures/pricing/fixed-price.json';
import resellerMargin from '../fixtures/pricing/reseller-margin.json';
import chars from '../fixtures/normalization/chars.json';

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

describe( 'calculateTrafficFlowPrice', () => {
	describe( 'with a percentage discount', () => {
		it.each( percentage.cases )(
			'calculates $name',
			( { base, value, expected } ) => {
				const result =
					TrafficFlowDynamicPricingAddon.calculateTrafficFlowPrice(
						parseFloat( base ),
						null,
						singleDiscount( 'percentage', value ),
						null,
						1
					);

				expect( result.toFixed( 2 ) ).toBe( expected );
			}
		);
	} );

	describe( 'with a fixed discount', () => {
		it.each( fixedPrice.cases )(
			'calculates $name',
			( { base, value, expected } ) => {
				const result =
					TrafficFlowDynamicPricingAddon.calculateTrafficFlowPrice(
						parseFloat( base ),
						null,
						singleDiscount( 'fixed', value ),
						null,
						1
					);

				expect( result.toFixed( 2 ) ).toBe( expected );
			}
		);
	} );

	describe( 'with a role-restricted discount', () => {
		it( 'skips the discount when the user lacks the required role', () => {
			const data = singleDiscount( 'percentage', '10', [ 'reseller' ] );

			expect(
				TrafficFlowDynamicPricingAddon.calculateTrafficFlowPrice(
					100,
					null,
					data,
					null,
					1
				)
			).toBeCloseTo( 100, 9 );
		} );

		it( 'applies the discount when the user has the required role', () => {
			const data = singleDiscount( 'percentage', '10', [ 'reseller' ] );
			data.user_roles = [ 'reseller' ];

			expect(
				TrafficFlowDynamicPricingAddon.calculateTrafficFlowPrice(
					100,
					null,
					data,
					null,
					1
				)
			).toBeCloseTo( 90, 9 );
		} );
	} );

	describe( 'with quantity tier rules', () => {
		it( 'discounts the tier amount matching the quantity instead of the base price', () => {
			const data = singleDiscount( 'percentage', '10' );
			const rules = {
				set_1: [
					{ from: '1', to: '5', amount: '100' },
					{ from: '6', to: '', amount: '80' },
				],
			};

			expect(
				TrafficFlowDynamicPricingAddon.calculateTrafficFlowPrice(
					100,
					null,
					data,
					rules,
					6
				)
			).toBeCloseTo( 72, 9 );
		} );
	} );
} );

describe( 'roundPrice', () => {
	it.each( [
		[ 'rounds a third of a cent down', 6.633, 6.63 ],
		[ 'rounds two thirds of a cent up', 6.636, 6.64 ],
		[ 'rounds an exact half cent up', 3.075, 3.08 ],
		[
			'rounds a half cent up when float noise puts it just below',
			29.145,
			29.15,
		],
		[
			'ignores float noise just above a whole cent',
			2.0900000000000003,
			2.09,
		],
		[
			'ignores float noise just below a whole cent',
			8.909999999999999,
			8.91,
		],
		[ 'keeps a whole-cent price', 90, 90 ],
	] )( '%s', ( name, value, expected ) => {
		expect( TrafficFlowDynamicPricingAddon.roundPrice( value ) ).toBe(
			expected
		);
	} );
} );

describe( 'normalizeChars', () => {
	it.each( chars.cases )( 'normalizes $name', ( { input, expected } ) => {
		expect( TrafficFlowDynamicPricingAddon.normalizeChars( input ) ).toBe(
			expected
		);
	} );
} );

describe( 'getPricingRulesForVariation', () => {
	it( 'finds the pricing rules of a variation whose name only matches after normalization', () => {
		const rules = { 'Grüner-Tee Extrakt': { 1: { from: '1' } } };

		expect(
			TrafficFlowDynamicPricingAddon.getPricingRulesForVariation(
				'gruener tee   extrakt',
				rules
			)
		).toBe( rules[ 'Grüner-Tee Extrakt' ] );
	} );
} );

describe( 'computeMarginDisplay', () => {
	it.each( resellerMargin.cases )(
		'$name',
		( {
			resellerTiers,
			endcustomerTiers,
			expectedUvp,
			expectedMaxMarginPct,
		} ) => {
			const result = TrafficFlowDynamicPricingAddon.computeMarginDisplay(
				resellerTiers,
				endcustomerTiers
			);

			expect( result ).toEqual( {
				uvp: expectedUvp,
				maxMarginPct: expectedMaxMarginPct,
			} );
		}
	);

	it( 'returns null when there is no quantity-1 end-customer base', () => {
		expect(
			TrafficFlowDynamicPricingAddon.computeMarginDisplay(
				[ { from: 1, to: null, base: 30.0 } ],
				[ { from: 6, to: null, base: 40.0 } ]
			)
		).toBeNull();
	} );

	it( 'returns null when no reseller tier yields a positive margin', () => {
		expect(
			TrafficFlowDynamicPricingAddon.computeMarginDisplay(
				[ { from: 1, to: null, base: 44.8 } ],
				[ { from: 1, to: null, base: 44.8 } ]
			)
		).toBeNull();
	} );
} );
