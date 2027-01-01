import type { ReactNode } from "react";
import type { TipTapNode } from "./types";

/** The written part of a proposal, from the editor's own format. */
export function ProposalContent({
  content,
}: {
  content: string | TipTapNode | null | undefined;
}) {
  if (!content) return null;
  if (typeof content === "string") {
    return (
      <p className="text-sm text-a-text-muted whitespace-pre-wrap">{content}</p>
    );
  }
  if (content.type === "doc" && content.content) {
    return (
      <div className="space-y-3 text-sm text-a-text-muted leading-relaxed">
        {content.content.map((node, i) => renderTipTapNode(node, i))}
      </div>
    );
  }
  return null;
}

function renderTipTapNode(node: TipTapNode, key: number) {
  if (!node) return null;

  switch (node.type) {
    case "paragraph":
      return (
        <p key={key} className="text-sm text-a-text-muted leading-relaxed">
          {renderInlineContent(node.content)}
        </p>
      );
    case "heading": {
      const Tag = `h${node.attrs?.level || 2}` as "h1" | "h2" | "h3";
      const headingSizes: Record<number, string> = {
        1: "text-[26px] font-light leading-tight tracking-[-0.04em] text-a-text",
        2: "text-base font-medium text-a-text",
        3: "text-sm font-medium text-a-text-muted",
      };
      return (
        <Tag
          key={key}
          className={`${headingSizes[node.attrs?.level || 2] || "text-base font-medium text-a-text"} leading-relaxed`}
        >
          {renderInlineContent(node.content)}
        </Tag>
      );
    }
    case "bulletList":
      return (
        <ul
          key={key}
          className="list-disc pl-5 space-y-1 text-sm text-a-text-muted"
        >
          {node.content?.map((item, i) => (
            <li key={i}>{renderInlineContent(item.content)}</li>
          ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol
          key={key}
          className="list-decimal pl-5 space-y-1 text-sm text-a-text-muted"
        >
          {node.content?.map((item, i) => (
            <li key={i}>{renderInlineContent(item.content)}</li>
          ))}
        </ol>
      );
    default:
      return (
        <p key={key} className="text-sm text-a-text-muted">
          {renderInlineContent(node.content)}
        </p>
      );
  }
}

function renderInlineContent(content: TipTapNode[] | null | undefined) {
  if (!content) return null;
  return content.map((node, i) => {
    switch (node.type) {
      case "text": {
        let text: ReactNode = node.text || "";
        if (node.marks) {
          for (const mark of node.marks) {
            switch (mark.type) {
              case "bold":
                text = <strong key={i}>{text}</strong>;
                break;
              case "italic":
                text = <em key={i}>{text}</em>;
                break;
              case "underline":
                text = <u key={i}>{text}</u>;
                break;
              case "link":
                {
                  const href = mark.attrs?.href || "";
                  const safe =
                    href.startsWith("http://") ||
                    href.startsWith("https://") ||
                    href.startsWith("mailto:")
                      ? href
                      : "";
                  text = (
                    <a
                      key={i}
                      href={safe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-a-accent hover:text-a-accent underline"
                    >
                      {text}
                    </a>
                  );
                }
                break;
            }
          }
        }
        return <span key={i}>{text}</span>;
      }
      case "hardBreak":
        return <br key={i} />;
      default:
        return null;
    }
  });
}
