// The reel can rasterize this transparent artwork once for both appearances.
const sample = {
  ink: '#141414',
  muted: '#515151',
  secondary: '#747474',
  rule: '#b8b8b8',
  type: 'Arial, sans-serif',
  mono: 'Consolas, monospace',
};

function balanceLines(text, singleLineLimit) {
  if (text.length <= singleLineLimit) return [text];
  const middle = text.length / 2;
  const spaces = Array.from(text.matchAll(/ /g), match => match.index);
  const [split] = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  return split === undefined ? [text] : [text.slice(0, split), text.slice(split + 1)];
}

function SlideFigure({ kind, values, labels }) {
  const { ink, muted, secondary, rule, mono } = sample;
  if (kind === 'Chart' || kind === 'Comparison') {
    const slot = 228 / values.length;
    const high = Math.max(...values);
    return (
      <g>
        {[24, 66, 108, 150].map(y => <path key={y} d={`M0 ${y}h228`} stroke={rule} strokeDasharray={y === 150 ? undefined : '2 5'} />)}
        {values.map((value, index) => {
          const x = index * slot + slot / 2;
          const height = value * 1.51;
          const bar = value === high ? ink : secondary;
          return (
            <g key={index}>
              <rect x={x - slot * .29} y={150 - height} width={slot * .58} height={height} rx="3" fill={bar} />
              <text x={x} y={140 - height} fill={ink} textAnchor="middle" fontFamily={mono} fontSize="16">{value}</text>
              <text x={x} y="175" fill={muted} textAnchor="middle" fontSize="14">{labels[index]}</text>
            </g>
          );
        })}
      </g>
    );
  }
  if (kind === 'Table') {
    return (
      <g>
        <rect width="228" height="172" rx="4" fill={ink} fillOpacity=".07" />
        <path d="M0 37h228M0 82h228M0 127h228M86 0v172" stroke={rule} />
        <text x="12" y="24" fill={muted} fontSize="14" fontWeight="600">Group</text>
        <text x="99" y="24" fill={muted} fontSize="14" fontWeight="600">Evidence</text>
        {['A', 'B', 'C'].map((label, index) => (
          <g key={label} transform={`translate(12 ${60 + index * 45})`}>
            <text y="6" fill={ink} fontFamily={mono} fontSize="17">{label}</text>
            <rect x="87" y="-5" width={98 - index * 17} height="10" rx="2" fill={ink} />
          </g>
        ))}
      </g>
    );
  }
  if (kind === 'Timeline') {
    return (
      <g>
        <path d="M20 21v116" stroke={secondary} strokeWidth="2" />
        {['01', '02', '03'].map((label, index) => (
          <g key={label} transform={`translate(0 ${21 + index * 58})`}>
            <circle cx="20" r="8" fill={ink} />
            <text x="46" y="5" fill={ink} fontSize="16">Step {label}</text>
            <rect x="46" y="17" width={152 - index * 17} height="4" rx="2" fill={rule} />
          </g>
        ))}
      </g>
    );
  }
  if (kind === 'Title') {
    return (
      <g fill="none" strokeWidth="2">
        {[78, 61, 44].map(radius => <circle key={radius} cx="115" cy="84" r={radius} stroke={rule} />)}
        <path d="M26 130 101 58l33 24 65-61m-39 0h39v39" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
        <circle cx="101" cy="58" r="5" fill={ink} />
        <circle cx="134" cy="82" r="5" fill={ink} />
      </g>
    );
  }
  return (
    <g>
      {['Context', 'Key findings', 'Next steps'].map((label, index) => (
        <g key={label} transform={`translate(0 ${index * 54 + 5})`}>
          <path d="M0 44h228" stroke={rule} />
          <text y="25" fill={muted} fontFamily={mono} fontSize="15">0{index + 1}</text>
          <text x="39" y="25" fill={ink} fontSize="18">{label}</text>
        </g>
      ))}
    </g>
  );
}

export default function SlideSample({ example, page = 0 }) {
  const { ink, muted, type, mono } = sample;
  const title = balanceLines(page === 1 ? 'Outline & next steps' : example.lines[0], 16);
  const body = balanceLines(page === 1 ? 'The review at a glance.' : example.lines[1], 31);
  const bodyTop = 172 + (title.length - 1) * 45;
  return (
    <svg className="forge-slide" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360" aria-hidden="true">
      <g fontFamily={type} fill={ink}>
        <text x="38" y="52" fontSize="17" fontWeight="600">{example.type}</text>
        <text x="602" y="52" fontFamily={mono} fill={muted} fontSize="14" textAnchor="end">0{page + 1} / 02</text>
        <text fontSize="43" fontWeight="700" letterSpacing="-1.8">
          {title.map((line, index) => <tspan key={index} x="36" y={134 + index * 45}>{line}</tspan>)}
        </text>
        <text fill={muted} fontSize="19">
          {body.map((line, index) => <tspan key={index} x="38" y={bodyTop + index * 25}>{line}</tspan>)}
        </text>
        <g transform="translate(374 99)">
          <SlideFigure kind={page === 1 ? 'Summary' : example.kind} values={example.values} labels={example.labels} />
        </g>
        <text x="38" y="325" fill={muted} fontSize="14">Illustrative slide</text>
      </g>
    </svg>
  );
}
