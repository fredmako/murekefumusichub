<?php

namespace App\\Http\\Controllers\\Api;

use App\\Http\\Controllers\\Controller;
use App\\Services\\RoleService;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Str;

class MusicLearningController extends Controller
{
    public function __construct(private readonly RoleService $roles) {}
    private function user(Request $request): array {
        $uid=(string)$request->attributes->get("authUid","");
        $u=$this->roles->resolveDbUserByAuthUid($uid);
        abort_unless($u && !empty($u["id"]),404,"User profile not found");
        return $u;
    }
    private function trainer(array $u): bool {
        $roles=$this->roles->resolveRoles((string)$u["id"],$u["email"]??null);
        return in_array("admin",$roles,true)||in_array("teacher",$roles,true)||in_array("trainer",$roles,true)||DB::table("music_trainer_profiles")->where("user_id",$u["id"])->where("is_verified",true)->exists();
    }
    private function requireTrainer(array $u): void { abort_unless($this->trainer($u),403,"A teacher or trainer account is required."); }
    private function ownedClass(string $id,array $u) {
        $q=DB::table("music_classes")->where("id",$id);
        if(!$this->trainer($u)) $q->whereIn("id",DB::table("music_class_enrollments")->select("class_id")->where("learner_id",$u["id"])->where("status","active"));
        else $q->where("trainer_id",$u["id"]);
        return $q->first();
    }
    public function disciplines(){return response()->json(DB::table("music_disciplines")->where("is_active",true)->orderBy("sort_order")->get());}
    public function learner(Request $r){
        $u=$this->user($r); $id=$u["id"];
        $classes=DB::table("music_class_enrollments as ce")->join("music_classes as c","c.id","=","ce.class_id")->leftJoin("music_disciplines as d","d.id","=","c.discipline_id")->where("ce.learner_id",$id)->where("ce.status","active")->select("c.*","d.name as discipline_name","ce.status as enrollment_status")->get();
        $classIds=$classes->pluck("id")->all();
        $assignments=DB::table("music_assignments as a")->join("music_classes as c","c.id","=","a.class_id")->whereIn("a.class_id",$classIds)->select("a.*","c.title as class_title")->orderByDesc("a.created_at")->get();
        return response()->json([
            "disciplines"=>$this->disciplines()->getData(), "profile"=>DB::table("music_learner_profiles")->where("user_id",$id)->first(),
            "classes"=>$classes,"assignments"=>$assignments,
            "submissions"=>DB::table("music_submissions as s")->leftJoin("music_assignments as a","a.id","=","s.assignment_id")->where("s.learner_id",$id)->select("s.*","a.title as assignment_title")->orderByDesc("s.submitted_at")->get(),
            "assessments"=>DB::table("music_assessment_results")->where("learner_id",$id)->orderByDesc("assessed_at")->get(),
            "appointments"=>DB::table("music_lesson_appointments as a")->join("users as t","t.id","=","a.trainer_id")->where("a.learner_id",$id)->select("a.*","t.display_name as trainer_name")->orderBy("starts_at")->get(),
            "practice_sessions"=>DB::table("music_practice_sessions")->where("learner_id",$id)->orderByDesc("practice_date")->limit(30)->get(),
            "feedback"=>DB::table("music_feedback_comments as f")->join("music_submissions as s","s.id","=","f.submission_id")->where("s.learner_id",$id)->select("f.*","s.assignment_id")->orderByDesc("f.created_at")->get(),
            "trainers"=>DB::table("music_trainer_profiles as p")->join("users as u","u.id","=","p.user_id")->where("p.is_verified",true)->select("u.id","u.display_name")->get()
        ]);
    }
    public function trainerWorkspace(Request $r){
        $u=$this->user($r);$id=$u["id"];$canTeach=$this->trainer($u);
        $profile=DB::table("music_trainer_profiles")->where("user_id",$id)->first();
        if(!$canTeach){return response()->json(["is_trainer"=>false,"disciplines"=>$this->disciplines()->getData(),"profile"=>$profile,"classes"=>[],"learner_count"=>0,"assignments"=>[],"submissions"=>[],"appointments"=>[]]);}
        $classes=DB::table("music_classes as c")->leftJoin("music_disciplines as d","d.id","=","c.discipline_id")->where("c.trainer_id",$id)->select("c.*","d.name as discipline_name")->orderByDesc("c.created_at")->get();
        $ids=$classes->pluck("id")->all();
        return response()->json([
            "is_trainer"=>true,"disciplines"=>$this->disciplines()->getData(),"profile"=>$profile,
            "classes"=>$classes->map(function($c){$c->learner_count=DB::table("music_class_enrollments")->where("class_id",$c->id)->where("status","active")->count();return $c;}),
            "learner_count"=>DB::table("music_class_enrollments")->whereIn("class_id",$ids)->where("status","active")->distinct("learner_id")->count("learner_id"),
            "assignments"=>DB::table("music_assignments")->whereIn("class_id",$ids)->orderByDesc("created_at")->get(),
            "submissions"=>DB::table("music_submissions as s")->leftJoin("users as u","u.id","=","s.learner_id")->leftJoin("music_assignments as a","a.id","=","s.assignment_id")->whereIn("s.class_id",$ids)->leftJoin("music_classes as c","c.id","=","s.class_id")->leftJoin("music_disciplines as d","d.id","=","c.discipline_id")->select("s.*","u.display_name as learner_name","a.title as assignment_title","d.slug as discipline_slug")->orderByDesc("s.submitted_at")->get(),
            "appointments"=>DB::table("music_lesson_appointments as a")->join("users as u","u.id","=","a.learner_id")->where("a.trainer_id",$id)->select("a.*","u.display_name as learner_name")->orderBy("starts_at")->get()
        ]);
    }
    public function learnerProfile(Request $r){$u=$this->user($r);$data=$r->validate(["experience_level"=>"nullable|in:beginner,intermediate,advanced","goals"=>"nullable|string|max:4000","preferred_learning_mode"=>"nullable|in:online,in_person,both"]);DB::table("music_learner_profiles")->updateOrInsert(["user_id"=>$u["id"]],$data+["updated_at"=>now()]);return response()->json(["success"=>true]);}
    public function trainerProfile(Request $r){$u=$this->user($r);$data=$r->validate(["bio"=>"nullable|string|max:4000","specialisms"=>"nullable|array","teaching_modes"=>"nullable|array"]);$exists=DB::table("music_trainer_profiles")->where("user_id",$u["id"])->exists();if($exists){DB::table("music_trainer_profiles")->where("user_id",$u["id"])->update($data+["updated_at"=>now()]);}else{DB::table("music_trainer_profiles")->insert($data+["user_id"=>$u["id"],"is_verified"=>false,"created_at"=>now(),"updated_at"=>now()]);}return response()->json(["success"=>true]);}
    public function createClass(Request $r){$u=$this->user($r);$this->requireTrainer($u);$d=$r->validate(["title"=>"required|string|max:160","description"=>"nullable|string|max:4000","discipline_slug"=>"required|string","delivery_mode"=>"nullable|in:online,in_person,both"]);$discipline=DB::table("music_disciplines")->where("slug",$d["discipline_slug"])->first();abort_unless($discipline,422,"Choose a valid music discipline.");$id=(string)Str::uuid();DB::table("music_classes")->insert(["id"=>$id,"trainer_id"=>$u["id"],"discipline_id"=>$discipline->id,"title"=>$d["title"],"description"=>$d["description"]??null,"delivery_mode"=>$d["delivery_mode"]??"both","created_at"=>now(),"updated_at"=>now()]);
        // Link already-admitted learners whose enrollment class matches this class title.
        $admitted=DB::table("enrollments")->whereRaw("LOWER(music_class) = ?",[strtolower($d["title"])])->where("status","admitted")->whereNotNull("user_id")->get(["user_id"]);
        foreach($admitted as $learner){DB::table("music_class_enrollments")->insertOrIgnore(["id"=>(string)Str::uuid(),"class_id"=>$id,"learner_id"=>$learner->user_id,"status"=>"active","enrolled_at"=>now()]);}
        return response()->json(["success"=>true,"id"=>$id],201);}
    public function createAssignment(Request $r){$u=$this->user($r);$this->requireTrainer($u);$d=$r->validate(["class_id"=>"required|uuid","title"=>"required|string|max:180","instructions"=>"nullable|string|max:8000","resource_url"=>"nullable|url","reference_audio_url"=>"nullable|url","due_at"=>"nullable|date"]);abort_unless($this->ownedClass($d["class_id"],$u),404,"Class not found.");$id=(string)Str::uuid();DB::table("music_assignments")->insert($d+["id"=>$id,"trainer_id"=>$u["id"],"created_at"=>now(),"updated_at"=>now()]);return response()->json(["success"=>true,"id"=>$id],201);}
    public function submitWork(Request $r){$u=$this->user($r);$d=$r->validate(["assignment_id"=>"nullable|uuid","media_url"=>"required|url","media_type"=>"required|in:audio,video","duration_seconds"=>"nullable|integer|min:0"]);$classId=null;if(!empty($d["assignment_id"])){$a=DB::table("music_assignments")->where("id",$d["assignment_id"])->first();abort_unless($a,404,"Assignment not found.");abort_unless(DB::table("music_class_enrollments")->where("class_id",$a->class_id)->where("learner_id",$u["id"])->where("status","active")->exists(),403,"You are not enrolled in this class.");$classId=$a->class_id;}$version=(int)DB::table("music_submissions")->where("assignment_id",$d["assignment_id"]??null)->where("learner_id",$u["id"])->max("version")+1;$id=(string)Str::uuid();DB::table("music_submissions")->insert(["id"=>$id,"assignment_id"=>$d["assignment_id"]??null,"learner_id"=>$u["id"],"class_id"=>$classId,"media_url"=>$d["media_url"],"media_type"=>$d["media_type"],"duration_seconds"=>$d["duration_seconds"]??null,"version"=>$version,"status"=>"submitted","submitted_at"=>now()]);return response()->json(["success"=>true,"id"=>$id],201);}
    public function assess(Request $r,string $id){$u=$this->user($r);$this->requireTrainer($u);$s=DB::table("music_submissions")->where("id",$id)->first();abort_unless($s&&$s->class_id&&$this->ownedClass($s->class_id,$u),404,"Submission not found.");$d=$r->validate(["discipline_slug"=>"required|string","score"=>"required|numeric|min:0|max:100","level"=>"required|string|max:30","trainer_notes"=>"nullable|string|max:8000","rubric"=>"nullable|array"]);DB::table("music_assessment_results")->insert(["id"=>(string)Str::uuid(),"submission_id"=>$id,"learner_id"=>$s->learner_id,"trainer_id"=>$u["id"],"discipline_slug"=>$d["discipline_slug"],"score"=>$d["score"],"level"=>$d["level"],"trainer_notes"=>$d["trainer_notes"]??null,"rubric"=>json_encode($d["rubric"]??[]),"assessed_at"=>now()]);DB::table("music_submissions")->where("id",$id)->update(["status"=>"assessed"]);return response()->json(["success"=>true]);}
    public function feedback(Request $r,string $id){$u=$this->user($r);$this->requireTrainer($u);$s=DB::table("music_submissions")->where("id",$id)->first();abort_unless($s&&$s->class_id&&$this->ownedClass($s->class_id,$u),404,"Submission not found.");$d=$r->validate(["body"=>"required|string|max:4000","timestamp_seconds"=>"nullable|numeric|min:0"]);DB::table("music_feedback_comments")->insert(["id"=>(string)Str::uuid(),"submission_id"=>$id,"trainer_id"=>$u["id"],"body"=>$d["body"],"timestamp_seconds"=>$d["timestamp_seconds"]??null,"created_at"=>now()]);return response()->json(["success"=>true],201);}
    public function requestAppointment(Request $r){$u=$this->user($r);$d=$r->validate(["trainer_id"=>"required|uuid","starts_at"=>"required|date|after:now","purpose"=>"nullable|string|max:255","mode"=>"required|in:online,in_person","class_id"=>"nullable|uuid"]);abort_unless(DB::table("music_trainer_profiles")->where("user_id",$d["trainer_id"])->where("is_verified",true)->exists()||in_array("teacher",$this->roles->resolveRoles($d["trainer_id"]),true)||in_array("trainer",$this->roles->resolveRoles($d["trainer_id"]),true),404,"Verified trainer not found.");$id=(string)Str::uuid();DB::table("music_lesson_appointments")->insert(["id"=>$id,"learner_id"=>$u["id"],"trainer_id"=>$d["trainer_id"],"class_id"=>$d["class_id"]??null,"starts_at"=>$d["starts_at"],"purpose"=>$d["purpose"]??null,"mode"=>$d["mode"],"created_at"=>now(),"updated_at"=>now()]);return response()->json(["success"=>true,"id"=>$id],201);}
    public function updateAppointment(Request $r,string $id){$u=$this->user($r);$a=DB::table("music_lesson_appointments")->where("id",$id)->first();abort_unless($a&&($a->trainer_id===$u["id"]||$a->learner_id===$u["id"]),404,"Appointment not found.");$d=$r->validate(["status"=>"nullable|in:approved,declined,completed,cancelled","starts_at"=>"nullable|date|after:now","trainer_notes"=>"nullable|string|max:4000"]);DB::table("music_lesson_appointments")->where("id",$id)->update($d+["updated_at"=>now()]);return response()->json(["success"=>true]);}
    public function attendance(Request $r,string $id){$u=$this->user($r);$this->requireTrainer($u);$a=DB::table("music_lesson_appointments")->where("id",$id)->where("trainer_id",$u["id"])->first();abort_unless($a,404,"Appointment not found.");$d=$r->validate(["status"=>"required|in:present,absent,late,excused","notes"=>"nullable|string|max:1000"]);DB::table("music_attendance_records")->updateOrInsert(["appointment_id"=>$id,"learner_id"=>$a->learner_id],$d+["recorded_by"=>$u["id"]]);return response()->json(["success"=>true]);}
    public function practice(Request $r){$u=$this->user($r);$d=$r->validate(["discipline_slug"=>"required|string","duration_minutes"=>"required|integer|min:1|max:600","reflection"=>"nullable|string|max:2000","recording_url"=>"nullable|url"]);DB::table("music_practice_sessions")->insert($d+["id"=>(string)Str::uuid(),"learner_id"=>$u["id"],"practice_date"=>now()->toDateString(),"created_at"=>now()]);return response()->json(["success"=>true],201);}
}
