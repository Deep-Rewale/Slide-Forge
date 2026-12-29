// Adapted from File Card Collections by @urmauur.
// https://21st.dev/@urmauur/components/file-card-collections
import { cn } from '@/lib/utils';
import './file-card-collections.css';

const colorBannerMap = {
  doc: 'text-blue-600', docx: 'text-blue-600', pdf: 'text-red-600',
  md: 'text-neutral-600', mdx: 'text-neutral-600', txt: 'text-slate-600',
  csv: 'text-teal-700', xls: 'text-emerald-700', xlsx: 'text-emerald-700',
  ppt: 'text-orange-700', pptx: 'text-orange-700',
  zip: 'text-purple-600', rar: 'text-purple-700', tar: 'text-yellow-700', gz: 'text-yellow-700',
  html: 'text-orange-700', js: 'text-yellow-700', jsx: 'text-blue-600', css: 'text-blue-600',
  json: 'text-yellow-700', tsx: 'text-blue-600', code: 'text-orange-700',
  img: 'text-pink-600', images: 'text-violet-600', png: 'text-neutral-600',
  jpg: 'text-green-700', jpeg: 'text-green-700', webp: 'text-violet-600', video: 'text-green-700',
};

type FormatFileProps = keyof typeof colorBannerMap;
type FileCardProps = { formatFile: FormatFileProps; previewSrc?: string };

// Draw the print and the folded sheet at the same scale, even on narrow screens.
function DefaultPlaceholder() {
  return (
    <>
      <path d="M8 12h21" stroke="var(--file-print)" strokeWidth="3" />
      <path d="M8 21h14m5 0h16M8 26h30m4 0h6M8 31h16m5 0h13M8 36h25M8 45h32M8 50h10M8 55h8" />
    </>
  );
}

