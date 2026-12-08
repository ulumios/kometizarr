"""Optional second target: set the same posters in Jellyfin.

Plex stays the source of truth. After Kometizarr uploads a poster to Plex it sends the same
image to the matching Jellyfin item: movies and shows are matched by their IMDb, TMDB or
TVDB id, episodes by show plus season and episode number. A Jellyfin problem never fails
the Plex run; it is reported per item and retried on the next run (item_state.jellyfin_hash).
"""

import base64
import logging

import requests

from src.services import config

logger = logging.getLogger('kometizarr')

TIMEOUT = 30
JELLYFIN_TYPES = {'movie': 'Movie', 'show': 'Series'}


def options(settings):
    return {'enabled': False, 'excluded_libraries': [], 'episodes': True, **(settings.get('jellyfin') or {})}


class JellyfinClient:
    def __init__(self, url, api_key, session=None):
        self.url = url.rstrip('/')
        self.session = session or requests.Session()
        self.headers = {'Authorization': f'MediaBrowser Token="{api_key}"'}

    def get(self, path, **params):
        response = self.session.get(self.url + path, params=params, headers=self.headers, timeout=TIMEOUT)
        response.raise_for_status()
        return response.json()

    def server_info(self):
        return self.get('/System/Info')

    def items(self, item_type):
        """Every movie or series with its provider ids, in one request."""
        return self.get('/Items', Recursive='true', IncludeItemTypes=item_type, Fields='ProviderIds',
                        EnableImages='false', EnableUserData='false').get('Items') or []

    def episodes(self, series_id):
        return self.get(f'/Shows/{series_id}/Episodes', Fields='ProviderIds',
                        EnableImages='false', EnableUserData='false').get('Items') or []

    def upload_primary(self, item_id, image_path):
        """Replace the item's primary image; Jellyfin expects the image base64 encoded."""
        with open(image_path, 'rb') as handle:
            body = base64.b64encode(handle.read())
        response = self.session.post(f'{self.url}/Items/{item_id}/Images/Primary', data=body,
                                     headers={**self.headers, 'Content-Type': 'image/jpeg'}, timeout=TIMEOUT)
        response.raise_for_status()


class JellyfinSync:
    """Matching and upload for one run; Jellyfin listings are loaded once per run."""

    def __init__(self, client, episodes=True):
        self.client, self.with_episodes = client, episodes
        self._by_type = {}      # 'Movie'/'Series' -> {('imdb', 'tt…'): [jellyfin ids]}
        self._episodes = {}     # jellyfin series id -> {(season, episode): [ids]}
        self._show_ids = {}     # Plex show ratingKey -> external ids

    @classmethod
    def for_run(cls, library_name, settings=None):
        """The sync for a library run, or None when Jellyfin is off for it."""
        settings = settings if settings is not None else config.load_settings()
        opts = options(settings)
        url, key = config.credential('jellyfin_url', settings), config.credential('jellyfin_api_key', settings)
        if not opts['enabled'] or library_name in opts['excluded_libraries'] or not url or not key:
            return None
        return cls(JellyfinClient(url, key), episodes=opts['episodes'])

    def _index(self, item_type):
        if item_type not in self._by_type:
            index = {}
            for entry in self.client.items(item_type):
                for scheme, value in (entry.get('ProviderIds') or {}).items():
                    if value:
                        index.setdefault((scheme.lower(), str(value)), []).append(entry['Id'])
            self._by_type[item_type] = index
        return self._by_type[item_type]

    def _match(self, item_type, ids):
        index = self._index(item_type)
        for scheme in ('imdb', 'tmdb', 'tvdb'):
            found = index.get((scheme, str(ids.get(scheme)))) if ids.get(scheme) else None
            if found:
                return found
        return []

    def _show_external_ids(self, episode):
        from src.rating_overlay.poster_storage import external_ids
        key = str(getattr(episode, 'grandparentRatingKey', '') or '')
        if key not in self._show_ids:
            self._show_ids[key] = external_ids(episode.show())
        return self._show_ids[key]

    def targets(self, item):
        """Jellyfin item ids for a Plex movie, show or episode (several if it is in several libraries)."""
        from src.rating_overlay.poster_storage import external_ids
        kind = getattr(item, 'type', None)
        if kind in JELLYFIN_TYPES:
            return self._match(JELLYFIN_TYPES[kind], external_ids(item))
        if kind != 'episode' or not self.with_episodes:
            return []
        season, number = getattr(item, 'parentIndex', None), getattr(item, 'index', None)
        found = []
        for series_id in self._match('Series', self._show_external_ids(item)):
            if series_id not in self._episodes:
                episodes = {}
                for entry in self.client.episodes(series_id):
                    episodes.setdefault((entry.get('ParentIndexNumber'), entry.get('IndexNumber')), []).append(entry['Id'])
                self._episodes[series_id] = episodes
            found += self._episodes[series_id].get((season, number), [])
        return found

    def applies_to(self, item):
        return getattr(item, 'type', None) in JELLYFIN_TYPES or (
            getattr(item, 'type', None) == 'episode' and self.with_episodes)

    def push(self, item, image_path):
        """Upload the image to every matching Jellyfin item. None on success, else the problem."""
        try:
            targets = self.targets(item)
            if not targets:
                return 'Jellyfin: Titel nicht gefunden'
            for target in targets:
                self.client.upload_primary(target, image_path)
            return None
        except Exception as exc:
            logger.warning('Jellyfin upload failed for %s: %s', getattr(item, 'title', item), exc)
            return f'Jellyfin: {str(exc)[:150]}'


def check(url, api_key):
    """('ok', detail) for the connection test and the status page."""
    if not url or not api_key:
        return 'missing', 'Optional, nicht gesetzt'
    info = JellyfinClient(url, api_key).server_info()
    return 'ok', f"{info.get('ServerName', 'Jellyfin')} · Version {info.get('Version', '?')}"
