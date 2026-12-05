import { useDirection } from '../../hooks/useDirection';

interface ReportMarkdownProps {
  markdown: string;
}

/**
 * In-house safe renderer for the daily progress report's Markdown.
 *
 * reportFormat.ts emits a constrained subset:
 *   - `## ` level-2 headings ("## Recorded Civics Results", "## What to Practice Next")
 *   - `- ` unordered list items
 *   - `---` thematic breaks
 *   - `*...*` emphasis (the educational disclaimer)
 *   - plain paragraphs
 *
 * Anything outside that subset is rendered as escaped plain text. No
 * `dangerouslySetInnerHTML`, no HTML parsing, no external library — so model
 * or report text can never inject markup into the page.
 */
function inline(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+?\*\*|\*[^*]+?\*)/);
  return tokens.map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return <strong key={`b-${index}`}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return <em key={`i-${index}`}>{token.slice(1, -1)}</em>;
    }
    return token;
  });
}

export function ReportMarkdown({ markdown }: ReportMarkdownProps): JSX.Element {
  const dir = useDirection();
  const lines = markdown.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length) {
      blocks.push(<p key={`para-${blocks.length}`}>{inline(paraLines.join(' '))}</p>);
      paraLines = [];
    }
  };
  const flushList = () => {
    if (listItems.length) {
      blocks.push(<ul key={`list-${blocks.length}`}>{listItems}</ul>);
      listItems = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^##\s/.test(line)) {
      flushPara();
      flushList();
      blocks.push(<h2 key={`h-${i}`}>{inline(line.slice(3))}</h2>);
    } else if (/^-\s/.test(line)) {
      flushPara();
      listItems.push(<li key={`li-${i}`}>{inline(line.slice(2))}</li>);
    } else if (/^---+\s*$/.test(line)) {
      flushPara();
      flushList();
      blocks.push(<hr key={`hr-${i}`} />);
    } else if (line.trim() === '') {
      flushPara();
      flushList();
    } else {
      paraLines.push(line);
    }
  }
  flushPara();
  flushList();

  return (
    <div dir={dir} className="report-markdown space-y-3" data-testid="report-markdown">
      {blocks}
    </div>
  );
}
