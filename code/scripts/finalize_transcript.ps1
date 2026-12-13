# Finalize agent-trace.zip and chat_transcript.zip AFTER closing the active Antigravity session.
# Run from repository root: D:\Adverity Agent\hackerrank-orchestrate-december26
param(
    [string]$ConversationId = "9d195d10-a0b5-4d0a-bf74-b14ec7e78c46"
)
$ErrorActionPreference = "Stop"

$brainDir = Join-Path $env:USERPROFILE ".gemini\antigravity\brain\$ConversationId"
if (-not (Test-Path $brainDir)) {
    throw "Antigravity conversation directory not found: $brainDir"
}

$stageRoot = ".\agent-trace\antigravity\$ConversationId"
if (Test-Path ".\agent-trace") { Remove-Item -Recurse -Force ".\agent-trace" }
New-Item -ItemType Directory -Force -Path "$stageRoot\.system_generated\logs" | Out-Null

$transcript = Join-Path $brainDir ".system_generated\logs\transcript.jsonl"
if (Test-Path $transcript) {
    Copy-Item $transcript "$stageRoot\.system_generated\logs\transcript.jsonl" -Force
}

$fullTranscript = Join-Path $brainDir ".system_generated\logs\transcript_full.jsonl"
if (Test-Path $fullTranscript) {
    Copy-Item $fullTranscript "$stageRoot\.system_generated\logs\transcript_full.jsonl" -Force
}

# Build agent-trace.zip and chat_transcript.zip
if (Test-Path ".\agent-trace.zip") { Remove-Item ".\agent-trace.zip" -Force }
if (Test-Path ".\chat_transcript.zip") { Remove-Item ".\chat_transcript.zip" -Force }

python -m zipfile -c agent-trace.zip agent-trace/
python -m zipfile -t agent-trace.zip
python -m zipfile -c chat_transcript.zip log.txt agent-trace.zip
python -m zipfile -l chat_transcript.zip
python -m zipfile -t chat_transcript.zip
Write-Output "Created agent-trace.zip and chat_transcript.zip successfully."
