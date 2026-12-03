<?php

namespace App\Http\Controllers;

use App\Models\Address;
use App\Models\DeliveryZone;
use App\Services\ZoneResolver;
use App\Services\ZtlpaScheduler;
use Illuminate\Http\Request;

class DeliveryZoneController extends Controller
{
    private function ensureStaffOrAdmin(Request $request): void
    {
        abort_unless(
            in_array($request->user()->role, ['staff', 'admin']),
            403
        );
    }

    public function index(Request $request)
    {
        $this->ensureStaffOrAdmin($request);

        return response()->json(
            DeliveryZone::orderBy('priority_order')->get()
        );
    }

    public function store(Request $request)
    {
        $this->ensureStaffOrAdmin($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'priority_order' => ['required', 'integer', 'min:1'],
            'is_active' => ['nullable', 'boolean'],
            'radius_km' => ['nullable', 'numeric', 'min:0.1', 'max:500'],
            'is_catch_all' => ['nullable', 'boolean'],
        ]);

        $zone = null;
        $moved = 0;

        app(ZtlpaScheduler::class)->synchronize(function () use ($validated, &$zone, &$moved): void {
            $zone = DeliveryZone::create([
                'name' => $validated['name'],
                'priority_order' => $validated['priority_order'],
                'is_active' => $validated['is_active'] ?? true,
                'radius_km' => $validated['radius_km'] ?? null,
                'is_catch_all' => $validated['is_catch_all'] ?? false,
            ]);

            $moved = $this->settleBands($zone);
        });

        return response()->json([
            'message' => $this->bandMessage('created', $moved),
            'delivery_zone' => $zone->fresh(),
            'addresses_moved' => $moved,
        ], 201);
    }

    public function update(Request $request, DeliveryZone $deliveryZone)
    {
        $this->ensureStaffOrAdmin($request);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'priority_order' => ['sometimes', 'integer', 'min:1'],
            'is_active' => ['sometimes', 'boolean'],
            // Staff set how far this band reaches. Moving it re-sorts every
            // address that the change puts on the other side of the line.
            'radius_km' => ['sometimes', 'nullable', 'numeric', 'min:0.1', 'max:500'],
            'is_catch_all' => ['sometimes', 'boolean'],
        ]);

        $moved = 0;

        app(ZtlpaScheduler::class)->synchronize(function () use ($deliveryZone, $validated, &$moved): void {
            $deliveryZone->update($validated);
            $moved = $this->settleBands($deliveryZone->fresh());
        });

        return response()->json([
            'message' => $this->bandMessage('updated', $moved),
            'delivery_zone' => $deliveryZone->fresh(),
            'addresses_moved' => $moved,
        ]);
    }

    /**
     * Keep at most one catch-all band, then place every address against the
     * bands as they now stand.
     */
    private function settleBands(DeliveryZone $zone): int
    {
        if ($zone->is_catch_all) {
            DeliveryZone::query()
                ->whereKeyNot($zone->id)
                ->where('is_catch_all', true)
                ->update(['is_catch_all' => false]);
        }

        return (new ZoneResolver())->reassignAll();
    }

    private function bandMessage(string $verb, int $moved): string
    {
        if ($moved === 0) {
            return "Delivery zone {$verb}. No address changed zone.";
        }

        return "Delivery zone {$verb}. {$moved} ".($moved === 1 ? 'address' : 'addresses').' moved to a different zone.';
    }

    public function assignAddress(Request $request, Address $address)
    {
        $this->ensureStaffOrAdmin($request);

        $validated = $request->validate([
            'delivery_zone_id' => [
                'required',
                'integer',
                'exists:delivery_zones,id',
            ],
        ]);

        app(ZtlpaScheduler::class)->synchronize(function () use ($address, $validated): void {
            $address->update(['delivery_zone_id' => $validated['delivery_zone_id']]);
        });

        return response()->json([
            'message' => 'Address assigned to delivery zone successfully.',
            'address' => $address->fresh()->load('deliveryZone'),
        ]);
    }
}
