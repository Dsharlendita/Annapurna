<?php

return [

    'name' => env('APP_NAME', 'Laravel'),
    
    'asset_version' => env('ASSET_VERSION', '20270101.10'),

    // Kata sandi awal Owner/Admin untuk db:seed di server online (lihat docs/DEPLOY.md). Lewat config supaya tetap terbaca saat config:cache.
    'seed_passwords' => [
        'SEED_OWNER_PASSWORD' => env('SEED_OWNER_PASSWORD'),
        'SEED_ADMIN_PASSWORD' => env('SEED_ADMIN_PASSWORD'),
    ],

    'env' => env('APP_ENV', 'production'),

    'debug' => (bool) env('APP_DEBUG', false),

    'url' => env('APP_URL', 'http://localhost'),

    'timezone' => env('APP_TIMEZONE', 'Asia/Jakarta'), // toko di Purwokerto (WIB)

    'locale' => env('APP_LOCALE', 'en'),

    'fallback_locale' => env('APP_FALLBACK_LOCALE', 'en'),

    'faker_locale' => env('APP_FAKER_LOCALE', 'en_US'),

    'cipher' => 'AES-256-CBC',

    'key' => env('APP_KEY'),

    'previous_keys' => [
        ...array_filter(
            explode(',', (string) env('APP_PREVIOUS_KEYS', ''))
        ),
    ],

    'maintenance' => [
        'driver' => env('APP_MAINTENANCE_DRIVER', 'file'),
        'store' => env('APP_MAINTENANCE_STORE', 'database'),
    ],

    'aliases' => [
        'PDF' => Barryvdh\DomPDF\Facade\Pdf::class,
    ]

];
