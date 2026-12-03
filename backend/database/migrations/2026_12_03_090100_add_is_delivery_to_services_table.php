<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Marks the service that means "bring it to the customer".
     *
     * Once delivery is something a customer can decline, an order without it
     * should never reach the delivery queue — a shop would otherwise be
     * scheduling a run for laundry the customer is coming to collect.
     */
    public function up(): void
    {
        Schema::table('services', function (Blueprint $table) {
            $table->boolean('is_delivery')->default(false)->after('rate');
        });
    }

    public function down(): void
    {
        Schema::table('services', function (Blueprint $table) {
            $table->dropColumn('is_delivery');
        });
    }
};
