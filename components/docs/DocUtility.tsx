import { 
  BookOpen, 
  Code2, 
  Rocket, 
  FileText,
  Lightbulb
} from 'lucide-react';
import DocSchema from './DocSchema';

// Docs paths for static generation
export function getAllDocPaths() {
  const paths: string[] = [];
  DocSchema.forEach(item => {
    if (item.path) paths.push(item.path);
    if (item.children) {
      item.children.forEach(child => {
        if (child.path) paths.push(child.path);
      });
    }
  });
  return paths;
}

export const parseMarkdownWithCodeBlocks = (md: string) => {
    const parts: Array<{ 
        type: 'code' | 'markdown'; 
        content: string; 
        language?: string; 
        filename?: string 
    }> = [];
    
    // Support both LF and CRLF line endings and optional fence metadata.
    const codeBlockRegex = /```([^\r\n`]*)\r?\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = codeBlockRegex.exec(md)) !== null) {
      if (match.index > lastIndex) {
        parts.push({
          type: 'markdown',
          content: md.substring(lastIndex, match.index),
        });
      }
      
      const language = (match[1] || 'text').trim().split(/\s+/)[0] || 'text';
      let filename = 'code';
      switch(language.toLowerCase()) {
        case 'typescript':
        case 'tsx':
          filename = 'example.tsx';
          break;
        case 'javascript':
        case 'jsx':
          filename = 'example.js';
          break;
        case 'bash':
        case 'sh':
          filename = 'Terminal';
          break;
        case 'json':
          filename = 'config.json';
          break;
        case 'env':
          filename = '.env';
          break;
        default:
          filename = `code.${language}`;
      }
      
      parts.push({
        type: 'code',
        content: match[2],
        language: language,
        filename: filename,
      });
      
      lastIndex = match.index + match[0].length;
    }
    
    if (lastIndex < md.length) {
      parts.push({
        type: 'markdown',
        content: md.substring(lastIndex),
      });
    }    
    return parts;
};

