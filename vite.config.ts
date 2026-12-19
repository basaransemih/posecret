import staticAdapter from '@sveltejs/adapter-static';
import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	envPrefix: ['VITE_', 'PUBLIC_'],
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter:
				process.env.POSECRET_ANDROID === '1' || process.env.POSECRET_STATIC === '1'
					? staticAdapter({ fallback: 'index.html' })
					: adapter(),
			preprocess: vitePreprocess(),
		}),
	],
});
