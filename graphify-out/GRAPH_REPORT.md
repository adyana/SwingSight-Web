# Graph Report - .  (2026-09-11)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 271 nodes · 504 edges · 15 communities
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `89cf2bbe`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- App.tsx
- poseAnalysisUtils.ts
- devDependencies
- dependencies
- swingAnalysis.ts
- compilerOptions
- scripts
- MetricConfidenceLabels.tsx
- SkeletonOverlay.tsx
- server.ts
- MockObjectStore
- uploadValidation.ts

## God Nodes (most connected - your core abstractions)
1. `ShotTelemetry` - 21 edges
2. `compilerOptions` - 15 edges
3. `TracerThemeConfig` - 14 edges
4. `SwingAnalysisResult` - 12 edges
5. `PoseFrame` - 10 edges
6. `scripts` - 9 edges
7. `ClubSpec` - 9 edges
8. `DetectedSwingPhase` - 9 edges
9. `calculateMetrics()` - 9 edges
10. `detectPhases()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `SessionHistoryPanelProps` --references--> `SwingAnalysisResult`  [EXTRACTED]
  src/components/session/SessionHistoryPanel.tsx → src/types/swingAnalysis.ts
- `WebcamSwingRecorder()` --calls--> `saveSwingSession()`  [EXTRACTED]
  src/components/recorder/WebcamSwingRecorder.tsx → src/utils/swingSessionStore.ts
- `WebcamSwingRecorder()` --calls--> `validateVideoFile()`  [EXTRACTED]
  src/components/recorder/WebcamSwingRecorder.tsx → src/utils/uploadValidation.ts
- `CompareViewProps` --references--> `PersistedSwingSession`  [EXTRACTED]
  src/components/session/SessionHistoryPanel.tsx → src/types/swingAnalysis.ts
- `App()` --references--> `GOLF_CLUBS`  [EXTRACTED]
  src/App.tsx → src/data/golfClubs.ts

## Import Cycles
- None detected.

## Communities (15 total, 0 thin omitted)

### Community 0 - "App.tsx"
Cohesion: 0.10
Nodes (41): App(), GeminiAiCoach(), GeminiAiCoachProps, BiomechanicsKinematics(), BiomechanicsKinematicsProps, PhaseDetail, SwingPhase, DispersionClubMatrix() (+33 more)

### Community 1 - "poseAnalysisUtils.ts"
Cohesion: 0.12
Nodes (28): PHASE_COLORS, PHASE_LABELS, PhaseTimeline(), PhaseTimelineProps, defaultPhases, defaultPoseFrames, makeFrame(), makePoint() (+20 more)

### Community 2 - "devDependencies"
Cohesion: 0.06
Nodes (33): autoprefixer, esbuild, jsdom, devDependencies, autoprefixer, esbuild, jsdom, @playwright/test (+25 more)

### Community 3 - "dependencies"
Cohesion: 0.07
Nodes (28): canvas-confetti, dotenv, express, @google/genai, lucide-react, @mediapipe/tasks-vision, motion, dependencies (+20 more)

### Community 4 - "swingAnalysis.ts"
Cohesion: 0.14
Nodes (21): CompareView(), CompareViewProps, fmtNum(), fmtSeconds(), formatTimestamp(), qualityBadge(), SessionHistoryPanel(), SessionHistoryPanelProps (+13 more)

### Community 5 - "compilerOptions"
Cohesion: 0.11
Nodes (18): DOM, DOM.Iterable, ES2022, compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules (+10 more)

### Community 6 - "scripts"
Cohesion: 0.14
Nodes (13): name, private, scripts, build, clean, dev, lint, preview (+5 more)

### Community 7 - "MetricConfidenceLabels.tsx"
Cohesion: 0.26
Nodes (10): confidenceColor(), deriveConfidence(), METRIC_LABELS, MetricConfidenceLabels(), MetricConfidenceLabelsProps, perspectiveLabel(), defaultProps, AnalysisQuality (+2 more)

### Community 8 - "SkeletonOverlay.tsx"
Cohesion: 0.23
Nodes (9): BONES, findActivePhase(), findClosestFrame(), GOLF_JOINTS, JOINT_INDICES, PHASE_COLORS, SkeletonOverlay(), makeFrame() (+1 more)

### Community 9 - "server.ts"
Cohesion: 0.20
Nodes (5): app, PayloadValidation, PORT, mockGenerateContent, VALID_ANALYZE

### Community 10 - "MockObjectStore"
Cohesion: 0.29
Nodes (3): MockObjectStore, MockRequest, MockTransaction

### Community 11 - "uploadValidation.ts"
Cohesion: 0.43
Nodes (4): ALLOWED_MIME_TYPES, UploadValidationError, UploadValidationResult, validateVideoFile()

## Knowledge Gaps
- **82 isolated node(s):** `name`, `private`, `version`, `type`, `dev` (+77 more)
  These have ≤1 connection - possible missing edges or undocumented components.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `devDependencies` connect `devDependencies` to `dependencies`, `scripts`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `scripts`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _82 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09805194805194806 - nodes in this community are weakly interconnected._
- **Should `poseAnalysisUtils.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1226890756302521 - nodes in this community are weakly interconnected._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06060606060606061 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.07142857142857142 - nodes in this community are weakly interconnected._