$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    function Invoke-PlannerCheck($command) {
        & $command @args
        if ($LASTEXITCODE -ne 0) { throw "$command failed ($LASTEXITCODE)" }
    }
    $out = Join-Path $env:TEMP ("planner-check-" + [guid]::NewGuid())
    $src = 'private-android/app/src/main/java/in/personalplanner/privateledger'
    Invoke-PlannerCheck javac -encoding UTF-8 -d $out "$src/Debit.java" "$src/Periods.java" "$src/Entry.java" private-android/tests/DebitTest.java android/src/Payment.java android/tests/PaymentTest.java
    Invoke-PlannerCheck javac -encoding UTF-8 -d $out "$src/Archive.java" private-android/tests/ArchiveTest.java
    Invoke-PlannerCheck java -ea -cp $out in.personalplanner.privateledger.ArchiveTest "$out/sample.pln"
    $env:PLANNER_SAMPLE = "$out/sample.pln"
    Invoke-PlannerCheck java -ea -cp $out in.personalplanner.privateledger.DebitTest
    Invoke-PlannerCheck java -ea -cp $out in.personalplanner.review.PaymentTest
    Invoke-PlannerCheck npm.cmd test
    Invoke-PlannerCheck npm.cmd run lint
    Invoke-PlannerCheck npm.cmd run build '--' '--outDir' "$out/web"
} finally {
    Remove-Item Env:PLANNER_SAMPLE -ErrorAction SilentlyContinue
    Pop-Location
}
