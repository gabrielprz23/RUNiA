// Lo que rellena en la bienvenida (lo comparten el formulario y el servidor).
export interface OnboardingData {
  name: string; birth_date: string; sex: string; weight_kg: string; height_cm: string; home: string;
  years: string; plan_before: string;
  marks: { k5: string; k10: string; half: string; marathon: string };
  other_races: string; injuries: string; motivation: string;
  session_time: string; track: boolean; gym: boolean;
  has_event: boolean;
  event: { name: string; date: string; distance: string; goal: string; place: string; start: string };
  general_goal: string;
}

export const EMPTY_ONBOARDING: OnboardingData = {
  name: "", birth_date: "", sex: "", weight_kg: "", height_cm: "", home: "",
  years: "", plan_before: "",
  marks: { k5: "", k10: "", half: "", marathon: "" },
  other_races: "", injuries: "", motivation: "",
  session_time: "", track: false, gym: false,
  has_event: true,
  event: { name: "", date: "", distance: "10K", goal: "", place: "", start: "" },
  general_goal: "",
};
