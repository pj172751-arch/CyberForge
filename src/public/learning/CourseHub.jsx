import React, { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { AlertBanner, Button } from '../../components/ui/primitives';
import { buildLabSearch, coursePath } from '../../utils/publicRoutes';
import { submitRoleCourseExam } from '../api/learnerApi';
import CourseCatalogView from './CourseCatalogView';
import RoleDashboardView from './RoleDashboardView';
import TopicCourseRoom from './TopicCourseRoom';
import { useCourseCatalog, useCourseDetail } from './useCourseData';

/**
 * Router-facing wrapper for the three learning views shared by both consoles:
 * `learn` -> RoleDashboardView, `courses` -> CourseCatalogView, `course_room` -> TopicCourseRoom.
 */
export default function CourseHub({
  user,
  view,
  courseId,
  onOpenCalibration,
  onOpen3DRange,
  codeFontSize,
  codeLineWrap,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const role = user?.role === 'defender' ? 'defender' : 'attacker';
  const inRoom = view === 'course_room';

  const catalog = useCourseCatalog(!inRoom);
  const detail = useCourseDetail(inRoom ? courseId : null);
  const initialUnitId = new URLSearchParams(location.search).get('unit');

  const handleSelectCourse = useCallback(
    (course, opts) => {
      const id = course?.course_id || course?.track_id;
      if (id) navigate(coursePath(id, opts?.initialUnit));
    },
    [navigate]
  );

  const detailCourse = detail.course;
  const handleLaunchLab = useCallback(
    (lab, course) => {
      const ctx = course || detailCourse;
      const challengeId = lab?.challenge_id;
      if (challengeId === null || challengeId === undefined) return;
      const base = role === 'defender' ? `/remediate/${challengeId}` : `/studio/${challengeId}`;
      navigate(
        `${base}${buildLabSearch({
          courseId: ctx?.course_id || ctx?.track_id || null,
          mystery: Boolean(ctx?.mystery_mode),
        })}`
      );
    },
    [navigate, role, detailCourse]
  );

  const handleBackToCourses = useCallback(() => navigate('/courses'), [navigate]);
  const handleOpenNextCourse = useCallback((id) => navigate(coursePath(id)), [navigate]);
  const handleSubmitExam = useCallback(
    (cid, answers) => submitRoleCourseExam(cid, answers),
    []
  );

  if (inRoom) {
    return (
      <div className="flex-1 lg:min-h-0 lg:overflow-y-auto">
        <TopicCourseRoom
          user={user}
          courseDetail={detail.course}
          loading={detail.loading}
          error={detail.error}
          onRetry={detail.reload}
          onBackToCourses={handleBackToCourses}
          onLaunchLab={handleLaunchLab}
          onSubmitExam={handleSubmitExam}
          onOpenNextCourse={handleOpenNextCourse}
          initialUnitId={initialUnitId}
          codeFontSize={codeFontSize}
          codeLineWrap={codeLineWrap}
        />
      </div>
    );
  }

  if (view === 'courses') {
    return (
      <div className="flex-1 lg:min-h-0 lg:overflow-y-auto">
        <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-5 text-[#111317]">
          {catalog.error && (
            <AlertBanner variant="error" title="Unable to load topic courses">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{catalog.error}</span>
                <Button variant="secondary" size="sm" onClick={catalog.reload}>
                  Retry
                </Button>
              </div>
            </AlertBanner>
          )}
          <CourseCatalogView
            courses={catalog.courses}
            loading={catalog.loading}
            role={role}
            onSelectCourse={handleSelectCourse}
            onLaunchLab={handleLaunchLab}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 lg:min-h-0 lg:overflow-y-auto">
      <RoleDashboardView
        user={user}
        summary={catalog.summary}
        courses={catalog.courses}
        loading={catalog.loading}
        error={catalog.error}
        onRetry={catalog.reload}
        onSelectCourse={handleSelectCourse}
        onLaunchLab={handleLaunchLab}
        onOpenCalibration={onOpenCalibration}
        onOpen3DRange={onOpen3DRange}
      />
    </div>
  );
}
