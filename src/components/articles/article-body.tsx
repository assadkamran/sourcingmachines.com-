import Link from "next/link";
import { Fragment } from "react";
import type { ArticleBody as Body, Line } from "@/lib/utils/article-body";

// The look is in globals.css under "article-text", shared with the editor.
export function ArticleBody({ body }: { body: Body }) {
  return (
    <div className="article-text">
      {body.map((block, index) => {
        switch (block.type) {
          case "h2":
            return (
              <h2 key={index}>
                <Text line={block.text} />
              </h2>
            );
          case "h3":
            return (
              <h3 key={index}>
                <Text line={block.text} />
              </h3>
            );
          case "quote":
            return (
              <blockquote key={index}>
                <Text line={block.text} />
              </blockquote>
            );
          case "ul":
          case "ol":
            return (
              <block.type key={index}>
                {block.items.map((item, place) => (
                  <li key={place}>
                    <Text line={item} />
                  </li>
                ))}
              </block.type>
            );
          case "table":
            return (
              // Wide tables scroll inside their own box, also with the keyboard.
              <div
                key={index}
                role="region"
                aria-label={`Table ${body.slice(0, index + 1).filter(({ type }) => type === "table").length}`}
                tabIndex={0}
                className="overflow-x-auto"
              >
                <table>
                  {block.hasHeader && (
                    <thead>
                      <tr>
                        {block.rows[0]!.map((cell, place) => (
                          <th key={place} scope="col">
                            <Text line={cell} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {block.rows
                      .slice(block.hasHeader ? 1 : 0)
                      .map((cells, row) => (
                        <tr key={row}>
                          {cells.map((cell, place) => (
                            <td key={place}>
                              <Text line={cell} />
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return (
              <p key={index}>
                <Text line={block.text} />
              </p>
            );
        }
      })}
    </div>
  );
}

function Text({ line }: { line: Line }) {
  return line.map(({ text, bold, italic, href }, index) => {
    let content: React.ReactNode = text;
    if (italic) content = <em>{content}</em>;
    if (bold) content = <strong>{content}</strong>;
    if (href?.startsWith("/")) content = <Link href={href}>{content}</Link>;
    else if (href)
      content = (
        <a href={href} rel="noopener">
          {content}
        </a>
      );
    return <Fragment key={index}>{content}</Fragment>;
  });
}
