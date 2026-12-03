<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * An order may now take several services — wash, dry, fold and deliver are
     * separate things a shop defines and a customer combines, rather than one
     * fixed package.
     *
     * The name, pricing type and rate are copied onto each line at the time of
     * the order. A shop that later changes its prices must not silently change
     * what past orders charged, and a receipt has to be reconstructable from
     * the order alone.
     *
     * orders.service_id stays populated with the first chosen service, so every
     * existing query, report and test that reads it keeps working.
     */
    public function up(): void
    {
        Schema::create('order_service', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('service_id')->constrained()->restrictOnDelete();
            $table->string('name');
            $table->string('pricing_type');
            $table->decimal('rate', 10, 2);
            $table->timestamps();

            $table->unique(['order_id', 'service_id']);
        });

        // Give every existing order the line it already implied.
        DB::table('orders')
            ->whereNotNull('service_id')
            ->orderBy('id')
            ->chunkById(500, function ($orders) {
                $rows = [];

                foreach ($orders as $order) {
                    $service = DB::table('services')->find($order->service_id);

                    if ($service === null) {
                        continue;
                    }

                    $rows[] = [
                        'order_id' => $order->id,
                        'service_id' => $service->id,
                        'name' => $order->service_type ?? $service->name,
                        'pricing_type' => $service->pricing_type,
                        'rate' => $service->rate,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ];
                }

                if ($rows !== []) {
                    DB::table('order_service')->insert($rows);
                }
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_service');
    }
};