function FilePreview({ formatFile, previewSrc }: FileCardProps) {
  switch (formatFile) {
    case 'pdf':
      return <>
        <path stroke="var(--file-print)" strokeWidth="3.2" d="M9 11h20" />
        <path d="M9 17h14m4 0h6M9 46h37M9 51h14M9 56h7" />
        <g stroke="none" fill="var(--file-ink)">
          <rect x="8" y="23" width="40" height="18" rx="1.5" opacity=".08" />
          <path opacity=".45" d="M11 33h5v6h-5zm16-3h5v9h-5z" />
          <path opacity=".85" d="M19 28h5v11h-5zm16-3h5v14h-5z" />
        </g>
      </>;
    case 'docx':
      return <>
        <path d="M9 12h22" strokeWidth="4" stroke="var(--file-ink)" />
        <path d="M9 21h18m5 0h13M9 26h37M9 31h11m5 0h17M9 36h26M9 45h37M9 50h12M9 55h7" />
        <path d="M9 40h37" stroke="var(--file-ink)" strokeWidth="2.5" opacity=".36" />
      </>;
    case 'xls':
    case 'xlsx':
      return <>
        <path stroke="var(--file-ink)" strokeWidth="3" d="M8 11h16" />
        <g stroke="none">
          <rect fill="var(--file-ink)" x="7" y="20" width="42" height="7" rx="1" />
          <path fill="var(--file-ink)" opacity=".14" d="M7 27h42v27H7z" />
          <path d="M7 34h42M7 41h42M7 48h42M23 20v34M36 20v34" stroke="var(--file-paper)" strokeWidth="1.5" />
          <path d="M23 34h13v7H23z" fill="var(--file-ink)" opacity=".5" />
          <path d="M23 34h13v7H23z" stroke="var(--file-ink)" strokeWidth="1" />
        </g>
      </>;
    case 'csv':
      return <>
        <path d="M9 12h11m7 0h5" stroke="var(--file-ink)" strokeWidth="4" />
        <path d="M9 22h10m8 0h5m8 0h7M9 29h5m13 0h6m7 0h5M9 36h9m9 0h4m9 0h7M9 43h7m11 0h7m6 0h4M9 50h8M9 57h5" />
        <path d="M22 22l-1 2m16-2-1 2M22 29l-1 2m16-2-1 2M22 36l-1 2m16-2-1 2M22 43l-1 2m16-2-1 2"
          stroke="var(--file-ink)" strokeWidth="1.6" />
      </>;
    case 'ppt':
    case 'pptx':
      return <>
        <g stroke="none" fill="var(--file-ink)">
          <rect x="6" y="19" width="44" height="25" rx="2" opacity=".13" />
          <path d="M38 24a8 8 0 1 0 8 8h-8z" />
          <path d="M40 22v8h8a8 8 0 0 0-8-8" opacity=".52" />
        </g>
        <path stroke="var(--file-print)" d="M10 28h15" strokeWidth="2.5" />
        <path d="M10 33h11m-11 4h8M8 50h9M8 55h6" />
      </>;
    case 'txt':
      return <>
        <path stroke="var(--file-print)" d="M9 14v-4h13v4m-6.5-4v14m-3 0h6" />
        <path d="M9 31h36M9 36h9m5 0h16M9 41h35M9 46h18M9 51h12M9 56h6" />
      </>;
    case 'images':
    case 'img':
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'webp':
      return previewSrc
        ? <image href={previewSrc} x="6" y="18" width="44" height="41" preserveAspectRatio="xMidYMid slice" />
        : <>
            <rect x="7" y="20" width="42" height="25" rx="2" />
            <circle cx="36" cy="27" r="3" fill="var(--file-ink)" stroke="none" />
            <path d="m10 42 12-12 8 8 4-4 9 8" stroke="var(--file-ink)" />
          </>;
    case 'md':
    case 'mdx':
      return <>
        <path d="M11 8 9 17m8-9-2 9M8 11h11M7 14h11m6-2h10" stroke="var(--file-print)" />
        <path d="M8 23h37M8 28h24M8 36h34M8 41h21M8 50h10M8 55h7" />
      </>;
    case 'zip':
    case 'rar':
    case 'tar':
    case 'gz':
      return <path d="M25 5v42m6-36v36" strokeWidth="6" strokeLinecap="butt" strokeDasharray="6 6" />;
    case 'video':
      return <>
        <rect x="7" y="20" width="42" height="25" rx="2" />
        <path d="M24 26v13l10-6.5z" fill="var(--file-ink)" stroke="none" />
      </>;
    case 'code':
    case 'html':
    case 'js':
    case 'jsx':
    case 'tsx':
    case 'css':
    case 'json':
      return <>
        <path d="m14 8-5 4 5 4m10-8 5 4-5 4m-3-9-4 10" stroke="var(--file-ink)" />
        <path d="M9 25h14m5 0h17M15 31h6m5 0h9M15 37h22M9 43h8" />
      </>;
    default:
      return <DefaultPlaceholder />;
  }
}

export function FileCard({ formatFile, previewSrc }: FileCardProps) {
  return (
    <span aria-hidden="true" className={cn('file-card', colorBannerMap[formatFile])}>
      <svg viewBox="0 0 56 72" fill="none">
        <path className="file-card-paper" d="M6 .5h33q2.5 0 4 1.5l11 11q1.5 1.5 1.5 4v49a5.5 5.5 0 0 1-5.5 5.5H6A5.5 5.5 0 0 1 .5 66V6A5.5 5.5 0 0 1 6 .5Z" />
        <path className="file-card-fold" d="M40 1v10a5 5 0 0 0 5 5h10Q55 14.5 53.6 13L43 2.4Q41.5 1 40 1Z" />
        <g stroke="var(--file-rule)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <FilePreview formatFile={formatFile} previewSrc={previewSrc} />
        </g>
      </svg>
      <span className="file-card-banner bg-current">
        <span className="text-white">{formatFile === 'images' ? 'Images' : formatFile.toUpperCase()}</span>
      </span>
    </span>
  );
}

export default FileCard;
