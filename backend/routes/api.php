<?php

use App\Http\Controllers\AddressController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CustomerBroadcastController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\CustomerNotificationController;
use App\Http\Controllers\DeliveryRunController;
use App\Http\Controllers\DeliveryZoneController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\RiderDeliveryController;
use App\Http\Controllers\ServiceController;
use App\Http\Controllers\ZoneMapController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:auth-register');
// The barangays the shop has pinned, so a person signing up picks one that
// already has a location rather than typing a name that resolves to nothing.
Route::get('/barangays', [ZoneMapController::class, 'publicBarangays']);
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:auth-login');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/services', [ServiceController::class, 'index']);

    Route::get('/staff/services', [ServiceController::class, 'staffIndex']);
    Route::post('/staff/services', [ServiceController::class, 'store']);
    Route::put('/staff/services/{service}', [ServiceController::class, 'update']);

    Route::get('/customer/notifications', [CustomerNotificationController::class, 'index']);
    Route::put('/customer/notifications/{notification}/read', [CustomerNotificationController::class, 'read']);
    Route::put('/customer/profile', [CustomerController::class, 'updateProfile']);
    Route::get('/customer/profile', [CustomerController::class, 'profile']);
    Route::post('/staff/customers', [CustomerController::class, 'staffStore']);
    Route::post('/staff/customers/{customer}/addresses', [CustomerController::class, 'staffAddress']);
    Route::post('/staff/customers/{customer}/orders', [CustomerController::class, 'staffOrder']);
    Route::get('/staff/customers', [CustomerController::class, 'staffIndex']);

    Route::get('/addresses', [AddressController::class, 'index']);
    Route::post('/addresses', [AddressController::class, 'store']);
    Route::get('/addresses/{address}', [AddressController::class, 'show']);
    Route::put('/addresses/{address}', [AddressController::class, 'update']);
    Route::delete('/addresses/{address}', [AddressController::class, 'destroy']);

    Route::get('/orders', [OrderController::class, 'index']);
    Route::post('/orders', [OrderController::class, 'store']);
    Route::get('/orders/{order}', [OrderController::class, 'show']);
    Route::put('/orders/{order}/status', [OrderController::class, 'updateStatus']);

    Route::get('/staff/orders', [OrderController::class, 'staffIndex']);
    Route::get('/staff/orders/batch-preview', [OrderController::class, 'batchPreview']);
    Route::post('/staff/orders/schedule', [OrderController::class, 'schedule']);
    Route::put('/staff/orders/{order}/requested-times', [OrderController::class, 'updateRequestedTimes']);
    Route::put('/staff/orders/{order}/weight', [OrderController::class, 'updateWeight']);
    Route::put('/staff/orders/{order}/payment', [OrderController::class, 'updatePayment']);

    Route::get('/staff/addresses', [AddressController::class, 'staffIndex']);
    Route::get('/staff/delivery-zones', [DeliveryZoneController::class, 'index']);
    Route::post('/staff/delivery-zones', [DeliveryZoneController::class, 'store']);
    Route::put('/staff/delivery-zones/{deliveryZone}', [DeliveryZoneController::class, 'update']);
    Route::put('/staff/addresses/{address}/zone', [DeliveryZoneController::class, 'assignAddress']);

    Route::get('/staff/zone-map', [ZoneMapController::class, 'show']);
    Route::put('/staff/shop-location', [ZoneMapController::class, 'updateShop']);
    Route::post('/staff/barangays', [ZoneMapController::class, 'storeBarangay']);
    Route::delete('/staff/barangays/{barangay}', [ZoneMapController::class, 'destroyBarangay']);

    Route::post('/staff/riders', [DeliveryRunController::class, 'storeRider']);
    Route::put('/staff/riders/{rider}', [DeliveryRunController::class, 'updateRider']);
    Route::put('/staff/riders/{rider}/duty', [DeliveryRunController::class, 'updateDuty']);
    Route::post('/staff/delivery-runs/{deliveryRun}/return', [DeliveryRunController::class, 'confirmReturn']);
    Route::get('/staff/riders', [DeliveryRunController::class, 'riders']);
    Route::post('/staff/delivery-runs/{deliveryRun}/rider-link', [RiderDeliveryController::class, 'issue'])->middleware('throttle:20,1');
    Route::delete('/staff/delivery-runs/{deliveryRun}/rider-link', [RiderDeliveryController::class, 'revoke']);
    Route::get('/staff/delivery-runs', [DeliveryRunController::class, 'index']);
    Route::post('/staff/delivery-runs/{deliveryRun}/start', [DeliveryRunController::class, 'start']);
    Route::post('/staff/delivery-runs', [DeliveryRunController::class, 'store']);
    Route::post('/staff/delivery-runs/{deliveryRun}/orders', [DeliveryRunController::class, 'assignOrders']);

    Route::get('/staff/audit-logs', [AuditLogController::class, 'index']);

    Route::get('/staff/reports', [OrderController::class, 'reports']);
});

Route::get('/health', function () {
    return response()->json(['status' => 'ok']);
});

Route::post('/customer/broadcasting/auth', CustomerBroadcastController::class)->middleware('auth:sanctum');
