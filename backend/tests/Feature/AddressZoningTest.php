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

class AddressZoningTest extends TestCase
{
    use RefreshDatabase;

    private const SHOP_LAT = 8.9475;
    private const SHOP_LNG = 125.5406;

    private function configureShop(): void
    {
        ShopSetting::query()->firstOrFail()->update([
            'latitude' => self::SHOP_LAT,
            'longitude' => self::SHOP_LNG,
        ]);
    }

    private function configureBands(): void
    {
        DeliveryZone::create(['name' => 'Zone 1', 'priority_order' => 1, 'radius_km' => 1.00, 'is_active' => true]);
        DeliveryZone::create(['name' => 'Zone 2', 'priority_order' => 2, 'radius_km' => 2.00, 'is_active' => true]);
    }

    public function test_a_new_address_is_zoned_without_staff_involvement(): void
    {
        $this->configureShop();
        $this->configureBands();
        Barangay::create(['name' => 'Tandang Sora', 'latitude' => 8.9525, 'longitude' => 125.5406]);

        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        // No pin is sent, and none is accepted: the barangay the shop has
        // already placed is what the distance is measured to.
        $response = $this->postJson('/api/addresses', [
            'address' => 'Purok 3, Tandang Sora',
            'zone' => 'Tandang Sora',
        ])->assertCreated();

        $zoneId = $response->json('address.delivery_zone_id');

        $this->assertNotNull($zoneId);
        $this->assertSame('Zone 1', DeliveryZone::find($zoneId)->name);
    }

    public function test_a_new_address_is_zoned_from_its_barangay_when_there_is_no_pin(): void
    {
        $this->configureShop();
        $this->configureBands();
        Barangay::create(['name' => 'Ampayon', 'latitude' => 8.9601, 'longitude' => 125.5406]);

        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        $zoneId = $this->postJson('/api/addresses', [
            'address' => 'Purok 3',
            'zone' => 'Ampayon',
        ])->assertCreated()->json('address.delivery_zone_id');

        $this->assertSame('Zone 2', DeliveryZone::find($zoneId)->name);
    }

    public function test_an_unresolvable_new_address_is_simply_left_unzoned(): void
    {
        $this->configureShop();
        $this->configureBands();

        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        $this->postJson('/api/addresses', [
            'address' => 'Somewhere with no pin and no known barangay',
            'zone' => 'Unpinned Barangay',
        ])->assertCreated()->assertJsonPath('address.delivery_zone_id', null);
    }

    public function test_a_manually_assigned_zone_survives_an_edit_that_cannot_be_resolved(): void
    {
        // No shop coordinates and no bands: nothing can be resolved at all.
        // This is the state every existing deployment is in before setup, and
        // the zone a staff member assigned by hand must not be lost.
        $manual = DeliveryZone::create(['name' => 'Barangay Ampayon', 'priority_order' => 1, 'is_active' => true]);

        $customer = User::factory()->create(['role' => 'customer']);
        $address = Address::create([
            'user_id' => $customer->id,
            'label' => 'Home',
            'address' => 'Purok 3, Ampayon',
            'zone' => 'Ampayon',
            'delivery_zone_id' => $manual->id,
        ]);

        Sanctum::actingAs($customer);

        $this->putJson("/api/addresses/{$address->id}", [
            'address' => 'Purok 3, Ampayon',
            'zone' => 'Ampayon',
            'notes' => 'Gate is on the left',
        ])->assertOk();

        $this->assertSame($manual->id, $address->fresh()->delivery_zone_id);
    }

    public function test_moving_to_another_barangay_re_derives_the_zone(): void
    {
        $this->configureShop();
        $this->configureBands();
        Barangay::create(['name' => 'Near', 'latitude' => 8.9480, 'longitude' => 125.5406]);
        Barangay::create(['name' => 'Far', 'latitude' => 8.9601, 'longitude' => 125.5406]);

        $customer = User::factory()->create(['role' => 'customer']);
        $address = Address::create([
            'user_id' => $customer->id,
            'label' => 'Home',
            'address' => 'Purok 3',
            'zone' => 'Near',
        ]);

        Sanctum::actingAs($customer);
        $this->putJson("/api/addresses/{$address->id}", [
            'address' => 'Purok 3',
            'zone' => 'Near',
        ])->assertOk();

        $this->assertSame('Zone 1', $address->fresh()->deliveryZone->name);

        // Move out to a barangay past the first band.
        $moved = $this->putJson("/api/addresses/{$address->id}", [
            'address' => 'Purok 3',
            'zone' => 'Far',
        ])->assertOk()->json('address');

        $this->assertSame('Zone 2', DeliveryZone::find($moved['delivery_zone_id'])->name);
    }

    public function test_coordinates_outside_the_valid_range_are_rejected(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        $this->postJson('/api/addresses', [
            'address' => 'Purok 3',
            'latitude' => 120.0,
            'longitude' => 125.5406,
        ])->assertUnprocessable();
    }
}
