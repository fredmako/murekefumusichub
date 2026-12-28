import { apiRequest } from "@/services/api";

export type MusicDiscipline = { id: string; slug: string; name: string; category: string; assessment_skills: string[] };
export type MusicWorkspace = { disciplines: MusicDiscipline[]; profile: any; classes: any[]; assignments: any[]; submissions: any[]; appointments: any[]; assessments: any[]; practice_sessions: any[] };
const auth = { requiresAuth: true, timeoutMs: 25000 };
export const musicLearningService = {
  getDisciplines: () => apiRequest<MusicDiscipline[]>("/music-learning/disciplines",{method:"GET"}),
  getLearnerWorkspace: () => apiRequest<MusicWorkspace>("/music-learning/learner",{method:"GET",...auth}),
  saveLearnerProfile: (payload:any) => apiRequest<any>("/music-learning/learner/profile",{method:"PUT",body:JSON.stringify(payload),...auth}),
  getTrainerWorkspace: () => apiRequest<any>("/music-learning/trainer",{method:"GET",...auth}),
  saveTrainerProfile: (payload:any) => apiRequest<any>("/music-learning/trainer/profile",{method:"PUT",body:JSON.stringify(payload),...auth}),
  createClass: (payload:any) => apiRequest<any>("/music-learning/classes",{method:"POST",body:JSON.stringify(payload),...auth}),
  createAssignment: (payload:any) => apiRequest<any>("/music-learning/assignments",{method:"POST",body:JSON.stringify(payload),...auth}),
  submitWork: (payload:any) => apiRequest<any>("/music-learning/submissions",{method:"POST",body:JSON.stringify(payload),...auth}),
  assessSubmission: (id:string,payload:any) => apiRequest<any>(`/music-learning/submissions/${id}/assessment`,{method:"POST",body:JSON.stringify(payload),...auth}),
  addFeedback: (id:string,payload:any) => apiRequest<any>(`/music-learning/submissions/${id}/feedback`,{method:"POST",body:JSON.stringify(payload),...auth}),
  requestAppointment: (payload:any) => apiRequest<any>("/music-learning/appointments",{method:"POST",body:JSON.stringify(payload),...auth}),
  updateAppointment: (id:string,payload:any) => apiRequest<any>(`/music-learning/appointments/${id}`,{method:"PATCH",body:JSON.stringify(payload),...auth}),
  recordAttendance: (id:string,payload:any) => apiRequest<any>(`/music-learning/appointments/${id}/attendance`,{method:"POST",body:JSON.stringify(payload),...auth}),
  logPractice: (payload:any) => apiRequest<any>("/music-learning/practice",{method:"POST",body:JSON.stringify(payload),...auth}),
};
