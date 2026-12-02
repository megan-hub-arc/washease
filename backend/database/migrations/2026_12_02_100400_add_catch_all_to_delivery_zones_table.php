<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The outermost band takes everything no inner band covers, with no upper
     * limit. Without it an address past the widest radius resolves to no zone,
     * and an address with no zone is filtered out of delivery scheduling — so a
     * customer simply further away than expected would vanish from the queue.
     */
    public function up(): void
    {
        Schema::table('delivery_zones', function (Blueprint $table) {
            $table->boolean('is_catch_all')->default(false)->after('radius_km');
        });
    }

    public function down(): void
    {
        Schema::table('delivery_zones', function (Blueprint $table) {
            $table->dropColumn('is_catch_all');
        });
    }
};
