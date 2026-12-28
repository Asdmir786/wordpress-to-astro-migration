import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';

export default defineConfig({
  site: process.env.PUBLIC_SITE_ORIGIN || undefined,
  trailingSlash: 'ignore',
  devToolbar: { enabled: false },
  integrations: [react()],
  adapter: vercel(),
});
