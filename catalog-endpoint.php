<?php
/**
 * Plugin Name: West Cork Sales App Catalogue
 */
defined('ABSPATH') || exit;

add_action('rest_api_init', static function () {
    register_rest_route('west-cork-sales/v1', '/listings', array(
        'methods' => WP_REST_Server::READABLE,
        'permission_callback' => '__return_true',
        'args' => array(
            'page' => array('type' => 'integer', 'default' => 1, 'minimum' => 1, 'maximum' => 1000),
            'search' => array('type' => 'string', 'default' => '', 'maxLength' => 100, 'sanitize_callback' => 'sanitize_text_field'),
            'category' => array('type' => 'string', 'default' => '', 'maxLength' => 100, 'sanitize_callback' => 'sanitize_title'),
        ),
        'callback' => static function (WP_REST_Request $request) {
            $args = array(
                'post_type' => 'wcs_listing',
                'post_status' => 'publish',
                'has_password' => false,
                'posts_per_page' => 24,
                'paged' => $request['page'],
                's' => $request['search'],
                'orderby' => array('date' => 'DESC', 'ID' => 'DESC'),
                'meta_query' => array(array('key' => '_wcs_hidden', 'compare' => 'NOT EXISTS')),
            );
            if ($request['category'] !== '') {
                $args['tax_query'] = array(array(
                    'taxonomy' => 'wcs_category', 'field' => 'slug', 'terms' => $request['category'],
                ));
            }
            $query = new WP_Query($args);
            $items = array();
            foreach ($query->posts as $listing) {
                $id = $listing->ID;
                $image_id = get_post_thumbnail_id($id);
                $images = array_unique(array_filter(array_merge(
                    array($image_id), array_map('absint', (array) get_post_meta($id, '_wcs_gallery', true))
                )));
                $photos = array();
                foreach ($images as $image) {
                    $url = wp_get_attachment_image_url($image, 'large');
                    if ($url) { $photos[] = set_url_scheme($url, 'https'); }
                }
                $items[] = array(
                    'id' => $id,
                    'title' => get_the_title($listing),
                    'price' => wp_strip_all_tags(wcs_listing_price($id)),
                    'condition' => (string) get_post_meta($id, '_wcs_condition', true),
                    'status' => wcs_states()[get_post_meta($id, '_wcs_status', true)] ?? 'Available',
                    'description' => trim(wp_strip_all_tags(strip_shortcodes($listing->post_content))),
                    'photos' => $photos,
                    'url' => set_url_scheme(get_permalink($listing), 'https'),
                );
            }
            $terms = get_terms(array('taxonomy' => 'wcs_category', 'hide_empty' => false));
            $categories = array();
            if (!is_wp_error($terms)) {
                foreach ($terms as $term) {
                    $categories[] = array('id' => $term->slug, 'name' => $term->name);
                }
            }
            return rest_ensure_response(array(
                'items' => $items, 'categories' => $categories,
                'hasMore' => $request['page'] < $query->max_num_pages,
            ));
        },
    ));
});
