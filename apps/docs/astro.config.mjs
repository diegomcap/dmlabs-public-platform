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
