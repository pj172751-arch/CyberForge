export const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced', 'specialist', 'capstone'];

export const LEVEL_LABELS = {
  all: 'All',
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  specialist: 'Specialist',
  capstone: 'Capstone',
};

export function normalizeCourseLevel(course) {
  const raw = String(course?.level || course?.difficulty || '').trim().toLowerCase();
  if (raw === 'capstone' || course?.status === 'capstone' || course?.mystery_mode) {
    return 'capstone';
  }
  if (raw === 'specialist' || course?.status === 'upcoming' || course?.status === 'upcoming_m3b') {
    return 'specialist';
  }
  if (raw === 'advanced') return 'advanced';
  if (raw === 'intermediate') return 'intermediate';
  if (raw === 'beginner' || raw === 'fundamental' || raw === 'foundations') return 'beginner';
  return 'beginner';
}

export function isUpcomingCourse(course) {
  return course?.status === 'upcoming' || course?.status === 'upcoming_m3b';
}

export function formatEngineLabel(course) {
  const engine = String(course?.target_engine || '').trim().toLowerCase();
  if (isUpcomingCourse(course) || engine.includes('8083') || engine.includes('m3b') || engine.includes('ai')) {
    return 'Planned :8083';
  }
  if (course?.mystery_mode || course?.status === 'capstone') {
    return 'Cross-Engine';
  }
  if (course?.status === 'foundation' || engine === 'client' || engine === 'foundations') {
    return 'Foundations';
  }
  if (engine.includes('modern') || engine.includes('8082')) {
    return 'Modern API :8082';
  }
  return 'Classic Web :8081';
}

export function getCourseCode(course) {
  if (course?.course_code) return String(course.course_code).toUpperCase();
  const id = String(course?.course_id || course?.track_id || '').trim();
  const match = id.match(/^([ad]\d{2})/i);
  if (match) return match[1].toUpperCase();
  return 'COURSE';
}

export function getCourseLabs(course) {
  if (Array.isArray(course?.linked_labs)) return course.linked_labs;
  if (Array.isArray(course?.labs)) return course.labs;
  if (Array.isArray(course?.challenges)) return course.challenges;
  return [];
}

export function getCourseLabCounts(course) {
  const labs = getCourseLabs(course);
  const totalLabs = Number.isFinite(Number(course?.total_labs))
    ? Number(course.total_labs)
    : labs.length > 0
      ? labs.length
      : Array.isArray(course?.modules)
        ? course.modules.length
        : 0;
  const completedLabs = Number.isFinite(Number(course?.completed_labs))
    ? Number(course.completed_labs)
    : Number.isFinite(Number(course?.solved_labs))
      ? Number(course.solved_labs)
      : labs.filter((lab) => Boolean(lab?.completed || lab?.solved || lab?.verified)).length;
  return { completedLabs, totalLabs };
}

export function isCourseExamPassed(course) {
  return Boolean(course?.exam_passed || course?.mini_exam?.passed);
}

export function isCourseCompleted(course) {
  if (isUpcomingCourse(course)) return false;
  if (course?.completed) return true;
  const { completedLabs, totalLabs } = getCourseLabCounts(course);
  const examPassed = isCourseExamPassed(course);
  if (totalLabs > 0) return completedLabs >= totalLabs && examPassed;
  return examPassed;
}

export function isCourseFading(course) {
  return course?.decay_status === 'fading' || course?.decay_status === 'review_due';
}

export function getLabDisplayTitle(lab, courseMysteryMode = false) {
  const blinded = isLabBlinded(lab, courseMysteryMode);
  if (blinded) {
    return `Mystery Target #${lab?.challenge_id ?? '?'}`;
  }
  return String(lab?.title || lab?.module_key || `Target #${lab?.challenge_id ?? '?'}`);
}

export function isLabBlinded(lab, courseMysteryMode = false) {
  return Boolean((lab?.mystery_mode ?? courseMysteryMode) && !lab?.mystery_classified);
}

export function getNextUnfinishedLab(course) {
  const labs = getCourseLabs(course);
  if (labs.length === 0) return null;
  return labs.find((lab) => !(lab?.completed || lab?.solved || lab?.verified)) || labs[0];
}

export function getRolePalette(role = 'attacker') {
  const isDefender = String(role || '').toLowerCase() === 'defender';
  return {
    isDefender,
    buttonVariant: isDefender ? 'defender' : 'attacker',
    accentText: isDefender ? 'text-[#1E3A8A]' : 'text-[#B42318]',
    accentBar: isDefender ? 'bg-[#1E40AF]' : 'bg-[#D92D20]',
    accentBorder: isDefender ? 'border-[#1E40AF]' : 'border-[#D92D20]',
    accentPill: isDefender
      ? 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/30'
      : 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/30',
    ringClass: isDefender ? 'focus-visible:ring-[#1E40AF]' : 'focus-visible:ring-[#D92D20]',
  };
}
