# Build APK Word Arena.
# Thư mục dự án có dấu tiếng Việt nên Gradle wrapper không chạy trực tiếp được;
# script tạm gán một ổ đĩa ảo (subst) để có đường dẫn không dấu, build xong thì gỡ.
$ErrorActionPreference = "Continue"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$letter = @("W:", "X:", "Y:", "Z:") | Where-Object { -not (Test-Path "$_\") } | Select-Object -First 1
if (-not $letter) { throw "Không còn ký tự ổ đĩa trống để gán tạm." }
subst $letter $here
try {
    Push-Location "$letter\android"
    # Daemon Gradle có thể còn nhớ ổ ảo của lần build trước (dự án khác) → dừng trước cho chắc
    .\gradlew.bat --stop | Out-Null
    .\gradlew.bat assembleRelease --console=plain
    if ($LASTEXITCODE -ne 0) { throw "Build lỗi." }
    Pop-Location
    $out = Join-Path (Split-Path -Parent $here) "WordArena.apk"
    Copy-Item "$here\android\app\build\outputs\apk\release\app-release.apk" $out -Force
    Write-Host "Xong: $out"
} finally {
    if ((Get-Location).Path -like "$letter*") { Pop-Location }
    subst $letter /D
}
