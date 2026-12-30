import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import useAsync from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.js';
import useGenerationJob from '../hooks/useGenerationJob.js';
import { get } from '../services/presentation.service.js';
import { PendingContent } from '../components/routing/WorkspacePending.jsx';
import { canExport, forgetExportPreview, getExportPreview, rememberExportPreview } from '../components/export/exportPreview.js';
import PlanningFrame from '../components/planning/PlanningFrame.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';

const PlanningReview = lazy(() => import('../components/planning/PlanningReview.jsx'));
const PresentationEditor = lazy(() => import('./PresentationEditor.jsx'));
const PresentationExport = lazy(() => import('../components/export/PresentationExport.jsx'));

export default function PresentationWorkspacePage() {
  const { presentationId } = useParams();
  return <WorkspaceRoute key={presentationId} presentationId={presentationId} />;
}

function WorkspaceRoute({ presentationId }) {
  const { user } = useAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  const [project, setProject] = useState(null);
  const view = params.get('view');
  const focused = view === 'outline' || view === 'export';
  const remembered = getExportPreview(user, presentationId);
  const projectHint = project || location.state?.projectId || remembered?.record.project;
  const content = <PresentationRoute key={location.key} {...{ presentationId, projectHint, params, focused, user, remembered }}
    onProject={setProject} />;
  return focused ? <PlanningFrame projectId={projectHint}>{content}</PlanningFrame> : content;
}

function PresentationRoute({ presentationId, projectHint, params, focused, user, remembered, onProject }) {
  const view = params.get('view');
  const [resume] = useState(() => view === 'export' ? remembered : null);
  const fetchPresentation = useCallback(() => get(presentationId), [presentationId]);
  const request = useAsync(fetchPresentation, { immediate: !resume, initialData: resume?.record });
  const presentation = request.data;
  const loadedProject = presentation?.project;
  useEffect(() => { if (loadedProject) onProject(loadedProject); }, [loadedProject, onProject]);
  const rememberOutline = useCallback(record => rememberExportPreview(user, record), [user]);

  if (!request.isLoading && !request.isError && presentation?.plan && !focused && presentation.status !== 'analyzing') {
    const slide = Number(params.get('slide')) - 1;
    const initialIndex = Number.isInteger(slide) && slide >= 0 && slide < presentation.plan.slides.length ? slide : 0;
    const initialPanel = params.get('panel') === 'quality' ? 'quality' : 'content';
    return <Suspense fallback={<PlanningFrame projectId={presentation.project}><PendingContent editor /></PlanningFrame>}>
      <PresentationEditor initial={presentation} initialIndex={initialIndex} initialPanel={initialPanel} />
    </Suspense>;
  }
  const showExport = view === 'export' && canExport(presentation);
  const body = request.isLoading ? <PendingContent editor={!focused} /> : request.isError ?
    <Alert tone="error" title="Could not load the presentation">{request.error.message}
      <Button variant="secondary" size="sm" onClick={() => request.execute()}>Try again</Button>
    </Alert> : <Suspense fallback={showExport ? <p className="text-ink-500" role="status">Opening presentation export…</p> : <PendingContent />}>
      {showExport ? <ExportRoute initial={presentation} resume={resume} user={user} /> :
        <PlanningReview initial={presentation} onRecord={view === 'outline' ? rememberOutline : undefined} />}
    </Suspense>;
  return focused ? body : <PlanningFrame projectId={loadedProject || projectHint}>{body}</PlanningFrame>;
}

function ExportRoute({ initial, resume, user }) {
  const job = useGenerationJob(initial, { recheck: Boolean(resume) });
  const { record, readError, confirmationNeeded } = job;
  const { id, planVersion } = record;
  const unavailable = [401, 403, 404].includes(readError?.status);
  useEffect(() => {
    if (unavailable) forgetExportPreview(user, record.id);
    else if (!confirmationNeeded) rememberExportPreview(user, record);
  }, [user, record, confirmationNeeded, unavailable]);

  const rememberSlide = useCallback(slide => {
    const previous = getExportPreview(user, id);
    if (previous && previous.record.planVersion === planVersion) previous.slide = slide;
  }, [id, planVersion, user]);

  if (unavailable) return <Alert tone="error" title="Could not load the presentation">
    {readError.message}
    <Button variant="secondary" size="sm" loading={job.checking} onClick={job.refresh}>Try again</Button>
  </Alert>;
  if (!canExport(record)) return <PlanningReview initial={record} />;
  return <PresentationExport job={job} initialSlide={record.planVersion === initial.planVersion ? resume?.slide : undefined}
    onSlideChange={rememberSlide} />;
}
