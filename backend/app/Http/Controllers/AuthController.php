<?php

namespace App\Http\Controllers;

use App\Models\Address;
use App\Models\User;
use App\Services\ZoneResolver;
use App\Support\PhilippineMobile;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        // Written in any of the usual shapes; stored in one, so the unique
        // index cannot be sidestepped by typing +63 instead of 09.
        $request->merge(['phone' => PhilippineMobile::normalize($request->input('phone'))]);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            // `email` alone accepts 'a@b'. A customer who cannot be reached is
            // a delivery nobody can confirm, so a real domain is required.
            'email' => ['required', 'string', 'email:rfc', 'max:255', 'regex:/^[^@\\s]+@[^@\\s]+\\.[A-Za-z]{2,}$/', 'unique:users,email'],
            // Required: the rider rings this number from the gate.
            'phone' => ['required', 'string', PhilippineMobile::RULE, 'unique:users,phone'],
            // Required: without somewhere to collect from, an account cannot
            // place the order it was created to place.
            'address' => ['required', 'string', 'max:500'],
            'barangay' => ['required', 'string', 'max:100'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'phone.regex' => 'Enter a Philippine mobile number, for example 09171234567.',
            'email.regex' => 'Enter a complete email address, for example you@example.com.',
        ]);

        $user = DB::transaction(function () use ($validated): User {
            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'phone' => $validated['phone'],
                'role' => 'customer',
                'password' => $validated['password'],
            ]);

            $address = Address::create([
                'user_id' => $user->id,
                'label' => 'Home',
                'address' => $validated['address'],
                'zone' => $validated['barangay'],
            ]);

            // A barangay the shop has already pinned gives the address a
            // location, and therefore a delivery band, from the first minute.
            if ($zone = (new ZoneResolver())->resolve($address)) {
                $address->update(['delivery_zone_id' => $zone->id]);
            }

            return $user;
        });

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'message' => 'Registration successful.',
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    public function login(Request $request)
    {
        $validated = $request->validate([
            'login' => ['required_without:email', 'string', 'max:255'],
            'email' => ['required_without:login', 'email'],
            'password' => ['required', 'string'],
        ]);
        $identifier = $validated['login'] ?? $validated['email'];
        $matches = str_contains($identifier, '@')
            ? User::where('email', $identifier)->limit(2)->get()
            : User::where('phone', $identifier)->where('role', 'customer')->limit(2)->get();
        $user = $matches->count() === 1 ? $matches->first() : null;
        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages(['login' => ['The provided credentials are incorrect.']]);
        }

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'message' => 'Login successful.',
            'user' => $user,
            'token' => $token,
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Logout successful.',
        ]);
    }
}
