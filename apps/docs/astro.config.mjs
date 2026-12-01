import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: 'https://docs.dmlabs.stream',
  output: 'static',
  integrations: [
    starlight({
      title: 'DMLabs Docs',
      description: 'Public engineering documentation for the DMLabs platform.',
      favicon: '/favicon.svg',
      head: [{
        tag: 'script',
        attrs: {
          defer: true,
          src: 'https://analytics.dmlabs.stream/script.js',
          'data-website-id': 'd92b8196-c6a4-4cac-9371-835115aa02ae',
          'data-domains': 'docs.dmlabs.stream',
          'data-exclude-search': 'true',
          'data-exclude-hash': 'true',
          'data-do-not-track': 'true',
        },
      }],
      customCss: ['./src/styles/custom.css'],
      sidebar: [
        { label: 'Introduction', slug: 'index' },
        { label: 'Architecture', items: [{ autogenerate: { directory: 'architecture' } }] },
        { label: 'Kubernetes & GitOps', items: [{ autogenerate: { directory: 'guides' } }] },
        { label: 'Networking & eBPF', items: [{ autogenerate: { directory: 'networking' } }] },
        { label: 'Security', items: [{ autogenerate: { directory: 'security' } }] },
        { label: 'Observability', items: [{ autogenerate: { directory: 'observability' } }] },
        { label: 'Projects', items: [{ autogenerate: { directory: 'projects' } }] },
      ],
    }),
  ],
});
