<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\RecognizeCompositionScore;
use App\Services\SupabaseStorageService;
use App\Services\RoleService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ScorePreviewController extends Controller
{
    public function __construct(private readonly RoleService $roleService)
    {
    }

    private function currentComposerId(Request $request): ?string
    {
        $authUid = (string) $request->attributes->get("authUid", "");
        if ($authUid === "") {
            return null;
        }

        $user = $this->roleService->resolveDbUserByAuthUid($authUid);
        if (!$user) {
            return null;
        }

        $composer = DB::table("composers")->where("user_id", $user["id"])->value("id");
        return $composer ? (string) $composer : null;
    }

    public function requestRecognition(Request $request, string $id)
    {
        $composerId = $this->currentComposerId($request);
        if (!$composerId) {
            return response()->json(["message" => "A composer profile is required."], 403);
        }

        $composition = DB::table("compositions")
            ->where("id", $id)
            ->where("composer_id", $composerId)
            ->where("deleted", false)
            ->first(["id", "pdf_url"]);

        if (!$composition) {
            return response()->json(["message" => "Composition not found."], 404);
        }

        $pdfUrl = trim((string) ($composition->pdf_url ?? ""));
        if ($pdfUrl === "") {
            return response()->json(["message" => "This composition has no source PDF."], 422);
        }

        $path = $this->storagePath($pdfUrl);
        if (!$path || str_contains($path, "..")) {
            return response()->json(["message" => "The source PDF is not stored in the private compositions bucket."], 422);
        }

        $existing = DB::table("composition_score_previews")
            ->where("composition_id", $id)
            ->whereIn("status", ["queued", "processing", "review_required", "approved"])
            ->orderByDesc("created_at")
            ->first();

        if ($existing && in_array($existing->status, ["queued", "processing"], true)) {
            return response()->json(["preview" => $this->publicPreview($existing)], 202);
        }

        $previewId = (string) Str::uuid();
        DB::table("composition_score_previews")->insert([
            "id" => $previewId,
            "composition_id" => $id,
            "requested_by_auth_uid" => (string) $request->attributes->get("authUid"),
            "status" => "queued",
            "source_pdf_path" => $path,
            "review_status" => "pending",
            "created_at" => now(),
            "updated_at" => now(),
        ]);

        try {
            RecognizeCompositionScore::dispatch($previewId, $id, $path);
        } catch (\Throwable $error) {
            DB::table("composition_score_previews")->where("id", $previewId)->update([
                "status" => "failed",
                "error_message" => "Could not queue score recognition.",
                "updated_at" => now(),
            ]);
            report($error);
            return response()->json(["message" => "Could not queue score recognition."], 503);
        }

        $preview = DB::table("composition_score_previews")->where("id", $previewId)->first();
        return response()->json(["preview" => $this->publicPreview($preview)], 202);
    }

    public function status(Request $request, string $id)
    {
        $composerId = $this->currentComposerId($request);
        if (!$composerId) {
            return response()->json(["message" => "A composer profile is required."], 403);
        }

        $ownsComposition = DB::table("compositions")
            ->where("id", $id)
            ->where("composer_id", $composerId)
            ->exists();

        if (!$ownsComposition) {
            return response()->json(["message" => "Composition not found."], 404);
        }

        $preview = DB::table("composition_score_previews")
            ->where("composition_id", $id)
            ->orderByDesc("created_at")
            ->first();

        return response()->json(["preview" => $preview ? $this->publicPreview($preview) : null]);
    }


    public function downloadMusicXml(Request $request, string $id)
    {
        $composerId = $this->currentComposerId($request);
        if (!$composerId) {
            return response()->json(["message" => "A composer profile is required."], 403);
        }

        $preview = DB::table("composition_score_previews as previews")
            ->join("compositions", "compositions.id", "=", "previews.composition_id")
            ->where("previews.id", $id)
            ->where("compositions.composer_id", $composerId)
            ->first(["previews.status", "previews.musicxml_path", "compositions.title"]);

        if (!$preview) {
            return response()->json(["message" => "Score preview not found."], 404);
        }
        if (!in_array($preview->status, ["review_required", "approved", "rejected"], true) || !$preview->musicxml_path) {
            return response()->json(["message" => "Recognized MusicXML is not available yet."], 409);
        }

        $binary = app(SupabaseStorageService::class)->download("compositions", $preview->musicxml_path);
        if ($binary === null) {
            return response()->json(["message" => "Recognized MusicXML file not found."], 404);
        }

        return response($binary, 200, [
            "Content-Type" => "application/vnd.recordare.musicxml",
            "Content-Disposition" => 'attachment; filename="score-preview.mxl"',
            "Cache-Control" => "private, no-store",
        ]);
    }

    public function downloadMidi(Request $request, string $id)
    {
        $composerId = $this->currentComposerId($request);
        if (!$composerId) {
            return response()->json(["message" => "A composer profile is required."], 403);
        }

        $preview = DB::table("composition_score_previews as previews")
            ->join("compositions", "compositions.id", "=", "previews.composition_id")
            ->where("previews.id", $id)
            ->where("compositions.composer_id", $composerId)
            ->first(["previews.status", "previews.review_status", "previews.midi_path"]);

        if (!$preview) {
            return response()->json(["message" => "Score preview not found."], 404);
        }
        if ($preview->status !== "approved" || $preview->review_status !== "approved" || !$preview->midi_path) {
            return response()->json(["message" => "Approved score preview audio is not available yet."], 409);
        }

        $binary = app(SupabaseStorageService::class)->download("compositions", $preview->midi_path);
        if ($binary === null || strlen($binary) < 14 || substr($binary, 0, 4) !== "MThd") {
            return response()->json(["message" => "Score preview MIDI file not found or invalid."], 404);
        }

        return response($binary, 200, [
            "Content-Type" => "audio/midi",
            "Content-Disposition" => 'inline; filename="score-preview.mid"',
            "Cache-Control" => "private, no-store",
        ]);
    }

    public function review(Request $request, string $id)
    {
        $validated = $request->validate([
            "review_status" => ["required", "in:approved,rejected"],
        ]);
        $composerId = $this->currentComposerId($request);
        if (!$composerId) {
            return response()->json(["message" => "A composer profile is required."], 403);
        }

        $preview = DB::table("composition_score_previews as previews")
            ->join("compositions", "compositions.id", "=", "previews.composition_id")
            ->where("previews.id", $id)
            ->where("compositions.composer_id", $composerId)
            ->select("previews.id", "previews.status")
            ->first();

        if (!$preview) {
            return response()->json(["message" => "Score preview not found."], 404);
        }
        if ($preview->status !== "review_required" && !in_array($preview->status, ["approved", "rejected"], true)) {
            return response()->json(["message" => "Only completed recognition can be reviewed."], 409);
        }

        $reviewStatus = $validated["review_status"];
        DB::table("composition_score_previews")->where("id", $id)->update([
            "review_status" => $reviewStatus,
            "status" => $reviewStatus,
            "reviewed_by_auth_uid" => (string) $request->attributes->get("authUid"),
            "reviewed_at" => now(),
            "updated_at" => now(),
        ]);

        return response()->json(["preview" => $this->publicPreview(DB::table("composition_score_previews")->where("id", $id)->first())]);
    }

    private function storagePath(string $value): ?string
    {
        if (!preg_match("#/storage/v1/object/(?:sign|public)/compositions/([^?]+)#i", $value, $matches)) {
            return preg_match("#^[A-Za-z0-9_./-]+$#", $value) ? ltrim($value, "/") : null;
        }
        return urldecode($matches[1]);
    }

    private function publicPreview(object $preview): array
    {
        return [
            "id" => $preview->id,
            "composition_id" => $preview->composition_id,
            "status" => $preview->status,
            "review_status" => $preview->review_status,
            "engine_version" => $preview->engine_version,
            "page_count" => $preview->page_count ? (int) $preview->page_count : null,
            "error_message" => $preview->error_message,
            "created_at" => $preview->created_at,
            "updated_at" => $preview->updated_at,
            "playable" => $preview->status === "approved"
                && $preview->review_status === "approved"
                && !empty($preview->midi_path),
        ];
    }
}
