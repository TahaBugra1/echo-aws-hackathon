# AGENTS.md — ECHO

## 1. PROJECT IDENTITY

**Project Name:** ECHO  
**Tagline:** Turn sound into something you can see.  
**Product Type:** Real-time interactive audio-visual web experience.

ECHO transforms microphone sound intensity into a living generative visual artwork.

The experience consists of three synchronized visual layers:

1. CORE — A luminous, living central sphere.
2. FLOW — Fluid waves and energy rings surrounding the sphere.
3. NETWORK — An interconnected particle network providing visual depth.

The visual world reacts continuously to sound intensity.

The product must feel like an immersive digital art installation, not a conventional dashboard, audio player, or developer tool.

All user-facing text must be in Turkish, except the ECHO brand and its English tagline.

## 2. NON-NEGOTIABLE CONSTRAINTS

- Frontend only.
- No backend.
- No database.
- No authentication.
- No external APIs.
- No paid or free third-party API dependencies.
- No remote image dependencies.
- No remotely hosted fonts.
- No external audio processing services.
- All audio processing happens locally in the browser.
- Do not record microphone audio.
- Do not upload audio or audio-derived data.
- Do not store microphone samples.
- Do not introduce unnecessary dependencies.
- Do not implement speech recognition or sound classification.
- Do not claim to distinguish speech, applause, music, or individual speakers.

The application must work without a microphone through its built-in deterministic demo mode.

## 3. TECHNOLOGY STACK

Primary technologies:

- React
- TypeScript with strict mode
- Vite
- HTML Canvas 2D
- Web Audio API
- CSS
- Vitest for essential pure-function tests

Use native browser capabilities wherever possible.

Avoid introducing:

- Three.js
- WebGL
- D3
- Redux
- Zustand
- Backend frameworks
- Complex physics libraries
- Unnecessary animation libraries

Canvas handles the main visual animation. CSS handles interface transitions.

Do not use React state updates for every animation frame.

## 4. APPLICATION ARCHITECTURE

Keep the architecture modular but lightweight.

Recommended structure:

```text
echo/
├── AGENTS.md
├── package.json
├── index.html
├── vite.config.ts
│
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types.ts
    ├── styles.css
    │
    ├── audio/
    │   ├── audioEngine.ts
    │   └── audioMath.ts
    │
    ├── demo/
    │   └── demoTimeline.ts
    │
    ├── visual/
    │   ├── CanvasRenderer.ts
    │   └── visualConfig.ts
    │
    └── components/
        ├── ExperienceCanvas.tsx
        ├── ControlPanel.tsx
        └── StatusIndicator.tsx
```

Responsibilities:

- `types.ts`: Shared application and domain types.
- `audioEngine.ts`: Microphone lifecycle and real-time audio analysis.
- `audioMath.ts`: RMS calculation, normalization, smoothing and pure audio helpers.
- `demoTimeline.ts`: Deterministic demo intensity sequence.
- `CanvasRenderer.ts`: All canvas drawing and animation logic.
- `visualConfig.ts`: Visual parameters and performance limits.
- `ExperienceCanvas.tsx`: React lifecycle integration for the Canvas renderer.
- `ControlPanel.tsx`: User-facing controls.
- `StatusIndicator.tsx`: Microphone, calibration and demo status.
- `App.tsx`: Application state and high-level composition.
- `styles.css`: Global design system and responsive interface.

Do not create abstractions without a clear purpose.

## 5. AUDIO INPUT REQUIREMENTS

Use the browser's native `navigator.mediaDevices.getUserMedia()` API.

Use Web Audio API:

- AudioContext
- MediaStreamAudioSourceNode
- AnalyserNode

The application analyzes sound intensity only.

Do not implement sound classification or speech recognition.

Use time-domain samples and calculate RMS (Root Mean Square):

```ts
rms = Math.sqrt(
  samples.reduce((sum, sample) => sum + sample * sample, 0)
  / samples.length
);
```

The raw RMS value must be normalized into a stable visual intensity between 0 and 1.

Keep normalization and smoothing logic outside React components.

### Microphone lifecycle

