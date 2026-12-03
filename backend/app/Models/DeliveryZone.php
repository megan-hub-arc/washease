<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'name',
    'priority_order',
    'radius_km',
    'is_catch_all',
    'is_active',
])]
class DeliveryZone extends Model
{
    public function addresses(): HasMany
    {
        return $this->hasMany(Address::class);
    }

    protected function casts(): array
    {
        return [
            'priority_order' => 'integer',
        'radius_km' => 'decimal:2',
        'is_catch_all' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
