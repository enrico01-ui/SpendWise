param(
    [string]$Label = "baseline",
    [ValidateSet("tesseract", "paddleocr")][string]$Engine = "tesseract",
    [string]$Preset = "none",
    [ValidateSet("dev", "test")][string]$Split = "dev",
    [switch]$ConfirmTest
)

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$service = if ($Engine -eq "paddleocr") { "ocr-paddle" } else { "ocr" }
$dockerExitCode = 0
Push-Location $repositoryRoot
try {
    $arguments = @(
        "compose", "--profile", "paddle", "exec", "-T", $service, "python", "-m", "eval.run",
        "--engine", $Engine,
        "--preprocess", "configs/$Preset.json",
        "--split", $Split,
        "--label", $Label
    )
    if ($ConfirmTest) {
        $arguments += "--confirm-test"
    }

    & docker @arguments
    $dockerExitCode = $LASTEXITCODE
}
finally {
    Pop-Location
}
exit $dockerExitCode
