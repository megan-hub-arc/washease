<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\Service;
use App\Models\ShopSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * The zone an address falls into is the delivery queue's primary sort key, so
 * whoever decides an address's position decides who gets delivered to first.
 * These hold that decision away from the customer.
 */
class AddressPinTrustTest extends TestCase
{
    use RefreshDatabase;

    private function butuan(): array
    {
        ShopSetting::query()->update(['latitude' => 8.9512697, 'longitude' => 125.5344811]);
        Barangay::create(['name' => 'Ampayon', 'latitude' => 8.9568359, 'longitude' => 125.6048488]); // 7.75 km

        return [
            'inner' => DeliveryZone::create(['name' => 'Inner', 'priority_order' => 1, 'radius_km' => 2.0, 'is_active' => true]),
            'outer' => DeliveryZone::create(['name' => 'Outer', 'priority_order' => 4, 'radius_km' => 50.0, 'is_active' => true]),
        ];
    }

    public function test_a_customer_cannot_pin_their_own_address(): void
    {
        $this->butuan();
        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        // Claiming the shop's own doorstep would otherwise buy the top of the
        // delivery queue for the price of two numbers in a request body.
        $this->postJson('/api/addresses', [
            'address' => 'Purok 5, Ampayon',
            'zone' => 'Ampayon',
            'latitude' => 8.9512697,
            'longitude' => 125.5344811,
        ])->assertUnprocessable()->assertJsonValidationErrors(['latitude', 'longitude']);

        $this->assertSame(0, Address::count());
    }

    public function test_the_barangay_decides_the_zone_instead(): void
    {
        $zones = $this->butuan();
        Sanctum::actingAs(User::factory()->create(['role' => 'customer']));

        $this->postJson('/api/addresses', [
            'address' => 'Purok 5, Ampayon',
            'zone' => 'Ampayon',
        ])->assertCreated();

        // Ampayon is 7.75 km out, so it lands in the outer band, not the inner.
        $this->assertSame($zones['outer']->id, Address::firstOrFail()->delivery_zone_id);
    }

    public function test_an_existing_pin_survives_an_edit_that_does_not_move_the_place(): void
    {
        $zones = $this->butuan();
        $customer = User::factory()->create(['role' => 'customer']);
        $address = Address::create([
            'user_id' => $customer->id, 'label' => 'Home', 'address' => 'Purok 5, Ampayon',
            'zone' => 'Ampayon', 'latitude' => 8.9568359, 'longitude' => 125.6048488,
            'delivery_zone_id' => $zones['outer']->id,
        ]);

        Sanctum::actingAs($customer);
        $this->putJson("/api/addresses/{$address->id}", [
            'address' => 'Purok 5, Ampayon', 'zone' => 'Ampayon', 'notes' => 'Blue gate',
        ])->assertOk();

        $fresh = $address->fresh();
        $this->assertSame('8.9568359', $fresh->latitude);
        $this->assertSame($zones['outer']->id, $fresh->delivery_zone_id);
    }

    public function test_moving_house_drops_the_old_pin(): void
    {
        $zones = $this->butuan();
        Barangay::create(['name' => 'Tandang Sora (Bgy. 12)', 'latitude' => 8.9493729, 'longitude' => 125.5355316]); // 0.24 km
        $customer = User::factory()->create(['role' => 'customer']);
        $address = Address::create([
            'user_id' => $customer->id, 'label' => 'Home', 'address' => 'Purok 5, Ampayon',
            'zone' => 'Ampayon', 'latitude' => 8.9568359, 'longitude' => 125.6048488,
            'delivery_zone_id' => $zones['outer']->id,
        ]);

        Sanctum::actingAs($customer);
        $this->putJson("/api/addresses/{$address->id}", [
            'address' => 'Lopez Jaena St', 'zone' => 'Tandang Sora (Bgy. 12)',
        ])->assertOk();

        // The old pin described Ampayon and no longer describes where they live.
        $fresh = $address->fresh();
        $this->assertNull($fresh->latitude);
        $this->assertSame($zones['inner']->id, $fresh->delivery_zone_id);
    }

    public function test_a_pin_survives_the_replacement_made_for_an_address_with_orders(): void
    {
        $zones = $this->butuan();
        $customer = User::factory()->create(['role' => 'customer']);
        $address = Address::create([
            'user_id' => $customer->id, 'label' => 'Home', 'address' => 'Purok 5, Ampayon',
            'zone' => 'Ampayon', 'latitude' => 8.9568359, 'longitude' => 125.6048488,
            'delivery_zone_id' => $zones['outer']->id,
        ]);
        Order::create([
            'user_id' => $customer->id, 'address_id' => $address->id,
            'service_id' => Service::create(['name' => 'Wash', 'pricing_type' => 'per_kg', 'rate' => 45, 'is_active' => true])->id,
            'order_number' => 'WS-PIN-0001', 'service_type' => 'Wash', 'status' => 'Pending',
            'total_amount' => 0, 'payment_preference' => 'Cash', 'requested_at' => now(),
        ]);

        Sanctum::actingAs($customer);
        $this->putJson("/api/addresses/{$address->id}", [
            'address' => 'Purok 5, Ampayon', 'zone' => 'Ampayon', 'notes' => 'Ring twice',
        ])->assertOk();

        // The edit makes a replacement row so the order keeps its own address.
        $replacement = Address::whereNull('archived_at')->where('user_id', $customer->id)->firstOrFail();
        $this->assertNotSame($address->id, $replacement->id);
        $this->assertSame('8.9568359', $replacement->latitude);
        $this->assertSame($zones['outer']->id, $replacement->delivery_zone_id);
    }
}
