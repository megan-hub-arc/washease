<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Service;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrderBooking
{
    public static function rules(): array
    {
        return [
            'address_id' => ['required', 'integer', 'exists:addresses,id'],
            // Either a single service or a list of them. The single form is
            // what every existing client sends; the list is how a customer
            // combines wash, dry, fold and deliver.
            'service_id' => ['required_without:service_ids', 'integer', 'exists:services,id'],
            'service_ids' => ['required_without:service_id', 'array', 'min:1'],
            'service_ids.*' => ['integer', 'exists:services,id'],
            'notes' => ['nullable', 'string', 'max:500'],
            'payment_preference' => ['required', 'in:Cash,GCash'],
        ] + self::timingRules();
    }

    /**
     * The chosen services, in the order given, with duplicates dropped.
     *
     * @return array<int, int>
     */
    public static function chosenServiceIds(array $validated): array
    {
        $ids = $validated['service_ids'] ?? [];

        if ($ids === [] && isset($validated['service_id'])) {
            $ids = [$validated['service_id']];
        }

        return array_values(array_unique(array_map('intval', $ids)));
    }

    public static function timingRules(): array
    {
        return [
            'pickup_requested_at' => ['nullable', 'date_format:Y-m-d\\TH:i:sP', 'after:now'],
            'delivery_requested_at' => ['nullable', 'date_format:Y-m-d\\TH:i:sP', 'after:now'],
        ];
    }

    public static function normalizedTimes(array $validated): array
    {
        $pickup = ! empty($validated['pickup_requested_at']) ? Carbon::parse($validated['pickup_requested_at']) : null;
        $delivery = ! empty($validated['delivery_requested_at']) ? Carbon::parse($validated['delivery_requested_at']) : null;
        if ($pickup && $delivery && $delivery->lessThanOrEqualTo($pickup)) {
            throw ValidationException::withMessages(['delivery_requested_at' => ['Requested delivery must be after requested pickup.']]);
        }

        return [
            'pickup_requested_at' => $pickup?->setTimezone(config('app.timezone'))->format('Y-m-d H:i:s'),
            'delivery_requested_at' => $delivery?->setTimezone(config('app.timezone'))->format('Y-m-d H:i:s'),
        ];
    }

    public function create(User $customer, array $validated): Order
    {
        $times = self::normalizedTimes($validated);

        return DB::transaction(function () use ($customer, $validated, $times) {
            $address = $customer->addresses()->whereNull('archived_at')->lockForUpdate()->find($validated['address_id']);
            if (! $address) {
                throw ValidationException::withMessages([
                    'address_id' => ['The selected address is no longer available. Refresh your addresses and choose a current address.'],
                ]);
            }
            $chosenIds = self::chosenServiceIds($validated);
            $services = Service::whereIn('id', $chosenIds)
                ->where('is_active', true)
                ->get()
                ->sortBy(fn (Service $service) => array_search($service->id, $chosenIds, true))
                ->values();

            // Matches what firstOrFail() did for the single-service path: an
            // inactive or missing service is a 404, not a validation error.
            abort_unless($services->count() === count($chosenIds), 404);

            // Anything charged per kilo cannot be priced until the laundry is
            // weighed, so only the fixed lines are known at booking.
            $fixedTotal = $services
                ->where('pricing_type', 'fixed')
                ->sum(fn (Service $service) => (float) $service->rate);

            $order = $customer->orders()->create([
                'address_id' => $address->id,
                // Kept in step with the first chosen service so that every
                // existing query and report reading service_id still works.
                'service_id' => $services->first()->id,
                'order_number' => 'WS-'.strtoupper(Str::random(8)),
                'service_type' => $services->pluck('name')->implode(' + '),
                'weight' => null,
                'total_amount' => round($fixedTotal, 2),
                'status' => 'Pending',
                'notes' => $validated['notes'] ?? null,
                'payment_preference' => $validated['payment_preference'],
                'requested_at' => now(),
            ] + $times);

            $order->services()->attach(
                $services->mapWithKeys(fn (Service $service) => [
                    $service->id => [
                        'name' => $service->name,
                        'pricing_type' => $service->pricing_type,
                        'rate' => $service->rate,
                    ],
                ])->all()
            );

            return $order->fresh();
        });
    }
}
