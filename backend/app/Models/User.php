<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'phone', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Create a user in a role the application chose.
     *
     * `role` is deliberately absent from the fillable list: a role is a grant,
     * and nothing arriving in a request should ever be able to reach it, not
     * even by accident through a future endpoint that validates a batch of
     * fields and passes them straight through. It is assigned here, by name,
     * where it is always a literal and never user input.
     *
     * @param  array<string, mixed>  $attributes
     */
    public static function createInRole(array $attributes, string $role): self
    {
        $user = new self($attributes);
        $user->role = $role;
        $user->save();

        return $user;
    }

    public function deliveryRuns(): HasMany
    {
        return $this->hasMany(DeliveryRun::class, 'rider_id');
    }

    public function addresses(): HasMany
    {
        return $this->hasMany(Address::class);
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'rider_on_duty' => 'boolean',
        ];
    }
}
