"""Ch.50: a small, curated set of modular lessons.

This is hand-written, static content (not LLM-generated) precisely because
the spec requires tracking provenance for every factual claim and never
inventing a quote, date, or lineage detail - a curated list makes that
trivial to get right and auditable; an LLM would make it unreliable. Every
factual claim below is tagged with where it comes from (this app's own
raga/taal database, or a specific knowledge-base article), and is kept
clearly separate from `teaching_note`, which is interpretive/pedagogical
advice, not a verified fact.
"""

from dataclasses import asdict, dataclass


@dataclass
class Fact:
    claim: str
    provenance: str  # e.g. "This app's raga database" or "knowledge base: raga_theory.md, 'Thaat'"


@dataclass
class SelfCheck:
    question: str
    options: list[str]
    correct_index: int
    explanation: str


@dataclass
class PracticeTask:
    label: str
    instructions: str
    # Where "launch the relevant tool" sends the learner, and what to
    # pre-configure once there - interpreted by the frontend.
    target_view: str  # "guru" | "riyaz"
    guru_prompt: str | None = None


@dataclass
class Lesson:
    id: str
    title: str
    objective: str
    explanation: str
    facts: list[Fact]
    teaching_note: str  # explicitly interpretive, kept apart from `facts`
    raga_name: str | None
    phrase_type: str | None
    practice_task: PracticeTask
    self_check: SelfCheck


