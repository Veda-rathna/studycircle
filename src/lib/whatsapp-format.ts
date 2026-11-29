/**
 * Utilities for preserving multi-line spacing and rich-text formatting when
 * pasting or submitting manual WhatsApp group announcements.
 */

const BLOCK_NEWLINE_TAGS = new Set([
  "p",
  "div",
  "section",
  "article",
  "header",
  "footer",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "tr",
]);

const SKIP_CONTENT_TAGS = new Set(["head", "style", "script", "meta", "link", "title"]);

export function normalizeManualWhatsAppMessage(raw: string): string {
  const normalized = raw.replace(/\r\n?/g, "\n");
  return normalized.trim().length > 0 ? normalized : "";
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    });
}

function wrapWhatsAppMarker(text: string, marker: string): string {
  if (!text.trim()) return text;
  const leading = text.match(/^\s*/)?.[0] ?? "";
  const trailing = text.match(/\s*$/)?.[0] ?? "";
  const core = text.slice(leading.length, text.length - trailing.length);
  if (!core) return text;
  // WhatsApp requires formatting markers to hug non-whitespace characters per line
  const formattedLines = core
    .split("\n")
    .map((line) => {
      if (!line.trim()) return line;
      const lineLead = line.match(/^\s*/)?.[0] ?? "";
      const lineTrail = line.match(/\s*$/)?.[0] ?? "";
      const lineCore = line.slice(lineLead.length, line.length - lineTrail.length);
      if (lineCore.startsWith(marker) && lineCore.endsWith(marker) && lineCore.length >= marker.length * 2) {
        return line;
      }
      return `${lineLead}${marker}${lineCore}${marker}${lineTrail}`;
    })
    .join("\n");
  return `${leading}${formattedLines}${trailing}`;
}

