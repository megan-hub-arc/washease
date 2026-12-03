<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\ShopSetting;
use App\Models\User;
use Database\Seeders\ShopSetupSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * This seeder is meant to be run against the live database, so what it must
 * not do matters as much as what it does.
 */
class ShopSetupSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_places_the_shop_its_barangays_and_its_bands(): void
    {
        $this->seed(ShopSetupSeeder::class);

        $shop = ShopSetting::query()->firstOrFail();
        $this->assertSame('8.9512697', $shop->latitude);
        $this->assertSame('125.5344811', $shop->longitude);
        $this->assertSame(9, Barangay::count());
        $this->assertSame(4, DeliveryZone::count());
        $this->assertSame(1, DeliveryZone::where('is_catch_all', true)->count());

        // The placeholder row the migration ships must not be left behind as a
        // second, unlocatable shop.
        $this->assertSame(1, ShopSetting::count());
    }

    public function test_running_it_twice_changes_nothing(): void
    {
        $this->seed(ShopSetupSeeder::class);
        $this->seed(ShopSetupSeeder::class);

        $this->assertSame(1, ShopSetting::count());
        $this->assertSame(9, Barangay::count());
        $this->assertSame(4, DeliveryZone::count());
    }

    public function test_it_creates_no_people_and_no_orders(): void
    {
        $this->seed(ShopSetupSeeder::class);

        $this->assertSame(0, User::count());
        $this->assertSame(0, Order::count());
        $this->assertSame(0, Address::count());
    }

    public function test_addresses_entered_before_the_bands_existed_are_placed(): void
    {
        $customer = User::factory()->create(['role' => 'customer']);
        $address = Address::create([
            'user_id' => $customer->id, 'label' => 'Home',
            'address' => 'Purok 5, Ampayon', 'zone' => 'Ampayon',
        ]);

        $this->assertNull($address->delivery_zone_id);

        $this->seed(ShopSetupSeeder::class);

        // Ampayon is 7.75 km out, past the widest ring, so it lands in the
        // band that takes everything further rather than nowhere at all.
        $this->assertSame('Extended Area', $address->fresh()->deliveryZone->name);
    }
}