LESSONS: list[Lesson] = [
    Lesson(
        id="thaat-and-raga",
        title="What is a thaat, and how is it different from a raga?",
        objective="Tell apart a thaat (a parent scale classification) from a raga (a living melodic entity) before learning any specific raga.",
        explanation=(
            "A thaat is a theoretical grouping of ragas that share the same seven swars (it's a classification "
            "tool, invented to organize ragas for teaching - nobody performs a thaat itself). A raga is built "
            "from a thaat's notes but adds everything that actually makes it a raga: its aroh (ascent), avroh "
            "(descent), pakad (a short signature phrase that identifies it instantly), vadi/samvadi (the most "
            "and second-most emphasized notes), and the order and manner notes are actually used. Two ragas can "
            "share a thaat and sound completely different."
        ),
        facts=[
            Fact("A thaat groups ragas by shared swars; it is a classification system, not something performed.", "knowledge base: raga_theory.md, 'Thaat (parent scale)'"),
            Fact("A raga is defined by its aroh, avroh, and pakad, not just its note set.", "knowledge base: raga_theory.md, 'Aroh, avroh, pakad'"),
            Fact("Raga Yaman belongs to the Kalyan thaat.", "This app's raga database"),
        ],
        teaching_note=(
            "Many teachers introduce thaat before raga because counting seven notes is simpler than internalizing "
            "a raga's movement and mood - but treat this as a teaching convenience, not evidence that thaat comes "
            "first in the music itself."
        ),
        raga_name="Yaman",
        phrase_type="pakad",
        practice_task=PracticeTask(
            label="Hear and practice Yaman's pakad with the Guru",
            instructions="Ask the Guru to teach you Yaman's pakad, then play it back and try singing/playing it.",
            target_view="guru",
            guru_prompt="Teach me raga Yaman's pakad",
        ),
        self_check=SelfCheck(
            question="Which thaat does raga Yaman belong to?",
            options=["Kalyan", "Bilawal", "Kafi", "Bhairav"],
            correct_index=0,
            explanation="Yaman is a Kalyan-thaat raga - the thaat with a tivra (sharp) Ma and all other shuddha swars.",
        ),
    ),
    Lesson(
        id="vadi-samvadi",
        title="Vadi and samvadi: a raga's center of gravity",
        objective="Understand what vadi and samvadi mean, and why they matter more than just 'which notes are allowed'.",
        explanation=(
            "The vadi is a raga's most important, most emphasized note - the one phrases keep returning to and "
            "resting on. The samvadi is the second-most important, usually a fourth or fifth away from the vadi. "
            "Knowing a raga's vadi/samvadi helps explain why two ragas with very similar note sets still feel "
            "different: they're pulling toward different centers."
        ),
        facts=[
            Fact("Vadi is a raga's most emphasized note; samvadi is the second-most emphasized.", "knowledge base: raga_theory.md, 'Vadi and samvadi'"),
            Fact("In raga Yaman, the vadi is Ga and the samvadi is Ni.", "This app's raga database"),
        ],
        teaching_note=(
            "Vadi/samvadi theory is useful for understanding a raga, but don't over-apply it while actually "
            "performing - in practice, a raga's feel comes from far more than two emphasized notes, and fixating "
            "on them note-by-note can make a phrase sound mechanical."
        ),
        raga_name="Yaman",
        phrase_type="aroh",
        practice_task=PracticeTask(
            label="Practice Yaman's aroh, listening for where it lingers",
            instructions="Ask the Guru for Yaman's aroh and notice which note phrases seem to rest on.",
            target_view="guru",
            guru_prompt="Give me Yaman's aroh to practice, and remind me of its vadi and samvadi",
        ),
        self_check=SelfCheck(
            question="What is the vadi of raga Yaman?",
            options=["Sa", "Ga", "Pa", "Ni"],
            correct_index=1,
            explanation="Ga is Yaman's vadi - its most emphasized, 'center of gravity' note.",
        ),
    ),
    Lesson(
        id="taal-fundamentals",
        title="Matra, vibhag, sam, and khali: reading a taal",
        objective="Be able to read any taal's structure - how many beats, how they're grouped, and where the strong/empty beats fall.",
        explanation=(
            "A taal is a repeating rhythmic cycle (avartan) made of a fixed number of beats (matras), grouped "
            "into sections (vibhags). The sam is beat one - the strongest, most resolved beat, where a phrase "
            "or composition typically lands. The khali ('empty') is a specific beat marked by a wave of the hand "
            "instead of a clap, usually the least emphasized point in the cycle, often used for contrast right "
            "before building back toward the sam."
        ),
        facts=[
            Fact("A taal's beats (matras) are grouped into vibhags; sam is beat one, khali is a specifically marked low point in the cycle.", "knowledge base: taal_theory.md, 'Matra, vibhag, sam, khali'"),
            Fact("Teentaal has 16 matras, in four vibhags of 4, with khali on beat 9.", "This app's taal database"),
        ],
        teaching_note=(
            "Counting matras on your fingers is a fine starting habit, but the real goal is to feel the cycle, "
            "especially the pull toward sam - counting is scaffolding, not the end skill."
        ),
        raga_name=None,
        phrase_type=None,
        practice_task=PracticeTask(
            label="Practice feeling Teentaal's cycle with the metronome",
            instructions="Open Riyaz Tools and use the Taal Metronome on Teentaal, clapping on sam and waving on khali (beat 9).",
            target_view="riyaz",
            guru_prompt=None,
        ),
        self_check=SelfCheck(
            question="How many matras does Teentaal have, and where is its khali?",
            options=["12 matras, khali on beat 7", "16 matras, khali on beat 9", "10 matras, khali on beat 6", "16 matras, khali on beat 1"],
            correct_index=1,
            explanation="Teentaal has 16 matras in four vibhags of four, with khali on beat 9 (the start of the third vibhag).",
        ),
    ),
    Lesson(
        id="taan-vs-meend-vs-gamak",
        title="Taan, meend, and gamak: telling ornaments apart",
        objective="Stop confusing the most commonly mixed-up terms in Hindustani ornamentation.",
        explanation=(
            "Gamak is the umbrella term for ornamentation in general. Under it: meend is a smooth glide "
            "connecting two notes, passing through the pitches between them, used for expressiveness, not speed. "
            "A taan is the opposite in spirit - a fast, rhythmic melodic run through the raga's notes, typically "
            "in a performance's faster (drut) section, built for virtuosity and energy rather than smoothness. "
            "Alankar/palta are structured practice patterns for building the technique taans need, not a "
            "performance device themselves."
        ),
        facts=[
            Fact("Gamak is the umbrella term for ornamentation; meend is a smooth glide between notes; taan is a fast melodic run; alankar/palta are practice patterns.", "knowledge base: performance_structure.md, 'Taan, and how it differs from meend, alankar/palta, and gamak'"),
        ],
        teaching_note=(
            "It's tempting to treat these as a difficulty ladder (meend easy, taan hard) - better to think of them "
            "as different tools for different moments: a meend serves a slow, expressive line; a taan serves a "
            "fast, energetic one. Neither is a 'more advanced version' of the other."
        ),
        raga_name="Yaman",
        phrase_type="taan",
        practice_task=PracticeTask(
            label="Try a Yaman taan with the Guru",
            instructions="Ask the Guru for a Yaman taan and compare how it feels against the slower pakad from an earlier lesson.",
            target_view="guru",
            guru_prompt="Give me a taan to practice in Yaman",
        ),
        self_check=SelfCheck(
            question="Which of these is a smooth glide connecting two notes, used for expressiveness rather than speed?",
            options=["Taan", "Meend", "Alankar", "Sam"],
            correct_index=1,
            explanation="Meend is the smooth glide. Taan is the fast run; alankar is a practice pattern; sam is a taal concept, unrelated to ornamentation.",
        ),
    ),
    Lesson(
        id="shruti-and-this-apps-tuner",
        title="Shruti, swar, and what this app's tuner actually measures",
        objective="Understand the gap between the fine-grained pitch nuance (shruti) musicians use and the simpler cents-deviation number this app's tuner shows.",
        explanation=(
            "Shruti refers to the fine gradations of pitch within and around a swar that real performers use "
            "expressively - the same 'Ga' can be intoned slightly differently depending on raga and context, and "
            "this subtlety is a real, trained skill. This app's tuner is much blunter: it measures cents "
            "deviation from the nearest tempered swar position, which is useful for basic intonation practice "
            "but is not a shruti analyzer and can't tell you whether an intentional, expressive micro-deviation "
            "is 'correct' for a given raga - it will just flag it as being off-center."
        ),
        facts=[
            Fact("Shruti describes fine, musically meaningful pitch gradations beyond the 12 tempered swars.", "knowledge base: shruti.md, 'Shruti vs. swar vs. this app's \"cents deviation\"'"),
            Fact("This app's cents-deviation measurement is distance from the nearest tempered swar, not a shruti/style judgment.", "knowledge base: shruti.md, 'Shruti vs. swar vs. this app's \"cents deviation\"'"),
        ],
        teaching_note=(
            "Don't chase a perfect 0-cents reading as the goal once your basic intonation is solid - some of the "
            "most expressive moments in real performance are intentional departures from the tempered center that "
            "this app's tuner has no way to tell apart from a mistake."
        ),
        raga_name=None,
        phrase_type=None,
        practice_task=PracticeTask(
            label="Try the tuner, then listen critically to its limits",
            instructions="Open Riyaz Tools and use the Tuner on a sustained note, watching the cents-deviation reading - then sing a note with an intentional, expressive slide and see how the tuner reacts to it.",
            target_view="riyaz",
            guru_prompt=None,
        ),
        self_check=SelfCheck(
            question="What does this app's tuner's 'cents deviation' number actually measure?",
            options=[
                "Whether a note's intonation is tasteful for the raga",
                "Distance in pitch from the nearest tempered swar position",
                "How much shruti nuance was used",
                "Volume (loudness) of the note",
            ],
            correct_index=1,
            explanation="It's just a pitch-distance measurement from the nearest tempered swar - it has no way to judge taste, raga-appropriateness, or shruti nuance.",
        ),
    ),
]

_BY_ID = {l.id: l for l in LESSONS}


def list_lessons() -> list[dict]:
    return [
        {"id": l.id, "title": l.title, "objective": l.objective, "raga_name": l.raga_name}
        for l in LESSONS
    ]


def get_lesson(lesson_id: str) -> dict | None:
    lesson = _BY_ID.get(lesson_id)
    if not lesson:
        return None
    data = asdict(lesson)
    return data
