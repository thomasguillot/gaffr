<?php
/**
 * Tests that a block of another plugin can follow a live blog.
 *
 * @package gaffr
 */

/**
 * A block with a list of names. An entry of the kind "list-first" puts one on top.
 */
class Gaffr_Follower_Test extends WP_UnitTestCase {

	const NAME     = 'test-list/names';
	const LIVEBLOG = 'names-live-1';

	/**
	 * Post with the block.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * Register the block, the kind and the follower, as another plugin would.
	 */
	public function set_up() {
		parent::set_up();
		$text = array(
			'type'    => 'string',
			'default' => '',
		);
		register_block_type(
			self::NAME,
			array(
				'attributes'      => array(
					'source'       => $text,
					'liveblogId'   => $text,
					'followsSince' => array(
						'type'    => 'number',
						'default' => 0,
					),
					'note'         => $text,
					'names'        => array(
						'type'    => 'array',
						'default' => array(),
					),
				),
				'render_callback' => static fn( $attributes ) => $attributes['names'] ? '<ol ' . get_block_wrapper_attributes() . '><li>' . implode( '</li><li>', array_map( 'esc_html', $attributes['names'] ) ) . '</li></ol>' : '',
			)
		);
		add_filter(
			'gaffr_kinds',
			static fn( $kinds ) => $kinds + array(
				'list-first' => array(
					'label'      => 'First',
					'subject'    => 'Name',
					'value'      => 'Reason',
					'value_text' => 'for %s',
				),
			)
		);
		add_filter(
			'gaffr_followers',
			static fn( $followers ) => $followers + array(
				self::NAME => array(
					'fields'   => array( 'names' ),
					'subjects' => static fn( $attributes ) => array_map( static fn( $name ) => array( 'value' => $name ), $attributes['names'] ),
					'follow'   => static function ( $attributes, $entries ) {
						$problems = array();
						foreach ( $entries as $entry ) {
							if ( 'list-first' !== $entry['kind'] ) {
								continue;
							}
							if ( ! in_array( $entry['player'], $attributes['names'], true ) ) {
								$problems[ $entry['id'] ] = 'Nobody has this name.';
								continue;
							}
							$attributes['names'] = array_merge( array( $entry['player'] ), array_values( array_diff( $attributes['names'], array( $entry['player'] ) ) ) );
						}
						return compact( 'attributes', 'problems' );
					},
				),
			)
		);
		$this->post_id = self::factory()->post->create( array( 'post_content' => $this->get_block( array( 'names' => array( 'Ann', 'Bob', 'Cy' ) ) ) . $this->get_liveblog() ) );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
	}

	/**
	 * Remove the block.
	 */
	public function tear_down() {
		unregister_block_type( self::NAME );
		parent::tear_down();
	}

	/**
	 * Get the markup of the list.
	 *
	 * @param array $attributes Attributes.
	 * @return string
	 */
	private function get_block( $attributes ) {
		return get_comment_delimited_block_content( self::NAME, $attributes, '' );
	}

