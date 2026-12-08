import hashlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("patch_build", Path(__file__).resolve().parents[2] / "mod/build.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)
PAYLOAD = b"verified dependency"
DIGEST = hashlib.sha256(PAYLOAD).hexdigest()
URL = "https://maven.minecraftforge.net/example.jar"


class DownloadTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "dependency.jar"
        self.network = patch.object(build.urllib.request, "urlopen").start()
        self.sleep = patch.object(build.time, "sleep").start()
        self.addCleanup(patch.stopall)

    def fetch(self, url=URL):
        build.fetch_dependency(self.path, url, DIGEST)

    def test_verified_cache_needs_no_network(self):
        self.path.write_bytes(PAYLOAD)
        self.fetch()
        self.network.assert_not_called()

    def test_read_timeout_retries(self):
        failed = unittest.mock.MagicMock()
        failed.__enter__.return_value.read.side_effect = TimeoutError("read timed out")
        self.network.side_effect = [failed, io.BytesIO(PAYLOAD)]
        self.fetch()
        self.assertEqual(self.path.read_bytes(), PAYLOAD)
        self.assertEqual(self.network.call_count, 2)
        self.sleep.assert_called_once_with(2)

    def test_checksum_failure_is_not_cached(self):
        self.path.write_bytes(b"old corrupt cache")
        self.network.side_effect = [io.BytesIO(b"incomplete"), io.BytesIO(PAYLOAD)]
        self.fetch()
        self.assertEqual(self.path.read_bytes(), PAYLOAD)
        self.assertFalse(self.path.with_suffix(".jar.part").exists())

    def test_interrupted_response_retries(self):
        failed = unittest.mock.MagicMock()
        failed.__enter__.return_value.read.side_effect = build.http.client.IncompleteRead(b"partial", 10)
        self.network.side_effect = [failed, io.BytesIO(PAYLOAD)]
        self.fetch()
        self.assertEqual(self.path.read_bytes(), PAYLOAD)
        self.assertEqual(self.network.call_count, 2)

    def test_exhausted_retry_cleans_partial(self):
        self.network.side_effect = lambda *args, **kwargs: io.BytesIO(b"corrupt")
        with self.assertRaisesRegex(RuntimeError, "Cannot download"):
            self.fetch()
        self.assertEqual(self.network.call_count, 3)
        self.assertEqual(list(self.path.parent.iterdir()), [])

    def test_maven_fallback_is_verified(self):
        self.network.side_effect = [TimeoutError()] * 3 + [io.BytesIO(PAYLOAD)]
        self.fetch("https://repo.maven.apache.org/maven2/example.jar")
        self.assertEqual(self.path.read_bytes(), PAYLOAD)
        self.assertEqual(self.network.call_args.args[0].full_url, URL)


if __name__ == "__main__":
    unittest.main()
