/** Перехват ухода со страницы симуляции: при подтверждении экзамен сначала ставится на паузу. */
type LeaveGuard = () => Promise<void>;

let guard: LeaveGuard | null = null;

export const EXAM_LEAVE_MESSAGE =
  "Du verlässt die Prüfung. Sie wird dabei unterbrochen und du kannst sie später fortsetzen. Wirklich verlassen?";

export function setExamLeaveGuard(next: LeaveGuard | null) {
  guard = next;
}

export function getExamLeaveGuard() {
  return guard;
}
