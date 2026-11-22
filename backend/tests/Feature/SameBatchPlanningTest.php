<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SameBatchPlanningTest extends TestCase
{
    use RefreshDatabase;

    public function test_preview_for_fifteen_fictional_orders(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'staff']));
        $customer = User::factory()->create(['role' => 'customer']);
        $zones = [];
        foreach ([1, 2, 3] as $priority) {
            $zones[$priority] = DeliveryZone::create(['name' => "Zone $priority", 'priority_order' => $priority, 'is_active' => true]);
        }

        // IDs follow the supplied manual dispatch sheet. All orders are ready simultaneously.
        $inputs = [
            [1, 7, '14:10'], [2, 7.5, '14:20'], [2, 5, '14:35'],
            [3, 8, '14:30'], [1, 8.5, '14:40'], [1, 5, '14:50'],
            [2, 4.5, '15:00'], [2, 2.5, '15:40'], [3, 6, '15:05'],
            [1, 6.5, '15:15'], [2, 5.5, '15:20'], [3, 4, '15:30'],
            [3, 3.5, '16:00'], [1, 3, '16:10'], [3, 2, '16:20'],
        ];
        foreach ($inputs as $index => [$zone, $weight, $time]) {
            $number = sprintf('TEST-%02d', $index + 1);
            $address = Address::create(['user_id' => $customer->id, 'address' => "Test stop $number", 'delivery_zone_id' => $zones[$zone]->id]);
            Order::create([
                'user_id' => $customer->id, 'address_id' => $address->id, 'order_number' => $number,
                'weight' => $weight, 'status' => 'Ready for Delivery', 'delivery_status' => 'Scheduled',
                'delivery_requested_at' => Carbon::parse("2026-11-22 $time", 'Asia/Manila')->utc(),
            ]);
        }
        $this->assertDatabaseCount('orders', 15);
        $times = [];
        for ($trial = 0; $trial < 11; $trial++) {
            $start = hrtime(true);
            $response = $this->getJson('/api/staff/orders/batch-preview?capacity_kg=20&max_orders=20');
            $times[] = (hrtime(true) - $start) / 1e6;
            $response->assertOk();
            $result = $response->json();
            $this->assertSame([], $result['overweight']);
            $codes = collect($result['batches'])->flatMap(fn ($batch) => array_column($batch['orders'], 'order_number'))->sort()->values()->all();
            $this->assertSame(array_map(fn ($id) => sprintf('TEST-%02d', $id), range(1, 15)), $codes);
            $this->assertEquals(78.5, array_sum(array_column($result['batches'], 'total_load_kg')));
            foreach ($result['batches'] as $batch) {
                $this->assertLessThanOrEqual(20, $batch['total_load_kg']);
            }
            if ($trial === 0) {
                $first = $result;
            } else {
                $this->assertSame($first, $result);
            }
        }
        fwrite(STDOUT, "\nBATCH-RESULT ".json_encode(['milliseconds' => $times, 'plan' => $first], JSON_THROW_ON_ERROR)."\n");
    }
}
