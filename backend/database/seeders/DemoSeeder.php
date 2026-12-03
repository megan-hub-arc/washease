<?php

namespace Database\Seeders;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\Service;
use App\Models\ShopSetting;
use App\Models\User;
use App\Services\ZoneResolver;
use App\Services\ZtlpaScheduler;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Demonstration data for Hydro Wash Laundry Shop, Butuan City.
 *
 * Every coordinate here is real: the shop sits where the shop sits, and each
 * barangay is pinned at its barangay hall or its political centroid. The band
 * radii were chosen after measuring those distances, which is why Ampayon —
 * 7.75 km out, where the university is — lands in the outer band rather than
 * outside the service area entirely.
 *
 * Run with: php artisan db:seed --class=DemoSeeder
 */
class DemoSeeder extends Seeder
{
    /** The shop's own coordinates, from its listing at 947 Ochoa Avenue. */
    private const SHOP = ['Hydro Wash Laundry Shop', 8.9512697, 125.5344811];

    /**
     * Barangays the shop serves, each with the straight-line distance from the
     * shop in the comment, so the band each one falls into is checkable by eye.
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

    public function run(): void
    {
        ShopSetting::query()->delete();
        ShopSetting::create([
            'name' => self::SHOP[0],
            'latitude' => self::SHOP[1],
            'longitude' => self::SHOP[2],
        ]);

        foreach (self::BARANGAYS as [$name, $lat, $lng]) {
            Barangay::updateOrCreate(
                ['name' => $name],
                ['latitude' => $lat, 'longitude' => $lng]
            );
        }

        // Concentric bands measured from the shop. The last one has no ceiling.
        $zones = collect([
            ['Inner Poblacion', 1, 2.00, false],
            ['Mid City', 2, 3.50, false],
            ['Outer City', 3, 6.00, false],
            ['Extended Area', 4, null, true],
        ])->map(fn (array $band) => DeliveryZone::updateOrCreate(
            ['name' => $band[0]],
            [
                'priority_order' => $band[1],
                'radius_km' => $band[2],
                'is_catch_all' => $band[3],
                'is_active' => true,
            ]
        ));

        $services = [
            'wash' => Service::updateOrCreate(['name' => 'Wash'], ['pricing_type' => 'per_kg', 'rate' => 45, 'is_active' => true]),
            'dry' => Service::updateOrCreate(['name' => 'Dry'], ['pricing_type' => 'per_kg', 'rate' => 30, 'is_active' => true]),
            'fold' => Service::updateOrCreate(['name' => 'Fold'], ['pricing_type' => 'fixed', 'rate' => 20, 'is_active' => true]),
            'press' => Service::updateOrCreate(['name' => 'Press'], ['pricing_type' => 'fixed', 'rate' => 40, 'is_active' => true]),
            'deliver' => Service::updateOrCreate(['name' => 'Pickup & Delivery'], ['pricing_type' => 'fixed', 'rate' => 50, 'is_active' => true, 'is_delivery' => true]),
        ];

        $password = 'demo-password';

        User::updateOrCreate(['email' => 'owner@hydrowash.test'], ['name' => 'Elena Ramoso', 'role' => 'admin', 'phone' => '09990000001', 'password' => $password]);
        User::updateOrCreate(['email' => 'staff@hydrowash.test'], ['name' => 'Joy Alcantara', 'role' => 'staff', 'phone' => '09990000002', 'password' => $password]);

        $riders = collect([
            ['Noel Bagasbas', '09990000011'],
            ['Dexter Paran', '09990000012'],
            ['Ruel Sumaylo', '09990000013'],
        ])->map(fn (array $rider, int $index) => User::updateOrCreate(
            ['phone' => $rider[1]],
            ['name' => $rider[0], 'role' => 'rider', 'password' => $password]
        ));

        // Customers, one per served barangay, so every band holds real orders.
        $customers = [
            ['Marilou Cabrera', '09991000001', 'Purok 2, Tandang Sora', 'Tandang Sora (Bgy. 12)'],
            ['Jomar Tabios', '09991000002', 'Lopez Jaena St, Golden Ribbon', 'Golden Ribbon (Bgy. 2)'],
            ['Cristina Ladera', '09991000003', 'Purok 4, Obrero', 'Obrero (Bgy. 18)'],
            ['Arnel Bustamante', '09991000004', 'Villa Kananga Road', 'Villa Kananga'],
            ['Shiela Mae Odasco', '09991000005', 'Purok 7, Doongan', 'Doongan'],
            ['Rogelio Mantilla', '09991000006', 'Km 6, Purok 3, Libertad', 'Libertad'],
            ['Lourdes Pimentel', '09991000007', 'Baan Km. 3, Purok 1', 'Baan Km. 3'],
            ['Edwin Galagar', '09991000008', 'Airport Road, Bancasi', 'Bancasi'],
            ['Precious Anne Yu', '09991000009', 'Purok 5, Ampayon', 'Ampayon'],
            ['Benjie Sarmiento', '09991000010', 'Purok 1, Ampayon', 'Ampayon'],
        ];

        $resolver = new ZoneResolver();
        $addresses = collect($customers)->map(function (array $row) use ($password, $resolver) {
            // Every customer carries a reachable number and address, which is
            // what the system now requires of anyone signing up.
            $customer = User::updateOrCreate(
                ['phone' => $row[1]],
                [
                    'name' => $row[0],
                    'email' => Str::slug($row[0], '.').'@customers.test',
                    'role' => 'customer',
                    'password' => $password,
                ]
            );

            $address = Address::updateOrCreate(
                ['user_id' => $customer->id, 'label' => 'Home'],
                ['address' => $row[2].', '.$row[3].', Butuan City']
            );

            // The barangay carries the point, exactly as it does in production
            // for an address the customer never pinned on the map.
            $barangay = Barangay::where('name', $row[3])->first();
            $address->update([
                'latitude' => $barangay?->latitude,
                'longitude' => $barangay?->longitude,
            ]);

            if ($zone = $resolver->resolve($address->fresh())) {
                $address->update(['delivery_zone_id' => $zone->id]);
            }

            return $address->fresh();
        });

        // A day's work in progress: every status on the board has something in
        // it, so no screen in the walkthrough is empty.
        $plan = [
            ['Pending', null, ['wash', 'dry', 'deliver'], 'Unpaid'],
            ['Pending', null, ['wash', 'fold'], 'Unpaid'],
            ['Confirmed', null, ['wash', 'dry', 'fold', 'deliver'], 'Unpaid'],
            ['Picked Up', null, ['wash', 'press', 'deliver'], 'Unpaid'],
            ['Processing', 6.5, ['wash', 'dry', 'deliver'], 'Unpaid'],
            ['Processing', 4.0, ['wash', 'fold'], 'Unpaid'],
            ['Ready for Delivery', 7.0, ['wash', 'dry', 'deliver'], 'Unpaid'],
            ['Ready for Delivery', 5.5, ['wash', 'dry', 'fold', 'deliver'], 'Unpaid'],
            ['Ready for Delivery', 8.25, ['wash', 'deliver'], 'Unpaid'],
            ['Ready for Delivery', 3.5, ['wash', 'dry', 'press', 'deliver'], 'Unpaid'],
            ['Ready for Delivery', 6.0, ['wash', 'fold'], 'Unpaid'],
            ['Delivered', 9.0, ['wash', 'dry', 'deliver'], 'Paid'],
            ['Delivered', 4.75, ['wash', 'press', 'deliver'], 'Paid'],
            ['Delivered', 5.0, ['wash', 'dry', 'fold', 'deliver'], 'Unpaid'],
        ];

        $sequence = 1;
        foreach ($plan as $index => [$status, $weight, $lines, $paymentStatus]) {
            $address = $addresses[$index % $addresses->count()];
            $chosen = collect($lines)->map(fn (string $key) => $services[$key]);
            $requestedAt = Carbon::now()->subHours(count($plan) - $index);

            $order = Order::updateOrCreate(
                ['order_number' => sprintf('WS-%s-%03d', Carbon::now()->format('ymd'), $sequence)],
                [
                    'user_id' => $address->user_id,
                    'address_id' => $address->id,
                    'service_id' => $chosen->first()->id,
                    'service_type' => $chosen->pluck('name')->implode(' + '),
                    'status' => $status,
                    'weight' => $weight,
                    'total_amount' => 0,
                    'payment_status' => $paymentStatus,
                    'payment_method' => $paymentStatus === 'Paid' ? 'GCash' : null,
                    'paid_at' => $paymentStatus === 'Paid' ? $requestedAt->copy()->addHours(6) : null,
                    'payment_preference' => $index % 3 === 0 ? 'GCash' : 'Cash',
                    'requested_at' => $requestedAt,
                    'pickup_requested_at' => $requestedAt->copy()->addHour(),
                    'delivery_requested_at' => $requestedAt->copy()->addHours(8),
                    'delivered_at' => $status === 'Delivered' ? $requestedAt->copy()->addHours(9) : null,
                ]
            );

            $order->services()->sync(
                $chosen->mapWithKeys(fn (Service $service) => [
                    $service->id => [
                        'name' => $service->name,
                        'pricing_type' => $service->pricing_type,
                        'rate' => $service->rate,
                    ],
                ])->all()
            );

            $order->load('services');
            $order->update([
                'total_amount' => $weight === null
                    ? $order->services->where('pricing_type', '!=', 'per_kg')->sum('pivot.rate')
                    : $order->amountForWeight((float) $weight),
            ]);

            $sequence++;
        }

        // Build the delivery queue, so the algorithm's output is on screen the
        // moment the system is opened rather than after someone presses a
        // button nobody told them about.
        $queue = app(ZtlpaScheduler::class)->synchronize();

        $this->command?->info(sprintf(
            'Seeded %s: %d barangays, %d bands, %d customers, %d orders, %d prioritized for delivery. Sign in with staff@hydrowash.test / %s',
            self::SHOP[0],
            count(self::BARANGAYS),
            $zones->count(),
            count($customers),
            count($plan),
            $queue->count(),
            $password
        ));
    }
}
