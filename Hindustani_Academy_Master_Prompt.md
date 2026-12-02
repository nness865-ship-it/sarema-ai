# Hindustani Classical Music Academy

*Complete Master Build Prompt — Every Tool Edition*

A full product, musical, and technical specification for turning an existing website into the most complete Hindustani classical music learning platform practical to build. Scope is deliberately Hindustani-only (not Carnatic) so every tool below can go deep instead of shallow.

Non-negotiable: inspect the existing website first. For every tool below that overlaps something already built, explain the overlap and ask before replacing anything. Preserve existing functionality and user-created data. Where a feature described here is not realistically buildable today (true AI hearing/listening like a human ear, a chatbot with the lived judgment of a real guru), say so plainly instead of faking it.

This document contains many short chapters. Each is one requirement area for a coding agent to implement, in tested phases, against an existing repository — not a greenfield rebuild.

---

## Table of Contents

- [01 — Mission and definition of done](#01-mission-and-definition-of-done)
- [02 — Existing website audit (perform this before anything else)](#02-existing-website-audit-perform-this-before-anything-else)
- [03 — Product principles](#03-product-principles)
- [04 — Learner personas and onboarding](#04-learner-personas-and-onboarding)
- [05 — Information architecture](#05-information-architecture)
- [06 — Shared music data model](#06-shared-music-data-model)
- [07 — Notation convention and parser](#07-notation-convention-and-parser)
- [08 — Riyaz Studio: the phrase editor](#08-riyaz-studio-the-phrase-editor)
- [09 — Swara-to-matra rhythm engine](#09-swara-to-matra-rhythm-engine)
- [10 — Taal library](#10-taal-library)
- [11 — Laya, tempo, and subdivision controls](#11-laya-tempo-and-subdivision-controls)
- [12 — Tanpura and drone engine](#12-tanpura-and-drone-engine)
- [13 — Harmonium sample engine](#13-harmonium-sample-engine)
- [14 — Tabla engine and accompaniment](#14-tabla-engine-and-accompaniment)
- [15 — Shruti and tuning precision](#15-shruti-and-tuning-precision)
- [16 — Digital tanpura/instrument tuner](#16-digital-tanpura-instrument-tuner)
- [17 — Audio clock and synchronization](#17-audio-clock-and-synchronization)
- [18 — Visual cycle timeline](#18-visual-cycle-timeline)
- [19 — Bol notation editor (tabla/pakhawaj)](#19-bol-notation-editor-tabla-pakhawaj)
- [20 — Alankar (pattern) generator and practice set](#20-alankar-pattern-generator-and-practice-set)
- [21 — Taan builder and practice trainer](#21-taan-builder-and-practice-trainer)
- [22 — Raga library and grammar engine](#22-raga-library-and-grammar-engine)
- [23 — Raga identification (hypothesis, not verdict)](#23-raga-identification-hypothesis-not-verdict)
- [24 — Gharana and style comparison viewer](#24-gharana-and-style-comparison-viewer)
- [25 — Raga-time and seasonal context](#25-raga-time-and-seasonal-context)
- [26 — Music theory glossary and encyclopedia](#26-music-theory-glossary-and-encyclopedia)
- [27 — Notation image import (optical recognition)](#27-notation-image-import-optical-recognition)
- [28 — Voice practice and technique drills](#28-voice-practice-and-technique-drills)
- [29 — Breath and pranayama companion](#29-breath-and-pranayama-companion)
- [30 — Ear training and listening lab](#30-ear-training-and-listening-lab)
- [31 — Spaced-repetition memorization](#31-spaced-repetition-memorization)
- [32 — Bandish maker (compose from scratch)](#32-bandish-maker-compose-from-scratch)
- [33 — Bandish reimagining (existing feature to extend, not replace)](#33-bandish-reimagining-existing-feature-to-extend-not-replace)
- [34 — Composition originality checker](#34-composition-originality-checker)
- [35 — Lyric and poetry assistant](#35-lyric-and-poetry-assistant)
- [36 — Notation-to-audio render and export](#36-notation-to-audio-render-and-export)
- [37 — Recording and practice capture](#37-recording-and-practice-capture)
- [38 — Recording analysis and feedback](#38-recording-analysis-and-feedback)
- [39 — Reference-versus-take comparison](#39-reference-versus-take-comparison)
- [40 — Karaoke-style riyaz recorder](#40-karaoke-style-riyaz-recorder)
- [41 — Performance preparation workspace](#41-performance-preparation-workspace)
- [42 — Post-session reflection](#42-post-session-reflection)
- [43 — AI Guru: role, voice, and honesty (the flagship feature, scoped honestly)](#43-ai-guru-role-voice-and-honesty-the-flagship-feature-scoped-honestly)
- [44 — AI Guru: what "listens like a real guru" can and can't mean today](#44-ai-guru-what-listens-like-a-real-guru-can-and-can-t-mean-today)
- [45 — AI Guru: memory and personalization](#45-ai-guru-memory-and-personalization)
- [46 — AI Guru: voice interaction (optional, clearly scoped)](#46-ai-guru-voice-interaction-optional-clearly-scoped)
- [47 — AI Guru tool access and guardrails](#47-ai-guru-tool-access-and-guardrails)
- [48 — Personalized daily riyaz planner](#48-personalized-daily-riyaz-planner)
- [49 — Weekly practice review](#49-weekly-practice-review)
- [50 — Courses and structured lessons](#50-courses-and-structured-lessons)
- [51 — Reference library and learning paths](#51-reference-library-and-learning-paths)
- [52 — Learner library, saving, and versioning](#52-learner-library-saving-and-versioning)
- [53 — Teacher and classroom tools](#53-teacher-and-classroom-tools)
- [54 — Community and sharing (strictly opt-in)](#54-community-and-sharing-strictly-opt-in)
- [55 — Multi-user roles and permissions](#55-multi-user-roles-and-permissions)
- [56 — Privacy, data handling, and consent](#56-privacy-data-handling-and-consent)
- [57 — Security basics](#57-security-basics)
- [58 — Accessibility](#58-accessibility)
- [59 — Localization and script support](#59-localization-and-script-support)
- [60 — Cultural accuracy and representation](#60-cultural-accuracy-and-representation)
- [61 — Content integrity and source provenance](#61-content-integrity-and-source-provenance)
- [62 — Visual and interaction design](#62-visual-and-interaction-design)
- [63 — Technical architecture](#63-technical-architecture)
- [64 — Offline behavior and performance](#64-offline-behavior-and-performance)
- [65 — Testing and acceptance](#65-testing-and-acceptance)
- [66 — Phased delivery and final handoff](#66-phased-delivery-and-final-handoff)

---

## 01 — Mission and definition of done

Build a single coherent Hindustani classical music learning and practice platform, not a pile of disconnected toys. Every tool listed in this document must have a clear musical purpose, must explain what it does and why, and must connect to the rest of the platform (lessons can launch tools, tools can save into the learner's library, the Guru can see what the learner is working on).
Prefer a smaller set of tools that work correctly, sound right, and are musically honest over a large set of impressive-looking but shallow features. Where a tool's output is uncertain (raga identification, pitch analysis on noisy audio, AI-generated melodic suggestions), say so in the UI instead of presenting a guess as a fact.
The finished platform should feel like a dependable, living music academy that a learner returns to daily — reliable, private, and musically serious — not a demo.

## 02 — Existing website audit (perform this before anything else)

Before writing any new code, inspect the existing repository in full: routes, pages, components, data model, storage, authentication, audio stack, dependencies, and any tests. Produce a feature inventory: what already exists, what it does, and how it is implemented.
For every tool in this document that might overlap something already built, write a short decision brief: current tool, proposed tool, the real functional difference between them, the impact on existing user data, and a recommendation. Then offer exactly four choices for that overlap: keep the existing tool as-is; add the new tool alongside it; replace the existing tool (only after explicit approval); or defer the decision. Do not treat a recommendation as approval — wait for an explicit choice on anything that would change or remove existing user-visible behavior or stored data.
Everything that is purely new (nothing in the existing site does it) can be built without this approval step, but should still be reported afterward.

## 03 — Product principles

Design every tool around one practice loop: show a concept, give a correct example, let the learner listen, invite them to imitate or analyze, give specific feedback, assign a short next action, and let them come back to it later and see what changed. This loop should feel the same whether the learner is in a lesson, a riyaz tool, the composition workspace, or talking to the Guru.
Personalize using what the learner tells you about their own goals and level — never by guessing from demographic signals. Every recommendation must be overridable. No streaks that punish a missed day, no guilt-based language, no fake urgency.
The platform must keep working, in a reduced but honest form, when the AI provider, network, or any one optional service is unavailable. A learner should never lose practice access because an API is down.

## 04 — Learner personas and onboarding

Support at least: an absolute beginner who has never sung a swara, a learner returning after a long gap, a regular daily student, an advancing vocalist refining technique, an instrumentalist (sitar, sarod, flute, violin, harmonium) whose needs differ from a vocalist's, a teacher managing students, and a casual listener who just wants to understand what they're hearing at a concert.
Onboarding should ask — and let the learner skip or revisit — their experience level, goals, comfortable vocal/instrumental range, preferred tonic, and how much time they have per day. Never force one fixed course order; a learner should be able to jump straight into any tool.
Offer an explicit "just exploring" mode that skips all planning and personalization and goes straight to the tools.

## 05 — Information architecture

Fit the new areas into the existing site's navigation rather than bolting on a second, unrelated app. Suggested top-level areas: Learn, Riyaz Studio, Raga Library, Taal & Rhythm, Listening Lab, Compose, Record & Review, My Practice, Guru, and Reference.
Provide one global search across lessons, ragas, taals, saved phrases, compositions, and glossary entries, with enough context in each result that the learner knows what they're about to open.
The home dashboard should surface one clear next action, not a wall of every tool at once. Every page needs a loading state, an error state, and a genuinely helpful empty state — not a blank screen.

## 06 — Shared music data model

Every tool must read and write the same underlying representation of a musical idea, so a phrase built in one tool can be opened in another without translation loss. Represent, as distinct fields: swara identity, octave (mandra/madhya/taar), duration, onset time, ornament type, phrase grouping, taal-cycle position, tempo/laya, source (user-entered, AI-suggested, reference recording), and confidence (for anything derived automatically).
Sa is movable, never a fixed Western pitch. Store the learner's chosen reference pitch and derive every frequency from it. Never silently assume a Western note name means a fixed frequency.
Keep the plain-text notation a user typed and the structured, reversible version of it both available — don't let correction of one silently rewrite the other without the user seeing it happen.

## 07 — Notation convention and parser

Support the standard Roman sargam convention: capital S R G M P D N for shuddh swaras; lowercase r g d n for komal Re/Ga/Dha/Ni; lowercase m for tivra Ma; a dot before a swara for mandra saptak, a dot after for taar saptak (e.g. `.N`, `S`, `S.`). Also support Devanagari notation where the learner prefers it, and let them switch display without rewriting saved data.
The parser must handle commas, spaces, rests, sustained notes, phrase separators, and octave marks without silently guessing at ambiguous input — when something is unclear, ask the learner to resolve it rather than quietly choosing an interpretation.
Provide a small, well-tested parsing library used by every other tool (phrase editor, bandish maker, ear trainer, Guru) so notation behavior is identical everywhere in the app.

## 08 — Riyaz Studio: the phrase editor

This is the one tool every other practice feature should be able to open into. A learner types or builds a swara phrase, sees it validated and highlighted as they type, can undo/redo, name and tag it, duplicate it, transpose it, change its octave, and audition any single swara or the whole phrase.
Support phrases that cross taal-cycle boundaries, pickup notes before sam, and sustained notes, without forcing an unnatural rhythm onto them. Always show the learner a clear preview of how their text was interpreted before it plays.
Every phrase built anywhere in the app — from a lesson example, a raga's pakad, a bandish line, or a Guru suggestion — should be openable in this same editor.

## 09 — Swara-to-matra rhythm engine

Calculate exactly where each swara lands and how long it lasts relative to a chosen taal, tempo, and subdivision. Never assume one swara equals one matra. Support fractional subdivisions, ties, rests, pickup notes before sam, phrases that run long or short of a cycle, and phrases spanning multiple avartans.
Offer four modes: Automatic (the engine proposes a mapping and shows it for review, never applies it silently), Uniform (equal spacing), Manual (the learner places every note by hand), and Custom (a saved template reused across phrases). Validate the result and explain, in plain language, any overflow, gap, or awkward landing on sam.
Use one consistent internal time unit (integer ticks, not floating-point seconds) throughout, and unit-test every boundary case: ties across cycle boundaries, off-sam starts, and multi-cycle phrases.

## 10 — Taal library

Build a structured, data-driven library covering at minimum Teentaal, Jhaptal, Ektaal, Rupak, Dadra, Keherwa, Jhoomra, Deepchandi, and Chautaal, each with matra count, vibhag divisions, sam position, tali/khali pattern, bols, and any well-known named variants.
Get the details right rather than generic: Rupak's common seven-matra form begins with khali at sam, not a tali — do not apply a one-size "beat one is always tali" rule anywhere in the engine. Where a taal has more than one teaching convention, show both and label which is which instead of flattening them into a single "correct" version.
Add a custom taal builder with validation and preview on top of this library, and keep the built-in taals protected from accidental edits.

## 11 — Laya, tempo, and subdivision controls

Offer vilambit (slow), madhya (medium), and drut (fast) as named practice categories alongside a precise numeric BPM control, and state explicitly what the BPM number counts (matras, not something else) everywhere it's shown.
Support halves, quarters, triplets, and custom groupings as rhythmic subdivisions where the taal and exercise call for them. Let a learner start playback from any matra, loop a single cycle, use a count-in, and change tempo mid-session — each of these must behave predictably and never cause audio drift or duplicated notes.

## 12 — Tanpura and drone engine

Use genuine, properly licensed tanpura recordings or carefully pitch-shifted multisamples — never a plain oscillator labeled as a tanpura. Let the learner set Sa, choose male/female/instrument-appropriate octave ranges, and adjust volume and ambience independently of every other sound source in the app.
Document, in one place, exactly which samples are licensed, from where, and under what terms. This drone is the single most-used sound in the whole platform (every riyaz session opens with it) — it must never glitch, loop audibly, or cut out mid-session.

## 13 — Harmonium sample engine

Use real, licensed harmonium recordings or high-quality multisamples with genuine harmonium character — not a generic keyboard patch. Map samples across the usable range with careful pitch-shifting, and be explicit in an asset manifest about any range that relies on heavy transformation rather than a direct recording.
Provide individual swara audition, full phrase playback, and configurable Sa/octave/volume/sustain. If a needed sample is missing, say so in the UI rather than silently substituting something else.

## 14 — Tabla engine and accompaniment

Use real, licensed tabla samples with correct theka bols, cycle structure, and accents for every taal in the library. Never invent a bol or present a synthesized sound as an authentic recording. Provide tabla-only, harmonium-only, and combined playback with independent volume and one shared audio clock, so nothing drifts out of sync over a long cycle.
Allow sample sets to be swapped or extended later without touching the taal data model that describes the rhythm itself — the two should be fully decoupled.

## 15 — Shruti and tuning precision

Beyond the 12 standard swara positions, support fine shruti-level tuning awareness: let an advanced learner hear and compare subtly different intonations of the same swara (e.g. a slightly flatter komal Ga versus a slightly sharper one) where a raga calls for it, and label this clearly as an advanced/optional layer so it doesn't confuse a beginner.
Be explicit that this is approximate and pedagogical, not a claim of scientifically exact microtonal measurement from any uploaded recording.

## 16 — Digital tanpura/instrument tuner

Provide a standalone tuner: the learner sings or plays a note, the app listens through the microphone and shows how close it is to the nearest swara relative to their chosen Sa, with a simple needle or bar display. State the device/microphone's practical limits on precision rather than implying laboratory accuracy.
This tuner should use the same pitch-detection core as the recording-analysis tool (Chapter 33) so behavior is consistent everywhere pitch is measured.

## 17 — Audio clock and synchronization

Build every synchronized sound (tanpura, harmonium, tabla, metronome, visual playhead) against one real audio-hardware clock (e.g. the Web Audio API's own clock), never against ordinary timers, which drift. The on-screen playhead must follow the actual scheduled audio, not a separate approximate timer.
Handle pause, resume, stop, loop, count-in, tempo changes mid-playback, and edits made while something is playing, all without gaps, doubled notes, or stuck sounds. Explain to the learner when a browser requires a tap/click before audio can start, instead of silently failing.

## 18 — Visual cycle timeline

Show every matra, vibhag, sam, tali, and khali on one visual timeline, with the current swara and beat highlighted as it plays. Never rely on color alone to distinguish sam from an ordinary beat — pair it with a label or shape so the display works for colorblind users too.
Let the learner edit a note's duration or start position directly on this timeline, with a keyboard-accessible alternative to dragging, and provide both a compact view for small screens and a detailed view for close practice.

## 19 — Bol notation editor (tabla/pakhawaj)

Give tabla and pakhawaj learners their own notation editor for bols (dha, dhin, ta, tin, ge, ka, etc.), aligned to the same taal-cycle timeline used elsewhere, so a tabla composition (a kayda, rela, or tukda) can be entered, played back with real samples, saved, and shared the same way a melodic phrase is.
Keep this editor's underlying rhythm engine the same one used for swara phrases (Chapter 9) — a bol sequence is rhythmically the same kind of object as a swara sequence, just with a different vocabulary.

## 20 — Alankar (pattern) generator and practice set

Provide the standard alankar patterns (sarali/alankar sequences built from a chosen raga's notes, ascending/descending, in groups) auto-generated for any raga the learner selects, at adjustable tempo and taal, with audio playback. Let a learner save a favorite pattern or build their own custom one.
Label auto-generated patterns clearly as generated exercises, not as a historical or lineage-specific teaching sequence, unless the content was sourced from a reviewed, attributed source.

## 21 — Taan builder and practice trainer

Offer a guided builder for practicing taans (fast melodic runs) within a chosen raga's grammar: start from a short seed phrase, generate rhythmically even variations at increasing speed, and let the learner slow any generated taan down for practice without changing its pitch.
Flag any generated taan as a practice exercise, not a transcription of a real performance, and let the learner mark which ones feel comfortable versus which need more work — this feeds the daily planner in Chapter 44.

## 22 — Raga library and grammar engine

Build searchable raga profiles: aroha, avaroha, vadi, samvadi, thaat (where meaningfully assigned), pakad, chalan, characteristic phrases, nyas (resting) swaras, and known pitfalls or easily-confused neighboring ragas. Clearly mark which teaching tradition or source a profile's details come from where traditions differ, instead of presenting one convention as universal.
Support phrase playback with swara highlighting and a compare-and-listen mode against a related raga. Never claim that a scale alone determines raga identity — identity lives in phrase behavior, emphasis, and movement, and the tool's explanations should reflect that.

## 23 — Raga identification (hypothesis, not verdict)

When a learner plays or uploads a phrase and asks "what raga is this," the tool may propose candidate ragas with the specific evidence behind each guess (matching pakad, vadi/samvadi emphasis, characteristic movement) — always presented as a ranked hypothesis with stated uncertainty, never as a confident single answer, and never for very short or ambiguous clips where no honest claim can be made.
This needs a trained or carefully rule-based classifier and a vetted raga knowledge base before it can work reliably; until then the UI must say plainly that this feature is experimental rather than pretending it is solved.

## 24 — Gharana and style comparison viewer

Where documented, reputable sources describe meaningfully different gharana approaches to the same raga or bandish (emphasis, ornamentation style, tempo treatment), let a learner view them side by side with clear sourcing for each — and omit a comparison entirely rather than inventing a stylistic claim that isn't actually sourced.
This is explicitly a reference/listening feature, not a claim that the app can teach gharana-specific nuance the way years of taalim with a real teacher from that lineage would.

## 25 — Raga-time and seasonal context

Provide the traditional time-of-day and seasonal associations for ragas in the library (e.g. ragas associated with morning, evening, or a particular season) as cultural/reference context, clearly labeled as a teaching tradition rather than a rule the learner must follow, and let the dashboard optionally surface "ragas associated with this time of day" as a gentle suggestion, never a restriction.

## 26 — Music theory glossary and encyclopedia

Maintain a searchable glossary of every term used anywhere in the app (swara, shruti, saptak, alankar, meend, gamak, murki, khatka, taan, bol, theka, laya, vibhag, thaat, jati, and so on), each with a plain-language definition, a slightly deeper explanation for advanced learners, and a link to wherever that concept is used in a tool.
Every unfamiliar term shown anywhere in the UI should be clickable or hoverable straight into this glossary, so a learner is never stuck guessing what a label means.

## 27 — Notation image import (optical recognition)

Let a learner photograph or upload a page of handwritten or printed sargam notation and get back an editable, structured phrase they can correct and play. Be explicit that recognition accuracy depends heavily on handwriting and image quality, show the learner exactly what was recognized before anything is saved, and make correction fast and easy rather than hiding uncertainty.
Treat this as an assistive on-ramp into the phrase editor (Chapter 8), not a replacement for typing notation directly.

## 28 — Voice practice and technique drills

Provide guided, adjustable-duration exercises for steady-swara holding, breath pacing, register transitions, meend, gamak, murki, and taan articulation, each explained in plain language with an audio example first. Let the learner mark an exercise comfortable, challenging, or not-for-me, and use that to adjust future suggestions.
Keep feedback about observable musical performance only (pitch steadiness, timing, clarity) and never attempt a medical or vocal-health diagnosis; if a learner reports pain or persistent hoarseness, the response should be to suggest rest and a qualified professional, not a home remedy or exercise plan.

## 29 — Breath and pranayama companion

Offer simple, optional guided breathing exercises relevant to singing stamina (not religious or medical practice), clearly scoped to supporting riyaz, with adjustable duration and a visible stop control at all times. This is a wellness-adjacent convenience feature, not a substitute for a teacher's guidance on breath technique.

## 30 — Ear training and listening lab

Build progressive exercises: relative-swara recognition, interval recognition against a chosen Sa, ascending/descending pattern dictation, phrase imitation, tonic memory after a distraction, raga distinction between two short clips, taal recognition, and sam-detection.
Every exercise must let the learner replay, adjust difficulty, and get a specific explanation of what they missed — not just "wrong." For raga-distinction exercises, explain what evidence separates the two options rather than asserting one is simply correct.

## 31 — Spaced-repetition memorization

Apply a spaced-repetition schedule to raga pakads, taal thekas, bandish lines, and glossary terms a learner has chosen to memorize, resurfacing each one right before it would likely be forgotten. Let the learner see and adjust the whole schedule, pause any item, or opt out of the feature entirely — this must never feel like a punishing streak system.

## 32 — Bandish maker (compose from scratch)

Build a composition workspace where a learner sets raga, taal, laya, and sthayi/antara structure, then writes original melodic lines, aligns them to the cycle, adds lyrics, and checks basic rhythmic fit. Flag likely raga-grammar conflicts as a note for the learner's judgment, never as a hard block — composition sometimes deliberately stretches grammar.
Let the AI suggest melodic ideas or lyric prompts on request, always labeled as a new suggestion, never presented as a traditional or historically attributed composition. Support saving, versioning, duplicating, and exporting finished work, with the learner clearly owning everything they create here.

## 33 — Bandish reimagining (existing feature to extend, not replace)

Keep and extend any existing tool that reimagines a known bandish in a different taal or tempo — this is a genuinely useful, distinct feature from composing from scratch, and should stay available as its own entry point even after the from-scratch composer in Chapter 32 exists.

## 34 — Composition originality checker

Before a learner finalizes an original bandish, offer an optional check against the app's own raga/bandish reference material for suspiciously close melodic overlap with a well-known composition, so they aren't accidentally reproducing something traditional while believing it's new. State plainly that this check is a courtesy heuristic against the app's own library, not a legal or exhaustive originality guarantee.

## 35 — Lyric and poetry assistant

Offer optional help drafting bandish lyrics in the learner's chosen language and theme (devotional, seasonal, romantic, abstract), always generated fresh and labeled as an AI suggestion the learner can edit freely — never presented as a historical lyric, and never attributed to a real poet or tradition unless the learner supplied that source material themselves.

## 36 — Notation-to-audio render and export

Let a learner export a finished phrase or composition as readable notation (image/PDF of the sargam) and, where the underlying instrument engines support it, as a rendered audio file using the app's own harmonium/tabla/tanpura sounds. State the export's format and any fidelity limitations plainly rather than implying studio quality.

## 37 — Recording and practice capture

Let a learner record themselves directly in the browser/app, or upload an existing recording, with a clear on-screen indicator whenever the microphone is active and explicit consent before any recording leaves the device for analysis. Ask whether the clip is solo or accompanied when that affects how it should be analyzed.

## 38 — Recording analysis and feedback

Analyze only what can be measured with reasonable reliability from a real recording: pitch contour, approximate swara alignment to the detected or manually corrected Sa, note onset/duration, pauses, and rough rhythmic placement relative to a stated taal/tempo. Show confidence, and say plainly when background instruments, noise, or an uncertain tonic make a measurement unreliable rather than presenting a shaky guess with false confidence.
Let the learner correct any detected note or beat, and keep those corrections as part of their own saved analysis rather than discarding them on the next pass.

## 39 — Reference-versus-take comparison

Let a learner line up their own recorded attempt against a reference phrase (their own earlier take, a teacher-provided reference, or a built-in example) on one aligned timeline, with concise, specific observations about where pitch or timing diverged. Never produce a single "score" that implies more precision or authority than the underlying measurement actually supports.

## 40 — Karaoke-style riyaz recorder

Provide a practice mode that plays a chosen tanpura drone and/or taal accompaniment while the learner sings along and records themselves, then immediately offers playback with the pitch contour overlaid on the notation they were following, so they can see where they drifted without waiting for a separate analysis step.

## 41 — Performance preparation workspace

Offer a simple repertoire checklist (which bandishes/ragas a learner is preparing), tempo targets, phrase-specific notes, a place to store multiple recorded takes of the same piece over time without automatically ranking them good or bad, and a rehearsal mode with a chosen drone/accompaniment, count-in, and section looping.

## 42 — Post-session reflection

After a practice or rehearsal session, offer short, optional reflection prompts — what felt stable, what needs attention, what to revisit next time — kept private by default. This is a reflective aid for the learner's own judgment, not an automated verdict on their playing.

## 43 — AI Guru: role, voice, and honesty (the flagship feature, scoped honestly)

Build a text-first AI mentor that can explain swara, raga, taal, laya, vocal technique, composition, and listening at a depth the learner chooses, ask useful follow-up questions, and reference the learner's own stated goals and recent practice when memory is enabled. It should feel patient and genuinely useful in conversation.
It must always be transparent that it is an AI assistant, not a real human guru, must never claim personal musical experience, must never fabricate a source, recording, or quote, and must clearly separate settled fact from tradition-specific interpretation. This is realistically buildable today with a capable language model plus the app's own raga/taal/lesson data as grounding — say so plainly, and don't oversell it as more than that.

## 44 — AI Guru: what "listens like a real guru" can and can't mean today

Be explicit with the learner about this distinction, because it is the single most important honesty boundary in the whole platform: the Guru CAN listen to a recording through real audio analysis and discuss measured, confidence-labeled observations (pitch drift, timing relative to a beat, rough phrase alignment) — this is buildable now, using the same pipeline as Chapters 38–39. The Guru CANNOT genuinely hear the way an experienced human ear does: it cannot reliably judge tone quality, emotional expression, subtle intonation nuance, or gharana-specific stylistic correctness from audio, and must never claim to. Where the measurable analysis runs out, the Guru should say so and fall back to general, non-audio-specific guidance rather than inventing a judgment it has no basis for.
Never let marketing language or UI copy claim the Guru "listens like a real guru" in an unqualified way — state the real capability and the real limit side by side, every time audio is involved.

## 45 — AI Guru: memory and personalization

Let a learner opt into the Guru remembering their goals, preferred terminology, practice history, and past corrections, with full visibility into what's stored, and simple controls to edit, export, or delete it at any time. Memory must be off by default for anything derived from uploaded audio.
Use this memory to make follow-up conversations feel continuous — the Guru referencing "the Yaman phrase you were working on last week" — without ever implying it remembers something it was not actually given.

## 46 — AI Guru: voice interaction (optional, clearly scoped)

Where the platform supports it, offer optional spoken interaction with the Guru, with an unmistakable microphone-active indicator and a one-tap stop control at all times, and text chat always available as the default, unconditional fallback. Voice is a convenience layer on top of the same text-based Guru, not a separate, less-governed assistant.

## 47 — AI Guru tool access and guardrails

Let the Guru call the app's own tools on the learner's behalf when it genuinely helps (building a custom taal from a description, pulling up a raga's pakad, opening a saved phrase) rather than just describing what to do in prose. Every tool call the Guru makes should be visible to the learner as an action, not a hidden side effect.
The Guru must never offer medical diagnosis, never guarantee mastery or exam/audition success, and never pressure a learner into more practice than they asked for. It stays a guide; the learner stays in control of their own goals and schedule.

## 48 — Personalized daily riyaz planner

Generate a daily practice plan from the learner's goals, available time, recent practice, and self-reported comfort — a short warm-up, a technical focus, raga/taal practice, a little listening, and optionally a reflection prompt — with a plain-language reason for each item and full ability to skip, shorten, reorder, or swap any piece.
Offer rest days and lighter sessions without penalty, and let a learner build and save their own manual plan with no AI involved at all, for anyone who simply doesn't want an automated planner.

## 49 — Weekly practice review

Summarize a learner's week — what was practiced, what they marked comfortable versus challenging, and any patterns worth noticing (e.g. consistently skipping taal practice) — as a short, encouraging, specific reflection, never a score or a grade, and let the learner use it to adjust next week's plan or ignore it entirely.

## 50 — Courses and structured lessons

Build modular lessons with a clear objective, a concise explanation, notation and audio examples, a short practice task, and a self-check, each able to launch the relevant tool pre-configured and then return the learner to the lesson without losing their place. Support both a guided course order and completely free browsing — never force one fixed path.
Track provenance for every lesson's factual claims and keep interpretive teaching advice clearly separate from settled fact; never invent a quote, date, or lineage detail to fill a gap.

## 51 — Reference library and learning paths

Maintain a browsable reference section (raga profiles, taal profiles, glossary, short histories of forms like khayal/thumri/tappa/dhrupad) independent of the structured courses, so a curious learner or a working musician looking something up quickly doesn't have to enter a course to find it.

## 52 — Learner library, saving, and versioning

Let a learner save phrases, compositions, recordings, notes, and lesson bookmarks, with naming, tags, search, and basic version history so an earlier draft of a composition isn't lost when they keep editing. Make every save's success or failure visible — never let work silently disappear on navigation.
Give the learner full export and deletion rights over everything they've created, and make ownership of shared or teacher-assigned work unambiguous.

## 53 — Teacher and classroom tools

Offer optional tools for a teacher to assign exercises, share a lesson plan, review a student's submitted practice (with explicit permission, not automatic access to everything a student practices), and leave feedback — entirely optional for an independent learner who has no teacher on the platform.
Keep any AI-assisted feedback organization clearly separate from the teacher's own words, and never let the app imply a teacher reviewed something they did not actually look at.

## 54 — Community and sharing (strictly opt-in)

If a community layer is built at all (sharing a composition, a practice milestone, or a question with other learners), make every piece of it opt-in, give the learner full control over what's visible and to whom, and apply ordinary content-moderation care to anything public. This is explicitly optional scope, not required for the core learning product to be complete.

## 55 — Multi-user roles and permissions

Where teacher/student or any shared-account features exist, use explicit, visible permissions rather than implicit access: a student should always be able to see exactly what a teacher (or anyone else) can view about them, and a private practice session should never become visible to anyone without a deliberate share action.

## 56 — Privacy, data handling, and consent

State plainly where audio is processed (locally in the browser where feasible, or sent to a specific service) and get explicit, specific consent before any recording leaves the device for cloud analysis or is sent to an AI provider. Never use a learner's private recordings to train any model unless they separately and explicitly opt into exactly that.
Keep one user's recordings, notes, and compositions fully isolated from every other user's by default, minimize what personal data is collected at all, and give the learner working export, deletion, and retention controls over their own data and AI memory.

## 57 — Security basics

Use secure transport everywhere, least-privilege access to stored data, careful validation of every uploaded file, and no secrets of any kind in client-side code. Treat an uploaded audio file as untrusted input until it's been validated, the same as any other user upload.

## 58 — Accessibility

Support full keyboard navigation, screen-reader labels, visible focus states, sufficient color contrast, scalable text, and a reduced-motion mode across every tool — not just the marketing pages. Never use color as the only signal for something important (sam vs. an ordinary beat, correct vs. incorrect, recording-active vs. idle).
Test with keyboard-only use and at least one screen reader before calling any new tool done.

## 59 — Localization and script support

Plan for English and Hindi interfaces from the start, with an extensible structure for adding more languages later, and support both Devanagari and Roman notation display without forcing one convention on every user. Keep terminology consistent across the whole app rather than letting different tools invent their own names for the same concept.

## 60 — Cultural accuracy and representation

Represent Hindustani classical music carefully: acknowledge meaningful variation between gharanas and teaching lineages instead of presenting one school's convention as the single correct version, and keep the architecture open to eventually supporting other traditions (Carnatic, folk, etc.) without implying today's content already covers them — this platform's current scope is Hindustani only, and the UI should say so rather than imply broader coverage it doesn't have.

## 61 — Content integrity and source provenance

Record a source and review status for every raga profile, taal profile, lesson, and reference entry. Never fabricate a recording, a quote, a composer attribution, a gharana lineage claim, a historical date, or a citation — if confidence in a detail is low, mark it clearly as uncertain or leave it out entirely rather than filling the gap with something invented. Keep a simple correction workflow so an error can be flagged and fixed without silently erasing the record of what was there before.

## 62 — Visual and interaction design

Match the existing website's visual language (typography, spacing, color, component patterns) rather than imposing a new design system unasked. Keep the actual musical tools — the editor, the timeline, the instrument controls — visually central, and use animation only where it actually helps understanding, never as decoration that competes with the content.

## 63 — Technical architecture

Keep the shared music model, the notation parser, the taal engine, the audio scheduler, and the AI integration as separate, independently testable modules, with typed interfaces between them wherever the stack supports it. Make the AI provider swappable behind one interface rather than hard-wired throughout the codebase, and put any experimental or service-dependent feature behind a feature flag so it can be turned off cleanly if the dependency isn't ready.

## 64 — Offline behavior and performance

Make the core practice tools (tanpura, metronome, phrase editor, taal library) usable with no network connection once loaded, since a learner should be able to practice anywhere. Keep audio scheduling glitch-free on modest hardware, and load each tool's assets lazily so the whole platform doesn't need to download up front just to open the metronome.

## 65 — Testing and acceptance

Write deterministic unit tests for notation parsing, octave/pitch math, taal metadata, and rhythm-distribution logic, including malformed input and boundary cases. Add integration tests for synchronized playback (pause/resume/loop/tempo-change) and end-to-end tests for the main learner journeys (build a phrase, hear it in taal, save it, reopen it). A visible button is not proof a feature works — report what's actually been tested, what's partial, and what's still blocked on a missing asset or service, honestly, every time.

## 66 — Phased delivery and final handoff

Phase 0: audit the existing site, produce the overlap/decision table from Chapter 2, and list every missing asset or service dependency. Phase 1: shared music model, notation parser, taal data, rhythm engine. Phase 2: Riyaz Studio with tanpura/harmonium/tabla and synchronized playback. Phase 3: raga library, ear training, lessons. Phase 4: composition tools, recording analysis, and the AI Guru with its honesty boundaries from Chapter 44 built in from day one, not patched on afterward. Phase 5: daily planner, accessibility and localization polish, and end-to-end reliability.
Final acceptance looks like this: a learner can type a phrase, pick a taal and tempo, see it correctly placed on the cycle, hear it with real harmonium and tabla, save it, reopen it days later exactly as left, ask the Guru a real question about it and get an honest, specific answer, and do all of this without anything that worked on the existing site before this project started having broken along the way.

---

END OF MASTER PROMPT — Use this document as the brief for a coding agent. Have it begin with Chapter 2's repository audit and overlap table, wait for explicit answers on anything that touches existing tools or data, and then proceed phase by phase.
