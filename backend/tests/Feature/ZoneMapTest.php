<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\ShopSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ZoneMapTest extends TestCase
{
    use RefreshDatabase;

    private const SHOP_LAT = 8.9512697;
    private const SHOP_LNG = 125.5344811;

    private function setUpShopAndBands(): void
    {
        ShopSetting::query()->firstOrFail()->update([
            'name' => 'Hydro Wash',
            'latitude' => self::SHOP_LAT,
            'longitude' => self::SHOP_LNG,
        ]);

        DeliveryZone::create(['name' => 'Zone 1', 'priority_order' => 1, 'radius_km' => 1.00, 'is_active' => true]);
        DeliveryZone::create(['name' => 'Zone 2', 'priority_order' => 2, 'radius_km' => 2.00, 'is_active' => true]);
        DeliveryZone::create(['name' => 'Zone 3', 'priority_order' => 3, 'is_catch_all' => true, 'is_active' => true]);
    }

    public function test_the_map_payload_carries_the_shop_bands_and_addresses(): void
    {
        $this->setUpShopAndBands();
        Barangay::create(['name' => 'Holy Redeemer', 'latitude' => 8.9581630, 'longitude' => 125.5288442]);

        $customer = User::factory()->create(['role' => 'customer', 'name' => 'Rosa Cruz']);
        Address::create([
            'user_id' => $customer->id,
            'label' => 'Home',
            'address' => 'Purok 2',
            'zone' => 'Holy Redeemer',
        ]);

        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));

        $payload = $this->getJson('/api/staff/zone-map')->assertOk()->json();

        $this->assertSame('Hydro Wash', $payload['shop']['name']);
        $this->assertEqualsWithDelta(self::SHOP_LAT, $payload['shop']['latitude'], 0.0000001);
        $this->assertCount(3, $payload['bands']);
        $this->assertTrue($payload['bands'][2]['is_catch_all']);
        $this->assertCount(1, $payload['addresses']);

        $plotted = $payload['addresses'][0];
        $this->assertSame('Rosa Cruz', $plotted['customer']);
        $this->assertSame('barangay', $plotted['position_source']);
        // Holy Redeemer sits almost exactly 1 km from this shop.
        $this->assertEqualsWithDelta(0.99, $plotted['distance_km'], 0.08);
    }

    public function test_an_address_with_no_position_is_reported_as_unplaced(): void
    {
        $this->setUpShopAndBands();

        $customer = User::factory()->create(['role' => 'customer']);
        Address::create([
            'user_id' => $customer->id,
            'label' => 'Home',
            'address' => 'Somewhere unpinned',
            'zone' => 'Unknown Barangay',
        ]);

        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));

        $payload = $this->getJson('/api/staff/zone-map')->assertOk()->json();

        $this->assertSame(1, $payload['unplaced_count']);
        $this->assertNull($payload['addresses'][0]['latitude']);
        $this->assertNull($payload['addresses'][0]['distance_km']);
    }

    public function test_customers_cannot_read_the_zone_map(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        $this->getJson('/api/staff/zone-map')->assertForbidden();
    }

    public function test_staff_can_place_the_shop(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));

        $this->putJson('/api/staff/shop-location', [
            'name' => 'Hydro Wash',
            'latitude' => self::SHOP_LAT,
            'longitude' => self::SHOP_LNG,
        ])->assertOk();

        $shop = ShopSetting::query()->firstOrFail();
        $this->assertSame('Hydro Wash', $shop->name);
        $this->assertEqualsWithDelta(self::SHOP_LAT, (float) $shop->latitude, 0.0000001);
    }

    public function test_an_impossible_shop_coordinate_is_rejected(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));

        $this->putJson('/api/staff/shop-location', [
            'latitude' => 999,
            'longitude' => 125.5,
        ])->assertUnprocessable();
    }

    public function test_customers_cannot_move_the_shop(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        $this->putJson('/api/staff/shop-location', [
            'latitude' => self::SHOP_LAT,
            'longitude' => self::SHOP_LNG,
        ])->assertForbidden();
    }

    public function test_pinning_the_same_barangay_twice_moves_it_rather_than_duplicating(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));

        $this->postJson('/api/staff/barangays', [
            'name' => 'Ampayon', 'latitude' => 8.9568359, 'longitude' => 125.6048488,
        ])->assertCreated();

        $this->postJson('/api/staff/barangays', [
            'name' => 'Ampayon', 'latitude' => 8.9580641, 'longitude' => 125.6011834,
        ])->assertOk();

        $this->assertSame(1, Barangay::query()->count());
        $this->assertEqualsWithDelta(8.9580641, (float) Barangay::query()->firstOrFail()->latitude, 0.0000001);
    }

    public function test_staff_can_remove_a_pinned_barangay(): void
    {
        $barangay = Barangay::create(['name' => 'Ampayon', 'latitude' => 8.95, 'longitude' => 125.60]);

        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));

        $this->deleteJson("/api/staff/barangays/{$barangay->id}")->assertOk();

        $this->assertSame(0, Barangay::query()->count());
    }
}
