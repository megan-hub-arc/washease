<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\ShopSetting;
use App\Models\User;
use App\Services\ZoneResolver;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ZoneResolverTest extends TestCase
{
    use RefreshDatabase;

    /** Butuan City centre, used as the shop for these tests. */
    private const SHOP_LAT = 8.9475;
    private const SHOP_LNG = 125.5406;

    private function shopAt(?float $lat = self::SHOP_LAT, ?float $lng = self::SHOP_LNG): ShopSetting
    {
        $shop = ShopSetting::query()->firstOrFail();
        $shop->update(['latitude' => $lat, 'longitude' => $lng]);

        return $shop->fresh();
    }

    private function bands(): array
    {
        return [
            DeliveryZone::create(['name' => 'Zone 1', 'priority_order' => 1, 'radius_km' => 1.00, 'is_active' => true]),
            DeliveryZone::create(['name' => 'Zone 2', 'priority_order' => 2, 'radius_km' => 2.00, 'is_active' => true]),
            DeliveryZone::create(['name' => 'Zone 3', 'priority_order' => 3, 'radius_km' => 6.00, 'is_active' => true]),
        ];
    }

    private function addressFor(array $attributes = []): Address
    {
        $user = User::factory()->create();

        return Address::create(array_merge([
            'user_id' => $user->id,
            'label' => 'Home',
            'address' => '123 Test Street',
        ], $attributes));
    }

    public function test_haversine_matches_a_known_distance(): void
    {
        $resolver = new ZoneResolver();

        // Butuan City to Cagayan de Oro: about 114 km as the crow flies, against
        // roughly 170 km by road. The gap between those two figures is exactly
        // why the zoning scheme documents air distance as a limitation.
        $distance = $resolver->haversine(8.9475, 125.5406, 8.4542, 124.6319);

        $this->assertEqualsWithDelta(114.0, $distance, 3.0);
    }

    public function test_address_coordinates_decide_the_band(): void
    {
        $this->shopAt();
        $this->bands();

        // About 0.55 km north of the shop.
        $address = $this->addressFor(['latitude' => 8.9525, 'longitude' => 125.5406]);

        $zone = (new ZoneResolver())->resolve($address);

        $this->assertNotNull($zone);
        $this->assertSame('Zone 1', $zone->name);
    }

    public function test_the_smallest_covering_band_wins(): void
    {
        $this->shopAt();
        $this->bands();

        // About 1.4 km north: outside the 1 km band, inside the 2 km band.
        $address = $this->addressFor(['latitude' => 8.9601, 'longitude' => 125.5406]);

        $zone = (new ZoneResolver())->resolve($address);

        $this->assertSame('Zone 2', $zone->name);
    }

    public function test_barangay_point_is_used_when_the_address_has_no_pin(): void
    {
        $this->shopAt();
        $this->bands();

        Barangay::create(['name' => 'Ampayon', 'latitude' => 8.9601, 'longitude' => 125.5406]);

        $address = $this->addressFor(['zone' => 'Ampayon']);

        $zone = (new ZoneResolver())->resolve($address);

        $this->assertSame('Zone 2', $zone->name);
    }

    public function test_barangay_match_ignores_letter_case(): void
    {
        $this->shopAt();
        $this->bands();

        Barangay::create(['name' => 'Ampayon', 'latitude' => 8.9525, 'longitude' => 125.5406]);

        $address = $this->addressFor(['zone' => 'ampayon']);

        $this->assertSame('Zone 1', (new ZoneResolver())->resolve($address)->name);
    }

    public function test_an_address_pin_overrides_its_barangay(): void
    {
        $this->shopAt();
        $this->bands();

        // The barangay sits in the 2 km band, but this address is pinned close in.
        Barangay::create(['name' => 'Ampayon', 'latitude' => 8.9601, 'longitude' => 125.5406]);

        $address = $this->addressFor([
            'zone' => 'Ampayon',
            'latitude' => 8.9480,
            'longitude' => 125.5406,
        ]);

        $this->assertSame('Zone 1', (new ZoneResolver())->resolve($address)->name);
    }

    public function test_a_distance_beyond_every_band_resolves_to_null_without_a_catch_all(): void
    {
        $this->shopAt();
        $this->bands();

        // Cagayan de Oro, far outside the widest radius, with no catch-all set.
        $address = $this->addressFor(['latitude' => 8.4542, 'longitude' => 124.6319]);

        $this->assertNull((new ZoneResolver())->resolve($address));
    }

    public function test_the_catch_all_band_takes_anything_beyond_the_widest_radius(): void
    {
        $this->shopAt();
        $this->bands();
        $outer = DeliveryZone::create([
            'name' => 'Outer', 'priority_order' => 4, 'is_catch_all' => true, 'is_active' => true,
        ]);

        // Ampayon: 7.75 km out, past the 6 km band. Caraga State University is
        // here, so these are real customers, not an edge case.
        $address = $this->addressFor(['latitude' => 8.9568359, 'longitude' => 125.6048488]);

        $this->assertSame($outer->id, (new ZoneResolver())->resolve($address)->id);
    }

    public function test_an_inner_band_still_wins_over_the_catch_all(): void
    {
        $this->shopAt();
        $bands = $this->bands();
        DeliveryZone::create([
            'name' => 'Outer', 'priority_order' => 4, 'is_catch_all' => true, 'is_active' => true,
        ]);

        $address = $this->addressFor(['latitude' => 8.9525, 'longitude' => 125.5406]);

        $this->assertSame($bands[0]->id, (new ZoneResolver())->resolve($address)->id);
    }

    public function test_an_inactive_catch_all_is_not_used(): void
    {
        $this->shopAt();
        $this->bands();
        DeliveryZone::create([
            'name' => 'Outer', 'priority_order' => 4, 'is_catch_all' => true, 'is_active' => false,
        ]);

        $address = $this->addressFor(['latitude' => 8.4542, 'longitude' => 124.6319]);

        $this->assertNull((new ZoneResolver())->resolve($address));
    }

    public function test_resolution_is_null_without_shop_coordinates(): void
    {
        $this->shopAt(null, null);
        $this->bands();

        $address = $this->addressFor(['latitude' => 8.9480, 'longitude' => 125.5406]);

        $this->assertNull((new ZoneResolver())->resolve($address));
    }

    public function test_resolution_is_null_with_no_position_at_all(): void
    {
        $this->shopAt();
        $this->bands();

        $address = $this->addressFor(['zone' => null]);

        $this->assertNull((new ZoneResolver())->resolve($address));
    }

    public function test_an_unpinned_barangay_resolves_to_null(): void
    {
        $this->shopAt();
        $this->bands();

        $address = $this->addressFor(['zone' => 'Nowhere']);

        $this->assertNull((new ZoneResolver())->resolve($address));
    }

    public function test_bands_without_a_radius_are_ignored(): void
    {
        $this->shopAt();
        DeliveryZone::create(['name' => 'Legacy barangay zone', 'priority_order' => 1, 'is_active' => true]);

        $address = $this->addressFor(['latitude' => 8.9480, 'longitude' => 125.5406]);

        $this->assertNull((new ZoneResolver())->resolve($address));
    }

    public function test_inactive_bands_are_ignored(): void
    {
        $this->shopAt();
        DeliveryZone::create(['name' => 'Zone 1', 'priority_order' => 1, 'radius_km' => 1.00, 'is_active' => false]);
        $wider = DeliveryZone::create(['name' => 'Zone 2', 'priority_order' => 2, 'radius_km' => 2.00, 'is_active' => true]);

        $address = $this->addressFor(['latitude' => 8.9480, 'longitude' => 125.5406]);

        $this->assertSame($wider->id, (new ZoneResolver())->resolve($address)->id);
    }

    public function test_a_point_exactly_on_a_boundary_falls_inside_that_band(): void
    {
        $this->shopAt();
        $bands = $this->bands();

        $resolver = new ZoneResolver();

        $this->assertSame($bands[0]->id, $resolver->bandFor(1.00)->id);
        $this->assertSame($bands[1]->id, $resolver->bandFor(2.00)->id);
    }

    public function test_the_placeholder_shop_row_does_not_shadow_the_configured_one(): void
    {
        // The migration ships one row with no coordinates. Anything that adds
        // a located shop alongside it must still be the shop that is measured
        // from, or every address resolves to nothing and no order is ever
        // scheduled for delivery.
        $this->assertDatabaseHas('shop_settings', ['latitude' => null, 'longitude' => null]);

        ShopSetting::create(['name' => 'Hydro Wash', 'latitude' => 8.9512697, 'longitude' => 125.5344811]);
        Barangay::create(['name' => 'Doongan', 'latitude' => 8.9659272, 'longitude' => 125.5185618]);
        $band = DeliveryZone::create(['name' => 'Mid City', 'priority_order' => 2, 'radius_km' => 3.5, 'is_active' => true]);

        $address = Address::create([
            'user_id' => User::factory()->create(['role' => 'customer'])->id,
            'label' => 'Home',
            'address' => 'Purok 4, Doongan',
            'zone' => 'Doongan',
        ]);

        $resolver = new ZoneResolver();

        $this->assertEqualsWithDelta(2.39, $resolver->distanceKm($address), 0.05);
        $this->assertSame($band->id, $resolver->resolve($address)?->id);
    }
}