- Request permission only after an explicit user click.
- Resume AudioContext after the user gesture.
- Show a clear microphone activation state.
- Handle permission denial.
- Handle missing microphones.
- Handle unsupported browser APIs.
- Allow the user to stop microphone input.
- Stop all MediaStream tracks when microphone mode ends.
- Disconnect audio nodes and close AudioContext when appropriate.
- Never connect the microphone stream to the audio output destination.
- Never record audio.

### Automatic calibration

Automatic calibration is mandatory.

When microphone mode starts:

1. Show a Turkish message asking the user to remain quiet briefly.
2. Measure ambient sound for approximately 1.5 seconds.
3. Calculate a baseline noise floor.
4. Establish a configurable noise gate.
5. Begin normal visual intensity processing.

Keep calibration parameters centralized and easy to tune.

Avoid allowing normal ambient noise to keep the visual permanently active.

Calibration must be simple and deterministic.

Do not spend excessive time developing advanced adaptive noise cancellation.

### Intensity processing

- Normalize sound intensity to 0–1.
- Clamp invalid or out-of-range values.
- Apply attack/release smoothing.
- Prevent sudden visual jitter.
- Keep a configurable noise threshold.
- Allow the visual system to return smoothly to idle during silence.

Optional peak effects may be derived from sudden intensity increases. They must not require another sound classifier.

## 6. DEMO MODE REQUIREMENTS

A deterministic ready-to-run demo is mandatory.

The user must be able to start the experience with one click without granting microphone permission.

Demo mode must:

- Work without microphone access.
- Use locally generated intensity values.
- Have a predefined cinematic intensity progression.
- Produce repeatable results.
- Support replay.
- Be independent of external audio files and APIs.
- Use the same visual engine as microphone mode.

Suggested demo progression:

1. Silence: the sphere is dim and nearly still.
2. Awakening: subtle sound intensity begins.
3. Growth: the sphere expands and waves spread.
4. Peak: strong intensity triggers a visual burst.
5. Calm: intensity decreases and the world settles.

Do not make demo mode dependent on microphone access.

When switching between modes, stop the previous mode cleanly.

## 7. VISUAL ENGINE REQUIREMENTS

Use one primary Canvas 2D renderer.

The three layers must work together.

### CORE — Central sphere

- Main visual focal point.
- Soft radial gradients.
- Dynamic scale based on intensity.
- Controlled luminosity.
- Subtle organic movement.
- Smooth transitions.

### FLOW — Fluid waves

- Concentric or flowing wave structures.
- Radius and amplitude react to intensity.
- Waves expand and settle smoothly.
- Avoid visually chaotic movement.

### NETWORK — Particle connections

- Controlled number of particles.
- Dynamic but deterministic particle movement.
- Connect nearby particles using distance thresholds.
- Connection opacity reacts to intensity.
- Network remains visually secondary to the central sphere.

The visual hierarchy is:

1. CORE is dominant.
2. FLOW communicates motion and energy.
3. NETWORK adds depth and detail.

Do not render all three layers with equal visual weight.

### Audio-to-visual mapping

Use the same normalized intensity signal across the three layers, but give each layer a different visual response.

| Sound intensity | Visual response |
|---|---|
| Low | Dim sphere, subtle waves, faint network |
| Medium | Sphere expands, waves become visible, connections brighten |
| High | Strong luminosity, wider waves, denser particle activity |
| Sudden increase | Short particle burst or energy pulse |
| Silence | Smooth return to idle |

All animations must communicate actual intensity changes.

## 8. VISUAL DESIGN SYSTEM

Design direction: Premium, cinematic, dark digital art experience.

Suggested palette:

- Background: `#070711`
- Deep surface: `#10101C`
- Violet: `#8B5CF6`
- Cyan: `#22D3EE`
- Lime accent: `#A3E635`
- Primary text: `#F4F4F8`
- Secondary text: `#A1A1B5`

Use colors selectively.

Avoid excessive neon, unnecessary gradients and visual clutter.

The experience should prioritize:

- Full-screen composition.
- Central visual focus.
- Minimal controls.
- Large visual presence.
- Clean typography.
- Carefully controlled light and contrast.

