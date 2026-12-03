import pytest

from app.database import repository


@pytest.fixture(autouse=True)
def isolated_repository(tmp_path, monkeypatch):
    monkeypatch.setattr(repository, "_jobs", {})
    monkeypatch.setattr(repository, "RESULTS_DIR", tmp_path)
    yield


class TestCreateJob:
    def test_creates_a_job_with_pending_defaults(self):
        job = repository.create_job("job-1", "song.wav", "/tmp/song.wav")
        assert job.job_id == "job-1"
        assert job.filename == "song.wav"
        assert job.status == "pending"
        assert job.stage == "queued"
        assert job.progress == 0.0
        assert job.separation_status == "not_requested"

    def test_assigns_the_given_user_id(self):
        job = repository.create_job("job-1", "song.wav", "/tmp/song.wav", user_id=42)
        assert job.user_id == 42


class TestGetJob:
    def test_returns_none_for_an_unknown_job(self):
        assert repository.get_job("missing") is None

    def test_returns_an_in_memory_job(self):
        repository.create_job("job-1", "song.wav", "/tmp/song.wav")
        job = repository.get_job("job-1")
        assert job is not None
        assert job.job_id == "job-1"

    def test_loads_a_completed_job_from_disk_after_it_drops_out_of_memory(self, tmp_path):
        repository.create_job("job-1", "song.wav", "/tmp/song.wav")
        repository.update_job("job-1", status="completed", result={"ok": True})
        # simulate a restart: in-memory dict cleared, only the JSON mirror remains
        repository._jobs.clear()
        job = repository.get_job("job-1")
        assert job is not None
        assert job.status == "completed"
        assert job.result == {"ok": True}


class TestUpdateJob:
    def test_sets_the_given_fields(self):
        repository.create_job("job-1", "song.wav", "/tmp/song.wav")
        repository.update_job("job-1", stage="tracking_pitch", progress=0.5)
        job = repository.get_job("job-1")
        assert job.stage == "tracking_pitch"
        assert job.progress == 0.5

    def test_bumps_updated_at(self):
        job = repository.create_job("job-1", "song.wav", "/tmp/song.wav")
        original_updated_at = job.updated_at
        repository.update_job("job-1", progress=0.1)
        assert repository.get_job("job-1").updated_at >= original_updated_at

    def test_is_a_no_op_for_an_unknown_job(self):
        # must not raise
        repository.update_job("missing", progress=0.5)

    def test_only_persists_to_disk_on_completed_or_failed(self, tmp_path):
        repository.create_job("job-1", "song.wav", "/tmp/song.wav")
        repository.update_job("job-1", progress=0.5)
        assert not (tmp_path / "job-1.json").exists()
        repository.update_job("job-1", status="completed")
        assert (tmp_path / "job-1.json").exists()


class TestListRecentJobs:
    def test_returns_jobs_most_recently_created_first(self):
        older = repository.create_job("job-1", "a.wav", "/tmp/a.wav")
        newer = repository.create_job("job-2", "b.wav", "/tmp/b.wav")
        # force a deterministic ordering regardless of clock resolution
        older.created_at = newer.created_at - 1.0
        jobs = repository.list_recent_jobs()
        assert [j.job_id for j in jobs] == ["job-2", "job-1"]

    def test_respects_the_limit(self):
        for i in range(5):
            repository.create_job(f"job-{i}", "a.wav", "/tmp/a.wav")
        jobs = repository.list_recent_jobs(limit=2)
        assert len(jobs) == 2


class TestListJobsForUser:
    def test_returns_only_jobs_owned_by_that_user(self):
        repository.create_job("job-1", "a.wav", "/tmp/a.wav", user_id=1)
        repository.create_job("job-2", "b.wav", "/tmp/b.wav", user_id=2)
        jobs = repository.list_jobs_for_user(1)
        assert [j.job_id for j in jobs] == ["job-1"]

    def test_includes_jobs_persisted_to_disk_but_no_longer_in_memory(self):
        repository.create_job("job-1", "a.wav", "/tmp/a.wav", user_id=1)
        repository.update_job("job-1", status="completed")
        repository._jobs.clear()
        jobs = repository.list_jobs_for_user(1)
        assert [j.job_id for j in jobs] == ["job-1"]

    def test_returns_an_empty_list_when_the_user_owns_nothing(self):
        repository.create_job("job-1", "a.wav", "/tmp/a.wav", user_id=1)
        assert repository.list_jobs_for_user(999) == []


class TestDeleteJob:
    def test_removes_the_in_memory_job(self):
        repository.create_job("job-1", "a.wav", "/tmp/a.wav")
        repository.delete_job("job-1")
        assert repository.get_job("job-1") is None

    def test_removes_the_persisted_json_file(self, tmp_path):
        repository.create_job("job-1", "a.wav", "/tmp/a.wav")
        repository.update_job("job-1", status="completed")
        assert (tmp_path / "job-1.json").exists()
        repository.delete_job("job-1")
        assert not (tmp_path / "job-1.json").exists()

    def test_is_a_no_op_for_a_job_that_does_not_exist(self):
        # must not raise
        repository.delete_job("missing")
