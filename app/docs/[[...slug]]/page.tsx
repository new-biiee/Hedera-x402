import { readFile } from 'fs/promises';
import { join } from 'path';
import { notFound } from 'next/navigation';
import { getAllDocPaths} from "@components/docs/DocUtility";
import DocSchema from '@/components/docs/DocSchema';
import DocHandler from '@/components/docs/DocHandler';

// Allow dynamic params so new docs work without rebuild
export const dynamicParams = true;

export async function generateStaticParams() {
  const paths = getAllDocPaths();
  const params = paths.map((path) => ({
    slug: path.replace('.md', '').split('/'),
  }));
  params.push({ slug: [] });   // empty slug for /docs route
  return params;
}

export default async function DocsPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const docPath = slug.join('/') + '.md';
  
  // Default to README.md if no slug
  const finalPath = slug.length === 0 ? 'README.md' : docPath;
  
  try {
    const fullPath = join(process.cwd(), 'docs', finalPath);
    const content = await readFile(fullPath, 'utf-8');
    
    return <DocHandler 
      initialContent={content}
      initialDocPath={finalPath}
      docSchema={DocSchema}
    />;
  } catch (error) {
    console.error('Error reading doc:', error);
    notFound();
  }
}
