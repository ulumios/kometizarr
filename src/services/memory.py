"""Give memory back to the operating system after large runs.

A library run lists thousands of Plex objects. Python frees them, but glibc keeps the
freed pages in its heaps, so the process stayed at its peak size (1.5 GB measured) while
idle. ``release()`` collects garbage and asks glibc to return free pages."""

import ctypes
import ctypes.util
import gc
import logging

logger = logging.getLogger('kometizarr')

try:
    _libc = ctypes.CDLL(ctypes.util.find_library('c') or 'libc.so.6')
    _malloc_trim = _libc.malloc_trim
except (OSError, AttributeError):  # not glibc (e.g. musl or macOS): nothing to trim
    _malloc_trim = None


def release():
    """Collect garbage and return free heap memory to the system; never raises."""
    try:
        gc.collect()
        if _malloc_trim is not None:
            _malloc_trim(0)
    except Exception:
        logger.debug('Could not release memory', exc_info=True)
