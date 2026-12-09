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


@pytest.mark.parametrize("other", ["http://localhost:8000", "http://[::1]:8000", "http://127.0.0.1:8000/",
                                   "http://LOCALHOST:8000"])
def test_every_spelling_of_the_same_api_shares_one_lock(other):
    """The URL is loopback-only, so the port names the API. Two clients that spell it differently must still
    take turns, or both pass the duplicate check."""
    with ProcessLock(lock_path("http://127.0.0.1:8000")):
        with pytest.raises(WriteLockTimeout):
            with ProcessLock(lock_path(other), timeout=0.2):
                pass


def test_the_default_port_is_the_scheme_port():
    assert lock_path("http://localhost") == lock_path("http://127.0.0.1:80")
    assert lock_path("https://localhost") == lock_path("https://127.0.0.1:443")
