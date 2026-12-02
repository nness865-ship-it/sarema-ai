"""Structured knowledge base for a first set of 16 Hindustani ragas.

These are standard textbook forms (Bhatkhande-system pedagogy) used as a
reference for rule-based matching in raga_identification.py. Real
performances vary by gharana/artist, and this is explicitly NOT a trained
classifier — see raga_identification.py for how it's used and disclosed.

Swar short codes match app.analysis.music_theory.SWAR_DEFS:
Sa, Re_komal, Re, Ga_komal, Ga, Ma, Ma_tivra, Pa, Dha_komal, Dha, Ni_komal, Ni
"""

from dataclasses import dataclass, field


@dataclass
class RagaDef:
    name: str
    thaat: str
    aroh: list[str]
    avroh: list[str]
    vadi: str
    samvadi: str
    jati: str
    varjit: list[str] = field(default_factory=list)
    pakad: list[str] = field(default_factory=list)
    notes: str = ""
    # Ch.25: traditional time-of-day association (Bhatkhande's samay theory),
    # one of morning/late_morning/afternoon/dusk/evening/night/late_night,
    # or "" where no single slot is standard enough to state plainly (e.g. a
    # raga with flexible/no fixed samay, or one whose convention is a
    # performance-order role rather than a clock time). Teaching tradition,
    # never a rule — see app/api/raga.py and the frontend's disclosure text.
    time_of_day: str = ""
    # Traditional season association, only set where one is actually
    # well-established (most of these 16 have none).
    season: str = ""


