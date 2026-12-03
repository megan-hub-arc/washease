<?php

namespace App\Http\Controllers;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\ShopSetting;
use App\Services\ZoneResolver;
use Illuminate\Http\Request;

/**
 * Everything the zone map screen needs in one payload: where the shop is, how
 * wide each band is, where each served barangay sits, and which band every
 * live address currently falls into.
 */
class ZoneMapController extends Controller
{
    private function ensureStaffOrAdmin(Request $request): void
    {
        abort_unless(
            in_array($request->user()->role, ['staff', 'admin']),
            403
        );
    }

    public function show(Request $request)
    {
        $this->ensureStaffOrAdmin($request);

        $shop = ShopSetting::query()->first();
        $bands = DeliveryZone::query()->orderBy('priority_order')->get();
        $barangays = Barangay::query()->orderBy('name')->get();

        $resolver = new ZoneResolver();

        $addresses = Address::query()
            ->whereNull('archived_at')
            ->with(['user:id,name', 'deliveryZone:id,name'])
            ->get()
            ->map(function (Address $address) use ($resolver) {
                $point = $resolver->pointFor($address);
                $distance = $resolver->distanceKm($address);

                return [
                    'id' => $address->id,
                    'label' => $address->label,
                    'address' => $address->address,
                    'barangay' => $address->zone,
                    'customer' => $address->user?->name,
                    'delivery_zone_id' => $address->delivery_zone_id,
                    'delivery_zone_name' => $address->deliveryZone?->name,
                    'latitude' => $point['latitude'] ?? null,
                    'longitude' => $point['longitude'] ?? null,
                    // Where the plotted point came from: the address's own pin,
                    // its barangay's point, or nothing at all.
                    'position_source' => $point['source'] ?? null,
                    'distance_km' => $distance === null ? null : round($distance, 2),
                ];
            })
            ->values();

        return response()->json([
            'shop' => $shop === null ? null : [
                'name' => $shop->name,
                'latitude' => $shop->latitude === null ? null : (float) $shop->latitude,
                'longitude' => $shop->longitude === null ? null : (float) $shop->longitude,
            ],
            'bands' => $bands->map(fn (DeliveryZone $band) => [
                'id' => $band->id,
                'name' => $band->name,
                'priority_order' => $band->priority_order,
                'radius_km' => $band->radius_km === null ? null : (float) $band->radius_km,
                'is_catch_all' => (bool) $band->is_catch_all,
                'is_active' => (bool) $band->is_active,
            ])->values(),
            'barangays' => $barangays->map(fn (Barangay $barangay) => [
                'id' => $barangay->id,
                'name' => $barangay->name,
                'latitude' => (float) $barangay->latitude,
                'longitude' => (float) $barangay->longitude,
            ])->values(),
            'addresses' => $addresses,
            'unplaced_count' => $addresses->whereNull('latitude')->count(),
        ]);
    }

    /**
     * Set where the shop is. Every radius is measured from this point, so
     * moving it re-zones every address that has not been assigned by hand.
     */
    /**
     * Barangay names only, for the sign-up form. No coordinates: a prospective
     * customer has no business reading the shop's pinned positions.
     */
    public function publicBarangays()
    {
        return response()->json([
            'barangays' => Barangay::query()->orderBy('name')->pluck('name'),
        ]);
    }

    public function updateShop(Request $request)
    {
        $this->ensureStaffOrAdmin($request);

        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:255'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $shop = ShopSetting::query()->firstOrFail();
        $shop->update(array_filter([
            'name' => $validated['name'] ?? null,
            'latitude' => $validated['latitude'],
            'longitude' => $validated['longitude'],
        ], fn ($value) => $value !== null));

        return response()->json([
            'message' => 'Shop location updated.',
            'shop' => $shop->fresh(),
        ]);
    }

    public function storeBarangay(Request $request)
    {
        $this->ensureStaffOrAdmin($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $barangay = Barangay::updateOrCreate(
            ['name' => $validated['name']],
            ['latitude' => $validated['latitude'], 'longitude' => $validated['longitude']],
        );

        return response()->json([
            'message' => 'Barangay pinned.',
            'barangay' => $barangay,
        ], $barangay->wasRecentlyCreated ? 201 : 200);
    }

    public function destroyBarangay(Request $request, Barangay $barangay)
    {
        $this->ensureStaffOrAdmin($request);

        $barangay->delete();

        return response()->json(['message' => 'Barangay removed.']);
    }
}
