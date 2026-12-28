<?php

namespace App\Jobs;

use App\Services\SupabaseStorageService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class RecognizeCompositionScore implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 1;
    public int $timeout = 720;

    public function __construct(
        public readonly string $previewId,
        public readonly string $compositionId,
        public readonly string $sourcePdfPath
    ) {
    }

    public function handle(SupabaseStorageService $storage): void
    {
        $temporaryPdf = null;

        try {
            DB::table("composition_score_previews")->where("id", $this->previewId)->update([
                "status" => "processing",
                "updated_at" => now(),
            ]);

            $workerUrl = rtrim((string) env("OMR_WORKER_URL", ""), "/");
            $workerToken = (string) env("OMR_WORKER_TOKEN", "");
            if ($workerUrl === "" || $workerToken === "") {
                throw new \RuntimeException("Score recognition service is not configured.");
            }

            $pdf = $storage->download("compositions", $this->sourcePdfPath);
            if ($pdf === null || !str_starts_with($pdf, "%PDF-")) {
                throw new \RuntimeException("The source composition PDF could not be retrieved.");
            }

            $temporaryPdf = tempnam(sys_get_temp_dir(), "murekefu-omr-");
            if ($temporaryPdf === false || file_put_contents($temporaryPdf, $pdf) === false) {
                throw new \RuntimeException("Could not prepare the source PDF for recognition.");
            }
            unset($pdf);

            $response = Http::timeout(630)
                ->withHeaders(["X-OMR-Token" => $workerToken, "Accept" => "application/vnd.recordare.musicxml"])
                ->attach("file", file_get_contents($temporaryPdf), basename($this->sourcePdfPath))
                ->post($workerUrl . "/v1/recognize");

            if (!$response->successful() || !$response->body()) {
                throw new \RuntimeException("Score recognition failed (HTTP {$response->status()}).");
            }

            $mxl = $response->body();
            if (substr($mxl, 0, 2) !== "PK") {
                throw new \RuntimeException("Recognition service returned an invalid MusicXML archive.");
            }

            $midiResponse = Http::timeout(45)
                ->withHeaders(["X-OMR-Token" => $workerToken, "Accept" => "audio/midi"])
                ->attach("file", $mxl, basename($this->sourcePdfPath, ".pdf") . ".mxl")
                ->post($workerUrl . "/v1/musicxml-to-midi");

            $midi = $midiResponse->body();
            if (!$midiResponse->successful() || strlen($midi) < 14 || substr($midi, 0, 4) !== "MThd") {
                throw new \RuntimeException("Recognized MusicXML could not be rendered as MIDI.");
            }

            $outputPath = "score-previews/{$this->compositionId}/{$this->previewId}.mxl";
            $midiPath = "score-previews/{$this->compositionId}/{$this->previewId}.mid";
            $storage->uploadBinary("compositions", $outputPath, $mxl, "application/vnd.recordare.musicxml");
            $storage->uploadBinary("compositions", $midiPath, $midi, "audio/midi");

            DB::table("composition_score_previews")->where("id", $this->previewId)->update([
                "status" => "review_required",
                "musicxml_path" => $outputPath,
                "midi_path" => $midiPath,
                "engine_version" => $response->header("X-OMR-Engine", "Audiveris"),
                "page_count" => (int) $response->header("X-OMR-Page-Count", 0),
                "error_message" => null,
                "updated_at" => now(),
            ]);
        } catch (Throwable $error) {
            DB::table("composition_score_previews")->where("id", $this->previewId)->update([
                "status" => "failed",
                "error_message" => Str::limit($error->getMessage(), 1000),
                "updated_at" => now(),
            ]);
            report($error);
        } finally {
            if (is_string($temporaryPdf) && is_file($temporaryPdf)) {
                @unlink($temporaryPdf);
            }
        }
    }
}
