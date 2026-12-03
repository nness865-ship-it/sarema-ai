import app.database.repository as repository
from app.analysis.separation_task import run_separation
from app.audio.source_separation import SeparationUnavailable


class TestRunSeparation:
    def _make_job(self, monkeypatch, tmp_path):
        monkeypatch.setattr(repository, "_jobs", {})
        monkeypatch.setattr(repository, "RESULTS_DIR", tmp_path)
        job_id = "job-1"
        repository.create_job(job_id, "song.wav", "/tmp/song.wav")
        return job_id

    def test_marks_the_job_processing_before_separating(self, monkeypatch, tmp_path):
        job_id = self._make_job(monkeypatch, tmp_path)
        seen_status = []

        def fake_separate(jid, path):
            seen_status.append(repository.get_job(job_id).separation_status)
            return {"vocals_path": "v.wav", "accompaniment_path": "a.wav"}

        monkeypatch.setattr("app.analysis.separation_task.separate_vocals", fake_separate)
        run_separation(job_id, "/tmp/song.wav")
        assert seen_status == ["processing"]

    def test_records_the_resulting_stem_paths_on_success(self, monkeypatch, tmp_path):
        job_id = self._make_job(monkeypatch, tmp_path)
        monkeypatch.setattr(
            "app.analysis.separation_task.separate_vocals",
            lambda jid, path: {"vocals_path": "v.wav", "accompaniment_path": "a.wav"},
        )
        run_separation(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.separation_status == "completed"
        assert job.vocals_path == "v.wav"
        assert job.accompaniment_path == "a.wav"
        assert job.separation_error is None

    def test_marks_the_job_failed_with_the_error_message_when_separation_is_unavailable(self, monkeypatch, tmp_path):
        job_id = self._make_job(monkeypatch, tmp_path)
        monkeypatch.setattr(
            "app.analysis.separation_task.separate_vocals",
            lambda jid, path: (_ for _ in ()).throw(SeparationUnavailable("model not installed")),
        )
        run_separation(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.separation_status == "failed"
        assert job.separation_error == "model not installed"

    def test_marks_the_job_failed_on_any_other_exception_without_crashing(self, monkeypatch, tmp_path):
        job_id = self._make_job(monkeypatch, tmp_path)
        monkeypatch.setattr(
            "app.analysis.separation_task.separate_vocals",
            lambda jid, path: (_ for _ in ()).throw(RuntimeError("boom")),
        )
        run_separation(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.separation_status == "failed"
        assert job.separation_error == "boom"

    def test_does_nothing_destructive_when_the_job_does_not_exist(self, monkeypatch, tmp_path):
        monkeypatch.setattr(repository, "_jobs", {})
        monkeypatch.setattr(repository, "RESULTS_DIR", tmp_path)
        monkeypatch.setattr(
            "app.analysis.separation_task.separate_vocals",
            lambda jid, path: {"vocals_path": "v.wav", "accompaniment_path": "a.wav"},
        )
        # should not raise even though "missing-job" was never created
        run_separation("missing-job", "/tmp/song.wav")
        assert repository.get_job("missing-job") is None
