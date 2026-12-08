import asyncio
import gc
import tempfile
import unittest
import weakref
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from src.services import config, memory, overlay, tasks
from src.services.models import ProcessRequest
from src.services.progress import progress


class Item:
    """A listed Plex object; weak-referencable so the test can see when the run lets go."""
    def __init__(self, key):
        self.type, self.title, self.ratingKey, self.year, self.labels, self.guids = 'movie', f'T{key}', key, 2000, [], []


class RunReleasesItemsTest(unittest.TestCase):
    def test_processed_items_are_not_kept_until_the_run_ends(self):
        items = [Item(key) for key in range(1, 4)]
        first = weakref.ref(items[0])
        alive_while_third = []
        # the listing hands its objects over, so only the run can keep them alive
        manager = Mock(library=SimpleNamespace(all=lambda: [items.pop(0) for _ in range(len(items))], type='movie'),
                       library_name='Movies')

        def collect(item, *args):
            if item.ratingKey == 3:
                # Mocks remember their call arguments; forget those so only the run could hold item 1
                for mock in (manager, overlay.mark_item, queue, item_row, paths):
                    mock.reset_mock(return_value=False, side_effect=False)
                gc.collect()
                alive_while_third.append(first() is not None)
            return {'problem': None, 'ratings': {'imdb': 7}}
        manager.collect_inputs.side_effect = collect
        manager.render_hash.return_value = 'same'
        manager.backup_manager.has_overlay.return_value = True
        with tempfile.TemporaryDirectory() as folder:
            original = Path(folder) / 'original.jpg'
            with patch.object(config, 'create_manager', return_value=manager), \
                 patch.object(config, 'load_settings', return_value={'imdb_direct': {}}), \
                 patch.object(overlay, 'item_row', return_value={'render_hash': 'same'}) as item_row, \
                 patch.object(overlay, 'mark_item'), \
                 patch.object(overlay.asyncio, 'sleep', new=lambda *_: asyncio.sleep(0)), \
                 patch('src.rating_overlay.poster_storage.paths', return_value=(original, original)) as paths, \
                 patch('src.rating_overlay.kometa_conflicts.ManualPosterQueue') as queue, \
                 patch('src.rating_overlay.api_cache.ApiCache'):
                queue.return_value.state.return_value = 'none'
                progress.reset()
                asyncio.run(overlay.run_overlay(ProcessRequest(library_name='Movies')))
        self.assertEqual(alive_while_third, [False])


class ReleaseAfterTaskTest(unittest.TestCase):
    def test_every_task_ends_with_a_release(self):
        async def handler(task):
            return None
        with patch.dict(tasks.HANDLERS, {'noop': handler}), \
             patch.object(tasks, 'with_tasks'), \
             patch.object(tasks, 'publish', new=lambda **kw: asyncio.sleep(0)), \
             patch.object(memory, 'release') as release:
            asyncio.run(tasks.run_task({'id': 1, 'kind': 'noop', 'payload': {}}))
        release.assert_called_once()

    def test_release_never_raises(self):
        with patch.object(memory, '_malloc_trim', side_effect=OSError('no')):
            memory.release()
        memory.release()


if __name__ == '__main__':
    unittest.main()
