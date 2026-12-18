@extends('annapurna.layouts.admin')

@section('title', 'Promo & Kode Diskon')
@section('menu', 'owner-promo')
@section('owner_only', '1')

@section('content')
  <p class="page-sub">Kode diskon untuk sewa dan belanja.</p>
  <div class="stat-grid" id="stats"></div>
  <div class="filters" id="filters"></div>
  <div id="list"></div>
@endsection

@push('scripts')
  <script src="{{ asset('assets/js/owner/promo.js') }}?v={{ config('app.asset_version') }}"></script>
@endpush
