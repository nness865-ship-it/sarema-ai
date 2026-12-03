from app.analysis.lessons import LESSONS, get_lesson, list_lessons
from app.analysis.raga_knowledge import RAGA_BY_NAME


class TestListLessons:
    def test_returns_only_the_summary_fields(self):
        summaries = list_lessons()
        assert len(summaries) == len(LESSONS)
        for summary in summaries:
            assert set(summary.keys()) == {"id", "title", "objective", "raga_name"}

    def test_preserves_lesson_order(self):
        summaries = list_lessons()
        assert [s["id"] for s in summaries] == [l.id for l in LESSONS]


class TestGetLesson:
    def test_returns_full_lesson_data_for_a_known_id(self):
        lesson = get_lesson("thaat-and-raga")
        assert lesson is not None
        assert lesson["title"]
        assert lesson["facts"]
        assert lesson["self_check"]["options"]

    def test_returns_none_for_an_unknown_id(self):
        assert get_lesson("not-a-real-lesson") is None


class TestLessonContentIntegrity:
    def test_lesson_ids_are_unique(self):
        ids = [l.id for l in LESSONS]
        assert len(ids) == len(set(ids))

    def test_every_self_check_correct_index_is_within_its_options(self):
        for lesson in LESSONS:
            check = lesson.self_check
            assert 0 <= check.correct_index < len(check.options)

    def test_every_self_check_has_at_least_two_distinct_options(self):
        for lesson in LESSONS:
            options = lesson.self_check.options
            assert len(options) >= 2
            assert len(set(options)) == len(options)

    def test_every_fact_has_non_empty_provenance(self):
        for lesson in LESSONS:
            for fact in lesson.facts:
                assert fact.claim.strip()
                assert fact.provenance.strip()

    def test_every_lessons_raga_name_resolves_in_the_real_raga_database(self):
        for lesson in LESSONS:
            if lesson.raga_name is not None:
                assert lesson.raga_name in RAGA_BY_NAME

    def test_every_practice_task_targets_a_known_view(self):
        for lesson in LESSONS:
            assert lesson.practice_task.target_view in {"guru", "riyaz"}

    def test_a_guru_targeted_practice_task_always_has_a_guru_prompt(self):
        for lesson in LESSONS:
            if lesson.practice_task.target_view == "guru":
                assert lesson.practice_task.guru_prompt is not None

    def test_a_riyaz_targeted_practice_task_has_no_guru_prompt(self):
        for lesson in LESSONS:
            if lesson.practice_task.target_view == "riyaz":
                assert lesson.practice_task.guru_prompt is None
