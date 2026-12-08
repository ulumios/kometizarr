import asyncio
import base64
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from src.services import config, jellyfin, overlay
from src.services.models import ProcessRequest
from src.services.progress import progress


def guids(**ids):
    return [SimpleNamespace(id=f'{scheme}://{value}') for scheme, value in ids.items()]


class FakeClient:
    def __init__(self):
        self.uploads, self.requests = [], []

    def items(self, item_type):
        self.requests.append(item_type)
        return {'Movie': [{'Id': 'm1', 'ProviderIds': {'Imdb': 'tt1', 'Tmdb': '11'}},
                          {'Id': 'm2', 'ProviderIds': {'Tmdb': '22'}}],
                'Series': [{'Id': 's1', 'ProviderIds': {'Tvdb': '73739'}}]}[item_type]

    def episodes(self, series_id):
        self.requests.append(series_id)
        return [{'Id': 'e12', 'ParentIndexNumber': 1, 'IndexNumber': 2}]

    def upload_primary(self, item_id, path):
        self.uploads.append((item_id, str(path)))


class MatchingTest(unittest.TestCase):
    def setUp(self):
        self.client = FakeClient()
        self.sync = jellyfin.JellyfinSync(self.client)

    def test_movies_shows_and_episodes(self):
        self.assertEqual(self.sync.targets(SimpleNamespace(type='movie', guids=guids(imdb='tt1'))), ['m1'])
        self.assertEqual(self.sync.targets(SimpleNamespace(type='movie', guids=guids(imdb='tt9', tmdb='22'))), ['m2'])
        self.assertEqual(self.sync.targets(SimpleNamespace(type='show', guids=guids(tvdb='73739'))), ['s1'])
        show = SimpleNamespace(guids=guids(tvdb='73739'))
        episode = SimpleNamespace(type='episode', grandparentRatingKey=5, parentIndex=1, index=2, show=lambda: show)
        self.assertEqual(self.sync.targets(episode), ['e12'])
        # one listing per type and one episode list per show for the whole run
        self.sync.targets(SimpleNamespace(type='movie', guids=guids(imdb='tt1')))
        self.sync.targets(episode)
        self.assertEqual(self.client.requests, ['Movie', 'Series', 's1'])

    def test_push_reports_problems_instead_of_raising(self):
        missing = SimpleNamespace(type='movie', title='X', guids=guids(imdb='tt404'))
        self.assertEqual(self.sync.push(missing, '/x.jpg'), 'Jellyfin: Titel nicht gefunden')
        self.client.upload_primary = Mock(side_effect=ConnectionError('refused'))
        self.assertEqual(self.sync.push(SimpleNamespace(type='movie', title='Y', guids=guids(imdb='tt1')), '/x.jpg'),
                         'Jellyfin: refused')
        self.assertIsNone(jellyfin.JellyfinSync(FakeClient()).push(SimpleNamespace(type='movie', guids=guids(imdb='tt1')), '/x.jpg'))

    def test_episodes_can_be_left_out(self):
        sync = jellyfin.JellyfinSync(FakeClient(), episodes=False)
        self.assertFalse(sync.applies_to(SimpleNamespace(type='episode')))
        self.assertTrue(sync.applies_to(SimpleNamespace(type='show')))


class ClientTest(unittest.TestCase):
    def test_upload_sends_base64_with_token_header(self):
        session = Mock()
        with tempfile.TemporaryDirectory() as folder:
            image = Path(folder) / 'o.jpg'
            image.write_bytes(b'\xff\xd8jpeg')
            jellyfin.JellyfinClient('http://jf:8096/', 'secret', session).upload_primary('abc', image)
        args, kwargs = session.post.call_args
        self.assertEqual(args[0], 'http://jf:8096/Items/abc/Images/Primary')
        self.assertEqual(base64.b64decode(kwargs['data']), b'\xff\xd8jpeg')
        self.assertEqual(kwargs['headers']['Authorization'], 'MediaBrowser Token="secret"')
        self.assertEqual(kwargs['headers']['Content-Type'], 'image/jpeg')

    def test_sync_only_when_switched_on_with_credentials(self):
        on = {'jellyfin': {'enabled': True, 'excluded_libraries': ['Musik']},
              'connections': {'jellyfin_url': 'http://jf', 'jellyfin_api_key': 'k'}}
        with patch.dict('os.environ', {'JELLYFIN_URL': '', 'JELLYFIN_API_KEY': ''}):
            self.assertIsNotNone(jellyfin.JellyfinSync.for_run('Filme', on))
            self.assertIsNone(jellyfin.JellyfinSync.for_run('Musik', on))
            self.assertIsNone(jellyfin.JellyfinSync.for_run('Filme', {**on, 'jellyfin': {'enabled': False}}))
            self.assertIsNone(jellyfin.JellyfinSync.for_run('Filme', {**on, 'connections': {}}))


class RunTest(unittest.TestCase):
    def run_with(self, row):
        item = SimpleNamespace(type='movie', title='X', ratingKey=1, year=2000, labels=[], guids=guids(imdb='tt1'))
        manager = Mock(library=SimpleNamespace(all=lambda: [item], type='movie'), library_name='Movies')
        manager.collect_inputs.return_value = {'problem': None, 'ratings': {'imdb': 7}}
        manager.render_hash.return_value = 'same'
        manager.backup_manager.has_overlay.return_value = True
        sync = jellyfin.JellyfinSync(FakeClient())
        with tempfile.TemporaryDirectory() as folder:
            overlay_file = Path(folder) / 'overlay.jpg'
            overlay_file.write_bytes(b'jpg')
            with patch.object(config, 'create_manager', return_value=manager), \
                 patch.object(config, 'load_settings', return_value={'imdb_direct': {}}), \
                 patch.object(jellyfin.JellyfinSync, 'for_run', return_value=sync), \
                 patch.object(overlay, 'item_row', return_value=row), \
                 patch.object(overlay, 'mark_item') as mark, \
                 patch.object(overlay.asyncio, 'sleep', new=lambda *_: asyncio.sleep(0)), \
                 patch('src.rating_overlay.poster_storage.paths', return_value=(overlay_file, overlay_file)), \
                 patch('src.rating_overlay.kometa_conflicts.ManualPosterQueue') as queue, \
                 patch('src.rating_overlay.api_cache.ApiCache'):
                queue.return_value.state.return_value = 'none'
                progress.reset()
                asyncio.run(overlay.run_overlay(ProcessRequest(library_name='Movies')))
        return manager, sync.client, mark

    def test_unchanged_plex_poster_is_still_sent_to_jellyfin_once(self):
        manager, client, mark = self.run_with({'render_hash': 'same', 'jellyfin_hash': None})
        manager.process_movie.assert_not_called()  # no second Plex upload
        self.assertEqual([item_id for item_id, _ in client.uploads], ['m1'])
        self.assertIn('same', [call.kwargs.get('jellyfin_hash') for call in mark.call_args_list])
        self.assertEqual(progress.results, {'1': 'nur Jellyfin aktualisiert'})

    def test_nothing_to_do_when_jellyfin_is_current(self):
        manager, client, _ = self.run_with({'render_hash': 'same', 'jellyfin_hash': 'same'})
        manager.process_movie.assert_not_called()
        self.assertEqual(client.uploads, [])


if __name__ == '__main__':
    unittest.main()
