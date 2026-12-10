param(
  [string]$SdkRoot = "$env:LOCALAPPDATA\Android\Sdk",
  [string]$JavaHome = $env:JAVA_HOME,
  [string]$SigningKeyPath
)

$ErrorActionPreference = "Stop"
if (-not $JavaHome) {
  $JavaCommand = Get-Command javac.exe -ErrorAction SilentlyContinue
  if ($JavaCommand) { $JavaHome = Split-Path -Parent (Split-Path -Parent $JavaCommand.Source) }
  else {
    $DetectedJdk = Get-ChildItem -Path 'C:\Program Files\Microsoft\jdk-17*' -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
    if ($DetectedJdk) { $JavaHome = $DetectedJdk.FullName }
  }
}
if (-not $JavaHome) { throw '请设置 JAVA_HOME、把 javac 加入 PATH，或使用 -JavaHome 指定 JDK 17。' }
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$SourceApp = Join-Path $Root "app"
# Android command-line tools have trouble with non-ASCII Windows paths. Build in a unique ASCII temp folder.
$Build = Join-Path $env:TEMP ("WorkTimerBuild-" + [guid]::NewGuid().ToString("N"))
$App = Join-Path $Build "app"
$Dist = Join-Path $Root "dist"
$BuildTools = Get-ChildItem -Directory (Join-Path $SdkRoot "build-tools") |
  Sort-Object Name -Descending | Where-Object { Test-Path (Join-Path $_.FullName "aapt2.exe") } | Select-Object -First 1
$Platform = Get-ChildItem -Directory (Join-Path $SdkRoot "platforms") |
  Sort-Object Name -Descending | Where-Object { Test-Path (Join-Path $_.FullName "android.jar") } | Select-Object -First 1
if (-not $BuildTools -or -not $Platform) { throw "未找到 Android SDK build-tools 或 platform。" }
$Javac = Join-Path $JavaHome "bin\javac.exe"
$Jar = Join-Path $JavaHome "bin\jar.exe"
if (-not (Test-Path $Javac) -or -not (Test-Path $Jar)) { throw "未找到 JDK：$JavaHome" }

$Aapt2 = Join-Path $BuildTools.FullName "aapt2.exe"
$D8 = Join-Path $BuildTools.FullName "d8.bat"
$Zipalign = Join-Path $BuildTools.FullName "zipalign.exe"
$Apksigner = Join-Path $BuildTools.FullName "apksigner.bat"
$AndroidJar = Join-Path $Platform.FullName "android.jar"
New-Item -ItemType Directory -Force -Path (Join-Path $Build "generated"), (Join-Path $Build "classes"), (Join-Path $Build "dex"), $Dist | Out-Null
Copy-Item -Recurse -Path $SourceApp -Destination $App
$CompiledRes = Join-Path $Build "compiled-res.zip"
$UnsignedApk = Join-Path $Build "unsigned.apk"
& $Aapt2 compile --dir (Join-Path $App "src\main\res") -o $CompiledRes
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile 失败。" }
& $Aapt2 link -I $AndroidJar --manifest (Join-Path $App "src\main\AndroidManifest.xml") --java (Join-Path $Build "generated") --auto-add-overlay -o $UnsignedApk $CompiledRes
if ($LASTEXITCODE -ne 0) { throw "aapt2 link 失败。" }

$JavaFiles = @((Get-ChildItem -Recurse -Filter *.java (Join-Path $App "src\main\java") | ForEach-Object { $_.FullName }))
$JavaFiles += Get-ChildItem -Recurse -Filter *.java (Join-Path $Build "generated") | ForEach-Object { $_.FullName }
& $Javac -encoding UTF-8 -source 8 -target 8 -bootclasspath $AndroidJar -d (Join-Path $Build "classes") $JavaFiles
if ($LASTEXITCODE -ne 0) { throw "javac 失败。" }
$ClassesJar = Join-Path $Build "classes.jar"
& $Jar cf $ClassesJar -C (Join-Path $Build "classes") .
if ($LASTEXITCODE -ne 0) { throw "打包 class 失败。" }
& $D8 --lib $AndroidJar --output (Join-Path $Build "dex") $ClassesJar
if ($LASTEXITCODE -ne 0) { throw "D8 转换失败。" }

$Unaligned = Join-Path $Build "unaligned.apk"
Copy-Item -Force $UnsignedApk $Unaligned
& $Jar uf $Unaligned -C (Join-Path $Build "dex") classes.dex
if ($LASTEXITCODE -ne 0) { throw "写入 dex 失败。" }
& $Jar uf $Unaligned -C (Join-Path $App "src\main") assets
if ($LASTEXITCODE -ne 0) { throw "写入应用资源失败。" }
$Aligned = Join-Path $Build "aligned.apk"
& $Zipalign -f -p 4 $Unaligned $Aligned
if ($LASTEXITCODE -ne 0) { throw "zipalign 失败。" }

$Keystore = Join-Path $Build "worktimer-debug.keystore"
$SigningKey = if ($SigningKeyPath) {
  if (-not (Test-Path -LiteralPath $SigningKeyPath)) { throw "未找到签名文件：$SigningKeyPath" }
  (Resolve-Path -LiteralPath $SigningKeyPath).Path
} else {
  Join-Path $Root "signing\worktimer.keystore"
}
if (Test-Path -LiteralPath $SigningKey) {
  Copy-Item -LiteralPath $SigningKey -Destination $Keystore
} else {
  & (Join-Path $JavaHome "bin\keytool.exe") -genkeypair -keystore $Keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Work Timer,O=Local,C=CN"
  if ($LASTEXITCODE -ne 0) { throw "生成调试签名失败。" }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $SigningKey) | Out-Null
  Copy-Item -LiteralPath $Keystore -Destination $SigningKey
}
$TempApk = Join-Path $Build "WorkTimer.apk"
& $Apksigner sign --ks $Keystore --ks-pass pass:android --key-pass pass:android --out $TempApk $Aligned
if ($LASTEXITCODE -ne 0) { throw "APK 签名失败。" }
& $Apksigner verify $TempApk
if ($LASTEXITCODE -ne 0) { throw "APK 验证失败。" }
$Manifest = [xml](Get-Content -LiteralPath (Join-Path $App "src\main\AndroidManifest.xml") -Raw)
$OutputApk = Join-Path $Dist ("工作计时-v{0}-安卓.apk" -f $Manifest.manifest.versionName)
Copy-Item -Force $TempApk $OutputApk
Write-Output "APK 已生成：$OutputApk"
