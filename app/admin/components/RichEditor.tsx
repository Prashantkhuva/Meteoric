"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Link as LinkIcon,
} from "lucide-react";
import type { ComponentType, MouseEventHandler } from "react";

interface ToolbarButtonProps {
  icon: ComponentType<{ size?: number | string }>;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  active?: boolean;
  label?: string;
}

function ToolbarButton({
  icon: Icon,
  onClick,
  active,
  label,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`p-1.5 transition-colors ${
        active
          ? "bg-a-accent-soft text-a-accent"
          : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill"
      }`}
      aria-label={label}
      title={label}
    >
      <Icon size={15} />
    </button>
  );
}

function Toolbar({
  editor,
}: {
  editor: NonNullable<ReturnType<typeof useEditor>>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-a-border px-3 py-2">
      <ToolbarButton
        icon={Bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
        active={editor.isActive("bold")}
        label="Bold"
      />
      <ToolbarButton
        icon={Italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
        active={editor.isActive("italic")}
        label="Italic"
      />
      <ToolbarButton
        icon={UnderlineIcon}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        active={editor.isActive("underline")}
        label="Underline"
      />
      <span className="w-px h-4 bg-a-pressed-fill mx-1" />
      <ToolbarButton
        icon={Heading1}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        active={editor.isActive("heading", { level: 1 })}
        label="Heading 1"
      />
      <ToolbarButton
        icon={Heading2}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        active={editor.isActive("heading", { level: 2 })}
        label="Heading 2"
      />
      <span className="w-px h-4 bg-a-pressed-fill mx-1" />
      <ToolbarButton
        icon={List}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        active={editor.isActive("bulletList")}
        label="Bullet list"
      />
      <ToolbarButton
        icon={ListOrdered}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        active={editor.isActive("orderedList")}
        label="Ordered list"
      />
      <ToolbarButton
        icon={LinkIcon}
        onClick={() => {
          const url = window.prompt("URL:");
          if (url) editor.chain().focus().setLink({ href: url }).run();
        }}
        active={editor.isActive("link")}
        label="Insert link"
      />
    </div>
  );
}

interface RichEditorProps {
  content?: unknown;
  onChange: (value: string) => void;
  placeholder?: string;
  outputFormat?: string;
}

export function RichEditor({
  content,
  onChange,
  placeholder = "Start writing...",
  outputFormat = "json",
}: RichEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: (content as string) || "",
    onUpdate: ({ editor: ed }) => {
      onChange(
        outputFormat === "html"
          ? ed.getHTML()
          : (ed.getJSON() as unknown as string),
      );
    },
    editorProps: {
      attributes: {
        class:
          "prose max-w-none p-4 min-h-[200px] text-sm text-a-text focus:outline-none [&_p.is-editor-empty:first-child::before]:text-a-text-faint [&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] [&_p.is-editor-empty:first-child::before]:pointer-events-none",
      },
    },
  });

  if (!editor) return null;

  return (
    <div className="bg-a-card rounded-a-lg">
      <Toolbar editor={editor} />
      <div className="max-h-[300px] overflow-y-auto">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
