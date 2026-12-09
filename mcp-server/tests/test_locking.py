import pytest

from loom_mcp.locking import ProcessLock, WriteLockTimeout, lock_path


def test_a_second_holder_waits_then_gives_up_with_a_plain_message(tmp_path):
    path = tmp_path / "write.lock"
    with ProcessLock(path):
        with pytest.raises(WriteLockTimeout, match="Try again"):
            with ProcessLock(path, timeout=0.2):
                pass
    with ProcessLock(path, timeout=0.2):  # released on exit
        pass


def test_one_lock_file_per_api():
    assert lock_path("http://127.0.0.1:8000") == lock_path("http://127.0.0.1:8000")
    assert lock_path("http://127.0.0.1:8000") != lock_path("http://127.0.0.1:9000")
