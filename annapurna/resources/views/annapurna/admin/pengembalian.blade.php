@extends('annapurna.layouts.admin')

@section('title', 'Ambil & kembali')
@section('menu', 'pengembalian')

@section('content')
  <p class="page-sub">Barang yang diambil dan dikembalikan customer hari ini, termasuk yang terlambat. Ringkasannya ada di Dashboard.</p>
  <div class="stat-grid" id="stats"></div>
  <div id="dueBanner"></div>
  <div id="otherToday"></div>
  <div class="grid-dash" style="grid-template-columns:1fr 1fr">
    <div class="panel">
      <div class="panel-h"><h3><i class="fa-solid fa-box-open" style="color:var(--g600)"></i> Diambil hari ini</h3><span class="muted" style="font-size:12.5px" id="outSub"></span></div>
      <div id="toOut"></div>
      <details class="hi-later" id="outLaterBox"><summary>Jadwal ambil berikutnya <span id="outLaterN"></span></summary><div id="toOutLater"></div></details>
    </div>
    <div class="panel">
      <div class="panel-h"><h3><i class="fa-solid fa-rotate-left" style="color:var(--g600)"></i> Kembali hari ini &amp; terlambat</h3><span class="muted" style="font-size:12.5px" id="retSub"></span></div>
      <div id="toRet"></div>
      <details class="hi-later" id="retLaterBox"><summary>Masih disewa (kembali nanti) <span id="retLaterN"></span></summary><div id="toRetLater"></div></details>
    </div>
  </div>
  <details class="panel hi-log">
    <summary class="panel-h" style="cursor:pointer"><h3><i class="fa-solid fa-clock-rotate-left" style="color:var(--g600)"></i> Riwayat barang keluar &amp; kembali</h3><i class="fa-solid fa-chevron-down muted"></i></summary>
    <div class="panel-h" style="border-top:1px solid var(--line);padding-top:12px">
      <div class="filters" style="margin:0">
        <select class="select" id="kind"><option value="">Semua</option><option value="keluar">Barang keluar</option><option value="kembali">Barang kembali</option></select>
        <input class="input" type="date" id="from"><input class="input" type="date" id="to">
        <span class="exp" id="exp"><button class="btn btn-light btn-sm" data-export="xlsx"><i class="fa-solid fa-file-excel" style="color:#1d6f42"></i> Excel</button><button class="btn btn-light btn-sm" data-export="pdf"><i class="fa-solid fa-file-pdf" style="color:#c0392b"></i> PDF</button></span>
      </div>
    </div>
    <div class="table-wrap"><table class="table wide">
      <thead><tr><th>Tanggal</th><th>Jenis</th><th>No. Booking</th><th>Customer</th><th>Barang</th><th class="num">Jml</th><th>Kondisi</th><th class="num">Denda</th><th>Petugas</th></tr></thead>
      <tbody id="log"></tbody>
    </table></div>
  </details>
@endsection

@push('scripts')
  <script src="{{ asset('assets/js/admin/pengembalian.js') }}?v={{ config('app.asset_version') }}"></script>
@endpush
