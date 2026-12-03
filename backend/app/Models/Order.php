<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

#[Fillable([
    'user_id',
    'address_id',
    'service_id',
    'order_number',
    'service_type',
    'weight',
    'total_amount',
    'status',
    'priority_score',
    'delivery_sequence',
    'delivery_status',
    'delivery_run_id',
    'notes',
    'requested_at',
    'pickup_requested_at',
    'delivery_requested_at',
    'scheduled_at',
    'payment_status',
    'payment_method',
    'payment_preference',
    'paid_at',
    'delivered_at',

])]

class Order extends Model
{
    public const STATUSES = [
        'Pending',
        'Confirmed',
        'Picked Up',
        'Processing',
        'Ready for Delivery',
        'Delivered',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    /**
     * Every service on this order. The name, pricing type and rate on each row
     * are what applied when the order was placed, not what the shop charges
     * today.
     */
    public function services(): BelongsToMany
    {
        return $this->belongsToMany(Service::class)
            ->withPivot(['name', 'pricing_type', 'rate'])
            ->withTimestamps();
    }

    /**
     * What this order costs at a given weight, from its own recorded lines.
     */
    public function amountForWeight(float $weight): float
    {
        return round(
            $this->services->sum(
                fn (Service $service) => $service->pivot->pricing_type === 'per_kg'
                    ? $weight * (float) $service->pivot->rate
                    : (float) $service->pivot->rate
            ),
            2
        );
    }

    /**
     * Whether this order is meant to be delivered.
     *
     * An order recorded before services became selectable has no lines of its
     * own; those were all delivery orders, so they stay deliverable.
     */
    public function includesDelivery(): bool
    {
        if ($this->services->isEmpty()) {
            return true;
        }

        return $this->services->contains(fn (Service $service) => (bool) $service->is_delivery);
    }

    public function deliveryRun(): BelongsTo
    {
        return $this->belongsTo(DeliveryRun::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function address(): BelongsTo
    {
        return $this->belongsTo(Address::class);
    }

    protected function casts(): array
    {
        return [
            'weight' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'priority_score' => 'integer',
            'delivery_sequence' => 'integer',
            'requested_at' => 'datetime',
            'pickup_requested_at' => 'datetime',
            'delivery_requested_at' => 'datetime',
            'scheduled_at' => 'datetime',
            'paid_at' => 'datetime',
            'delivered_at' => 'datetime',
        ];
    }
}
