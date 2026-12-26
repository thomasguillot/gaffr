<?php
/**
 * Tests the form guide.
 *
 * @package gaffr
 */

/**
 * Results as child blocks.
 */
class Gaffr_Form_Guide_Test extends WP_UnitTestCase {

	/**
	 * Results print the letters and names set on the form guide.
	 */
	public function test_results_use_the_labels_of_the_form_guide() {
		$html = do_blocks( '<!-- wp:gaffr/form-guide {"labels":{"win":"V","winName":"Victory"}} --><!-- wp:gaffr/form-result {"result":"win","opponent":"Visitors","score":"2–0"} /--><!-- /wp:gaffr/form-guide -->' );
		$this->assertStringContainsString( '<span aria-hidden="true">V</span>', $html );
		$this->assertStringContainsString( 'Victory, Visitors 2–0', $html );
	}

	/**
	 * A result that is not chosen yet, or malformed, is left out. It is not a win.
	 */
	public function test_results_without_a_result_print_nothing() {
		$this->assertSame( '', do_blocks( '<!-- wp:gaffr/form-guide --><!-- wp:gaffr/form-result {"opponent":"Visitors"} /--><!-- wp:gaffr/form-result {"result":["x"]} /--><!-- /wp:gaffr/form-guide -->' ) );
	}
}
