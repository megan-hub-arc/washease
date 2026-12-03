<?php

namespace App\Services;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\ShopSetting;
use Illuminate\Support\Collection;

/**
 * Decides which delivery zone an address belongs to.
 *
 * The rule, in one sentence: measure the straight-line distance from the shop
 * to the address and take the smallest band whose radius covers it.
 *
 * Distance is "air distance" — great-circle, not travel distance along roads.
 * This is deliberate and is a stated limitation of the zoning scheme.
 *
 * Two sources of position are accepted, in order of precision:
 *   1. the address's own coordinates, when someone has pinned it;
 *   2. the representative point of the address's barangay.
 *
 * When neither is available, or no band covers the distance, the resolver
 * returns null and the caller MUST leave any existing assignment alone. An
 * address with no zone is filtered out of delivery scheduling entirely, so
 * silently clearing one would drop real orders out of the queue.
 */
class ZoneResolver
{
    private const EARTH_RADIUS_KM = 6371.0088;

    public function __construct(
        private ?ShopSetting $shop = null,
        private ?Collection $bands = null,
        private ?Collection $barangays = null,
    ) {
    }

    /**
     * Resolve the zone for an address, or null when it cannot be determined.
     */
    public function resolve(Address $address): ?DeliveryZone
    {
        $distance = $this->distanceKm($address);

        if ($distance === null) {
            return null;
        }

        return $this->bandFor($distance);
    }

    /**
     * Straight-line distance in kilometres from the shop to the address, or
     * null when either end has no usable position.
     */
    public function distanceKm(Address $address): ?float
    {
        $shop = $this->shop();

        if ($shop === null || $shop->latitude === null || $shop->longitude === null) {
            return null;
        }

        $point = $this->pointFor($address);

        if ($point === null) {
            return null;
        }

        return $this->haversine(
            (float) $shop->latitude,
            (float) $shop->longitude,
            $point['latitude'],
            $point['longitude'],
        );
    }

    /**
     * The smallest band whose radius covers this distance. When no radius
     * covers it, the catch-all band if the shop has configured one, and
     * otherwise null.
     */
    public function bandFor(float $distanceKm): ?DeliveryZone
    {
        foreach ($this->bands() as $band) {
            if ($distanceKm <= (float) $band->radius_km) {
                return $band;
            }
        }

        return $this->catchAll();
    }

    /**
     * The band that takes everything beyond the widest radius, if one exists.
     */
    public function catchAll(): ?DeliveryZone
    {
        return DeliveryZone::query()
            ->where('is_active', true)
            ->where('is_catch_all', true)
            ->orderByDesc('priority_order')
            ->first();
    }

    /**
     * The position to measure to: the address's own pin when it has one,
     * otherwise its barangay's representative point.
     *
     * @return array{latitude: float, longitude: float, source: string}|null
     */
    public function pointFor(Address $address): ?array
    {
        if ($address->latitude !== null && $address->longitude !== null) {
            return [
                'latitude' => (float) $address->latitude,
                'longitude' => (float) $address->longitude,
                'source' => 'address',
            ];
        }

        $name = trim((string) $address->zone);

        if ($name === '') {
            return null;
        }

        $barangay = $this->barangays()->first(
            fn (Barangay $candidate) => mb_strtolower($candidate->name) === mb_strtolower($name)
        );

        if ($barangay === null) {
            return null;
        }

        return [
            'latitude' => (float) $barangay->latitude,
            'longitude' => (float) $barangay->longitude,
            'source' => 'barangay',
        ];
    }

    /**
     * Great-circle distance between two points, in kilometres.
     */
    public function haversine(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);

        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLon / 2) ** 2;

        return self::EARTH_RADIUS_KM * 2 * asin(min(1.0, sqrt($a)));
    }

    /**
     * The shop's location.
     *
     * The table ships with one placeholder row that has no coordinates, so
     * taking the first row would hand back an unlocatable shop and quietly
     * resolve every address to nothing. A row that has been given coordinates
     * is the configured shop; the placeholder is only returned when none has.
     */
    /**
     * Re-resolve every address after the bands themselves have moved.
     *
     * A radius is the shop's own judgement and changes with fuel, traffic and
     * how far a rider is willing to go, so the bands are not fixed. When one
     * moves, addresses that sat inside it may now sit outside, and the stored
     * assignment has to follow — otherwise the queue keeps sorting by yesterday's
     * boundaries.
     *
     * An address that cannot be placed keeps the zone it already had. Clearing
     * it would drop its orders out of delivery scheduling entirely, which is a
     * far worse outcome than a slightly stale band.
     *
     * @return int the number of addresses whose zone changed
     */
    public function reassignAll(): int
    {
        $changed = 0;

        Address::query()
            ->whereNull('archived_at')
            ->chunkById(200, function ($addresses) use (&$changed): void {
                foreach ($addresses as $address) {
                    $zone = $this->resolve($address);

                    if ($zone === null || $zone->id === $address->delivery_zone_id) {
                        continue;
                    }

                    $address->update(['delivery_zone_id' => $zone->id]);
                    $changed++;
                }
            });

        return $changed;
    }

    private function shop(): ?ShopSetting
    {
        return $this->shop ??= ShopSetting::query()
            ->whereNotNull('latitude')
            ->whereNotNull('longitude')
            ->orderBy('id')
            ->first();
    }

    /**
     * Active bands that have a radius, smallest first.
     */
    private function bands(): Collection
    {
        return $this->bands ??= DeliveryZone::query()
            ->where('is_active', true)
            ->whereNotNull('radius_km')
            ->orderBy('radius_km')
            ->get();
    }

    private function barangays(): Collection
    {
        return $this->barangays ??= Barangay::query()->get();
    }
}
