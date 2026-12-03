<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\Service;
use App\Models\User;
use App\Services\ZtlpaScheduler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MultiServiceOrderTest extends TestCase
{
    use RefreshDatabase;

    private function services(): array
    {
        return [
            'wash' => Service::create(['name' => 'Wash', 'pricing_type' => 'per_kg', 'rate' => 50, 'is_active' => true]),
            'dry' => Service::create(['name' => 'Dry', 'pricing_type' => 'per_kg', 'rate' => 30, 'is_active' => true]),
            'fold' => Service::create(['name' => 'Fold', 'pricing_type' => 'fixed', 'rate' => 20, 'is_active' => true]),
            'deliver' => Service::create(['name' => 'Deliver', 'pricing_type' => 'fixed', 'rate' => 50, 'is_active' => true, 'is_delivery' => true]),
        ];
    }

    private function customerWithAddress(): array
    {
        $customer = User::factory()->create(['role' => 'customer']);
        $zone = DeliveryZone::create(['name' => 'Zone 1', 'priority_order' => 1, 'is_active' => true]);
        $address = Address::create([
            'user_id' => $customer->id,
            'label' => 'Home',
            'address' => 'Purok 1',
            'delivery_zone_id' => $zone->id,
        ]);

        return [$customer, $address];
    }

    private function book(User $customer, Address $address, array $serviceIds): Order
    {
        Sanctum::actingAs($customer);

        $response = $this->postJson('/api/orders', [
            'address_id' => $address->id,
            'service_ids' => $serviceIds,
            'payment_preference' => 'Cash',
        ])->assertCreated();

        return Order::findOrFail($response->json('order.id'));
    }

    public function test_a_customer_can_combine_several_services(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        $order = $this->book($customer, $address, [
            $services['wash']->id,
            $services['dry']->id,
            $services['deliver']->id,
        ]);

        $this->assertCount(3, $order->services);
        $this->assertSame('Wash + Dry + Deliver', $order->service_type);
    }

    public function test_the_single_service_request_still_works(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        Sanctum::actingAs($customer);

        $response = $this->postJson('/api/orders', [
            'address_id' => $address->id,
            'service_id' => $services['wash']->id,
            'payment_preference' => 'Cash',
        ])->assertCreated();

        $order = Order::findOrFail($response->json('order.id'));

        $this->assertCount(1, $order->services);
        $this->assertSame($services['wash']->id, $order->service_id);
    }

    public function test_service_id_tracks_the_first_chosen_service(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        $order = $this->book($customer, $address, [$services['dry']->id, $services['wash']->id]);

        $this->assertSame($services['dry']->id, $order->service_id);
    }

    public function test_only_fixed_price_lines_are_charged_before_weighing(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        // Wash and Dry are per kilo; Fold is a flat 20.
        $order = $this->book($customer, $address, [
            $services['wash']->id,
            $services['dry']->id,
            $services['fold']->id,
        ]);

        $this->assertSame('20.00', $order->total_amount);
    }

    public function test_weighing_charges_every_line_together(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        $order = $this->book($customer, $address, [
            $services['wash']->id,
            $services['dry']->id,
            $services['fold']->id,
            $services['deliver']->id,
        ]);

        $order->update(['status' => 'Processing']);

        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));
        $this->putJson("/api/staff/orders/{$order->id}/weight", ['weight' => 4])->assertOk();

        // 4 kg x (50 + 30) per kilo, plus 20 fold and 50 delivery.
        $this->assertSame('390.00', $order->fresh()->total_amount);
    }

    public function test_a_later_price_change_does_not_alter_an_existing_order(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        $order = $this->book($customer, $address, [$services['wash']->id]);
        $order->update(['status' => 'Processing']);

        // The shop raises its wash rate after the order was taken.
        $services['wash']->update(['rate' => 999]);

        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));
        $this->putJson("/api/staff/orders/{$order->id}/weight", ['weight' => 2])->assertOk();

        // Charged at the rate that applied when the order was placed.
        $this->assertSame('100.00', $order->fresh()->total_amount);
    }

    public function test_an_order_without_delivery_stays_out_of_the_delivery_queue(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        $collected = $this->book($customer, $address, [$services['wash']->id, $services['fold']->id]);
        $delivered = $this->book($customer, $address, [$services['wash']->id, $services['deliver']->id]);

        foreach ([$collected, $delivered] as $order) {
            $order->update(['status' => 'Ready for Delivery', 'weight' => 3]);
        }

        $queue = app(ZtlpaScheduler::class)->prioritize(
            Order::with(['services', 'address.deliveryZone'])->get()
        );

        $this->assertSame([$delivered->id], $queue->pluck('id')->all());
    }

    public function test_an_order_recorded_before_services_were_selectable_is_still_delivered(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        // No service lines at all, which is every order placed before this change.
        $legacy = Order::create([
            'user_id' => $customer->id,
            'address_id' => $address->id,
            'service_id' => $services['wash']->id,
            'order_number' => 'WS-LEGACY1',
            'service_type' => 'Wash',
            'weight' => 3,
            'total_amount' => 150,
            'status' => 'Ready for Delivery',
            'payment_preference' => 'Cash',
            'requested_at' => now(),
        ]);

        $queue = app(ZtlpaScheduler::class)->prioritize(
            Order::with(['services', 'address.deliveryZone'])->get()
        );

        $this->assertTrue($queue->contains(fn (Order $order) => $order->id === $legacy->id));
    }

    public function test_an_inactive_service_in_the_list_is_refused(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();
        $services['dry']->update(['is_active' => false]);

        Sanctum::actingAs($customer);

        $this->postJson('/api/orders', [
            'address_id' => $address->id,
            'service_ids' => [$services['wash']->id, $services['dry']->id],
            'payment_preference' => 'Cash',
        ])->assertNotFound();
    }

    public function test_an_order_must_name_at_least_one_service(): void
    {
        $this->services();
        [$customer, $address] = $this->customerWithAddress();

        Sanctum::actingAs($customer);

        $this->postJson('/api/orders', [
            'address_id' => $address->id,
            'payment_preference' => 'Cash',
        ])->assertUnprocessable();
    }

    public function test_the_same_service_twice_is_charged_once(): void
    {
        $services = $this->services();
        [$customer, $address] = $this->customerWithAddress();

        $order = $this->book($customer, $address, [
            $services['fold']->id,
            $services['fold']->id,
        ]);

        $this->assertCount(1, $order->services);
        $this->assertSame('20.00', $order->total_amount);
    }
}
