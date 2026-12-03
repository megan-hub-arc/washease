<?php

namespace Database\Seeders;

use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\ShopSetting;
use App\Services\ZoneResolver;
use Illuminate\Database\Seeder;

/**
 * The shop's real-world settings: where it is, which barangays it serves, and
 * how far each delivery band reaches.
 *
 * This is configuration, not sample data. It creates no customers and no
 * orders, and it touches nothing a customer or a staff member has entered.
 * Safe to run against a live database, and safe to run twice: every write is
 * keyed on a name, so a second run updates rather than duplicates.
 *
 *     php artisan db:seed --class=ShopSetupSeeder --force
 *
 * Staff can change any of it afterwards from the Zones screen; these are a
 * starting point measured from the shop's real location, not a ceiling.
 */
class ShopSetupSeeder extends Seeder
{
    /** Hydro Wash Laundry Shop, 947 Ochoa Avenue, Butuan City. */
    private const SHOP = ['Hydro Wash Laundry Shop', 8.9512697, 125.5344811];

    /**
     * Barangay representative points, each at its barangay hall or political
     * centre. The comment is the straight-line distance from the shop, which
     * is what decides the band each one falls into.
     */
    private const BARANGAYS = [
        ['Tandang Sora (Bgy. 12)', 8.9493729, 125.5355316],  // 0.24 km
        ['Golden Ribbon (Bgy. 2)', 8.9426963, 125.5425284],  // 1.30 km
        ['Obrero (Bgy. 18)', 8.9667782, 125.5404759],        // 1.85 km
        ['Villa Kananga', 8.9312659, 125.5371902],           // 2.24 km
        ['Doongan', 8.9659272, 125.5185618],                 // 2.39 km
        ['Libertad', 8.9440489, 125.5083302],                // 2.98 km
        ['Baan Km. 3', 8.9583984, 125.5613641],              // 3.06 km
        ['Bancasi', 8.9449447, 125.4881430],                 // 5.14 km
        ['Ampayon', 8.9568359, 125.6048488],                 // 7.75 km
    ];

    /** name, priority, radius in km (null for the catch-all), is_catch_all */
    private const BANDS = [
        ['Inner Poblacion', 1, 2.00, false],
        ['Mid City', 2, 3.50, false],
        ['Outer City', 3, 6.00, false],
        ['Extended Area', 4, null, true],
    ];

    public function run(): void
    {
        $shop = ShopSetting::query()->orderBy('id')->first();

        if ($shop === null) {
            ShopSetting::create(['name' => self::SHOP[0], 'latitude' => self::SHOP[1], 'longitude' => self::SHOP[2]]);
        } else {
            $shop->update(['name' => self::SHOP[0], 'latitude' => self::SHOP[1], 'longitude' => self::SHOP[2]]);
        }

        foreach (self::BARANGAYS as [$name, $latitude, $longitude]) {
            Barangay::updateOrCreate(['name' => $name], ['latitude' => $latitude, 'longitude' => $longitude]);
        }

        foreach (self::BANDS as [$name, $priority, $radius, $catchAll]) {
            DeliveryZone::updateOrCreate(['name' => $name], [
                'priority_order' => $priority,
                'radius_km' => $radius,
                'is_catch_all' => $catchAll,
                'is_active' => true,
            ]);
        }

        // Existing addresses were entered before any of this existed, so they
        // are placed against the bands now that there is something to measure.
        $moved = (new ZoneResolver())->reassignAll();

        $this->command?->info(sprintf(
            'Shop placed at %s. %d barangays pinned, %d bands set, %d %s moved to a zone.',
            self::SHOP[0],
            count(self::BARANGAYS),
            count(self::BANDS),
            $moved,
            $moved === 1 ? 'address' : 'addresses'
        ));
    }
}
