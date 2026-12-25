$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$emsdkDir = Join-Path $root ".emsdk"
$vendorDir = Join-Path $root "wasm\vendor\cubiomes"
$outDir = Join-Path $root "public\wasm"

if (-not (Test-Path $vendorDir)) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $vendorDir) | Out-Null
    git clone --depth 1 https://github.com/Cubitect/cubiomes.git $vendorDir
}

if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

# Activate emsdk environment
& (Join-Path $emsdkDir "emsdk_env.ps1")

$cFiles = @(
    (Join-Path $root "wasm\cubiomes_wrapper.c"),
    (Join-Path $vendorDir "biomenoise.c"),
    (Join-Path $vendorDir "biomes.c"),
    (Join-Path $vendorDir "finders.c"),
    (Join-Path $vendorDir "generator.c"),
    (Join-Path $vendorDir "layers.c"),
    (Join-Path $vendorDir "noise.c"),
    (Join-Path $vendorDir "quadbase.c"),
    (Join-Path $vendorDir "util.c")
)

$outJs = Join-Path $outDir "cubiomes.js"

Write-Host "Compiling cubiomes to WebAssembly..."
& emcc @cFiles `
    -O3 `
    -s WASM=1 `
    -s MODULARIZE=1 `
    -s EXPORT_ES6=1 `
    -s ALLOW_MEMORY_GROWTH=1 `
    -s INITIAL_MEMORY=33554432 `
    -s EXPORTED_FUNCTIONS='["_malloc","_free","_init_wrapper","_get_biome_name","_get_structure_name","_render_biome_tile","_render_height_mesh","_get_biome_at_pos","_get_structures_in_box","_get_spawn_pos","_get_strongholds_pos","_check_slime_chunk","_find_low20_prefixes","_scan_48bit_batch","_verify_64bit_from_48"]' `
    -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","UTF8ToString","HEAPU8","HEAPU32","HEAP32","HEAPF32"]' `
    -lm `
    -o $outJs

if ($LASTEXITCODE -ne 0) {
    throw "emcc failed with exit code $LASTEXITCODE"
}

Write-Host "WASM build succeeded: $outJs"