function parseStyleFormats(attrs: string): {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  preWrap: boolean;
} {
  const styleMatch = attrs.match(/style\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const style = (styleMatch?.[1] ?? styleMatch?.[2] ?? "").toLowerCase();
  if (!style) {
    return { bold: false, italic: false, strike: false, preWrap: false };
  }
  const bold =
    /font-weight\s*:\s*(bold|bolder|[6-9]\d\d)\b/.test(style);
  const italic = /font-style\s*:\s*italic\b/.test(style);
  const strike = /text-decoration(?:-line)?\s*:[^;]*line-through/.test(style);
  const preWrap = /white-space\s*:\s*(pre|pre-wrap|pre-line)\b/.test(style);
  return { bold, italic, strike, preWrap };
}

function hasRichHtmlFormatting(html: string): boolean {
  if (!html) return false;
  if (/data-app-text-template|selectable-text/i.test(html)) {
    return false;
  }
  if (/<(b|strong|i|em|s|del|strike|code|pre|ul|ol|li|blockquote|h[1-6])\b/i.test(html)) {
    return true;
  }
  return /font-weight\s*:\s*(bold|bolder|[6-9]\d\d)|font-style\s*:\s*italic|line-through/i.test(
    html
  );
}

interface Frame {
  tag: string;
  buf: string;
  bold: boolean;
  italic: boolean;
  strike: boolean;
  code: boolean;
  pre: boolean;
  preWrap: boolean;
  listType: "ul" | "ol" | null;
  listIndex: number;
}

/**
 * Converts HTML clipboard data to WhatsApp-compatible formatting (`*bold*`,
 * `_italic_`, `~strike~`, `` `code` ``, bullet/numbered lists, and preserved
 * newlines). Returns `null` when native `text/plain` paste should be kept verbatim.
 */
export function extractFormattedPasteText(
  plainText: string,
  htmlText: string
): string | null {
  const normalizedPlain = plainText.replace(/\r\n?/g, "\n");
  if (!htmlText || !hasRichHtmlFormatting(htmlText)) {
    return null;
  }
  // If plainText already carries WhatsApp/Markdown tokens, keep plainText untouched
  if (/(^|[\s(])[*_~`][^\s]/.test(normalizedPlain)) {
    return null;
  }

  const stack: Frame[] = [
    {
      tag: "root",
      buf: "",
      bold: false,
      italic: false,
      strike: false,
      code: false,
      pre: false,
      preWrap: false,
      listType: null,
      listIndex: 0,
    },
  ];

  let skipDepth = 0;
  const tokenRe = /<!--[\s\S]*?-->|<\/?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;

  const current = () => stack[stack.length - 1];
  const insidePre = () => stack.some((f) => f.pre || f.preWrap);

  while ((match = tokenRe.exec(htmlText)) !== null) {
    if (match[3] !== undefined) {
      if (skipDepth > 0) continue;
      const decoded = decodeHtmlEntities(match[3]);
      if (insidePre()) {
        current().buf += decoded.replace(/\r\n?/g, "\n");
      } else {
        // Collapse HTML source indentation/newlines outside <pre>, keep spaces intact
        const cleaned = decoded.replace(/[\r\n\t]+/g, " ");
        current().buf += cleaned;
      }
      continue;
    }

    const fullTag = match[0];
    if (fullTag.startsWith("<!--")) continue;

    const rawTag = match[1];
    if (!rawTag) continue;
    const tag = rawTag.toLowerCase();
    const attrs = match[2] ?? "";
    const isClosing = fullTag.startsWith("</");
    const isSelfClosing =
      fullTag.endsWith("/>") || tag === "br" || tag === "hr" || tag === "img";

    if (SKIP_CONTENT_TAGS.has(tag)) {
      if (!isClosing && !isSelfClosing) skipDepth += 1;
      else if (isClosing && skipDepth > 0) skipDepth -= 1;
      continue;
    }
    if (skipDepth > 0) continue;

    if (tag === "br") {
      current().buf += "\n";
      continue;
    }

    if (tag === "hr") {
      current().buf += "\n---\n";
      continue;
    }

    if (tag === "td" || tag === "th") {
      if (isClosing && current().buf && !current().buf.endsWith("\t")) {
        // handled on close below if opened cleanly
      }
    }

    if (!isClosing && !isSelfClosing) {
      const styles = parseStyleFormats(attrs);
      const isHeading = /^h[1-6]$/.test(tag);
      const listParent = [...stack].reverse().find((f) => f.listType !== null);
      if (tag === "li" && listParent) {
        listParent.listIndex += 1;
      }

      stack.push({
        tag,
        buf: "",
        bold: tag === "b" || tag === "strong" || isHeading || styles.bold,
        italic: tag === "i" || tag === "em" || styles.italic,
        strike: tag === "s" || tag === "del" || tag === "strike" || styles.strike,
        code: tag === "code",
        pre: tag === "pre",
        preWrap: styles.preWrap,
        listType: tag === "ul" ? "ul" : tag === "ol" ? "ol" : null,
        listIndex: 0,
      });
      continue;
    }

    if (isClosing) {
      // Unwind back to matching tag if found
      let idx = stack.length - 1;
      while (idx > 0 && stack[idx].tag !== tag) {
        idx -= 1;
      }
      if (idx <= 0) continue;

      while (stack.length > idx) {
        const frame = stack.pop()!;
        let content = frame.buf;

        if (frame.pre) {
          const trimmedPre = content.replace(/^\n+|\n+$/g, "");
          content = trimmedPre ? `\n\`\`\`\n${trimmedPre}\n\`\`\`\n` : "";
        } else {
          if (frame.code) content = wrapWhatsAppMarker(content, "`");
          if (frame.strike) content = wrapWhatsAppMarker(content, "~");
          if (frame.italic) content = wrapWhatsAppMarker(content, "_");
          if (frame.bold) content = wrapWhatsAppMarker(content, "*");
        }

        if (frame.tag === "li") {
          const listContainer = [...stack]
            .reverse()
            .find((f) => f.listType !== null);
          const listDepth = Math.max(
            0,
            stack.filter((f) => f.listType !== null).length - 1
          );
          const indent = "  ".repeat(listDepth);
          const prefix =
            listContainer?.listType === "ol"
              ? `${Math.max(1, listContainer.listIndex)}. `
              : "• ";
          const trimmedItem = content.replace(/^\n+|\n+$/g, "").trimStart();
          const needLeadingNewline = current().buf.length > 0 && !current().buf.endsWith("\n");
          content = `${needLeadingNewline ? "\n" : ""}${indent}${prefix}${trimmedItem}\n`;
        } else if (frame.tag === "blockquote") {
          const quoted = content
            .trim()
            .split("\n")
            .map((line) => (line.trim() ? `> ${line}` : ">"))
            .join("\n");
          content = quoted ? `\n${quoted}\n` : "";
        } else if (frame.tag === "td" || frame.tag === "th") {
          content = `${content}  `;
        } else if (BLOCK_NEWLINE_TAGS.has(frame.tag)) {
          const trimmedBlock = content.replace(/^\n+|\n+$/g, "");
          content = trimmedBlock ? `${trimmedBlock}\n` : "\n";
        } else if (frame.tag === "ul" || frame.tag === "ol") {
          content = `\n${content.replace(/^\n+|\n+$/g, "")}\n`;
        }

        current().buf += content;
      }
    }
  }

  while (stack.length > 1) {
    const frame = stack.pop()!;
    current().buf += frame.buf;
  }

  const converted = current()
    .buf.replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");

  if (!converted || converted === normalizedPlain.trim()) {
    return null;
  }

  return converted;
}
