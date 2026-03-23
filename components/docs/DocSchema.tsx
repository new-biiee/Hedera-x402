export interface DocInterface {
  title: string;
  path?: string;
  children?: DocInterface[];
}

const DocSchema: DocInterface[] = [
  { title: 'Welcome to x402', path: 'README.md' },
  {
    title: 'Getting Started',
    children: [
      { title: 'Quickstart for Sellers', path: 'getting-started/quickstart-sellers.md' },
      { title: 'Quickstart for Buyers', path: 'getting-started/quickstart-buyers.md' },
    ],
  },
  {
    title: 'Core Concepts',
    children: [
      { title: 'HTTP 402 Protocol', path: 'core-concepts/http-402.md' },
      { title: 'Facilitator', path: 'core-concepts/facilitator.md' },
      { title: 'Client / Server', path: 'core-concepts/client-server.md' },
      { title: 'ERC-8004 Agent Trust Layer', path: 'core-concepts/erc8004.md' },
    ],
  },
  {
    title: 'Guides',
    children: [
      { title: 'AI IDE Integration', path: 'guides/ai-ide-integration.md' },
      { title: 'Facilitator Setup', path: 'guides/facilitator-setup.md' },
      { title: 'ERC-8004 Integration', path: 'guides/erc8004.md' },
      { title: 'ERC-8004 Self-Hosting', path: 'guides/erc8004-self-hosting.md' },
      { title: 'ERC-8004 Use Cases', path: 'guides/erc8004-use-cases.md' },
    ],
  },
  {
    title: 'API Reference',
    path: 'api-reference/README.md', // Add README.md overview for API Reference parent (create this doc if you want overview)
    children: [
      { title: 'Server API', path: 'api-reference/server-api.md' },
      { title: 'Types', path: 'api-reference/types.md' },
    ],
  },
  {
    title: 'Examples',
    children: [
      { title: 'Simple Seller', path: 'examples/simple-seller.md' },
    ],
  },
  { title: 'FAQ', path: 'faq.md' },
];

export default DocSchema;