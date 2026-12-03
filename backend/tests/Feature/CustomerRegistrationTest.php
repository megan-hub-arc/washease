<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\Barangay;
use App\Models\DeliveryZone;
use App\Models\ShopSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerRegistrationTest extends TestCase
{
    use RefreshDatabase;

    private function details(): array
    {
        return ['name' => 'New Customer', 'email' => 'new@example.test', 'phone' => '09171234567', 'address' => 'Purok 4, Doongan', 'barangay' => 'Doongan', 'password' => 'test-password', 'password_confirmation' => 'test-password'];
    }

    public function test_public_signup_creates_customer_and_token_without_accepting_role_escalation(): void
    {
        $response = $this->postJson('/api/register', [...$this->details(), 'role' => 'admin'])->assertCreated()->assertJsonPath('user.role', 'customer');
        $this->assertNotEmpty($response->json('token'));
        $this->assertArrayNotHasKey('password', $response->json('user'));
        $this->withToken($response->json('token'))->getJson('/api/user')->assertOk()->assertJsonPath('role', 'customer');
    }

    public function test_duplicate_email_and_mismatched_password_do_not_create_accounts(): void
    {
        User::factory()->create(['email' => 'new@example.test']);
        $this->postJson('/api/register', $this->details())->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/register', [...$this->details(), 'email' => 'other@example.test', 'password_confirmation' => 'different'])->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_a_customer_must_be_reachable_and_collectable(): void
    {
        foreach (['phone', 'address', 'barangay'] as $field) {
            $details = $this->details();
            unset($details[$field]);
            $this->postJson('/api/register', $details)
                ->assertUnprocessable()
                ->assertJsonValidationErrors($field);
        }

        $this->assertDatabaseCount('users', 0);
    }

    public function test_a_number_that_is_not_a_philippine_mobile_is_refused(): void
    {
        foreach (['0812345678', '12345', '091712345678', 'not-a-number', '+1 415 555 0100'] as $phone) {
            $this->postJson('/api/register', [...$this->details(), 'phone' => $phone])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('phone');
        }
    }

    public function test_the_same_number_written_differently_is_stored_once(): void
    {
        $this->postJson('/api/register', [...$this->details(), 'phone' => '+63 917 123 4567'])->assertCreated();
        $this->assertDatabaseHas('users', ['phone' => '09171234567']);

        // The same subscriber, typed the other way, is the same account.
        $this->postJson('/api/register', [...$this->details(), 'email' => 'second@example.test', 'phone' => '09171234567'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('phone');

        $this->assertDatabaseCount('users', 1);
    }

    public function test_an_address_without_a_real_domain_is_refused(): void
    {
        foreach (['someone', 'someone@', 'someone@localhost', 'someone@example', '@example.com'] as $email) {
            $this->postJson('/api/register', [...$this->details(), 'email' => $email])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('email');
        }
    }

    public function test_registering_in_a_pinned_barangay_lands_in_a_delivery_band(): void
    {
        ShopSetting::create(['name' => 'Hydro Wash', 'latitude' => 8.9512697, 'longitude' => 125.5344811]);
        Barangay::create(['name' => 'Doongan', 'latitude' => 8.9659272, 'longitude' => 125.5185618]);
        $band = DeliveryZone::create(['name' => 'Mid City', 'priority_order' => 2, 'radius_km' => 3.5, 'is_active' => true]);

        $this->postJson('/api/register', $this->details())->assertCreated();

        $address = Address::firstOrFail();
        $this->assertSame('Doongan', $address->zone);
        $this->assertSame($band->id, $address->delivery_zone_id);
    }
}
