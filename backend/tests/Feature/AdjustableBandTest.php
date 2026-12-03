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

/**
 * A band's reach is the shop's own judgement, not a constant. These cover
 * staff changing one and the addresses following it.
 */
class AdjustableBandTest extends TestCase
{
    use RefreshDatabase;

    private function shopAtHydroWash(): void
    {
        ShopSetting::query()->update(['latitude' => 8.9512697, 'longitude' => 125.5344811]);
        Barangay::create(['name' => 'Villa Kananga', 'latitude' => 8.9312659, 'longitude' => 125.5371902]); // 2.24 km
        Barangay::create(['name' => 'Ampayon', 'latitude' => 8.9568359, 'longitude' => 125.6048488]);       // 7.75 km
    }

    private function addressIn(string $barangay): Address
    {
        return Address::create([
            'user_id' => User::factory()->create(['role' => 'customer'])->id,
            'label' => 'Home',
            'address' => "Purok 1, {$barangay}",
            'zone' => $barangay,
        ]);
    }

    private function actAsStaff(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));
    }

    public function test_staff_can_widen_a_band_and_addresses_follow_it(): void
    {
        $this->shopAtHydroWash();
        $inner = DeliveryZone::create(['name' => 'Inner', 'priority_order' => 1, 'radius_km' => 1.0, 'is_active' => true]);
        $mid = DeliveryZone::create(['name' => 'Mid', 'priority_order' => 2, 'radius_km' => 3.5, 'is_active' => true]);

        $address = $this->addressIn('Villa Kananga');
        $address->update(['delivery_zone_id' => $mid->id]);

        $this->actAsStaff();

        // Villa Kananga sits 2.24 km out. Widening the inner band past that
        // should pull the address in, because the smallest covering band wins.
        $this->putJson("/api/staff/delivery-zones/{$inner->id}", ['radius_km' => 2.5])
            ->assertOk()
            ->assertJsonPath('delivery_zone.radius_km', '2.50')
            ->assertJsonPath('addresses_moved', 1);

        $this->assertSame($inner->id, $address->fresh()->delivery_zone_id);
    }

    public function test_narrowing_a_band_pushes_addresses_outward(): void
    {
        $this->shopAtHydroWash();
        $inner = DeliveryZone::create(['name' => 'Inner', 'priority_order' => 1, 'radius_km' => 3.0, 'is_active' => true]);
        $outer = DeliveryZone::create(['name' => 'Outer', 'priority_order' => 2, 'radius_km' => 6.0, 'is_active' => true]);

        $address = $this->addressIn('Villa Kananga');
        $address->update(['delivery_zone_id' => $inner->id]);

        $this->actAsStaff();
        $this->putJson("/api/staff/delivery-zones/{$inner->id}", ['radius_km' => 1.5])->assertOk();

        $this->assertSame($outer->id, $address->fresh()->delivery_zone_id);
    }

    public function test_an_address_nothing_covers_keeps_the_zone_it_had(): void
    {
        $this->shopAtHydroWash();
        $inner = DeliveryZone::create(['name' => 'Inner', 'priority_order' => 1, 'radius_km' => 9.0, 'is_active' => true]);

        $address = $this->addressIn('Ampayon');
        $address->update(['delivery_zone_id' => $inner->id]);

        $this->actAsStaff();

        // Ampayon is 7.75 km out. Pulling the only band in to 2 km leaves it
        // uncovered, and there is no catch-all. Clearing the assignment would
        // drop its orders out of the delivery queue entirely.
        $this->putJson("/api/staff/delivery-zones/{$inner->id}", ['radius_km' => 2.0])->assertOk();

        $this->assertSame($inner->id, $address->fresh()->delivery_zone_id);
    }

    public function test_only_one_band_can_be_the_catch_all(): void
    {
        $this->shopAtHydroWash();
        $first = DeliveryZone::create(['name' => 'Beyond', 'priority_order' => 4, 'is_catch_all' => true, 'is_active' => true]);

        $this->actAsStaff();
        $response = $this->postJson('/api/staff/delivery-zones', [
            'name' => 'Far provinces', 'priority_order' => 5, 'is_catch_all' => true,
        ])->assertCreated();

        $this->assertFalse((bool) $first->fresh()->is_catch_all);
        $this->assertTrue((bool) DeliveryZone::findOrFail($response->json('delivery_zone.id'))->is_catch_all);
        $this->assertSame(1, DeliveryZone::where('is_catch_all', true)->count());
    }

    public function test_a_radius_must_be_a_sane_distance(): void
    {
        $this->shopAtHydroWash();
        $zone = DeliveryZone::create(['name' => 'Inner', 'priority_order' => 1, 'radius_km' => 2.0, 'is_active' => true]);

        $this->actAsStaff();

        foreach ([0, -3, 501, 'wide'] as $radius) {
            $this->putJson("/api/staff/delivery-zones/{$zone->id}", ['radius_km' => $radius])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('radius_km');
        }

        $this->assertSame('2.00', $zone->fresh()->radius_km);
    }
}