RAGAS: list[RagaDef] = [
    RagaDef(
        name="Yaman", thaat="Kalyan",
        aroh=["Ni", "Re", "Ga", "Ma_tivra", "Dha", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Dha", "Ma_tivra", "Ga", "Re", "Sa"],
        vadi="Ga", samvadi="Ni", jati="Sampurna-Sampurna", varjit=[],
        pakad=["Ni", "Re", "Ga", "Re", "Sa", "Ni", "Dha", "Sa"],
        notes="All shuddha swars except tivra Ma; serene, evening raga.",
        time_of_day="evening",
    ),
    RagaDef(
        name="Bhupali", thaat="Kalyan",
        aroh=["Sa", "Re", "Ga", "Pa", "Dha", "Sa"],
        avroh=["Sa", "Dha", "Pa", "Ga", "Re", "Sa"],
        vadi="Ga", samvadi="Dha", jati="Audav-Audav", varjit=["Ma", "Ni"],
        pakad=["Ga", "Re", "Sa", "Dha", "Pa", "Ga", "Re", "Sa"],
        notes="Pentatonic, no Ma or Ni; calm evening raga.",
        time_of_day="evening",
    ),
    RagaDef(
        name="Bilawal", thaat="Bilawal",
        aroh=["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Dha", "Pa", "Ma", "Ga", "Re", "Sa"],
        vadi="Dha", samvadi="Ga", jati="Sampurna-Sampurna", varjit=[],
        pakad=["Ga", "Pa", "Dha", "Ni", "Sa"],
        notes="All shuddha swars, equivalent to the Western major scale.",
        time_of_day="morning",
    ),
    RagaDef(
        name="Kafi", thaat="Kafi",
        aroh=["Sa", "Re", "Ga_komal", "Ma", "Pa", "Dha", "Ni_komal", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha", "Pa", "Ma", "Ga_komal", "Re", "Sa"],
        vadi="Pa", samvadi="Sa", jati="Sampurna-Sampurna", varjit=[],
        pakad=["Sa", "Re", "Ga_komal", "Ma", "Pa"],
        notes="Komal Ga and komal Ni, rest shuddha.",
        time_of_day="night",
    ),
    RagaDef(
        name="Bhairav", thaat="Bhairav",
        aroh=["Sa", "Re_komal", "Ga", "Ma", "Pa", "Dha_komal", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Dha_komal", "Pa", "Ma", "Ga", "Re_komal", "Sa"],
        vadi="Dha_komal", samvadi="Re_komal", jati="Sampurna-Sampurna", varjit=[],
        pakad=["Sa", "Re_komal", "Ga", "Ma", "Ga", "Re_komal", "Sa"],
        notes="Komal Re and komal Dha; morning raga.",
        time_of_day="morning",
    ),
    RagaDef(
        name="Bhairavi", thaat="Bhairavi",
        aroh=["Sa", "Re_komal", "Ga_komal", "Ma", "Pa", "Dha_komal", "Ni_komal", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha_komal", "Pa", "Ma", "Ga_komal", "Re_komal", "Sa"],
        vadi="Ma", samvadi="Sa", jati="Sampurna-Sampurna", varjit=[],
        pakad=["Ga_komal", "Re_komal", "Sa", "Ni_komal(lower)", "Sa"],
        notes="All komal swars except Sa and Pa; traditionally closes a concert.",
    ),
    RagaDef(
        name="Bhimpalasi", thaat="Kafi",
        aroh=["Sa", "Ga_komal", "Ma", "Pa", "Ni_komal", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha", "Pa", "Ma", "Ga_komal", "Re", "Sa"],
        vadi="Ma", samvadi="Sa", jati="Audav-Sampurna", varjit=["Re", "Dha"],
        pakad=["Ma", "Pa", "Ni_komal", "Sa"],
        notes="Re and Dha dropped in ascent; afternoon raga.",
        time_of_day="afternoon",
    ),
    RagaDef(
        name="Bageshri", thaat="Kafi",
        aroh=["Sa", "Re", "Ga_komal", "Ma", "Dha", "Ni_komal", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha", "Pa", "Ma", "Ga_komal", "Re", "Sa"],
        vadi="Ma", samvadi="Sa", jati="Audav-Sampurna", varjit=["Pa (aroh)"],
        pakad=["Ma", "Dha", "Ni_komal", "Sa"],
        notes="Pa is weak/absent ascending, used lightly descending; late-night raga.",
        time_of_day="late_night",
    ),
    RagaDef(
        name="Malkauns", thaat="Bhairavi",
        aroh=["Sa", "Ga_komal", "Ma", "Dha_komal", "Ni_komal", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha_komal", "Ma", "Ga_komal", "Sa"],
        vadi="Ma", samvadi="Sa", jati="Audav-Audav", varjit=["Re", "Pa"],
        pakad=["Ga_komal", "Ma", "Dha_komal", "Ma", "Ga_komal", "Sa"],
        notes="Pentatonic, no Re or Pa; deep, meditative late-night raga.",
        time_of_day="late_night",
    ),
    RagaDef(
        name="Darbari Kanada", thaat="Asavari",
        aroh=["Sa", "Re", "Ga_komal", "Ma", "Pa", "Dha_komal", "Ni_komal", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha_komal", "Pa", "Ma", "Ga_komal", "Re", "Sa"],
        vadi="Re", samvadi="Pa", jati="Sampurna-Sampurna", varjit=[],
        pakad=["Ga_komal", "Ma", "Re", "Sa"],
        notes="Deep andolan (oscillation) on komal Ga and komal Dha; majestic late-night raga.",
        time_of_day="late_night",
    ),
    RagaDef(
        name="Todi", thaat="Todi",
        aroh=["Sa", "Re_komal", "Ga_komal", "Ma_tivra", "Dha_komal", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Dha_komal", "Ma_tivra", "Ga_komal", "Re_komal", "Sa"],
        vadi="Dha_komal", samvadi="Ga_komal", jati="Sampurna-Sampurna", varjit=[],
        pakad=["Dha_komal", "Ni", "Re_komal", "Ga_komal", "Ma_tivra", "Dha_komal"],
        notes="Komal Re, komal Ga, tivra Ma, komal Dha, shuddha Ni; late-morning raga.",
        time_of_day="late_morning",
    ),
    RagaDef(
        name="Marwa", thaat="Marwa",
        aroh=["Sa", "Re_komal", "Ga", "Ma_tivra", "Dha", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Dha", "Ma_tivra", "Ga", "Re_komal", "Sa"],
        vadi="Dha", samvadi="Re_komal", jati="Shadav-Shadav", varjit=["Pa"],
        pakad=["Ni", "Re_komal", "Ga", "Ma_tivra", "Dha"],
        notes="Pa is varjit (omitted); komal Re and tivra Ma; dusk raga.",
        time_of_day="dusk",
    ),
    RagaDef(
        name="Khamaj", thaat="Khamaj",
        aroh=["Sa", "Ga", "Ma", "Pa", "Dha", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha", "Pa", "Ma", "Ga", "Re", "Sa"],
        vadi="Ga", samvadi="Ni_komal", jati="Audav-Sampurna", varjit=["Re (aroh)", "Ni (aroh)"],
        pakad=["Ga", "Ma", "Pa", "Ni_komal", "Dha", "Pa"],
        notes="Re and Ni dropped ascending; komal Ni used descending; light, romantic mood.",
        time_of_day="night",
    ),
    RagaDef(
        name="Desh", thaat="Khamaj",
        aroh=["Sa", "Re", "Ma", "Pa", "Ni", "Sa"],
        avroh=["Sa", "Ni_komal", "Dha", "Pa", "Ma", "Ga", "Re", "Sa"],
        vadi="Re", samvadi="Pa", jati="Audav-Sampurna", varjit=["Ga (aroh)"],
        pakad=["Re", "Ma", "Pa", "Ni", "Sa"],
        notes="Shuddha Ni ascending, komal Ni descending; monsoon/patriotic associations.",
        time_of_day="night", season="monsoon",
    ),
    RagaDef(
        name="Hamsadhwani", thaat="Bilawal",
        aroh=["Sa", "Re", "Ga", "Pa", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Pa", "Ga", "Re", "Sa"],
        vadi="Ga", samvadi="Ni", jati="Audav-Audav", varjit=["Ma", "Dha"],
        pakad=["Sa", "Re", "Ga", "Pa", "Ni", "Sa"],
        notes="Pentatonic, no Ma or Dha; bright, auspicious mood.",
    ),
    RagaDef(
        name="Puriya Kalyan", thaat="Kalyan",
        aroh=["Sa", "Re_komal", "Ga", "Ma_tivra", "Dha", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Dha", "Ma_tivra", "Ga", "Re_komal", "Sa"],
        vadi="Ga", samvadi="Ni", jati="Shadav-Shadav", varjit=["Pa"],
        pakad=["Ni", "Re_komal", "Ga", "Ma_tivra", "Ga", "Re_komal", "Sa"],
        time_of_day="dusk",
        notes="Komal Re and tivra Ma (Marwa ang) combined with shuddha Ni/Dha (Kalyan ang); "
              "Pa is varjit (omitted); dusk raga, often confused with plain Marwa or Yaman "
              "because the swar set overlaps heavily — distinguish by the dropped Pa and the "
              "characteristic Re_komal-Ga-Ma_tivra pakad.",
    ),
    RagaDef(
        name="Kedar", thaat="Kalyan",
        aroh=["Sa", "Ma", "Pa", "Dha", "Sa"],
        avroh=["Sa", "Ni", "Dha", "Pa", "Ma_tivra", "Ma", "Ga", "Re", "Sa"],
        vadi="Ma", samvadi="Sa", jati="Shadav-Sampurna", varjit=["Re (aroh)", "Ga (aroh)", "Ni (aroh)"],
        pakad=["Sa", "Ma", "Pa", "Dha", "Pa", "Ma", "Ga", "Sa"],
        notes="Uses both shuddha and tivra Ma; Re/Ga/Ni weak or absent ascending.",
        time_of_day="night",
    ),
]

RAGA_BY_NAME = {r.name: r for r in RAGAS}
