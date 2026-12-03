<?php

namespace App\Support;

/**
 * Philippine mobile numbers, which customers write in several shapes.
 *
 * A rider has to be able to ring the number on the order, so it is stored in
 * one canonical form: 09 followed by nine digits. The same subscriber written
 * as +639171234567, 639171234567 or with spaces and dashes all normalise to
 * 09171234567, which is also what keeps the unique index honest — otherwise
 * one person could hold two accounts on the same phone.
 */
class PhilippineMobile
{
    /** 09XXXXXXXXX, the stored form. */
    public const RULE = 'regex:/^09\d{9}$/';

    public static function normalize(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $digits = preg_replace('/[^0-9+]/', '', $value) ?? '';

        if (str_starts_with($digits, '+63')) {
            $digits = '0'.substr($digits, 3);
        } elseif (str_starts_with($digits, '63') && strlen($digits) === 12) {
            $digits = '0'.substr($digits, 2);
        } elseif (str_starts_with($digits, '9') && strlen($digits) === 10) {
            $digits = '0'.$digits;
        }

        return $digits;
    }

    public static function isValid(?string $value): bool
    {
        return (bool) preg_match('/^09\d{9}$/', (string) self::normalize($value));
    }
}
