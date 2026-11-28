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
        { label: 'Architecture', autogenerate: { directory: 'architecture' } },
        { label: 'Kubernetes & GitOps', autogenerate: { directory: 'guides' } },
        { label: 'Networking & eBPF', autogenerate: { directory: 'networking' } },
        { label: 'Security', autogenerate: { directory: 'security' } },
        { label: 'Observability', autogenerate: { directory: 'observability' } },
        { label: 'Projects', autogenerate: { directory: 'projects' } },
      ],
    }),
  ],
});
