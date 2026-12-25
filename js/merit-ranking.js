export function meritStatus(record) {
  if (record.absent === true) return 2;
  const subjects = record.subjects || [];
  if (subjects.some((subject) => subject.absent === true)) return 1;
  const groups = new Set(subjects.map((subject) => subject.passGroup).filter(Boolean));
  const count = subjects.length - groups.size;
  if (count > 0 && record.passedSubjectCount != null && record.passedSubjectCount !== "") {
    return Number(record.passedSubjectCount) >= count ? 0 : 1;
  }
  let known = false;
  for (const subject of subjects) {
    if (subject.passGroup && typeof subject.groupPassed === "boolean") {
      known = true;
      if (!subject.groupPassed) return 1;
      continue;
    }
    const parts = Array.isArray(subject.components) ? subject.components : [
      ...(Number(subject.theoryFullMarks) > 0 ? [{ marks: subject.theoryMarks, passMarks: subject.theoryPassMarks ?? subject.passMarks }] : []),
      ...(Number(subject.practicalFullMarks) > 0 ? [{ marks: subject.practicalMarks, passMarks: subject.practicalPassMarks }] : []),
    ];
    if (!parts.length && !Array.isArray(subject.components)) parts.push({ marks: subject.marks, passMarks: subject.theoryPassMarks ?? subject.passMarks });
    for (const part of parts) {
      if (part.passMarks == null || part.passMarks === "") continue;
      known = true;
      if (Number(part.marks || 0) < Number(part.passMarks)) return 1;
    }
  }
  return known ? 0 : 1;
}

function meritScore(record) {
  const full = Number(record.fullMarks);
  return full > 0 ? Number(record.totalMarks || 0) / full : Number(record.totalMarks || 0);
}

// Equal scores share a rank only within the same pass-status group.
export function compareMerit(a, b) {
  const scoreA = meritScore(a), scoreB = meritScore(b);
  return meritStatus(a) - meritStatus(b) || (Math.abs(scoreB - scoreA) < 1e-10 ? 0 : scoreB - scoreA);
}

export function meritRank(record, cohort) {
  return 1 + cohort.filter((candidate) => compareMerit(candidate, record) < 0).length;
}
