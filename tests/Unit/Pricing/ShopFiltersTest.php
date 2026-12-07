<?php
/**
 * Shop filter tests for the TrafficFlow Dynamic Pricing Addon.
 *
 * The addon knows no shop: the zone, the reseller roles, product availability and the base
 * language come from filters the shop sets. Without them it falls back to neutral defaults.
 *
 * @package TFDPA\Tests
 */

declare(strict_types=1);

use TFDPA\Tests\Support\Reflect;

function tfdpa_test_frontend_call( string $method, array $args = array() ) {
	$frontend = Reflect::instance_without_constructor( TrafficFlow_Dynamic_Pricing_Addon_Frontend::class );

	return Reflect::invoke_private( $frontend, $method, $args );
}

afterEach(
	function () {
		unset( $GLOBALS['kn_test_filters'] );
	}
);

it( 'has no zone until the shop sets one', function () {
	expect( tfdpa_test_frontend_call( 'tfdpa_get_zone' ) )->toBe( '' );

	$GLOBALS['kn_test_filters'] = array( 'trafficflow_dynamic_pricing_addon_zone' => 'de' );

	expect( tfdpa_test_frontend_call( 'tfdpa_get_zone' ) )->toBe( 'de' );
} );

it( 'uses its own reseller roles until the shop names its list', function () {
	expect( tfdpa_test_frontend_call( 'tfdpa_get_reseller_roles' ) )->toBe( array( 'reseller', 'reseller_no_invoice' ) );

	$GLOBALS['kn_test_filters'] = array( 'trafficflow_dynamic_pricing_addon_reseller_roles' => array( 'haendler' ) );

	expect( tfdpa_test_frontend_call( 'tfdpa_get_reseller_roles' ) )->toBe( array( 'haendler' ) );
} );

it( 'treats every product as available until the shop says otherwise', function () {
	expect( tfdpa_test_frontend_call( 'tfdpa_product_unavailable', array( 42 ) ) )->toBeFalse();

	$GLOBALS['kn_test_filters'] = array( 'trafficflow_dynamic_pricing_addon_product_unavailable' => true );

	expect( tfdpa_test_frontend_call( 'tfdpa_product_unavailable', array( 42 ) ) )->toBeTrue();
} );