Target composition:

- Approximately 85% visual experience.
- Approximately 15% controls and status information.

Use local/system fonts. No remote font dependencies.

## 9. USER EXPERIENCE

The initial screen should communicate the product immediately.

Suggested Turkish copy:

**ECHO**

"Sesini görünür kıl."

Supporting text:

"Bir ses çıkar. Dijital dünyanın nasıl canlandığını keşfet."

Primary actions:

- "Mikrofonu Başlat"
- "Sahne Demosunu Başlat"

The interface must clearly distinguish:

- Idle state.
- Microphone permission state.
- Calibration state.
- Live microphone state.
- Demo state.
- Error state.

Show an obvious indicator when the microphone is active.

The user must be able to stop or replay the experience.

Do not show technical audio metrics unless they serve a clear user-facing purpose.

## 10. PERFORMANCE

Performance is a major requirement.

- Use a single primary requestAnimationFrame loop for Canvas rendering.
- Avoid unnecessary React renders.
- Keep particle counts controlled.
- Avoid expensive per-frame object allocations.
- Cap devicePixelRatio at 2.
- Resize canvas correctly.
- Use ResizeObserver where appropriate.
- Clean up animation frames and event listeners.
- Stop audio tracks during cleanup.
- Respect `prefers-reduced-motion`.
- Avoid horizontal overflow.
- Maintain smooth animation on ordinary laptops.

Initial target:

- Approximately 55–75 particles on desktop.
- Reduce particle count on smaller devices.
- Adjust rendering complexity according to screen size.

Do not attempt thousands of independently animated particles.

## 11. RESPONSIVE DESIGN

Desktop is the primary presentation target.

However:

- Mobile layouts must remain usable.
- Canvas must resize correctly.
- Controls must remain accessible.
- Touch and click interactions must work.
- Avoid fixed-width layouts.
- Keep the central sphere visible on small screens.

Test desktop and mobile layouts before completion.

## 12. ERROR HANDLING

Handle these cases explicitly:

- Microphone permission denied.
- Microphone unavailable.
- Browser API unsupported.
- AudioContext initialization failure.
- AudioContext interruption.
- Empty or invalid audio samples.
- Calibration failure.

Never leave the interface in a permanent loading state.

When microphone mode fails, offer demo mode immediately.

## 13. ENGINEERING RULES

- Use strict TypeScript.
- Avoid `any`.
- Use semantic HTML.
- Keep components focused.
- Separate audio processing from rendering.
- Separate demo data from visual logic.
- Keep pure functions testable.
- Avoid duplicated calculations.
- Do not introduce unnecessary dependencies.
- Run relevant tests after changing pure logic.
- Run `npm run build` before declaring a sprint complete.
- Fix errors introduced by current changes.

## 14. CODEX EXECUTION RULES

Before every task:

1. Read this AGENTS.md.
2. Inspect the current project state.
3. Understand existing code before changing it.
4. Identify the exact scope of the current sprint.

During implementation:

- Do not rewrite working code unnecessarily.
- Do not overwrite unrelated user changes.
- Do not implement future sprint features prematurely.
- Prioritize working functionality over speculative abstractions.
- Avoid spending excessive time on visual details before the core system works.
- Do not deploy, push, commit or modify cloud infrastructure unless explicitly instructed.

At the end of each sprint, report:

1. Files created or modified.
2. Features implemented.
3. Commands executed.
4. Actual test results.
5. Actual build result.
6. Known issues.
7. Remaining work.

Never claim successful verification without executing it.

## 15. DEFINITION OF DONE

ECHO is considered complete only when:

- The initial visual experience works.
- Microphone permission can be requested.
- Automatic calibration works.
- Sound intensity controls the visual experience.
- Core, Flow and Network work together.
- Demo mode works without microphone permission.
- Demo mode can be replayed.
- Microphone can be stopped safely.
- Microphone audio is not recorded or transmitted.
- The interface is responsive.
- The production build succeeds.
- The deployed HTTPS website works.
- The four-minute presentation can be completed without manual data entry.