export const convertMarkdownToHTML = (md: string) => {
    // Normalize line endings - same parsing on Windows and Unix.
    let html = md.replace(/\r\n?/g, '\n');

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code class="bg-black/55 text-white-100 px-1.5 py-0.5 rounded text-sm font-mono border border-pink-200/20">$1</code>');

    // Headings
    html = html.replace(/^#### (.*?)$/gm, (_, text) => {
      const id = text.toLowerCase().replace(/[^\w]+/g, '-');
      return `<h4 id="${id}" class="text-base font-semibold text-white-100 mt-6 mb-2">${text}</h4>`;
    });
    html = html.replace(/^### (.*?)$/gm, (_, text) => {
      const id = text.toLowerCase().replace(/[^\w]+/g, '-');
      return `<h3 id="${id}" class="text-lg font-semibold text-white-100 mt-8 mb-3">${text}</h3>`;
    });
    html = html.replace(/^## (.*?)$/gm, (_, text) => {
      const id = text.toLowerCase().replace(/[^\w]+/g, '-');
      return `<h2 id="${id}" class="text-2xl font-bold text-white mt-10 mb-4 pb-2 border-b border-pink-200/20">${text}</h2>`;
    });
    html = html.replace(/^# (.*?)$/gm, (_, text) => {
      const id = text.toLowerCase().replace(/[^\w]+/g, '-');
      return `<h1 id="${id}" class="text-3xl font-bold text-white mb-6">${text}</h1>`;
    });

    // Links and emphasis
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-white-200 underline underline-offset-2 hover:text-white-100 transition-colors" target="_blank" rel="noopener noreferrer">$1</a>');
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-white">$1</strong>');
    html = html.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em class="italic text-white-100">$2</em>');

    // Line-by-line parsing
    const lines = html.split('\n');
    const processed: string[] = [];

    let inUl = false; let ulItems: string[] = [];
    let inOl = false; let olItems: string[] = [];

    const flushUl = () => {
      if (inUl) {
        processed.push(`<ul class="list-disc pl-6 mb-4 space-y-1.5 text-white-100/85">${ulItems.join('\n')}</ul>`);
        inUl = false; ulItems = [];
      }
    };
    const flushOl = () => {
      if (inOl) {
        processed.push(`<ol class="list-decimal pl-6 mb-4 space-y-1.5 text-white-100/85">${olItems.join('\n')}</ol>`);
        inOl = false; olItems = [];
      }
    };

    const isTableSep = (line: string) => /^(\s*\|\s*)?:?-{3,}:?(\s*\|\s*:?-{3,}:?)*(\s*\|\s*)?$/.test(line.trim());
    const splitTableRow = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Tables
      const next = lines[i + 1] ?? '';
      if (line.includes('|') && isTableSep(next)) {
        flushUl(); flushOl();
        const headers = splitTableRow(line);
        const alignTokens = splitTableRow(next).map(t => t.replace(/\s+/g, ''));
        const aligns = alignTokens.map(t => (t.startsWith(':-') && t.endsWith('-:')) ? 'center' : (t.endsWith('-:') ? 'right' : 'left'));
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i])) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        i--;
        const thead = `<thead class="bg-black/45"><tr>${headers.map((h, idx) => `<th class="px-4 py-2 text-left text-xs font-semibold text-white-100/80 uppercase tracking-wide" style="text-align:${aligns[idx] || 'left'}">${h}</th>`).join('')}</tr></thead>`;
        const tbody = `<tbody>${rows.map(r => `<tr class="border-t border-pink-200/15">${r.map((c, idx) => `<td class="px-4 py-2 text-sm text-white-100/80" style="text-align:${aligns[idx] || 'left'}">${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
        processed.push(`<div class="overflow-x-auto my-4 rounded-lg border border-pink-200/20 bg-black/20"><table class="w-full">${thead}${tbody}</table></div>`);
        continue;
      }

      // Unordered list
      const ulMatch = line.match(/^\s*[-*]\s+(.+)$/);
      if (ulMatch) {
        flushOl();
        if (!inUl) { inUl = true; ulItems = []; }
        ulItems.push(`<li class="leading-relaxed">${ulMatch[1]}</li>`);
        continue;
      }

      // Ordered list
      const olMatch = line.match(/^\s*(\d+)\.\s+(.+)$/);
      if (olMatch) {
        flushUl();
        if (!inOl) { inOl = true; olItems = []; }
        olItems.push(`<li class="leading-relaxed">${olMatch[2]}</li>`);
        continue;
      }

      // Blockquotes
      const bqMatch = line.match(/^>\s?(.*)$/);
      if (bqMatch) {
        flushUl(); flushOl();
        const quote: string[] = [bqMatch[1]];
        let j = i + 1;
        while (j < lines.length) {
          const m = lines[j].match(/^>\s?(.*)$/);
          if (m) { quote.push(m[1]); j++; } else { break; }
        }
        i = j - 1;
        processed.push(`<blockquote class="border-l-4 border-pink-300/60 bg-black/35 pl-4 py-3 my-4 text-white-100/85 italic rounded-r-lg"><p>${quote.join(' ')}</p></blockquote>`);
        continue;
      }

      if (line.trim() === '') {
        flushUl(); flushOl();
        processed.push('');
      } else {
        processed.push(line);
      }
    }

    flushUl(); flushOl();

    html = processed.join('\n');

    // Paragraphs
    html = html.split(/\n{2,}/).map(block => {
      const trimmed = block.trim();
      if (trimmed && !trimmed.startsWith('<') && !trimmed.match(/^#+\s/)) {
        return `<p class="mb-4 leading-relaxed text-white-100/85">${trimmed}</p>`;
      }
      return trimmed;
    }).join('\n\n');

    return html;
  };

export  const getSectionIcon = (title: string) => {
    switch(title) {
      case 'Getting Started': return <Rocket className="w-4 h-4" />;
      case 'Core Concepts': return <BookOpen className="w-4 h-4" />;
      case 'API Reference': return <Code2 className="w-4 h-4" />;
      case 'Guides': return <Lightbulb className="w-4 h-4" />;
      case 'Examples': return <FileText className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };