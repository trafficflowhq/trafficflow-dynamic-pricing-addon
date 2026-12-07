<?php
/**
 * TrafficFlow Dynamic Pricing Addon Admin
 *
 * @package TrafficFlow_Dynamic_Pricing_Addon
 */

// Declare strict types.
declare( strict_types=1 );

// Exit if accessed directly.
defined( 'ABSPATH' ) || exit;

/**
 * TrafficFlow Dynamic Pricing Addon Admin.
 *
 * Handles all admin functionality including scripts, AJAX handlers, and admin interface.
 *
 * @since 1.0.0
 */
class TrafficFlow_Dynamic_Pricing_Addon_Admin {
	/**
	 * Constructor.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'admin_enqueue_scripts', array( $this, 'tfdpa_enqueue_admin_scripts' ) );
		add_action( 'woocommerce_process_product_meta', array( $this, 'tfdpa_keep_hidden_pricing_rules' ), 0 );
		add_action( 'woocommerce_process_product_meta', array( $this, 'tfdpa_save_product_role_discounts' ) );
		add_action( 'woocommerce_product_options_pricing', array( $this, 'tfdpa_load_product_role_discounts' ) );
		add_action( 'woocommerce_product_data_panels', array( $this, 'tfdpa_load_product_role_discounts' ), 999 );
		add_filter( 'pll_copy_post_metas', array( $this, 'tfdpa_exclude_discount_meta_from_polylang_sync' ), 999, 5 );
	}

	/**
	 * Enqueue admin scripts.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function tfdpa_enqueue_admin_scripts() {
		$screen = get_current_screen();
		if ( ! $screen || 'product' !== $screen->post_type ) {
			return;
		}

		// Enqueue admin scripts.
		wp_enqueue_script(
			'trafficflow-dynamic-pricing-addon-admin',
			TRAFFICFLOW_DYNAMIC_PRICING_ADDON_URL . 'assets/js/admin.js',
			array(),
			filemtime( TRAFFICFLOW_DYNAMIC_PRICING_ADDON_PATH . 'assets/js/admin.js' ),
			true
		);

		// Localize script.
		wp_localize_script(
			'trafficflow-dynamic-pricing-addon-admin',
			'trafficflowDynamicPricingAddonL10n',
			array(
				'discountType'        => function_exists( 'pll__' ) ? pll__( 'Discount Type:' ) : 'Discount Type:',
				'none'                => function_exists( 'pll__' ) ? pll__( 'None' ) : 'None',
				'fixed'               => function_exists( 'pll__' ) ? pll__( 'Price Discount' ) : 'Price Discount',
				'percentage'          => function_exists( 'pll__' ) ? pll__( 'Percentage Discount' ) : 'Percentage Discount',
				'discountValue'       => function_exists( 'pll__' ) ? pll__( 'Discount Value:' ) : 'Discount Value:',
				'enterFixedAmount'    => function_exists( 'pll__' ) ? pll__( 'Enter price to discount' ) : 'Enter price to discount',
				'enterPercentage'     => function_exists( 'pll__' ) ? pll__( 'Enter percentage to discount' ) : 'Enter percentage to discount',
				'discountDates'       => 'Discount dates: (Inclusive)',
				'discountDateHint'    => 'Leave both fields blank to not restrict this discount to a date range',
				'datePlaceholderFrom' => 'From… YYYY-MM-DD',
				'datePlaceholderTo'   => 'To… YYYY-MM-DD',
			)
		);

		// Enqueue admin styles.
		wp_enqueue_style(
			'trafficflow-dynamic-pricing-addon-admin',
			TRAFFICFLOW_DYNAMIC_PRICING_ADDON_URL . 'assets/css/admin.css',
			array(),
			filemtime( TRAFFICFLOW_DYNAMIC_PRICING_ADDON_PATH . 'assets/css/admin.css' )
		);
	}

	/**
	 * Skip the pricing panel save handlers for users who cannot see that panel.
	 *
	 * Dynamic Pricing renders its panel only for users who can manage dynamic
	 * pricing, but deletes `_pricing_rules` on every save that lacks its fields.
	 * Price Based on Country Pro does the same for the zone rules it adds to that
	 * panel. Both handlers are removed for the current save of such a user.
	 *
	 * @since 1.2.4
	 * @return void
	 */
	public function tfdpa_keep_hidden_pricing_rules(): void {
		if ( apply_filters( 'current_user_can_manage_dynamic_pricing', current_user_can( 'manage_woocommerce' ) ) ) {
			return;
		}

		global $wp_filter;

		$hook = 'woocommerce_process_product_meta';
		if ( empty( $wp_filter[ $hook ] ) || ! ( $wp_filter[ $hook ] instanceof WP_Hook ) ) {
			return;
		}

		foreach ( $wp_filter[ $hook ]->callbacks as $priority => $priority_group ) {
			foreach ( $priority_group as $callback ) {
				if ( isset( $callback['function'] ) && $this->tfdpa_is_pricing_panel_save( $callback['function'] ) ) {
					remove_action( $hook, $callback['function'], $priority );
				}
			}
		}
	}

	/**
	 * Whether a callback is the Dynamic Pricing or Price Based on Country Pro panel save handler.
	 *
	 * @since 1.2.4
	 * @param mixed $callback Registered callback.
	 * @return bool
	 */
	private function tfdpa_is_pricing_panel_save( $callback ): bool {
		if ( ! is_array( $callback ) || 2 !== count( $callback ) ) {
			return false;
		}

		list( $target, $method ) = array_values( $callback );

		if ( 'process_meta_box' === $method ) {
			return is_a( $target, 'woocommerce_product_pricing_rules_admin', true );
		}

		if ( 'save_meta_data' === $method ) {
			return is_a( $target, 'WCPBC_Dynamic_Pricing_Pro', true );
		}

		return false;
	}

	/**
	 * Save role-based discount data when product is saved.
	 * Persists to this product and, when Polylang is active, to each linked translation the user can edit.
	 *
	 * @since 1.0.0
	 * @param int $post_id The product post ID.
	 * @return void
	 */
	public function tfdpa_save_product_role_discounts( int $post_id ): void {
		// Verify nonce for security.
		if ( ! isset( $_POST['woocommerce_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['woocommerce_meta_nonce'] ) ), 'woocommerce_save_data' ) ) {
			return;
		}

		// Check user permissions.
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		// Process discount type data.
		if ( isset( $_POST['trafficflow_discount_type'] ) && is_array( $_POST['trafficflow_discount_type'] ) ) {
			$discount_types  = array_map( 'sanitize_text_field', wp_unslash( $_POST['trafficflow_discount_type'] ) );
			$discount_values = isset( $_POST['trafficflow_discount_value'] ) && is_array( $_POST['trafficflow_discount_value'] )
				? array_map( 'sanitize_text_field', wp_unslash( $_POST['trafficflow_discount_value'] ) )
				: array();
			$dates_from      = isset( $_POST['trafficflow_discount_date_from'] ) && is_array( $_POST['trafficflow_discount_date_from'] )
				? array_map( 'sanitize_text_field', wp_unslash( $_POST['trafficflow_discount_date_from'] ) )
				: array();
			$dates_to        = isset( $_POST['trafficflow_discount_date_to'] ) && is_array( $_POST['trafficflow_discount_date_to'] )
				? array_map( 'sanitize_text_field', wp_unslash( $_POST['trafficflow_discount_date_to'] ) )
				: array();

			$this->tfdpa_persist_role_discounts_for_product( $post_id, $discount_types, $discount_values, $dates_from, $dates_to );

			if ( function_exists( 'pll_get_post_translations' ) ) {
				$translations = pll_get_post_translations( $post_id );
				if ( is_array( $translations ) ) {
					foreach ( $translations as $tr_id ) {
						$tr_id = (int) $tr_id;
						if ( $tr_id <= 0 || $tr_id === $post_id ) {
							continue;
						}
						if ( ! current_user_can( 'edit_post', $tr_id ) ) {
							continue;
						}
						$this->tfdpa_persist_role_discounts_for_product( $tr_id, $discount_types, $discount_values, $dates_from, $dates_to );
					}
				}
			}
		}
	}

	/**
	 * Normalize a submitted campaign date.
	 *
	 * Anything that is not a real `YYYY-MM-DD` calendar date is treated as absent,
	 * so a malformed value can never persist into a window the frontend evaluates.
	 *
	 * @since 1.2.0
	 * @param string $value Raw submitted value.
	 * @return string The validated date, or an empty string when absent/invalid.
	 */
	private function tfdpa_sanitize_campaign_date( string $value ): string {
		$value = trim( $value );

		if ( '' === $value || ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $value, $matches ) ) {
			return '';
		}

		if ( ! checkdate( (int) $matches[2], (int) $matches[3], (int) $matches[1] ) ) {
			return '';
		}

		return $value;
	}

	/**
	 * Resolve the campaign window to persist for one pricing group.
	 *
	 * An inverted range can never match, so both bounds are dropped rather than
	 * saving a window that would silently disable the discount forever.
	 *
	 * @since 1.2.0
	 * @param string $raw_from Raw submitted start date.
	 * @param string $raw_to   Raw submitted end date.
	 * @return array{date_from: string, date_to: string}
	 */
	private function tfdpa_resolve_campaign_window( string $raw_from, string $raw_to ): array {
		$date_from = $this->tfdpa_sanitize_campaign_date( $raw_from );
		$date_to   = $this->tfdpa_sanitize_campaign_date( $raw_to );

		if ( '' !== $date_from && '' !== $date_to && $date_to < $date_from ) {
			return array(
				'date_from' => '',
				'date_to'   => '',
			);
		}

		return array(
			'date_from' => $date_from,
			'date_to'   => $date_to,
		);
	}

	/**
	 * Remove TrafficFlow discount meta keys from Polylang synchronized field list (live sync on save).
	 *
	 * @since 1.0.1
	 *
	 * @param string[] $keys  Meta keys Polylang would copy between translations.
	 * @param bool     $sync  True when syncing linked translations on save.
	 * @param int      $from  Source post ID.
	 * @param int      $to    Target post ID.
	 * @param string   $lang  Target language slug.
	 * @return string[]
	 */
	public function tfdpa_exclude_discount_meta_from_polylang_sync( $keys, $sync, $from, $to, $lang ) {
		unset( $from, $to, $lang ); // Polylang filter args (unused; required for callback arity).
		if ( ! $sync || ! is_array( $keys ) ) {
			return $keys;
		}
		foreach ( $keys as $i => $key ) {
			if ( is_string( $key ) && str_starts_with( $key, '_trafficflow_role_discounts_' ) ) {
				unset( $keys[ $i ] );
			}
		}
		return array_values( array_unique( $keys ) );
	}

	/**
	 * Write role discount post meta for one product (used for current save + Polylang translations).
	 *
	 * @since 1.0.1
	 *
	 * @param int                   $post_id         The product post ID to write to.
	 * @param array<string, string> $discount_types  Pricing group UID => type (none|fixed|percentage).
	 * @param array<string, string> $discount_values Pricing group UID => raw value string.
	 * @param array<string, string> $dates_from      Pricing group UID => raw campaign start date.
	 * @param array<string, string> $dates_to        Pricing group UID => raw campaign end date.
	 * @return void
	 */
	private function tfdpa_persist_role_discounts_for_product( int $post_id, array $discount_types, array $discount_values, array $dates_from = array(), array $dates_to = array() ): void {
		foreach ( $discount_types as $pricing_group_uid => $discount_type ) {
			$meta_key = '_trafficflow_role_discounts_' . $pricing_group_uid;

			if ( 'none' === $discount_type ) {
				delete_post_meta( $post_id, $meta_key );
				continue;
			}

			$discount_value = isset( $discount_values[ $pricing_group_uid ] ) ? (float) $discount_values[ $pricing_group_uid ] : 0;

			if ( 'percentage' === $discount_type && $discount_value > 100 ) {
				$discount_value = 100;
			}

			if ( $discount_value < 0 ) {
				$discount_value = 0;
			}

			$discount_data = array(
				'discount_type'  => $discount_type,
				'discount_value' => $discount_value,
			);

			$window = $this->tfdpa_resolve_campaign_window(
				isset( $dates_from[ $pricing_group_uid ] ) ? (string) $dates_from[ $pricing_group_uid ] : '',
				isset( $dates_to[ $pricing_group_uid ] ) ? (string) $dates_to[ $pricing_group_uid ] : ''
			);

			if ( '' !== $window['date_from'] ) {
				$discount_data['date_from'] = $window['date_from'];
			}

			if ( '' !== $window['date_to'] ) {
				$discount_data['date_to'] = $window['date_to'];
			}

			if ( $discount_data['discount_value'] > 0 ) {
				update_post_meta( $post_id, $meta_key, wp_json_encode( $discount_data ) );
			} else {
				delete_post_meta( $post_id, $meta_key );
			}
		}
	}

	/**
	 * Get the base language post ID for multilingual sync (Polylang).
	 *
	 * @since 1.0.0
	 * @param int    $post_id   The post ID.
	 * @param string $base_lang Base language code (default 'de').
	 * @return int The base language post ID.
	 */
	private function tfdpa_get_base_lang_post_id( int $post_id, string $base_lang = 'de' ): int {
		if ( $post_id <= 0 ) {
			return $post_id;
		}
		if ( function_exists( 'pll_get_post' ) ) {
			$base_id = pll_get_post( $post_id, $base_lang );
			return ( $base_id && $base_id > 0 ) ? (int) $base_id : $post_id;
		}
		return $post_id;
	}

	/**
	 * Load and output existing role-based discount data for JavaScript.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function tfdpa_load_product_role_discounts(): void {
		global $post;

		if ( ! $post || 'product' !== $post->post_type ) {
			return;
		}

		// Avoid adding inline script twice (we hook to both pricing and data panels).
		static $loaded = false;
		if ( $loaded ) {
			return;
		}

		// Load discount meta from base language product so translations display the same values.
		$base_lang      = (string) apply_filters( 'trafficflow_dynamic_pricing_addon_default_language', 'de' );
		$load_from_id   = $this->tfdpa_get_base_lang_post_id( (int) $post->ID, $base_lang );
		$meta_keys      = get_post_meta( $load_from_id );
		$role_discounts = array();

		foreach ( $meta_keys as $meta_key => $meta_values ) {
			if ( strpos( $meta_key, '_trafficflow_role_discounts_' ) === 0 && isset( $meta_values[0] ) ) {
				$pricing_group_uid = str_replace( '_trafficflow_role_discounts_', '', $meta_key );
				$discount_data     = json_decode( $meta_values[0], true );

				if ( $discount_data ) {
					$role_discounts[ $pricing_group_uid ] = $discount_data;
				}
			}
		}

		// Always output so admin.js can read it (empty object when no discounts).
		$loaded = true;
		wp_add_inline_script(
			'trafficflow-dynamic-pricing-addon-admin',
			'window.trafficflowDynamicPricingAddonExistingDiscounts = ' . wp_json_encode( $role_discounts ) . ';',
			'before'
		);
	}
}

// Initialise the admin class.
new TrafficFlow_Dynamic_Pricing_Addon_Admin();
