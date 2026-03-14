// ============================================================
// WorkFlow AI — MarkdownRenderer
// Converts markdown text to JSX without external libraries.
// Supports: **bold**, `inline code`, ```code blocks```,
//           - bullet lists, 1. numbered lists, plain paragraphs.
// ============================================================

import React from 'react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

type MarkdownNode =
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'code-block'; lang: string; code: string }
  | { type: 'bullet-list'; items: InlineNode[][] }
  | { type: 'ordered-list'; items: InlineNode[][] };

type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string };

// ---- Inline parser -------------------------------------------
function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  // Combined regex: **bold**, *italic*, `code`
  const re = /(\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    if (match[2] !== undefined) {
      nodes.push({ type: 'bold', value: match[2] });
    } else if (match[3] !== undefined) {
      nodes.push({ type: 'italic', value: match[3] });
    } else if (match[4] !== undefined) {
      nodes.push({ type: 'code', value: match[4] });
    }

    lastIndex = re.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return nodes.length > 0 ? nodes : [{ type: 'text', value: text }];
}

// ---- Block parser --------------------------------------------
function parseBlocks(content: string): MarkdownNode[] {
  const blocks: MarkdownNode[] = [];
  const lines = content.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Code block
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push({ type: 'code-block', lang, code: codeLines.join('\n') });
      continue;
    }

    // Bullet list
    if (/^[-*+] /.test(line)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^[-*+] /.test(lines[i])) {
        items.push(parseInline(lines[i].replace(/^[-*+] /, '')));
        i++;
      }
      blocks.push({ type: 'bullet-list', items });
      continue;
    }

    // Ordered list
    if (/^\d+\. /.test(line)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) {
        items.push(parseInline(lines[i].replace(/^\d+\. /, '')));
        i++;
      }
      blocks.push({ type: 'ordered-list', items });
      continue;
    }

    // Empty line — skip
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length && lines[i].trim() !== '' && !lines[i].startsWith('```') && !/^[-*+] /.test(lines[i]) && !/^\d+\. /.test(lines[i])) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(paraLines.join(' ')) });
    }
  }

  return blocks;
}

// ---- Inline renderer -----------------------------------------
function RenderInline({ nodes }: { nodes: InlineNode[] }) {
  return (
    <>
      {nodes.map((node, idx) => {
        switch (node.type) {
          case 'bold':
            return <strong key={idx} className="font-semibold text-white">{node.value}</strong>;
          case 'italic':
            return <em key={idx} className="italic text-gray-200">{node.value}</em>;
          case 'code':
            return (
              <code
                key={idx}
                className="px-1 py-0.5 rounded text-[11px] font-mono bg-white/10 text-blue-300 border border-white/10"
              >
                {node.value}
              </code>
            );
          default:
            return <React.Fragment key={idx}>{node.value}</React.Fragment>;
        }
      })}
    </>
  );
}

// ---- Main component ------------------------------------------
export default function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
  const blocks = parseBlocks(content);

  return (
    <div className={`space-y-2 text-[13px] leading-relaxed text-gray-200 ${className}`}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'code-block':
            return (
              <pre
                key={idx}
                className="p-3 rounded-lg bg-black/50 border border-white/10 overflow-x-auto scrollbar-thin"
              >
                {block.lang && (
                  <span className="block text-[10px] text-gray-500 mb-1 font-mono uppercase tracking-wider">
                    {block.lang}
                  </span>
                )}
                <code className="text-[12px] font-mono text-green-300 whitespace-pre">
                  {block.code}
                </code>
              </pre>
            );

          case 'bullet-list':
            return (
              <ul key={idx} className="space-y-1 pl-4">
                {block.items.map((item, iIdx) => (
                  <li key={iIdx} className="flex gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-gray-500 shrink-0" />
                    <span><RenderInline nodes={item} /></span>
                  </li>
                ))}
              </ul>
            );

          case 'ordered-list':
            return (
              <ol key={idx} className="space-y-1 pl-4">
                {block.items.map((item, iIdx) => (
                  <li key={iIdx} className="flex gap-2">
                    <span className="text-gray-500 font-mono text-[11px] shrink-0 mt-0.5">
                      {iIdx + 1}.
                    </span>
                    <span><RenderInline nodes={item} /></span>
                  </li>
                ))}
              </ol>
            );

          case 'paragraph':
          default:
            return (
              <p key={idx}>
                <RenderInline nodes={block.children} />
              </p>
            );
        }
      })}
    </div>
  );
}
