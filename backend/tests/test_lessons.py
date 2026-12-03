from app.analysis.lessons import LESSONS, get_lesson, list_lessons


class TestListLessons:
    def test_returns_every_lesson_with_only_the_summary_fields(self):
        summaries = list_lessons()
        assert len(summaries) == len(LESSONS)
        for summary in summaries:
            assert set(summary.keys()) == {"id", "title", "objective", "raga_name"}


class TestGetLesson:
    def test_returns_full_lesson_data_for_a_known_id(self):
        first_id = LESSONS[0].id
        lesson = get_lesson(first_id)
        assert lesson is not None
        assert lesson["id"] == first_id
        assert "facts" in lesson
        assert "self_check" in lesson
        assert "practice_task" in lesson

    def test_returns_none_for_an_unknown_id(self):
        assert get_lesson("not-a-real-lesson-id") is None


class TestLessonContentIntegrity:
    """Regression protection against a lesson-authoring mistake, e.g. a
    self-check correct_index that doesn't point at a real option, or a
    duplicated id silently shadowing another lesson."""

    def test_every_lesson_id_is_unique(self):
        ids = [l.id for l in LESSONS]
        assert len(ids) == len(set(ids))

    def test_every_self_check_correct_index_points_at_a_real_option(self):
        for lesson in LESSONS:
            check = lesson.self_check
            assert 0 <= check.correct_index < len(check.options)

    def test_every_lesson_has_at_least_one_supporting_fact(self):
        for lesson in LESSONS:
            assert len(lesson.facts) > 0

    def test_every_fact_has_non_empty_claim_and_provenance(self):
        for lesson in LESSONS:
            for fact in lesson.facts:
                assert fact.claim.strip()
                assert fact.provenance.strip()

    def test_every_practice_task_targets_a_valid_view(self):
        for lesson in LESSONS:
            assert lesson.practice_task.target_view in ("guru", "riyaz")

    def test_self_check_options_have_no_exact_duplicates(self):
        for lesson in LESSONS:
            options = lesson.self_check.options
            assert len(options) == len(set(options))
