<?php

namespace App\Http\Controllers;

use App\Models\Address;
use App\Models\Order;
use App\Services\ZoneResolver;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AddressController extends Controller
{
    /**
     * Derive the delivery zone from the address's position and store it.
     *
     * When the position cannot be resolved — no shop coordinates, an unpinned
     * barangay, or a distance beyond every band — any existing assignment is
     * left exactly as it was. An address with no zone is excluded from delivery
     * scheduling, so clearing one here would quietly drop its orders.
     */
    private function applyResolvedZone(Address $address): void
    {
        $zone = (new ZoneResolver())->resolve($address);

        if ($zone === null) {
            return;
        }

        $address->update(['delivery_zone_id' => $zone->id]);
    }


    public function index(Request $request)
    {
        return response()->json(
            $request->user()->addresses()->whereNull('archived_at')->latest()->get()
        );
    }

    public function staffIndex(Request $request)
    {
        abort_unless(
            in_array($request->user()->role, ['staff', 'admin']),
            403
        );

        return response()->json(
            Address::with(['user', 'deliveryZone'])
                ->where(fn ($query) => $query->whereNull('archived_at')
                    ->orWhereHas('orders', fn ($orders) => $orders->where('status', '!=', 'Delivered')))
                ->latest()
                ->get()
        );
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'label' => ['nullable', 'string', 'max:50'],
            'address' => ['required', 'string', 'max:500'],
            'zone' => ['nullable', 'string', 'max:100'],
            /*
             * A customer does not pin their own coordinates.
             *
             * The zone an address falls into is the delivery queue's primary
             * sort key, so a self-asserted position is a self-asserted place in
             * the queue: anyone with a token could claim the shop's own doorstep
             * and be delivered to first. Position comes from the barangay the
             * shop has pinned, or from staff, and never from the request.
             */
            'latitude' => ['prohibited'],
            'longitude' => ['prohibited'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $address = $request->user()->addresses()->create([
            'label' => $validated['label'] ?? 'Home',
            'address' => $validated['address'],
            'zone' => $validated['zone'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);

        $this->applyResolvedZone($address);

        return response()->json([
            'message' => 'Address created successfully.',
            'address' => $address->fresh(),
        ], 201);
    }

    public function show(Request $request, Address $address)
    {
        abort_unless(
            $address->user_id === $request->user()->id && $address->archived_at === null,
            404
        );

        return response()->json($address);
    }

    public function update(Request $request, Address $address)
    {
        abort_unless(
            $address->user_id === $request->user()->id && $address->archived_at === null,
            404
        );

        $validated = $request->validate([
            'label' => ['nullable', 'string', 'max:50'],
            'address' => ['required', 'string', 'max:500'],
            'zone' => ['nullable', 'string', 'max:100'],
            /*
             * A customer does not pin their own coordinates.
             *
             * The zone an address falls into is the delivery queue's primary
             * sort key, so a self-asserted position is a self-asserted place in
             * the queue: anyone with a token could claim the shop's own doorstep
             * and be delivered to first. Position comes from the barangay the
             * shop has pinned, or from staff, and never from the request.
             */
            'latitude' => ['prohibited'],
            'longitude' => ['prohibited'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $address = DB::transaction(function () use ($address, $validated) {
            $current = Address::whereKey($address->id)->lockForUpdate()->firstOrFail();
            abort_unless($current->archived_at === null, 404);
            $locationChanged = $current->address !== $validated['address']
                || $current->zone !== ($validated['zone'] ?? null);
            $values = array_merge($validated, [
                'user_id' => $current->user_id,
                // A pin belongs to the place it was dropped on. Once the street
                // or the barangay changes it describes somewhere else, so it
                // goes and the zone is worked out again from the barangay.
                'latitude' => $locationChanged ? null : $current->latitude,
                'longitude' => $locationChanged ? null : $current->longitude,
                'delivery_zone_id' => $locationChanged ? null : $current->delivery_zone_id,
            ]);
            // Keep the original address and assigned zone for every existing booking.
            if (Order::where('address_id', $current->id)->exists()) {
                $replacement = Address::create($values);
                $current->update(['archived_at' => now()]);

                return $replacement;
            }
            $current->update($values);

            return $current;
        });

        $this->applyResolvedZone($address);

        return response()->json([
            'message' => 'Address updated successfully.',
            'address' => $address->fresh(),
        ]);
    }

    public function destroy(Request $request, Address $address)
    {
        abort_unless(
            $address->user_id === $request->user()->id && $address->archived_at === null,
            404
        );

        DB::transaction(function () use ($address) {
            $current = Address::whereKey($address->id)->lockForUpdate()->firstOrFail();
            abort_unless($current->archived_at === null, 404);
            if (Order::where('address_id', $current->id)->exists()) {
                $current->update(['archived_at' => now()]);
            } else {
                $current->delete();
            }
        });

        return response()->json([
            'message' => 'Address deleted successfully.',
        ]);
    }
}
