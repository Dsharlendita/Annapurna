<?php

namespace App\Http\Controllers\Annapurna;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Unggah gambar dari panel staff. Gambar sudah diperkecil di browser lalu dikirim sebagai data URL,
 * disimpan ke storage/public/<folder>, dan yang disimpan di data hanya jalurnya (storage/<folder>/...).
 *  - store():        slide hero beranda (khusus owner) → storage/hero
 *  - storeProduct(): foto barang, foto tambahan & foto varian (admin & owner) → storage/products
 */
class HeroImageController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        return $this->save((string) $request->input('img', ''), 'hero', 400, 200);
    }

    public function storeProduct(Request $request): JsonResponse
    {
        return $this->save((string) $request->input('img', ''), 'products', 200, 200);
    }

    private function save(string $img, string $dir, int $minW, int $minH): JsonResponse
    {
        if (! preg_match('#^data:image/(png|jpe?g|webp);base64,(.+)$#', $img, $m)) {
            return response()->json(['ok' => false, 'msg' => 'Format gambar tidak didukung. Gunakan JPG, PNG, atau WEBP.'], 422);
        }
        $bin = base64_decode($m[2], true);
        if ($bin === false || strlen($bin) > 6 * 1024 * 1024) {
            return response()->json(['ok' => false, 'msg' => 'Gambar terlalu besar (maks. 6 MB setelah diperkecil).'], 422);
        }
        $info = @getimagesizefromstring($bin);
        if (! $info || $info[0] < $minW || $info[1] < $minH) {
            return response()->json(['ok' => false, 'msg' => "Gambar tidak terbaca atau terlalu kecil (min. {$minW} × {$minH} piksel)."], 422);
        }
        $path = $dir . '/' . Str::random(24) . '.' . ($m[1] === 'jpeg' ? 'jpg' : $m[1]);
        Storage::disk('public')->put($path, $bin);

        return response()->json(['ok' => true, 'path' => 'storage/' . $path, 'w' => $info[0], 'h' => $info[1]]);
    }
}
