# Roadmap

## Done (2.0.0-beta.2)
- **Home** opens the app with one thing to do now (level test, today's riyaz or your next lesson), the tanpura and your week.
- **Five places:** Home, Learn, Riyaz, Tools, Studio (+ Settings). Old screen names still resolve (`resolve()` in `app/routes.ts`).
- **Learn** is an interactive course: sung placement test, Shuruaat / Abhyaas / Sadhana paths, lessons with listen, sing (graded), quiz, ear and riyaz steps, stars, and a daily riyaz built from weak swars.
- **Riyaz:** Trainer, Routines, Progress. **Tools:** tanpura, taal & tabla, taal maker, bols, tuner, harmonium, ear training. **Studio:** analyse, phrases, taans, my library, Guru.
- Removed: Bandish Maker, Bandish Resetter, Sargam Geet tab, Daily planner (replaced by today's riyaz).

## Later: AI composer
An assistant that learns from material you give it (bandishes, recordings, phrases) and proposes new compositions in a raga and taal. Its own project, to be designed from scratch.

## Next
1. Rewrite the `src/classic` screens one by one into `src/features/*` (same behaviour, v2 components).
2. Bundle the Python engine inside the .app (PyInstaller) so it no longer needs `SaReMaPa/backend/venv`.
3. Local profiles, audio device picker, backup/restore.
4. Developer ID signing and notarisation, auto-update.
