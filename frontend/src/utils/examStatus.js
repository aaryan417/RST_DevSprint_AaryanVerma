export function getExamBadge(exam, now) {
  if (exam.attemptStatus === 'Submitted') {
    return { label: 'Submitted', cls: 'bg-emerald-100 text-emerald-700' };
  }
  if (exam.attemptStatus === 'AutoSubmitted') {
    return { label: 'Auto-Submitted', cls: 'bg-emerald-100 text-emerald-700' };
  }
  if (exam.attemptStatus === 'InProgress') {
    return { label: 'In Progress', cls: 'bg-amber-100 text-amber-700' };
  }
  const start = new Date(exam.startTimeUtc).getTime();
  const end = new Date(exam.endTimeUtc).getTime();
  if (now < start) return { label: 'Upcoming', cls: 'bg-slate-100 text-slate-700' };
  if (now >= end) return { label: 'Window Closed', cls: 'bg-rose-100 text-rose-700' };
  return { label: 'Available', cls: 'bg-indigo-100 text-indigo-700' };
}