	/**
	 * Get the markup of a live blog.
	 *
	 * @param string $id Its ID.
	 * @return string
	 */
	private function get_liveblog( $id = self::LIVEBLOG ) {
		return get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => $id ), '' );
	}

	/**
	 * Send a request about the live blog.
	 *
	 * @param string $method Method.
	 * @param string $path   Path after that of the live blog.
	 * @param array  $params Parameters.
	 * @return WP_REST_Response
	 */
	private function send( $method, $path = '', $params = array() ) {
		$request = new WP_REST_Request( $method, '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::LIVEBLOG . $path );
		if ( 'GET' === $method ) {
			$request->set_query_params( $params );
		} else {
			$request->set_body_params( $params );
		}
		return rest_do_request( $request );
	}

	/**
	 * Publish an entry about a name.
	 *
	 * @param string $name Name.
	 * @param array  $more Other fields.
	 * @return array Entry.
	 */
	private function enter( $name, $more = array() ) {
		$fields = array(
			'kind'   => 'list-first',
			'player' => $name,
		);
		return $this->send( 'POST', '/entries', $more + $fields )->get_data();
	}

	/**
	 * Publish names without saving the post.
	 *
	 * @param string[]    $names   Names.
	 * @param string|null $version Version they were based on.
	 * @return WP_REST_Response
	 */
	private function publish( $names, $version = null ) {
		return $this->send(
			'PUT',
			'',
			array(
				'follower' => array(
					'name'       => self::NAME,
					'attributes' => array(
						'names' => $names,
						'note'  => 'Not a field',
					),
					'version'    => $version,
				),
			)
		);
	}

	/**
	 * Get the names on the page, and check that open pages get the same.
	 *
	 * @return string Names, with a space between them.
	 */
	private function get_names() {
		$this->go_to( get_permalink( $this->post_id ) );
		the_post();
		$read = static fn( $html ) => implode( ' ', array_map( 'wp_strip_all_tags', preg_match( '#<ol [^>]*data-gaffr-block="test-list/names".*?</ol>#s', $html, $list ) ? explode( '</li>', $list[0] ) : array() ) );
		$page = trim( $read( do_blocks( get_post( $this->post_id )->post_content ) ) );
		$open = $this->send( 'GET', '/updates' )->get_data()['blocks'][ self::NAME ];
		$this->assertSame( $page, trim( $read( $open ) ) );
		$this->assertStringContainsString( 'data-gaffr-follows="' . $this->post_id . '/' . self::LIVEBLOG . '"', $open );
		return $page;
	}

	/**
	 * Get what the editor gets.
	 *
	 * @return array
	 */
	private function get_state() {
		return ( (array) $this->send( 'GET', '', array( 'counted' => 1 ) )->get_data()['followers'] )[ self::NAME ];
	}

	/**
	 * An entry changes the block. Editing, deleting and restoring it does the rest.
	 */
	public function test_entries() {
		$this->assertSame( 'Ann Bob Cy', $this->get_names() );
		$entry = $this->enter( 'Cy', array( 'value' => 'speed' ) );
		$this->assertSame( array( 'Cy', 'speed', 'Cy · for speed' ), array( $entry['player'], $entry['value'], $entry['who'] ) );
		$this->enter( 'Bob' );
		$this->assertSame( 'Bob Cy Ann', $this->get_names() );

		$this->send( 'PUT', '/entries/' . $entry['id'], array( 'player' => 'Ann' ) );
		$this->assertSame( 'Bob Ann Cy', $this->get_names() );
		$this->send( 'DELETE', '/entries/' . $entry['id'] );
		$this->assertSame( 'Bob Ann Cy', $this->get_names() );
		$this->send( 'POST', '/entries/' . $entry['id'] . '/restore' );
		$this->send( 'PUT', '/entries/' . $entry['id'], array( 'player' => 'Cy' ) );
		$this->assertSame( 'Bob Cy Ann', $this->get_names() );
	}

	/**
	 * What is published without saving the post is the state then. Only later entries
	 * change it, also those of the same second.
	 */
	public function test_update() {
		$old = $this->enter( 'Cy' );
		$this->assertSame( 200, $this->publish( array( 'Dee', 'Ann', 'Bob' ) )->get_status() );
		$this->assertSame( 'Dee Ann Bob', $this->get_names() );
		$this->enter( 'Bob' );
		$this->assertSame( 'Bob Dee Ann', $this->get_names() );
		$this->send( 'PUT', '/entries/' . $old['id'], array( 'player' => 'Ann' ) );
		$this->assertSame( 'Bob Dee Ann', $this->get_names() );
		$this->enter( 'Ann', array( 'date' => time() - HOUR_IN_SECONDS ) );
		$this->assertSame( 'Bob Dee Ann', $this->get_names() );

		$state = $this->get_state();
		$this->assertTrue( $state['isUpdated'] );
		$this->assertSame( array( 'names' => array( 'Dee', 'Ann', 'Bob' ) ), (array) $state['before'] );
		$this->assertSame( array( 'names' => array( 'Bob', 'Dee', 'Ann' ) ), (array) $state['attributes'] );
	}

	/**
	 * Nobody overwrites what somebody else did meanwhile without knowing.
	 */
	public function test_two_editors() {
		$version = $this->get_state()['version'];
		$this->enter( 'Bob' );
		$refused = $this->publish( array( 'Cy' ), $version );
		$this->assertSame( array( 409, 'gaffr_follower_changed' ), array( $refused->get_status(), $refused->get_data()['code'] ) );
		$this->assertSame( 'Bob Ann Cy', $this->get_names() );
		$this->assertSame( 200, $this->publish( array( 'Cy' ), $this->get_state()['version'] )->get_status() );
		$this->assertSame( 'Cy', $this->get_names() );
	}

	/**
	 * The editor gets the names to choose from, and why an entry changes nothing.
	 */
	public function test_what_the_editor_gets() {
		$entry = $this->enter( 'Zoe' );
		$state = $this->get_state();
		$this->assertSame( array( 'Ann', 'Bob', 'Cy' ), array_column( $state['subjects'], 'value' ) );
		$this->assertSame( array( $entry['id'] => 'Nobody has this name.' ), (array) $state['problems'] );
		$this->assertFalse( $state['isUpdated'] );
	}

	/**
	 * Of several blocks, the one that was chosen follows, or else the first without a
	 * choice.
	 */
	public function test_which_one_follows() {
		$typed  = array(
			'names'  => array( 'Typed' ),
			'source' => 'manual',
		);
		$first  = array( 'names' => array( 'First' ) );
		$chosen = array(
			'names'  => array( 'Chosen' ),
			'source' => 'liveblog',
		);
		foreach ( array(
			'First'  => array( $typed, $first, $first ),
			'Chosen' => array( $first, $typed, $chosen ),
		) as $name => $blocks ) {
			$this->post_id = self::factory()->post->create( array( 'post_content' => $this->get_liveblog() . implode( array_map( array( $this, 'get_block' ), $blocks ) ) ) );
			$this->assertSame( $name, $this->get_names() );
		}
		$this->post_id = self::factory()->post->create( array( 'post_content' => $this->get_liveblog() . $this->get_block( $typed ) ) );
		$this->assertArrayNotHasKey( 'blocks', $this->send( 'GET', '/updates' )->get_data() );
	}

	/**
	 * A block that followed nothing for a while starts from what it has then.
	 */
	public function test_follows_since() {
		$this->enter( 'Cy', array( 'date' => time() - HOUR_IN_SECONDS ) );
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => $this->get_liveblog() . $this->get_block(
					array(
						'names'        => array( 'Ann', 'Bob', 'Cy' ),
						'source'       => 'liveblog',
						'followsSince' => time() - MINUTE_IN_SECONDS,
					)
				),
			)
		);
		$this->assertSame( 'Ann Bob Cy', $this->get_names() );
		$this->enter( 'Bob' );
		$this->assertSame( 'Bob Ann Cy', $this->get_names() );
	}

	/**
	 * One that is still empty leaves a place for what comes, and one in a synced pattern
	 * follows too.
	 */
	public function test_empty_and_in_a_pattern() {
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => $this->get_liveblog() . '<!-- wp:block {"ref":' . self::factory()->post->create(
					array(
						'post_type'    => 'wp_block',
						'post_content' => $this->get_block( array() ),
					)
				) . '} /-->',
			)
		);
		$this->go_to( get_permalink( $this->post_id ) );
		the_post();
		$this->assertStringContainsString( '<div data-gaffr-block="test-list/names" data-gaffr-follows="' . $this->post_id . '/' . self::LIVEBLOG . '" hidden></div>', do_blocks( get_post( $this->post_id )->post_content ) );
		$this->publish( array( 'Ann' ) );
		$this->assertSame( 'Ann', $this->get_names() );
	}

	/**
	 * Only people who can edit the post publish, only fields of the right type, and
	 * only for a block that is there.
	 */
	public function test_refuses() {
		$this->assertSame( 400, $this->publish( 'text' )->get_status() );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 403, $this->publish( array( 'Mallory' ) )->get_status() );
		$this->assertSame( 'Ann Bob Cy', $this->get_names() );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => $this->get_liveblog(),
			)
		);
		$this->assertSame( 400, $this->publish( array( 'Ann' ) )->get_status() );
	}

	/**
	 * An update clears stored answers, like an entry does.
	 */
	public function test_update_raises_the_revision() {
		$before = $this->send( 'GET', '/updates' )->get_data()['revision'];
		$this->publish( array( 'Cy' ) );
		$this->assertGreaterThan( $before, $this->send( 'GET', '/updates' )->get_data()['revision'] );
	}
}
