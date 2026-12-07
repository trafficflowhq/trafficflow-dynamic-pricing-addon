<?php
/**
 * TrafficFlow Dynamic Pricing Addon Initialisation
 *
 * @package TrafficFlow_Dynamic_Pricing_Addon
 */

// Declare strict types.
declare( strict_types=1 );

// Exit if accessed directly.
defined( 'ABSPATH' ) || exit;

/**
 * TrafficFlow Dynamic Pricing Addon Initialisation.
 *
 * Handles plugin initialisation, dependency checks, and Polylang string registration.
 *
 * @since 1.0.0
 */
class TrafficFlow_Dynamic_Pricing_Addon_Init {
	/**
	 * Cron hook that purges price caches after a date-window boundary.
	 *
	 * @since 1.1.1
	 * @var string
	 */
	public const TFDPA_PURGE_CRON_HOOK = 'trafficflow_dynamic_pricing_addon_purge_price_caches';

	/**
	 * Cron hook of versions 1.x, cleared once so its event does not linger without a callback.
	 *
	 * @since 2.0.0
	 * @var string
	 */
	public const TFDPA_LEGACY_PURGE_CRON_HOOK = 'tfdpa_purge_price_caches_daily';

	/**
	 * Constructor.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'init', array( $this, 'tfdpa_register_polylang_strings' ), 20 );
		add_action( 'init', array( $this, 'tfdpa_schedule_price_cache_purge' ), 20 );
		add_action( self::TFDPA_PURGE_CRON_HOOK, array( $this, 'tfdpa_purge_price_caches_on_boundary' ) );
	}

	/**
	 * Ensure the daily price-cache purge event is scheduled.
	 *
	 * Runs shortly after midnight site time so a campaign that starts or ends
	 * at a date boundary is reflected in cached output.
	 *
	 * @since 1.1.1
	 * @return void
	 */
	public function tfdpa_schedule_price_cache_purge(): void {
		if ( wp_next_scheduled( self::TFDPA_LEGACY_PURGE_CRON_HOOK ) ) {
			wp_clear_scheduled_hook( self::TFDPA_LEGACY_PURGE_CRON_HOOK );
		}

		if ( wp_next_scheduled( self::TFDPA_PURGE_CRON_HOOK ) ) {
			return;
		}

		$next_run = current_datetime()->modify( 'tomorrow 00:05' );
		if ( false === $next_run ) {
			return;
		}

		wp_schedule_event( (int) $next_run->format( 'U' ), 'daily', self::TFDPA_PURGE_CRON_HOOK );
	}

	/**
	 * Purge cached pages when a pricing date window flipped at midnight.
	 *
	 * Scans pricing rule sets for a window bound falling on today or yesterday
	 * and purges everything when one is found. A purge-all is deliberate: a
	 * campaign flip changes product pages, archives, cards, and the home page.
	 *
	 * @since 1.1.1
	 * @return void
	 */
	public function tfdpa_purge_price_caches_on_boundary(): void {
		if ( ! $this->tfdpa_has_recent_date_boundary() ) {
			return;
		}

		if ( has_action( 'litespeed_purge_all' ) ) {
			do_action( 'litespeed_purge_all' );
		}
	}

	/**
	 * Determine whether any pricing window starts or ends around now.
	 *
	 * Covers both the vendor rule set windows in `_pricing_rules` and the addon's
	 * own role discount windows in `_trafficflow_role_discounts_*`.
	 *
	 * @since 1.1.1
	 * @return bool True when a boundary fell on today or yesterday.
	 */
	private function tfdpa_has_recent_date_boundary(): bool {
		global $wpdb;

		$now       = current_datetime();
		$today     = $now->format( 'Y-m-d' );
		$yesterday = $now->modify( '-1 day' )->format( 'Y-m-d' );

		// Match the serialized date_from/date_to values themselves rather than the
		// date anywhere in the blob, so an unrelated field cannot trigger a purge.
		$pattern = sprintf(
			'date_(from|to)";s:10:"(%s|%s)"',
			preg_quote( $today, '/' ),
			preg_quote( $yesterday, '/' )
		);

		// Role discount windows live in JSON, so the bound is quoted directly
		// rather than carrying serialized PHP's length prefix.
		$json_pattern = sprintf(
			'"date_(from|to)":"(%s|%s)"',
			preg_quote( $today, '/' ),
			preg_quote( $yesterday, '/' )
		);

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$found = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT meta_id FROM {$wpdb->postmeta}
				WHERE ( meta_key LIKE %s AND meta_value REGEXP %s )
				OR ( meta_key LIKE %s AND meta_value REGEXP %s )
				LIMIT 1",
				'%pricing_rules',
				$pattern,
				'_trafficflow_role_discounts_%',
				$json_pattern
			)
		);

		return null !== $found;
	}

	/**
	 * Register all translatable strings with Polylang.
	 *
	 * This method extracts all translation strings from the plugin and registers
	 * them with Polylang for translation management.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function tfdpa_register_polylang_strings(): void {
		// Only register if Polylang is active.
		if ( ! function_exists( 'pll_register_string' ) ) {
			return;
		}

		// Admin strings.
		pll_register_string( 'Admin UI', 'Discount Type:', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Admin UI', 'None', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Admin UI', 'Price Discount', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Admin UI', 'Percentage Discount', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Admin UI', 'Discount Value:', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Admin UI', 'Enter price to discount', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Admin UI', 'Enter percentage to discount', 'TrafficFlow Dynamic Pricing Addon' );

		// Frontend strings.
		pll_register_string( 'Frontend UI', 'Save', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Save %s%%', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Save %s', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Discounted price', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Original price', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Savings', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Out of Stock', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Order Quantity', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'Unit Price', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', '(incl. VAT, plus %s)', 'TrafficFlow Dynamic Pricing Addon' );
		pll_register_string( 'Frontend UI', 'shipping costs', 'TrafficFlow Dynamic Pricing Addon' );
	}
}

// Initialise the init class.
new TrafficFlow_Dynamic_Pricing_Addon_Init();
