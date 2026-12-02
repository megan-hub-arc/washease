<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A zone becomes a distance band: every point within radius_km of the shop,
     * measured as straight-line (air) distance, that is not already inside a
     * smaller band. Nullable so that zones created before this change keep
     * working as manually assigned areas.
     */
    public function up(): void
    {
        Schema::table('delivery_zones', function (Blueprint $table) {
            $table->decimal('radius_km', 6, 2)->nullable()->after('priority_order');
        });
    }

    public function down(): void
    {
        Schema::table('delivery_zones', function (Blueprint $table) {
            $table->dropColumn('radius_km');
        });
    }
};
