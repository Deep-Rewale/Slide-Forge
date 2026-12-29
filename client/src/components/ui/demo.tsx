import { Navbar1 } from '@/components/ui/navbar-1';
import { FileCard } from '@/components/ui/file-card-collections';
import Portfolio9 from '@/components/ui/block-portfolio-9';
import { VideoSyncedSteps, type VideoSyncedStepsProps } from '@/components/ui/gooseui-video-synced-steps';
import { workflow } from '@/components/landing/landingContent';
import video from '@/components/landing/assets/alpine-recovery.mp4';
import poster from '@/components/landing/assets/alpine-recovery.webp';

export function Demo() {
  return <Navbar1 />;
}

export default function Preview() {
  return <Portfolio9 />;
}

export function VideoSyncedStepsDemo(props: Pick<VideoSyncedStepsProps, 'onStepSelect' | 'seekRef'>) {
  return <VideoSyncedSteps src={video} poster={poster} steps={workflow}
    labels={{ steps: 'Workflow steps' }} {...props} />;
}

export function Playground() {
  const formats = [
    'txt', 'doc', 'pdf', 'md', 'mdx', 'xls', 'csv', 'zip',
    'tar', 'ppt', 'pptx', 'json', 'css', 'code', 'png', 'jpg', 'img', 'video',
  ] as const;
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper text-ink-950">
      <div className="flex max-w-xl flex-wrap justify-center gap-6 px-6">
        {formats.map((format) => <FileCard key={format} formatFile={format} />)}
      </div>
    </div>
  );
}
