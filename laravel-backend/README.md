<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

<p align="center">
<a href="https://github.com/laravel/framework/actions"><img src="https://github.com/laravel/framework/workflows/tests/badge.svg" alt="Build Status"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/dt/laravel/framework" alt="Total Downloads"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/v/laravel/framework" alt="Latest Stable Version"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/l/laravel/framework" alt="License"></a>
</p>

## Choral API (Laravel)

This folder contains the Laravel backend migration for this project.

Key pointers:
- API routes: `routes/api.php`
- Supabase token middleware alias: `auth.supabase`
- Admin middleware alias: `admin.only`
- Deployment guide for Shujaa: `../LARAVEL_BACKEND_SETUP.md`

## About Laravel

Laravel is a web application framework with expressive, elegant syntax. We believe development must be an enjoyable and creative experience to be truly fulfilling. Laravel takes the pain out of development by easing common tasks used in many web projects, such as:

- [Simple, fast routing engine](https://laravel.com/docs/routing).
- [Powerful dependency injection container](https://laravel.com/docs/container).
- Multiple back-ends for [session](https://laravel.com/docs/session) and [cache](https://laravel.com/docs/cache) storage.
- Expressive, intuitive [database ORM](https://laravel.com/docs/eloquent).
- Database agnostic [schema migrations](https://laravel.com/docs/migrations).
- [Robust background job processing](https://laravel.com/docs/queues).
- [Real-time event broadcasting](https://laravel.com/docs/broadcasting).

Laravel is accessible, powerful, and provides tools required for large, robust applications.

## Learning Laravel

Laravel has the most extensive and thorough [documentation](https://laravel.com/docs) and video tutorial library of all modern web application frameworks, making it a breeze to get started with the framework. You can also check out [Laravel Learn](https://laravel.com/learn), where you will be guided through building a modern Laravel application.

If you don't feel like reading, [Laracasts](https://laracasts.com) can help. Laracasts contains thousands of video tutorials on a range of topics including Laravel, modern PHP, unit testing, and JavaScript. Boost your skills by digging into our comprehensive video library.

## Laravel Sponsors

We would like to extend our thanks to the following sponsors for funding Laravel development. If you are interested in becoming a sponsor, please visit the [Laravel Partners program](https://partners.laravel.com).

### Premium Partners

- **[Vehikl](https://vehikl.com)**
- **[Tighten Co.](https://tighten.co)**
- **[Kirschbaum Development Group](https://kirschbaumdevelopment.com)**
- **[64 Robots](https://64robots.com)**
- **[Curotec](https://www.curotec.com/services/technologies/laravel)**
- **[DevSquad](https://devsquad.com/hire-laravel-developers)**
- **[Redberry](https://redberry.international/laravel-development)**
- **[Active Logic](https://activelogic.com)**

## Contributing

Thank you for considering contributing to the Laravel framework! The contribution guide can be found in the [Laravel documentation](https://laravel.com/docs/contributions).

## Code of Conduct

In order to ensure that the Laravel community is welcoming to all, please review and abide by the [Code of Conduct](https://laravel.com/docs/contributions#code-of-conduct).

## Security Vulnerabilities

If you discover a security vulnerability within Laravel, please send an e-mail to Taylor Otwell via [taylor@laravel.com](mailto:taylor@laravel.com). All security vulnerabilities will be promptly addressed.

## License

The Laravel framework is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).


## PDF score-to-audio preview (OMR pilot)

The score-recognition service is intentionally isolated from the public web process.

1. Deploy the image from ../omr-worker as a private service. Set its OMR_API_TOKEN; do not expose it as a Vite/browser variable.
2. Configure the Laravel backend with OMR_WORKER_URL and the same OMR_WORKER_TOKEN. Set QUEUE_CONNECTION=database and run a Laravel queue worker with a timeout of at least 660 seconds (for example, php artisan queue:work --timeout=660 --tries=1).
3. Apply ../migrations/031_create_composition_score_previews.sql to the Supabase Postgres database. The Laravel jobs table migration must also have been applied.
4. Authenticated composer endpoints:
   - POST /api/compositions/{compositionId}/score-preview queues recognition for the owner's private source PDF.
   - GET /api/compositions/{compositionId}/score-preview returns the latest processing/review state.
   - GET /api/compositions/score-preview/{previewId}/musicxml downloads the private recognized MXL for review.
   - POST /api/compositions/score-preview/{previewId}/review with {"review_status":"approved"} or {"review_status":"rejected"} records the composer's review.
5. Recognition output remains private. It is not a MIDI file and is not playable until it has been reviewed and a playback renderer is integrated. Never treat OMR output as musically verified automatically.

The .env.example uses the database queue driver. Production must run a queue worker; leaving Laravel on the sync driver makes this long-running task execute inline.
