<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans';
	import '@fontsource-variable/jetbrains-mono';
	import '../app.css';
	import { ModeWatcher } from 'mode-watcher';
	let { children } = $props();
</script>

<ModeWatcher
	disableTransitions={false}
	defaultMode="dark"
	themeColors={{ dark: '#090B10', light: '#F7F8FA' }}
/>
{@render children()}
