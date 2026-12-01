"use client";

import { isValidElement, memo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { CodeBlock } from "@/components/chat/code-block";
import { repairMarkdown } from "@/lib/chat/repair-markdown";

const remarkPlugins = [remarkGfm];

type CodeProps ={ className?: string; children?: ReactNode };

/** <pre><code class="language-x">...</code></pre> 를 복사 버튼이 있는 블록으로 바꾼다. */
const components: Components = {
  pre({ children }) {
    if (isValidElement<CodeProps>(children)) {
      const { className, children: code } = children.props;
      const language = /language-([\w+#-]+)/.exec(className ?? "")?.[1];
      return <CodeBlock code={String(code ?? "").replace(/\n$/, "")} language={language} />;
    }
    return <pre>{children}</pre>;
  },
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="overflow-x-auto">
        <table>{children}</table>
      </div>
    );
  },
};

type Props = {
  content: string;
  streaming?: boolean;
};

/** Assistant 메시지 마크다운. 원시 HTML은 렌더링하지 않는다(react-markdown 기본값). */
export const Markdown = memo(function Markdown({ content, streaming = false }: Props) {
  const source = streaming ? repairMarkdown(content) : content;

  return (
    <div className="prose prose-sm max-w-none break-words dark:prose-invert prose-p:leading-relaxed prose-pre:my-0 prose-code:before:content-none prose-code:after:content-none prose-code:rounded prose-code:bg-foreground/10 prose-code:px-1 prose-code:py-0.5 prose-code:font-normal">
      <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  );
});
