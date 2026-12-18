@extends('annapurna.layouts.admin')

@section('title', 'Perawatan Unit')
@section('menu', 'perawatan')

@section('content')
  <p class="page-sub">Unit yang perlu dicuci atau diperbaiki. Selesaikan di sini agar bisa disewa lagi.</p>
  <div class="care-explain" id="careExplain"></div>
  <div class="stat-grid cols-3" id="careStats"></div>
  <div id="careBody"></div>
@endsection

@push('scripts')
  <script src="{{ asset('assets/js/admin/perawatan.js') }}?v={{ config('app.asset_version') }}"></script>
@endpush
