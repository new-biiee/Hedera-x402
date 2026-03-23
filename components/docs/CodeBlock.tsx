import React from 'react'
import { 
  CodeBlock,
  CodeBlockHeader,
  CodeBlockFilename,
  CodeBlockCopyButton,
  CodeBlockBody,
  CodeBlockItem,
  CodeBlockContent 
} from '@/src/components/ui/shadcn-io/code-block';
import styles from "./index.module.css";

interface CodeBlockProps {
    codeData: any;
    part: any;
}

export default function CodeBlockHolder({
    codeData,
    part,
}: CodeBlockProps) {
    return (
        <div className={`my-0 rounded-lg overflow-hidden border border-pink-200/20 ${styles["code_block_item"]}`}>
            <CodeBlock data={codeData} defaultValue={part.language || 'text'} className={`border-none`}>
                <CodeBlockHeader className="bg-black/55 border-none">
                    <CodeBlockFilename value={part.language || 'text'}>
                        {part.filename}
                    </CodeBlockFilename>
                    <CodeBlockCopyButton />
                </CodeBlockHeader>
                <CodeBlockBody>
                    {(item) => (
                        <CodeBlockItem key={item.language} value={item.language}>
                            <CodeBlockContent
                                language={item.language as any}
                                themes={{
                                    light: 'github-dark',
                                    dark: 'github-dark',
                                }}
                            >
                                {item.code}
                            </CodeBlockContent>
                        </CodeBlockItem>
                    )}
                </CodeBlockBody>
            </CodeBlock>
        </div>
    )
}
