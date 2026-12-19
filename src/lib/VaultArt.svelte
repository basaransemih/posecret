<svg class="art" viewBox="-300 -225 600 450" aria-hidden="true" fill="none">
	<defs>
		<linearGradient id="plate" x2="1" y2=".6">
			<stop stop-color="#83b4ff" /><stop offset=".53" stop-color="#376dff" /><stop
				offset="1"
				stop-color="#173dbc"
			/>
		</linearGradient>
		<linearGradient id="rim">
			<stop stop-color="#345eef" /><stop offset=".49" stop-color="#214fe0" /><stop
				offset=".51"
				stop-color="#1236a7"
			/><stop offset="1" stop-color="#0a205f" />
		</linearGradient>
		<path
			id="tile"
			d="M-145 -9L-17 -83Q0 -93 17 -83L145 -9Q161 0 145 9L17 83Q0 93 -17 83L-145 9Q-161 0 -145 -9Z"
		/>
		<g id="layer">
			<path
				fill="url(#rim)"
				stroke="#5482ff"
				d="M-153 0V22Q-153 27 -145 32L-17 106Q0 116 17 106L145 32Q153 27 153 22V0"
			/><use href="#tile" fill="url(#plate)" stroke="#98c4ff" stroke-width="1.5" />
		</g>
	</defs>
	{#each [-4, -3, -2, -1, 0, 1, 2, 3, 4] as i}
		<path
			stroke="#284373"
			opacity=".48"
			d={`M-300 ${-150 + i * 44} l600 346 M300 ${-150 + i * 44} l-600 346`}
		/>
	{/each}
	<use href="#tile" transform="translate(0 66) scale(1.5)" stroke="#4779de" stroke-dasharray="4 6" />
	{#each [-1, 1] as s}
		<g transform={`scale(${s} 1)`} stroke="#5686ef">
			<path d="M145 -37l70 -40v-48l50 -29 M145 39l70 40v38l40 23" /><circle
				cx="265"
				cy="-154"
				r="4"
				fill="#84b4ff"
			/><circle cx="255" cy="140" r="4" fill="#84b4ff" />
		</g>
	{/each}
	<use href="#layer" y="74" opacity=".54" /><use href="#layer" y="10" opacity=".8" /><use
		href="#layer"
		y="-58"
	/>
	<use href="#tile" transform="translate(0 -58) scale(.86)" stroke="#b8d9ff" opacity=".65" />
	<g transform="translate(0 -58) scale(1 .58) rotate(45)">
		<rect x="-92" y="-92" width="184" height="184" rx="20" stroke="#bdd6ff" stroke-width="2" />
		<path fill="#102e92" stroke="#adcaff" stroke-width="3" d="M-14 12a36 36 0 1 1 28 0L21 60H-21Z" />
		<path fill="white" d="M-12 16a32 32 0 1 1 24 0L18 59H-18Z" />
	</g>
	{#each [0, 1, 2] as i}<circle
			cx={103 + i * 10}
			cy={-104 + i * -5.7 + 140}
			r="2.5"
			fill="#d2e8ff"
		/>{/each}
</svg>
